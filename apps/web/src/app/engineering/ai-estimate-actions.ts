"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const MAX = Number.MAX_SAFE_INTEGER;
const allowedRoles = ["owner", "admin", "manager", "engineer"];

export async function saveAiEngineeringEstimate(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const companyId = String(formData.get("company_id") || "");
  const projectId = String(formData.get("project_id") || "") || null;
  const title = String(formData.get("title") || "").trim().slice(0, 160);
  const currency = String(formData.get("currency") || "SDG");
  const rawItems = String(formData.get("items") || "");

  if (!/^[0-9a-f-]{36}$/i.test(companyId) || title.length < 2 ||
      !["SDG", "USD", "SAR"].includes(currency) || rawItems.length > 100000) {
    throw new Error("بيانات التقدير غير صالحة؛ راجع العنوان والعملة والبنود.");
  }

  const { data: membership, error: memberError } = await supabase
    .from("company_members").select("role")
    .eq("company_id", companyId).eq("user_id", user.id).maybeSingle();
  if (memberError || !membership || !allowedRoles.includes(membership.role)) {
    throw new Error("لا تملك صلاحية حفظ تقدير لهذه الشركة.");
  }

  if (projectId) {
    if (!/^[0-9a-f-]{36}$/i.test(projectId)) throw new Error("معرّف المشروع غير صالح.");
    const { data: project } = await supabase.from("projects")
      .select("id").eq("id", projectId).eq("company_id", companyId).maybeSingle();
    if (!project) throw new Error("المشروع المحدد لا يتبع الشركة.");
  }

  let parsed: unknown;
  try { parsed = JSON.parse(rawItems); } catch { throw new Error("تعذر قراءة بنود جدول الكميات."); }
  if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 100) {
    throw new Error("يجب أن يحتوي التقدير على بند واحد إلى 100 بند.");
  }

  let subtotal = 0;
  const items = parsed.map((entry: unknown, index: number) => {
    if (!entry || typeof entry !== "object") throw new Error("أحد البنود غير صالح.");
    const item = entry as Record<string, unknown>;
    const item_name = String(item.item_name || "").trim().slice(0, 180);
    const unit = String(item.unit || "").trim().slice(0, 32);
    const formula = String(item.formula || "").slice(0, 500);
    const inputs = String(item.inputs || "").slice(0, 1000);
    const assumptions = String(item.assumptions || "").slice(0, 1000);
    const quantity = Number(item.quantity);
    const unit_price = Number(item.unit_price);
    if (!item_name || !unit || !Number.isFinite(quantity) || quantity < 0 ||
        !Number.isFinite(unit_price) || unit_price < 0 ||
        quantity > MAX || unit_price > MAX) {
      throw new Error(`بيانات البند رقم ${index + 1} غير صالحة.`);
    }
    const total = quantity * unit_price;
    if (!Number.isFinite(total) || total > MAX || subtotal + total > MAX) {
      throw new Error("إجمالي التقدير يتجاوز النطاق الحسابي الآمن.");
    }
    subtotal += total;
    return { code: `AI-${index + 1}`, description: item_name, item_name,
      formula, basis: [inputs, assumptions].filter(Boolean).join(" — "),
      inputs, assumptions, quantity, unit, unit_price, total };
  });

  const { error } = await supabase.from("estimates").insert({
    company_id: companyId, project_id: projectId, title,
    description: "مسودة حصر كميات بمساعدة الذكاء الاصطناعي — تتطلب مراجعة مهندس",
    items: {
      source: "ai_assisted_review_required",
      items,
      disclaimer: "تقدير أولي غير معتمد هندسياً ولا يصلح للشراء أو التنفيذ قبل مراجعة مهندس مختص والمخططات والمواصفات.",
    },
    subtotal, tax: 0, total: subtotal, currency,
    status: "draft", created_by: user.id,
  });
  if (error) throw new Error("تعذر حفظ المسودة. راجع صلاحيات قاعدة البيانات ثم حاول مجدداً.");
  revalidatePath("/engineering");
  redirect("/engineering?saved=1");
}
