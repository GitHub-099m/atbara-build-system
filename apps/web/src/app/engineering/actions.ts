"use server";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const MAX = Number.MAX_SAFE_INTEGER;
const num = (value: FormDataEntryValue | null, fallback = 0) => {
  const parsed = value === null || value === "" ? fallback : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX) {
    throw new Error("توجد قيمة رقمية غير صالحة أو خارج النطاق المسموح.");
  }
  return parsed;
};
const safeProduct = (a: number, b: number, label: string) => {
  const result = a * b;
  if (!Number.isFinite(result) || result > MAX) {
    throw new Error(`قيمة ${label} تتجاوز النطاق الحسابي الآمن؛ راجع المدخلات.`);
  }
  return result;
};

export async function createEngineeringEstimate(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const companyId = String(formData.get("company_id") || "");
  const projectId = String(formData.get("project_id") || "") || null;
  const title = String(formData.get("title") || "").trim();
  const area = num(formData.get("built_area"));
  const floors = num(formData.get("floors"), 1);
  const waste = num(formData.get("waste"), 5);
  const currency = String(formData.get("currency") || "SDG");

  if (!companyId || title.length < 2 || area <= 0 || floors < 1 ||
      !Number.isInteger(floors) || waste > 100) {
    throw new Error("راجع اسم التقدير والمساحة والطوابق ونسبة الهالك.");
  }
  if (!["SDG", "USD", "SAR"].includes(currency)) {
    throw new Error("العملة المحددة غير مدعومة.");
  }

  const rates = {
    concreteM3PerM2: num(formData.get("concrete_rate"), 0.18),
    cementTonPerM2: num(formData.get("cement_rate"), 0.12),
    blockUnitsPerM2: num(formData.get("block_rate"), 12.5),
  };
  const prices = {
    concreteM3: num(formData.get("concrete_price")),
    cementTon: num(formData.get("cement_price")),
    blockUnit: num(formData.get("block_price")),
  };
  if (Object.values(rates).some(value => value <= 0)) {
    throw new Error("معدلات الكميات يجب أن تكون أكبر من صفر.");
  }

  const factor = 1 + waste / 100;
  const quantities = {
    concreteM3: safeProduct(safeProduct(area, rates.concreteM3PerM2, "كمية الخرسانة"), factor, "كمية الخرسانة بعد الهالك"),
    cementTons: safeProduct(safeProduct(area, rates.cementTonPerM2, "كمية الأسمنت"), factor, "كمية الأسمنت بعد الهالك"),
    blockUnits: Math.ceil(safeProduct(safeProduct(area, rates.blockUnitsPerM2, "كمية البلوك"), factor, "كمية البلوك بعد الهالك")),
  };
  const items = [
    {
      code: "CONCRETE", description: "الخرسانة", unit: "م³",
      quantity: quantities.concreteM3, unit_price: prices.concreteM3,
      total: safeProduct(quantities.concreteM3, prices.concreteM3, "إجمالي الخرسانة"),
      formula: "المساحة المبنية × معدل الخرسانة × معامل الهالك",
      basis: "معدل إدخال تقديري لكل متر مربع؛ يلزم ضبطه وفق العناصر والمخططات",
    },
    {
      code: "CEMENT", description: "الأسمنت", unit: "طن",
      quantity: quantities.cementTons, unit_price: prices.cementTon,
      total: safeProduct(quantities.cementTons, prices.cementTon, "إجمالي الأسمنت"),
      formula: "المساحة المبنية × معدل الأسمنت × معامل الهالك",
      basis: "معدل استهلاك تقديري؛ يتغير حسب الخلطات والمواصفات",
    },
    {
      code: "BLOCK", description: "البلوك", unit: "حبة",
      quantity: quantities.blockUnits, unit_price: prices.blockUnit,
      total: safeProduct(quantities.blockUnits, prices.blockUnit, "إجمالي البلوك"),
      formula: "المساحة المبنية × معدل البلوك × معامل الهالك ثم التقريب لأعلى",
      basis: "معدل وحدات تقديري؛ يعتمد الحصر الدقيق على أطوال وارتفاعات الحوائط والفتحات",
    },
  ];

  const subtotal = items.reduce((sum, item) => {
    const next = sum + item.total;
    if (!Number.isFinite(next) || next > MAX) {
      throw new Error("إجمالي التقدير يتجاوز النطاق الحسابي الآمن.");
    }
    return next;
  }, 0);

  const { data: membership } = await supabase
    .from("company_members")
    .select("company_id,role")
    .eq("company_id", companyId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership) throw new Error("لا تملك عضوية في الشركة المحددة.");
  if (!["owner", "admin", "manager", "engineer"].includes(membership.role)) {
    throw new Error("إنشاء التقدير متاح للمهندس وإدارة الشركة فقط.");
  }
  if (membership.role === "engineer" && !projectId) {
    throw new Error("المهندس يستطيع إنشاء تقدير داخل مشروع مسند إليه فقط.");
  }
  if (!["owner", "admin", "manager", "engineer"].includes(membership.role)) {
    throw new Error("إنشاء التقدير متاح للمهندس وإدارة الشركة فقط.");
  }
  if (membership.role === "engineer" && !projectId) {
    throw new Error("المهندس يستطيع إنشاء تقدير داخل مشروع مسند إليه فقط.");
  }

  if (projectId) {
    const { data: project } = await supabase
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .eq("company_id", companyId)
      .maybeSingle();
    if (!project) throw new Error("المشروع المحدد لا يتبع الشركة أو غير مسند إليك.");
  }

  const payload = {
    built_area_m2: area, floors, rates, prices, waste_percent: waste, quantities, items,
    disclaimer: "تقدير أولي توضيحي وليس حصرًا إنشائيًا معتمدًا أو مستند شراء أو تنفيذ. يجب مراجعة المخططات والمواصفات بواسطة مهندس مختص.",
  };
  const { error } = await supabase.from("estimates").insert({
    company_id: companyId, project_id: projectId, title,
    description: "تقدير كميات أولي حسب المساحة ومعدلات الإدخال",
    items: payload, subtotal, tax: 0, total: subtotal, currency,
    status: "draft", created_by: user.id,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/engineering");
  redirect("/engineering?saved=1");
}
