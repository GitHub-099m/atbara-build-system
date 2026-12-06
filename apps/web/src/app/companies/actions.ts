"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function createCompany(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const name = String(formData.get("name") || "").trim();
  const slug = String(formData.get("slug") || "").trim();
  if (name.length < 2) throw new Error("أدخل اسم الشركة بصورة صحيحة");
  const { error } = await supabase.rpc("create_company_with_owner", { p_name: name, p_slug: slug || null });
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
  });
  if (error) throw new Error(error.message);
  const invite = Array.isArray(data) ? data[0] : data;
  if (!invite?.invitation_token) throw new Error("تعذر إنشاء رابط الدعوة");
  revalidatePath("/companies");
  redirect("/companies?invite=" + invite.invitation_token);
}

export async function acceptInvitation(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await supabase.rpc("accept_company_invitation", { p_token: String(formData.get("token") || "") });
  if (error) throw new Error(error.message);
  revalidatePath("/companies");
  redirect("/companies?joined=1");
}
