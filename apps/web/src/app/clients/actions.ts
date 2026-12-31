"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function createClientRecord(formData: FormData) {
  const supabase = await createClient();

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) redirect("/login");

  const companyId = String(formData.get("company_id") || "");
  const name = String(formData.get("name") || "").trim();
  const phone = String(formData.get("phone") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const address = String(formData.get("address") || "").trim();
  const notes = String(formData.get("notes") || "").trim();

  if (!companyId || name.length < 2 || name.length > 160 ||
      phone.length > 40 || email.length > 254 || address.length > 500 || notes.length > 5000 ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new Error("راجع بيانات العميل؛ الاسم والبريد والهاتف وبقية الحقول يجب أن تكون صحيحة.");
  }

  const { data: membership, error: membershipError } = await supabase
    .from("company_members")
    .select("company_id,role")
    .eq("company_id", companyId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError) throw new Error(membershipError.message);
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


export async function updateClientRecord(formData: FormData) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw new Error(authError.message);
  if (!user) redirect("/login");

  const clientId = String(formData.get("client_id") || "");
  const name = String(formData.get("name") || "").trim();
  const phone = String(formData.get("phone") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const address = String(formData.get("address") || "").trim();
  const notes = String(formData.get("notes") || "").trim();

  if (!clientId || name.length < 2 || name.length > 160 ||
      phone.length > 40 || email.length > 254 || address.length > 500 || notes.length > 5000 ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new Error("راجع بيانات العميل؛ توجد قيمة غير صحيحة.");
  }

  const { data: client, error: clientError } = await supabase
    .from("clients").select("id,company_id,user_id,email")
    .eq("id", clientId).maybeSingle();
  if (clientError) throw new Error(clientError.message);
  if (!client) throw new Error("سجل العميل غير موجود أو لا تملك صلاحية الوصول إليه.");

  const { data: membership, error: memberError } = await supabase
    .from("company_members").select("role")
    .eq("company_id", client.company_id).eq("user_id", user.id).maybeSingle();
  if (memberError) throw new Error(memberError.message);
  if (!membership || !["owner", "admin", "manager"].includes(membership.role)) {
    throw new Error("تعديل بيانات العملاء متاح لمالك الشركة والمديرين المخوّلين فقط.");
  }

  if (client.user_id && email !== String(client.email || "").toLowerCase()) {
    throw new Error("لا يمكن تغيير بريد عميل مرتبط بحساب مستخدم؛ حفاظاً على ربط الدعوة والحساب.");
  }

  const { error } = await supabase.from("clients").update({
    name, phone: phone || null, email: client.user_id ? client.email : (email || null),
    address: address || null, notes: notes || null,
  }).eq("id", clientId).eq("company_id", client.company_id);
  if (error) throw new Error(error.message);

  revalidatePath("/clients");
  revalidatePath("/projects");
  revalidatePath("/companies");
  redirect("/clients?updated=1");
}
