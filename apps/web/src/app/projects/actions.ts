"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function createProject(formData: FormData) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) redirect("/login");

  const companyId = String(formData.get("company_id") || "");
  const name = String(formData.get("name") || "").trim();
  const clientId = String(formData.get("client_id") || "") || null;
  const contractorCompanyId = String(formData.get("contractor_company_id") || "") || null;
  const budget = Number(formData.get("budget") || 0);

  const landArea = Number(formData.get("land_area") || 0);
  const builtArea = Number(formData.get("built_area") || 0);
  const floors = Number(formData.get("floors") || 0);

  const currency = String(formData.get("currency") || "SDG");
  const buildingType = String(formData.get("building_type") || "");
  const location = String(formData.get("location") || "").trim();
  const notes = String(formData.get("notes") || "").trim();

  if (!companyId || name.length < 2 || name.length > 160 ||
      !Number.isFinite(budget) || budget < 0 || budget > Number.MAX_SAFE_INTEGER ||
      buildingType.length > 120 || location.length > 500 || notes.length > 5000) {
    throw new Error("بيانات المشروع غير صحيحة أو تجاوز أحد الحقول الحد المسموح.");
  }

  if (!["SDG", "USD", "SAR"].includes(currency)) {
    throw new Error("عملة المشروع غير مدعومة");
  }

  if (
    !Number.isFinite(landArea) || landArea < 0 || landArea > Number.MAX_SAFE_INTEGER ||
    !Number.isFinite(builtArea) || builtArea < 0 || builtArea > Number.MAX_SAFE_INTEGER ||
    !Number.isInteger(floors) || floors < 0
  ) {
    throw new Error("المساحات أو عدد الطوابق غير صحيحة");
  }

  const { data: membership, error: membershipError } = await supabase
    .from("company_members")
    .select("company_id, role")
    .eq("company_id", companyId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError) throw new Error(membershipError.message);
  if (!membership || !["owner", "admin", "manager"].includes(membership.role)) {
    throw new Error("إنشاء المشاريع متاح لمالك الشركة والمديرين المخوّلين فقط");
  }

  const [clientResult, contractorResult] = await Promise.all([
    clientId
      ? supabase.from("clients").select("id").eq("id", clientId).eq("company_id", companyId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    contractorCompanyId
      ? supabase.from("company_members").select("company_id,role").eq("company_id", contractorCompanyId).eq("user_id", user.id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (clientResult.error) throw new Error(clientResult.error.message);
  if (contractorResult.error) throw new Error(contractorResult.error.message);
  if (clientId && !clientResult.data) {
    throw new Error("العميل غير تابع لهذه الشركة");
  }

  if (contractorCompanyId && (!contractorResult.data ||
      !["owner", "admin", "manager", "contractor"].includes(contractorResult.data.role))) {
    throw new Error("الشركة المنفذة غير متاحة لحسابك أو أن دورك فيها لا يسمح بإسناد الأعمال.");
  }

  const { error } = await supabase.rpc("create_project_with_private_details", {
    p_company_id: companyId,
    p_name: name,
    p_client_id: clientId,
    p_contractor_company_id: contractorCompanyId,
    p_budget: budget,
    p_currency: currency,
    p_land_area: landArea || null,
    p_built_area: builtArea || null,
    p_floors: floors || null,
    p_building_type: buildingType || null,
    p_location: location || null,
    p_notes: notes || null,
  });

  if (error) throw new Error(error.message);

  revalidatePath("/projects");
  redirect(`/projects?company=${companyId}&saved=1`);
}


export async function updateProject(formData: FormData) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) redirect("/login");

  const projectId = String(formData.get("project_id") || "");
  const name = String(formData.get("name") || "").trim();
  const clientId = String(formData.get("client_id") || "") || null;
  const location = String(formData.get("location") || "").trim();
  const landAreaRaw = String(formData.get("land_area") || "").trim();
  const builtAreaRaw = String(formData.get("built_area") || "").trim();
  const floorsRaw = String(formData.get("floors") || "").trim();
  const landArea = landAreaRaw ? Number(landAreaRaw) : null;
  const builtArea = builtAreaRaw ? Number(builtAreaRaw) : null;
  const floors = floorsRaw ? Number(floorsRaw) : null;
  const buildingType = String(formData.get("building_type") || "").trim();
  const status = String(formData.get("status") || "draft");
  const currency = String(formData.get("currency") || "SDG");
  const budget = Number(formData.get("budget") || 0);
  const notes = String(formData.get("notes") || "").trim();

  if (!projectId || name.length < 2 || name.length > 160 ||
      (location && location.length > 500) ||
      (landArea !== null && (!Number.isFinite(landArea) || landArea < 0 || landArea > Number.MAX_SAFE_INTEGER)) ||
      (builtArea !== null && (!Number.isFinite(builtArea) || builtArea < 0 || builtArea > Number.MAX_SAFE_INTEGER)) ||
      (floors !== null && (!Number.isSafeInteger(floors) || floors < 0)) ||
      buildingType.length > 120 ||
      !["draft", "active", "paused", "completed", "archived"].includes(status) ||
      !["SDG", "USD", "SAR"].includes(currency) ||
      !Number.isSafeInteger(budget) || budget < 0 || notes.length > 5000) {
    throw new Error("راجع بيانات المشروع؛ توجد قيمة غير صحيحة.");
  }

  const { data: project, error: projectError } = await supabase
    .from("projects").select("id,company_id")
    .eq("id", projectId).maybeSingle();
  if (projectError) throw new Error(projectError.message);
  if (!project) throw new Error("المشروع غير موجود أو لا تملك صلاحية الوصول إليه.");

  const { data: membership, error: memberError } = await supabase
    .from("company_members").select("role")
    .eq("company_id", project.company_id).eq("user_id", user.id).maybeSingle();
  if (memberError) throw new Error(memberError.message);
  if (!membership || !["owner", "admin", "manager"].includes(membership.role)) {
    throw new Error("تعديل بيانات المشروع متاح لمالك الشركة والمديرين المخوّلين فقط.");
  }

  if (clientId) {
    const { data: client, error } = await supabase.from("clients").select("id")
      .eq("id", clientId).eq("company_id", project.company_id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!client) throw new Error("العميل المحدد لا يتبع هذه الشركة.");
  }

  const { error: updateError } = await supabase.from("projects").update({
    name, client_id: clientId, location: location || null,
    land_area: landArea, built_area: builtArea, floors,
    building_type: buildingType || null, status, currency,
  }).eq("id", projectId).eq("company_id", project.company_id);
  if (updateError) throw new Error(updateError.message);

  const { error: privateError } = await supabase.from("project_private_details").upsert({
    project_id: projectId, company_id: project.company_id, budget, notes: notes || null,
    updated_at: new Date().toISOString(),
  }, { onConflict: "project_id" });
  if (privateError) throw new Error(privateError.message);

  revalidatePath("/projects");
  revalidatePath(`/projects/${projectId}`);
  redirect(`/projects/${projectId}?updated=1#project-details`);
}
