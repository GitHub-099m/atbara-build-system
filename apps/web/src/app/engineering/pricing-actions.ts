"use server";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export async function updateEstimatePricing(fd: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const estimateId = String(fd.get("estimate_id") || "").trim();
  if (!estimateId) throw new Error("معرّف التقدير غير صالح.");

  const { data: estimate, error } = await supabase.from("estimates")
    .select("id,company_id,items,tax")
    .eq("id", estimateId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!estimate) throw new Error("التقدير غير موجود.");

  const { data: member, error: memberError } = await supabase.from("company_members")
    .select("role")
    .eq("company_id", estimate.company_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (memberError) throw new Error(memberError.message);
  if (!member || !["owner", "admin", "manager", "engineer"].includes(member.role)) {
    throw new Error("لا تملك صلاحية تسعير بنود هذا التقدير.");
  }

  const payload = estimate.items as Record<string, unknown> | null;
  if (!payload || !Array.isArray(payload.items) || payload.items.length === 0) {
    throw new Error("لا يحتوي التقدير على جدول بنود صالح.");
  }

  let subtotalRaw = 0;
  const items = payload.items.map((raw, index) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("يوجد بند غير صالح في جدول الكميات.");
    }
    const item = raw as Record<string, unknown>;
    const submittedPrice = fd.get("price_" + index);
    if (submittedPrice === null || String(submittedPrice).trim() === "") {
      throw new Error("أدخل سعر الوحدة لكل بند قبل الحفظ.");
    }

    const unitPrice = Number(submittedPrice);
    const quantity = Number(item.quantity);
    if (!Number.isFinite(unitPrice) || unitPrice < 0 ||
        !Number.isFinite(quantity) || quantity < 0 ||
        unitPrice > Number.MAX_SAFE_INTEGER || quantity > Number.MAX_SAFE_INTEGER) {
      throw new Error("تحقق من أسعار الوحدات والكميات ضمن النطاق المسموح.");
    }

    const rawTotal = quantity * unitPrice;
    if (!Number.isFinite(rawTotal) || rawTotal > Number.MAX_SAFE_INTEGER) {
      throw new Error("قيمة أحد البنود تتجاوز النطاق الحسابي المسموح.");
    }
    const total = money(rawTotal);
    subtotalRaw += total;
    if (!Number.isFinite(subtotalRaw) || subtotalRaw > Number.MAX_SAFE_INTEGER) {
      throw new Error("إجمالي التقدير يتجاوز النطاق الحسابي المسموح.");
    }
    return { ...item, unit_price: unitPrice, total };
  });

  const tax = Number(estimate.tax ?? 0);
  if (!Number.isFinite(tax) || tax < 0 || tax > Number.MAX_SAFE_INTEGER) {
    throw new Error("قيمة الضريبة المحفوظة غير صالحة؛ راجع بيانات التقدير.");
  }

  const subtotal = money(subtotalRaw);
  const grandTotalRaw = subtotal + tax;
  if (!Number.isFinite(grandTotalRaw) || grandTotalRaw > Number.MAX_SAFE_INTEGER) {
    throw new Error("الإجمالي بعد الضريبة يتجاوز النطاق الحسابي المسموح.");
  }
  const grandTotal = money(grandTotalRaw);
  const updatedPayload = {
    ...payload,
    items,
    pricing_updated_at: new Date().toISOString()
  };

  const { error: updateError } = await supabase.from("estimates")
    .update({ items: updatedPayload, subtotal, total: grandTotal })
    .eq("id", estimateId)
    .eq("company_id", estimate.company_id);
  if (updateError) throw new Error(updateError.message);

  revalidatePath("/engineering");
  redirect("/engineering?saved=pricing");
}
