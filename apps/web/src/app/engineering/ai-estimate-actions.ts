"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const MAX_TOTAL = Number.MAX_SAFE_INTEGER;
const ALLOWED_ROLES = ["owner", "admin", "manager", "engineer"];
const ALLOWED_UNITS = new Set(["م3", "م²", "م2", "م", "عدد", "كجم", "طن", "لتر", "م³"]);

export async function saveAiEngineeringEstimate(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const companyId = String(formData.get("company_id") || "");
  const projectId = String(formData.get("project_id") || "") || null;
  const title = String(formData.get("title") || "").trim();
  const currency = String(formData.get("currency") || "SDG");
  const rawItems = String(formData.get("items") || "");

  if (!/^[0-9a-f-]{36}$/i.test(companyId) || title.length < 2 || title.length > 160 ||
      !["SDG", "USD", "SAR"].includes(currency) || !rawItems || rawItems.length > 100000) {
    throw new Error("بيانات التقدير غير صالحة؛ راجع العنوان والعملة والبنود.");
  }

  const { data: membership, error: memberError } = await supabase
    .from("company_members").select("role")
    .eq("company_id", companyId).eq("user_id", user.id).maybeSingle();
  if (memberError || !membership || !ALLOWED_ROLES.includes(membership.role)) {
    throw new Error("لا تملك صلاحية حفظ تقدير لهذه الشركة.");
  }

  if (projectId) {
    if (!/^[0-9a-f-]{36}$/i.test(projectId)) throw new Error("معرّف المشروع غير صالح.");
    const { data: project, error: projectError } = await supabase.from("projects")
      .select("id").eq("id", projectId).eq("company_id", companyId).maybeSingle();
    if (projectError || !project) throw new Error("المشروع المحدد لا يتبع الشركة أو تعذرت مراجعته.");
  }

  let parsed: unknown;
  try { parsed = JSON.parse(rawItems); }
  catch { throw new Error("تعذر قراءة بنود جدول الكميات."); }
  if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 100) {
    throw new Error("يجب أن يحتوي التقدير على بند واحد إلى 100 بند.");
  }

  let subtotal = 0;
  const items = parsed.map((entry: unknown, index: number) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`بيانات البند رقم ${index + 1} غير صالحة.`);
    }
    const item = entry as Record<string, unknown>;
    const item_name = typeof item.item_name === "string" ? item.item_name.trim() : "";
    const unit = typeof item.unit === "string" ? item.unit.trim() : "";
    const formula = typeof item.formula === "string" ? item.formula.trim().slice(0, 500) : "";
    const inputs = typeof item.inputs === "string" ? item.inputs.trim().slice(0, 1000) : "";
    const assumptions = typeof item.assumptions === "string" ? item.assumptions.trim().slice(0, 1000) : "";
    const quantity = item.quantity;
    const unit_price = item.unit_price;

    if (!item_name || item_name.length > 180 || !ALLOWED_UNITS.has(unit)) {
      throw new Error(`اسم أو وحدة البند رقم ${index + 1} غير صالحة.`);
    }
    if (typeof quantity !== "number" || !Number.isFinite(quantity) || quantity <= 0 || quantity > 1e12) {
      throw new Error(`كمية البند رقم ${index + 1} يجب أن تكون أكبر من صفر ومحددة بوحدة صحيحة.`);
    }
    if (typeof unit_price !== "number" || !Number.isFinite(unit_price) || unit_price < 0 || unit_price > 1e12) {
      throw new Error(`سعر الوحدة للبند رقم ${index + 1} غير صالح. استخدم صفراً إذا لم يتوفر سعر موثق.`);
    }

    const total = quantity * unit_price;
    if (!Number.isFinite(total) || total > MAX_TOTAL || subtotal + total > MAX_TOTAL) {
      throw new Error("إجمالي التقدير يتجاوز النطاق الحسابي الآمن.");
    }
    subtotal += total;

    return {
      code: `AI-${index + 1}`,
      description: item_name,
      item_name,
      formula,
      basis: [inputs, assumptions].filter(Boolean).join(" — "),
      inputs,
      assumptions,
      quantity,
      unit,
      unit_price,
      total,
    };
  });

  const { error } = await supabase.from("estimates").insert({
    company_id: companyId,
    project_id: projectId,
    title,
    description: "مسودة حصر كميات بمساعدة الذكاء الاصطناعي — تتطلب مراجعة مهندس",
    items: {
      source: "ai_assisted_review_required",
      items,
      disclaimer: "تقدير أولي غير معتمد هندسياً ولا يصلح للشراء أو التنفيذ قبل مراجعة مهندس مختص والمخططات والمواصفات.",
    },
    subtotal,
    tax: 0,
    total: subtotal,
    currency,
    status: "draft",
    created_by: user.id,
  });
  if (error) throw new Error("تعذر حفظ المسودة. راجع صلاحيات قاعدة البيانات ثم حاول مجدداً.");

  revalidatePath("/engineering");
  redirect("/engineering?saved=1");
}
