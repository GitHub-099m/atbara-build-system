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
  const date = String(fd.get("transaction_date") || "");

  if (!companyId || !projectId || !allowedTypes.includes(type) || category.length < 2 || description.length < 2 ||
      !Number.isFinite(amount) || amount <= 0 || !["SDG", "USD", "SAR"].includes(currency)) {
    throw new Error("راجع بيانات الحركة المالية والمبلغ والعملة.");
  }

  const { data: member } = await supabase.from("company_members").select("role")
    .eq("company_id", companyId).eq("user_id", user.id).maybeSingle();
  if (!member || !["owner", "admin", "manager"].includes(member.role)) {
    throw new Error("إضافة الحركات المالية متاحة لمالك الشركة أو المدير أو المسؤول.");
  }

  const { data: project } = await supabase.from("projects").select("id")
    .eq("id", projectId).eq("company_id", companyId).maybeSingle();
  if (!project) throw new Error("المشروع لا يتبع الشركة المحددة.");

  if (type === "contractor_payment") {
    if (!relatedCompanyId) throw new Error("حدد شركة المقاول المستحق.");
    const { data: link } = await supabase.from("project_contractors").select("id")
      .eq("project_id", projectId).eq("contractor_company_id", relatedCompanyId)
      .eq("status", "accepted").maybeSingle();
    if (!link) throw new Error("لا يمكن تسجيل مستحقات لمقاول غير مرتبط بالمشروع أو لم يقبل الدعوة.");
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
    notes: String(fd.get("notes") || "").trim() || null,
    created_by: user.id,
  };

  const { error } = await supabase.from("project_financial_entries").insert(payload);
  if (error) throw new Error(error.message);
  revalidatePath("/finance");
  redirect("/finance?saved=1");
}
