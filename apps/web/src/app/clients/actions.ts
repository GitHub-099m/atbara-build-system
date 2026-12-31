"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function createClientRecord(formData: FormData) {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();

  if (!user) throw new Error("يجب تسجيل الدخول أولاً");

  const companyId = String(formData.get("company_id") || "");
  const name = String(formData.get("name") || "").trim();
  const phone = String(formData.get("phone") || "").trim();
  const email = String(formData.get("email") || "").trim();
  const address = String(formData.get("address") || "").trim();
  const notes = String(formData.get("notes") || "").trim();

  if (!companyId || !name) {
    throw new Error("اسم العميل والشركة مطلوبان");
  }

  const { data: membership } = await supabase
    .from("company_members")
    .select("company_id,role")
    .eq("company_id", companyId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership || !["owner", "admin", "manager"].includes(membership.role)) throw new Error("إضافة العملاء متاحة لمالك الشركة والمديرين فقط.");

  const { error } = await supabase.from("clients").insert({
    company_id: companyId,
    name,
    phone: phone || null,
    email: email || null,
    address: address || null,
    notes: notes || null,
  });

  if (error) throw new Error(error.message);

  revalidatePath("/clients");
  revalidatePath("/projects");
  redirect(`/clients?company=${companyId}&saved=1`);
}
