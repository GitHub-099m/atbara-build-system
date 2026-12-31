"use server";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const allowedTypes = ["budget", "expense", "income", "contractor_payment", "material_purchase"];

export async function createFinancialEntry(fd: FormData) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) redirect("/login");

  const companyId = String(fd.get("company_id") || "");
  const projectId = String(fd.get("project_id") || "");
  const type = String(fd.get("entry_type") || "");
  const category = String(fd.get("category") || "").trim();
  const description = String(fd.get("description") || "").trim();
  const amount = Number(fd.get("amount"));
  const currency = String(fd.get("currency") || "SDG");
  const relatedCompanyId = String(fd.get("related_company_id") || "") || null;
  const relatedBidId = String(fd.get("related_bid_id") || "") || null;
  const relatedTaskId = String(fd.get("related_task_id") || "") || null;
  const date = String(fd.get("transaction_date") || "");

  const validDate = !date || (/^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date);
  if (!companyId || !projectId || !allowedTypes.includes(type) ||
      category.length < 2 || category.length > 120 ||
      description.length < 2 || description.length > 500 ||
      !Number.isFinite(amount) || amount <= 0 || amount > Number.MAX_SAFE_INTEGER ||
      !["SDG", "USD", "SAR"].includes(currency) || !validDate ||
      String(fd.get("reference") || "").trim().length > 120 ||
      String(fd.get("notes") || "").trim().length > 5000) {
    throw new Error("راجع بيانات الحركة المالية؛ تحقق من الوصف والتصنيف والمبلغ والعملة والتاريخ.");
  }

  const { data: member, error: memberError } = await supabase
    .from("company_members").select("role")
    .eq("company_id", companyId).eq("user_id", user.id).maybeSingle();
  if (memberError) throw new Error(memberError.message);
  if (!member || !["owner", "admin", "manager"].includes(member.role)) {
    throw new Error("إضافة الحركات المالية متاحة لمالك الشركة أو المدير أو المسؤول.");
  }

  const { data: project, error: projectError } = await supabase
    .from("projects").select("id,currency")
    .eq("id", projectId).eq("company_id", companyId).maybeSingle();
  if (projectError) throw new Error(projectError.message);
  if (!project) throw new Error("المشروع لا يتبع الشركة المحددة.");

  if (type === "contractor_payment") {
    if (!relatedCompanyId || (Boolean(relatedBidId) === Boolean(relatedTaskId))) {
      throw new Error("اختر المقاول واربط الدفعة بعرض معتمد أو بمهمة مسندة مباشرة.");
    }

    if (relatedBidId) {
      const { data: bid, error: bidError } = await supabase
        .from("project_task_bids")
        .select("id,project_id,contractor_company_id,amount,currency,status")
        .eq("id", relatedBidId).eq("project_id", projectId).maybeSingle();
      if (bidError) throw new Error("تعذر التحقق من العرض المعتمد.");
      if (!bid || bid.status !== "accepted" || bid.contractor_company_id !== relatedCompanyId) {
        throw new Error("العرض غير معتمد أو لا يتبع المقاول المحدد.");
      }
      if (bid.currency !== currency) throw new Error("عملة الدفعة يجب أن تطابق عملة العرض المعتمد.");
    } else {
      const { data: task, error: taskError } = await supabase
        .from("project_tasks")
        .select("id,project_id,execution_mode,assigned_company_id,bidding_status,budget")
        .eq("id", relatedTaskId).eq("project_id", projectId).maybeSingle();
      if (taskError) throw new Error("تعذر التحقق من المهمة المسندة.");
      if (!task || task.execution_mode !== "subcontractor" || task.bidding_status !== "awarded" ||
          task.assigned_company_id !== relatedCompanyId) {
        throw new Error("المهمة ليست مسندة مباشرة إلى المقاول المحدد أو لم تعتمد بعد.");
      }
      if (Number(task.budget) <= 0) throw new Error("يجب تحديد ميزانية موجبة للمهمة قبل تسجيل مستحقاتها.");
      const { data: acceptedBid, error: acceptedBidError } = await supabase
        .from("project_task_bids").select("id").eq("task_id", relatedTaskId)
        .eq("status", "accepted").limit(1).maybeSingle();
      if (acceptedBidError) throw new Error(acceptedBidError.message);
      if (acceptedBid) throw new Error("هذه المهمة رُسّيت عبر عرض سعر؛ اختر العرض المعتمد بدلاً منها.");
      if (project.currency && project.currency !== currency) {
        throw new Error("عملة الدفعة يجب أن تطابق عملة المشروع.");
      }
    }
  } else if (relatedCompanyId || relatedBidId || relatedTaskId) {
    throw new Error("ربط المقاول أو العرض أو المهمة مسموح فقط بحركات مستحقات المقاولين.");
  }

  const payload = {
    company_id: companyId,
    project_id: projectId,
    entry_type: type,
    category,
    description,
    amount,
    currency,
    transaction_date: date || new Date().toISOString().slice(0, 10),
    reference: String(fd.get("reference") || "").trim() || null,
    related_company_id: relatedCompanyId,
    related_bid_id: type === "contractor_payment" ? relatedBidId : null,
    related_task_id: type === "contractor_payment" ? relatedTaskId : null,
    notes: String(fd.get("notes") || "").trim() || null,
    created_by: user.id,
  };

  const { error } = await supabase.from("project_financial_entries").insert(payload);
  if (error) throw new Error(error.message);
  revalidatePath("/finance");
  redirect("/finance?saved=1");
}
