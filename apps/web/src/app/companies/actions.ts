"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sendCompanyInvitationEmail } from "@/lib/email/company-invitation";

export async function createCompany(formData: FormData) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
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
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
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

  const companyId = String(formData.get("company_id") || "");
  const email = String(formData.get("email") || "").trim();
  const role = String(formData.get("role") || "engineer");
  const { data: company, error: companyError } = await supabase.from("companies").select("name").eq("id", companyId).single();
  if (companyError || !company) throw new Error("تعذر التحقق من اسم الشركة لإرسال الدعوة.");
  const configuredBaseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://atbara-build-system.mohanadmanga0905.workers.dev";
  const baseUrl = configuredBaseUrl.endsWith("/") ? configuredBaseUrl.slice(0, -1) : configuredBaseUrl;
  const inviteUrl = baseUrl + "/invitations/accept?token=" + encodeURIComponent(invite.invitation_token);
  const roleNames: Record<string, string> = {
    admin: "مدير النظام", manager: "مدير", engineer: "مهندس",
    supervisor: "مهندس مشرف", client: "عميل", contractor: "مقاول",
  };
  const emailStatus = await sendCompanyInvitationEmail({
    to: email,
    companyName: company?.name || "شركة عطبرة",
    roleName: roleNames[role] || role,
    inviteUrl,
  });
  revalidatePath("/companies");
  redirect("/companies?invite=" + invite.invitation_token + "&mail=" + emailStatus);
}

export async function acceptInvitation(formData: FormData) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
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
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) redirect("/login");
  const projectId = String(formData.get("project_id") || "").trim();
  const memberId = String(formData.get("user_id") || "").trim();
  if (!projectId || !memberId) throw new Error("حدد المشروع والعضو المطلوب إسناده.");
  const { data: project, error: projectError } = await supabase
    .from("projects").select("id,company_id").eq("id", projectId).maybeSingle();
  if (projectError) throw new Error(projectError.message);
  if (!project) throw new Error("المشروع غير موجود أو لا تملك صلاحية الوصول إليه");
  const { data: actor, error: actorError } = await supabase
    .from("company_members").select("role").eq("company_id", project.company_id)
    .eq("user_id", user.id).maybeSingle();
  if (actorError) throw new Error(actorError.message);
  if (!actor || !["owner", "admin", "manager"].includes(actor.role)) {
    throw new Error("إسناد أعضاء المشروع متاح لمالك الشركة والمديرين المخوّلين فقط.");
  }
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
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) redirect("/login");
  const projectId = String(formData.get("project_id") || "").trim();
  const memberId = String(formData.get("user_id") || "").trim();
  if (!projectId || !memberId) throw new Error("حدد المشروع والعضو المطلوب إلغاء إسناده.");
  const { data: project, error: projectError } = await supabase
    .from("projects").select("id,company_id").eq("id", projectId).maybeSingle();
  if (projectError) throw new Error(projectError.message);
  if (!project) throw new Error("المشروع غير موجود أو لا تملك صلاحية الوصول إليه.");
  const { data: actor, error: actorError } = await supabase
    .from("company_members").select("role").eq("company_id", project.company_id)
    .eq("user_id", user.id).maybeSingle();
  if (actorError) throw new Error(actorError.message);
  if (!actor || !["owner", "admin", "manager"].includes(actor.role)) {
    throw new Error("إلغاء إسناد أعضاء المشروع متاح لمالك الشركة والمديرين المخوّلين فقط.");
  }
  const { error } = await supabase.from("project_members")
    .delete().eq("project_id", projectId).eq("user_id", memberId);
  if (error) throw new Error(error.message);
  revalidatePath("/companies"); revalidatePath("/projects");
}
