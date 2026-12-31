"use server";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

async function getContext(projectId: string) {
  if (!projectId) throw new Error("المشروع غير محدد");
  const supabase = await createClient();
  const [{ data: { user }, error: authError }, { data: project, error: projectError }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("projects").select("id,company_id").eq("id", projectId).maybeSingle(),
  ]);
  if (authError) throw new Error(authError.message);
  if (!user) redirect("/login");
  if (projectError) throw new Error(projectError.message);
  if (!project) throw new Error("المشروع غير موجود");
  const { data: member, error: memberError } = await supabase
    .from("company_members").select("role")
    .eq("company_id", project.company_id).eq("user_id", user.id).maybeSingle();
  if (memberError) throw new Error(memberError.message);
  return { supabase, user, member };
}

function refresh(id: string) {
  revalidatePath("/projects/" + id + "/execution");
  revalidatePath("/projects/" + id);
  revalidatePath("/projects");
}

export async function createTenderTask(fd: FormData) {
  const projectId = String(fd.get("project_id") || "");
  const stageId = String(fd.get("stage_id") || "");
  const name = String(fd.get("name") || "").trim();
  const category = String(fd.get("trade_category") || "").trim();
  const specs = String(fd.get("specifications") || "").trim();
  const unit = String(fd.get("unit") || "").trim();
  const quantity = Number(fd.get("quantity"));
  const budget = Number(fd.get("budget") || 0);
  const deadlineRaw = String(fd.get("bid_deadline") || "");
  if (!projectId || !stageId || !name || !category || !unit) throw new Error("أكمل بيانات البند الأساسية");
  if (name.length > 160 || category.length > 100 || unit.length > 30 || specs.length > 5000) throw new Error("تجاوز أحد الحقول الحد المسموح به للطول");
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > Number.MAX_SAFE_INTEGER) throw new Error("الكمية يجب أن تكون أكبر من صفر وضمن الحدود الآمنة");
  if (!Number.isSafeInteger(budget) || budget < 0) throw new Error("الميزانية غير صحيحة");
  const { supabase, user, member } = await getContext(projectId);
  if (!member || !["owner", "admin", "manager"].includes(member.role)) throw new Error("ليست لديك صلاحية طرح البنود للمنافسة");
  const { data: stage, error: stageError } = await supabase.from("project_stages")
    .select("id").eq("id", stageId).eq("project_id", projectId).maybeSingle();
  if (stageError) throw new Error(stageError.message);
  if (!stage) throw new Error("المرحلة المحددة غير موجودة");
  const deadline = deadlineRaw ? new Date(deadlineRaw) : null;
  if (deadline && (!Number.isFinite(deadline.getTime()) || deadline.getTime() <= Date.now())) throw new Error("موعد الإغلاق يجب أن يكون في المستقبل");
  const { error } = await supabase.from("project_tasks").insert({
    project_id: projectId, stage_id: stageId, name, description: specs || null, specifications: specs || null,
    trade_category: category, quantity, unit, budget, bidding_status: "open",
    bid_deadline: deadline?.toISOString() || null, execution_mode: "subcontractor", assigned_company_id: null, created_by: user.id,
  });
  if (error) throw new Error(error.message);
  refresh(projectId);
}

export async function submitTenderBid(fd: FormData) {
  const projectId = String(fd.get("project_id") || "");
  const taskId = String(fd.get("task_id") || "");
  const companyId = String(fd.get("contractor_company_id") || "");
  const amount = Number(fd.get("amount"));
  const duration = Number(fd.get("duration_days"));
  const notes = String(fd.get("notes") || "").trim();
  const currency = String(fd.get("currency") || "SDG");
  if (!projectId || !taskId || !companyId) throw new Error("بيانات العرض غير مكتملة");
  if (!Number.isFinite(amount) || amount <= 0 || amount > Number.MAX_SAFE_INTEGER ||
      !Number.isSafeInteger(duration) || duration <= 0 || duration > 36500) {
    throw new Error("السعر أو مدة التنفيذ غير صحيحين؛ الحد الأقصى لمدة التنفيذ 36500 يوم.");
  }
  if (!["SDG", "USD", "SAR"].includes(currency)) throw new Error("العملة غير مدعومة");
  if (notes.length > 2000) throw new Error("الملاحظات يجب ألا تتجاوز 2000 حرف");
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) redirect("/login");
  // The protected RPC validates the task, bidder-company membership and open deadline itself.
  // Do not require project SELECT access: external contractors must be able to bid on public tenders.
  const { error } = await supabase.rpc("submit_project_task_bid", {
    p_task_id: taskId, p_contractor_company_id: companyId, p_amount: amount,
    p_currency: currency, p_duration_days: duration, p_notes: notes || null,
  });
  if (error) throw new Error(error.message);
  refresh(projectId);
}

export async function awardTenderBid(fd: FormData) {
  const projectId = String(fd.get("project_id") || "");
  const bidId = String(fd.get("bid_id") || "");
  if (!projectId || !bidId) throw new Error("بيانات اعتماد العرض غير مكتملة");
  const { supabase, member } = await getContext(projectId);
  if (!member || !["owner", "admin", "manager"].includes(member.role)) throw new Error("ليست لديك صلاحية اعتماد العرض");
  const { error } = await supabase.rpc("award_project_task_bid", { p_bid_id: bidId });
  if (error) throw new Error(error.message);
  refresh(projectId);
}

export async function withdrawTenderBid(fd: FormData) {
  const projectId = String(fd.get("project_id") || "");
  const bidId = String(fd.get("bid_id") || "");
  if (!projectId || !bidId) throw new Error("بيانات سحب العرض غير مكتملة");
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) redirect("/login");
  // The RPC checks bid ownership and contractor-company membership; a bidder
  // does not need project SELECT access to withdraw a still-open public tender.
  const { error } = await supabase.rpc("withdraw_project_task_bid", { p_bid_id: bidId });
  if (error) throw new Error(error.message);
  refresh(projectId);
}
