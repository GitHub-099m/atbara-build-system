"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function createProject(formData: FormData) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("يجب تسجيل الدخول أولاً");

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

  if (!companyId || !name || !Number.isFinite(budget) || budget < 0) {
    throw new Error("بيانات المشروع غير صحيحة");
  }

  if (!["SDG", "USD", "SAR"].includes(currency)) {
    throw new Error("عملة المشروع غير مدعومة");
  }

  if (
    !Number.isFinite(landArea) || landArea < 0 ||
    !Number.isFinite(builtArea) || builtArea < 0 ||
    !Number.isInteger(floors) || floors < 0
  ) {
    throw new Error("المساحات أو عدد الطوابق غير صحيحة");
  }

  const { data: membership } = await supabase
    .from("company_members")
    .select("company_id, role")
    .eq("company_id", companyId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership || !["owner", "admin", "manager"].includes(membership.role)) {
    throw new Error("إنشاء المشاريع متاح لمالك الشركة والمديرين المخوّلين فقط");
  }

  const [clientResult, contractorResult] = await Promise.all([
    clientId
      ? supabase.from("clients").select("id").eq("id", clientId).eq("company_id", companyId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    contractorCompanyId
      ? supabase.from("company_members").select("company_id").eq("company_id", contractorCompanyId).eq("user_id", user.id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (clientId && !clientResult.data) {
    throw new Error("العميل غير تابع لهذه الشركة");
  }

  if (contractorCompanyId && !contractorResult.data) {
    throw new Error("الشركة المنفذة غير متاحة لحسابك");
  }

  const { error } = await supabase
    .from("projects")
    .insert({
      company_id: companyId,
      name,
      client_id: clientId,
      contractor_company_id: contractorCompanyId,
      budget,
      currency,
      land_area: landArea || null,
      built_area: builtArea || null,
      floors: floors || null,
      building_type: buildingType || null,
      location: location || null,
      notes: notes || null,
      status: "draft",
      created_by: user.id,
    });

  if (error) throw new Error(error.message);

  revalidatePath("/projects");
  redirect(`/projects?company=${companyId}&saved=1`);
}
