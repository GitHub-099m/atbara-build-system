"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function createCompany(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const name = String(formData.get("name") || "").trim();
  const rawSlug = String(formData.get("slug") || "").trim();
  const slug = rawSlug ? rawSlug.toLowerCase() : null;
  if (name.length < 2 || name.length > 160) {
    throw new Error("اسم الشركة يجب أن يكون بين حرفين و160 حرفاً");
  }
  if (slug && (slug.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))) {
    throw new Error("معرّف الشركة يجب أن يحتوي على أحرف إنجليزية صغيرة وأرقام وشرطات بين الكلمات فقط");
  }
  const { error } = await supabase.rpc("create_company_with_owner", { p_name: name, p_slug: slug });
  if (error) throw new Error(error.message);
  revalidatePath("/companies"); revalidatePath("/");
  redirect("/companies?created=1");
}

export async function createInvitation(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data, error } = await supabase.rpc("create_company_invitation", {
    p_company_id: String(formData.get("company_id") || ""),
    p_email: String(formData.get("email") || "").trim(),
    p_role: String(formData.get("role") || "engineer"),
    p_client_id: String(formData.get("client_id") || "") || null,
  });
  if (error) {
    const message = error.message || "";
    const code = message.includes("هذا المستخدم عضو بالفعل") ? "already_member"
      : message.includes("توجد دعوة معلقة بالفعل") ? "pending_invitation"
      : message.includes("اختر سجل العميل") ? "client_record"
      : message.includes("البريد الإلكتروني غير صحيح") ? "invalid_email"
      : message.includes("لا تملك صلاحية") ? "no_permission"
      : "invite_failed";
    revalidatePath("/companies");
    redirect("/companies?error=" + code);
  }
  const invite = Array.isArray(data) ? data[0] : data;
  if (!invite?.invitation_token) redirect("/companies?error=invite_failed");
  revalidatePath("/companies");
  redirect("/companies?invite=" + invite.invitation_token);
}

export async function acceptInvitation(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await supabase.rpc("accept_company_invitation", { p_token: String(formData.get("token") || "") });
  if (error) {
    const code = (error.message || "").includes("أنت عضو بالفعل") ? "already_member"
      : (error.message || "").includes("البريد الإلكتروني") ? "wrong_invited_email"
      : "invite_invalid";
    redirect("/companies?error=" + code);
  }
  revalidatePath("/companies");
  redirect("/companies?joined=1");
}

export async function assignProjectMember(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const projectId = String(formData.get("project_id") || "");
  const memberId = String(formData.get("user_id") || "");
  const { data: project, error: projectError } = await supabase
    .from("projects").select("id,company_id").eq("id", projectId).single();
  if (projectError || !project) throw new Error("المشروع غير موجود أو لا تملك صلاحية الوصول إليه");
  const { data: member, error: memberError } = await supabase
    .from("company_members").select("role").eq("company_id", project.company_id)
    .eq("user_id", memberId).maybeSingle();
  if (memberError || !member || !["engineer", "supervisor"].includes(member.role)) {
    throw new Error("اختر مهندساً أو مشرفاً عضواً في الشركة");
  }
  const { error } = await supabase.from("project_members").insert({
    project_id: projectId, user_id: memberId, role: member.role, assigned_by: user.id,
  });
  if (error) {
    if (error.code === "23505") redirect("/companies?error=already_assigned");
    throw new Error(error.message);
  }
  revalidatePath("/companies"); revalidatePath("/projects");
}

export async function removeProjectMember(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await supabase.from("project_members")
    .delete().eq("project_id", String(formData.get("project_id") || ""))
    .eq("user_id", String(formData.get("user_id") || ""));
  if (error) throw new Error(error.message);
  revalidatePath("/companies"); revalidatePath("/projects");
}
