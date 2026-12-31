"use server";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

async function authorized(projectId: string, allowedRoles?: string[]) {
  const supabase = await createClient();
  if (!projectId) throw new Error("المشروع غير محدد");
  const [authResult, projectResult] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("projects").select("id,company_id").eq("id", projectId).maybeSingle(),
  ]);
  if (authResult.error) throw new Error(authResult.error.message);
  const user = authResult.data.user;
  if (!user) redirect("/login");
  if (projectResult.error) throw new Error(projectResult.error.message);
  const project = projectResult.data;
  if (!project) throw new Error("المشروع غير موجود");
  const { data: member, error: memberError } = await supabase
    .from("company_members").select("company_id,role")
    .eq("company_id", project.company_id).eq("user_id", user.id).maybeSingle();
  if (memberError) throw new Error(memberError.message);
  if (!member) throw new Error("ليس لديك صلاحية إدارة المشروع");
  if (allowedRoles && !allowedRoles.includes(member.role)) {
    throw new Error("هذه العملية متاحة لمالك الشركة أو المدير أو مدير المشروع فقط");
  }
  return { supabase, user, member };
}

function refresh(id: string) {
  revalidatePath("/projects/" + id + "/execution");
  revalidatePath("/projects/" + id);
  revalidatePath("/projects");
}

export async function createStage(fd: FormData) {
  const projectId = String(fd.get("project_id") || "");
  const name = String(fd.get("name") || "").trim();
  const description = String(fd.get("description") || "").trim();
  if (!name || name.length > 160 || description.length > 2000) throw new Error("راجع اسم المرحلة ووصفها");
  const { supabase } = await authorized(projectId, ["owner", "admin", "manager"]);
  const { data: last, error: readError } = await supabase
    .from("project_stages").select("sort_order").eq("project_id", projectId)
    .order("sort_order", { ascending: false }).limit(1).maybeSingle();
  if (readError) throw new Error(readError.message);
  const { error } = await supabase.from("project_stages").insert({
    project_id: projectId, name, description: description || null,
    sort_order: Number(last?.sort_order || 0) + 1,
  });
  if (error) throw new Error(error.message);
  refresh(projectId);
}

export async function createTask(fd: FormData) {
  const projectId = String(fd.get("project_id") || "");
  const stageId = String(fd.get("stage_id") || "");
  const name = String(fd.get("name") || "").trim();
  const description = String(fd.get("description") || "").trim();
  const mode = String(fd.get("execution_mode") || "direct");
  const contractorId = String(fd.get("assigned_company_id") || "") || null;
  const budget = Number(fd.get("budget") || 0);
  if (!name || name.length > 160 || !stageId || description.length > 5000) throw new Error("راجع بيانات العمل");
  if (!Number.isSafeInteger(budget) || budget < 0) throw new Error("الميزانية غير صحيحة");
  if (!["direct", "subcontractor"].includes(mode)) throw new Error("طريقة التنفيذ غير صحيحة");
  if ((mode === "direct" && contractorId) || (mode === "subcontractor" && !contractorId)) {
    throw new Error("حدد المقاول عند اختيار التنفيذ بالمقاول الفرعي");
  }
  const { supabase, user } = await authorized(projectId, ["owner", "admin", "manager"]);
  const [stageResult, contractorResult] = await Promise.all([
    supabase.from("project_stages").select("id").eq("id", stageId).eq("project_id", projectId).maybeSingle(),
    contractorId
      ? supabase.from("project_contractors").select("id").eq("project_id", projectId)
          .eq("contractor_company_id", contractorId).eq("status", "accepted").maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (stageResult.error) throw new Error(stageResult.error.message);
  if (!stageResult.data) throw new Error("المرحلة غير موجودة في هذا المشروع");
  if (contractorResult.error) throw new Error(contractorResult.error.message);
  if (contractorId && !contractorResult.data) throw new Error("المقاول غير مرتبط بالمشروع أو لم يقبل الدعوة");
  const { error } = await supabase.from("project_tasks").insert({
    project_id: projectId, stage_id: stageId, name, description: description || null,
    execution_mode: mode, assigned_company_id: contractorId, budget, created_by: user.id,
    // Manually assigned subcontractor work must enter the same awarded state as a winning bid.
    bidding_status: mode === "subcontractor" ? "awarded" : "closed",
  });
  if (error) throw new Error(error.message);
  refresh(projectId);
}

export async function createTasksFromEstimate(fd: FormData) {
  const projectId = String(fd.get("project_id") || "");
  const estimateId = String(fd.get("estimate_id") || "");
  const stageId = String(fd.get("stage_id") || "");
  if (!projectId || !estimateId || !stageId) throw new Error("حدد المشروع والتقدير ومرحلة التنفيذ.");
  const { supabase, user } = await authorized(projectId, ["owner", "admin", "manager"]);
  const [{ data: project, error: projectError }, { data: estimate, error: estimateError }, { data: stage, error: stageError }] = await Promise.all([
    supabase.from("projects").select("id,company_id,currency").eq("id", projectId).maybeSingle(),
    supabase.from("estimates").select("id,company_id,project_id,title,items,currency").eq("id", estimateId).eq("project_id", projectId).maybeSingle(),
    supabase.from("project_stages").select("id").eq("id", stageId).eq("project_id", projectId).maybeSingle(),
  ]);
  if (projectError) throw new Error(projectError.message);
  if (estimateError) throw new Error(estimateError.message);
  if (stageError) throw new Error(stageError.message);
  if (!project || !estimate || estimate.company_id !== project.company_id || !stage) {
    throw new Error("التقدير أو المرحلة لا يتبعان هذا المشروع والشركة.");
  }
  if (estimate.currency && project.currency && estimate.currency !== project.currency) {
    throw new Error("عملة التقدير تختلف عن عملة المشروع؛ وحّد العملة قبل ترحيل البنود.");
  }
  type EstimateRow = { code?: string; description?: string; category?: string; unit?: string; quantity?: number; total?: number; formula?: string; basis?: string };
  const rawPayload = estimate.items as unknown;
  const payload: { items?: EstimateRow[] } | null = Array.isArray(rawPayload)
    ? { items: rawPayload as EstimateRow[] }
    : rawPayload && typeof rawPayload === "object"
      ? rawPayload as { items?: EstimateRow[] }
      : null;
  const rows = Array.isArray(payload?.items) ? payload.items : [];
  if (!rows.length) throw new Error("لا يحتوي التقدير على بنود كميات قابلة للترحيل.");
  if (rows.length > 1000 || rows.some(item => !item || typeof item !== "object" || Array.isArray(item))) {
    throw new Error("بنود التقدير غير صالحة أو تجاوزت الحد الأقصى المسموح به (1000 بند).");
  }
  const marker = "estimate:" + estimateId + ":";
  const { data: existing, error: existingError } = await supabase.from("project_tasks")
    .select("id").eq("project_id", projectId).like("specifications", marker + "%").limit(1);
  if (existingError) throw new Error(existingError.message);
  if (existing?.length) throw new Error("سبق ترحيل بنود هذا التقدير إلى خطة التنفيذ؛ لن نكررها.");
  const tasks = rows.map((item, index) => {
    const code = String(item.code || index + 1);
    const description = String(item.description || "بند حصر كميات").trim();
    const legacyCategory = /خرسانة|اسمنت|أسمنت|حديد|هيكل/.test(description) ? "الخرسانة والهيكل الإنشائي"
      : /بلوك|مباني|حوائط/.test(description) ? "المباني والبلوك" : "أعمال أخرى";
    const category = String(item.category || legacyCategory).trim().slice(0, 80) || "أعمال أخرى";
    return {
      project_id: projectId, stage_id: stageId, name: description || "بند حصر كميات",
      description: "مرحل من التقدير: " + estimate.title,
      execution_mode: "direct", budget: Number(item.total ?? 0),
      quantity: Number(item.quantity), unit: String(item.unit || ""),
      trade_category: category,
      specifications: marker + code + " | " + String(item.formula || "") + " | " + String(item.basis || ""),
      created_by: user.id,
    };
  });
  if (tasks.some(task => !Number.isFinite(task.quantity) || task.quantity <= 0 || task.quantity > Number.MAX_SAFE_INTEGER ||
      !Number.isFinite(task.budget) || task.budget < 0 || task.budget > Number.MAX_SAFE_INTEGER || task.name.length > 160 ||
      task.unit.length > 30 || task.specifications.length > 5000)) {
    throw new Error("يتضمن التقدير كمية أو تكلفة أو بيانات بند غير صالحة.");
  }
  const { error: insertError } = await supabase.from("project_tasks").insert(tasks);
  if (insertError) throw new Error(insertError.message);
  refresh(projectId);
  redirect("/projects/" + projectId + "/execution");
}


export async function updateTaskDetails(fd: FormData) {
  const projectId = String(fd.get("project_id") || "");
  const taskId = String(fd.get("task_id") || "");
  const name = String(fd.get("name") || "").trim();
  const description = String(fd.get("description") || "").trim();
  const specifications = String(fd.get("specifications") || "").trim();
  const tradeCategory = String(fd.get("trade_category") || "").trim();
  const unit = String(fd.get("unit") || "").trim();
  const quantityRaw = String(fd.get("quantity") || "").trim();
  const budgetRaw = String(fd.get("budget") || "0").trim();
  const quantity = quantityRaw ? Number(quantityRaw) : null;
  const budget = Number(budgetRaw || 0);

  if (!projectId || !taskId || name.length < 2 || name.length > 160 ||
      description.length > 5000 || specifications.length > 5000 ||
      tradeCategory.length > 80 || unit.length > 30) {
    throw new Error("راجع اسم العمل والوصف والمواصفات.");
  }
  if ((quantity !== null && (!Number.isFinite(quantity) || quantity <= 0 || quantity > Number.MAX_SAFE_INTEGER)) ||
      !Number.isSafeInteger(budget) || budget < 0) {
    throw new Error("الكمية أو الميزانية غير صحيحة.");
  }

  const { supabase } = await authorized(projectId, ["owner", "admin", "manager"]);
  const { data: task, error: taskError } = await supabase
    .from("project_tasks")
    .select("id,progress,bidding_status,specifications")
    .eq("id", taskId).eq("project_id", projectId).maybeSingle();
  if (taskError) throw new Error(taskError.message);
  if (!task) throw new Error("العمل غير موجود في هذا المشروع.");
  if (Number(task.progress || 0) > 0 || ["open", "awarded"].includes(task.bidding_status)) {
    throw new Error("لا يمكن تعديل نطاق عمل بدأ تنفيذه أو دخل مرحلة المنافسة/الترسية.");
  }
  const { count, error: bidsError } = await supabase
    .from("project_task_bids").select("id", { count: "exact", head: true })
    .eq("project_id", projectId).eq("task_id", taskId);
  if (bidsError) throw new Error(bidsError.message);
  if ((count || 0) > 0) throw new Error("لا يمكن تعديل عمل لديه عروض مقاولين مسجلة.");

  const { error } = await supabase.from("project_tasks").update({
    name,
    description: description || null,
    // Keep the estimate-origin marker intact so duplicate BOQ imports remain blocked.
    specifications: String(task.specifications || "").startsWith("estimate:")
      ? task.specifications
      : (specifications || null),
    trade_category: tradeCategory || null,
    quantity,
    unit: unit || null,
    budget,
  }).eq("id", taskId).eq("project_id", projectId);
  if (error) throw new Error(error.message);
  refresh(projectId);
}

export async function updateTaskProgress(fd: FormData) {
  const projectId = String(fd.get("project_id") || "");
  const taskId = String(fd.get("task_id") || "");
  const progressRaw = String(fd.get("progress") ?? "").trim();
  const progress = progressRaw ? Number(progressRaw) : Number.NaN;
  if (!taskId || !Number.isInteger(progress) || progress < 0 || progress > 100) {
    throw new Error("نسبة الإنجاز يجب أن تكون بين 0 و100");
  }
  const { supabase } = await authorized(projectId, ["owner", "admin", "manager"]);
  const { error } = await supabase.rpc("update_project_task_progress", {
    p_project_id: projectId, p_task_id: taskId, p_progress: progress,
  });
  if (error) throw new Error(error.message);
  refresh(projectId);
}

export async function updateContractorTaskProgress(fd: FormData) {
  const projectId = String(fd.get("project_id") || "");
  const taskId = String(fd.get("task_id") || "");
  const progressRaw = String(fd.get("progress") ?? "").trim();
  const progress = progressRaw ? Number(progressRaw) : Number.NaN;
  if (!projectId || !taskId || !Number.isInteger(progress) || progress < 0 || progress > 100) {
    throw new Error("راجع المشروع والعمل ونسبة الإنجاز من 0 إلى 100");
  }
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) redirect("/login");
  const { error } = await supabase.rpc("update_contractor_project_task_progress", {
    p_task_id: taskId,
    p_progress: progress,
  });
  if (error) throw new Error(error.message);
  refresh(projectId);
}
