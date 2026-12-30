"use server";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

type TakeoffItem = {
  code: string;
  description: string;
  category: string;
  unit: string;
  quantity: number;
  unit_price: number;
  total: number;
  formula: string;
  basis: string;
  layer?: string;
  entity_type?: string;
};

const ESTIMATE_CREATE_ROLES = ["owner", "admin", "manager", "engineer"] as const;

export async function createCadTakeoffEstimate(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const companyId = String(formData.get("company_id") || "");
  const projectId = String(formData.get("project_id") || "") || null;
  const title = String(formData.get("title") || "").trim();
  const currency = String(formData.get("currency") || "SDG");
  const raw = String(formData.get("boq_json") || "");

  if (
    !/^[0-9a-f-]{36}$/i.test(companyId) ||
    title.length < 2 ||
    title.length > 160 ||
    !["SDG", "USD", "SAR"].includes(currency) ||
    !raw ||
    raw.length > 1_500_000
  ) {
    throw new Error("بيانات الحصر غير مكتملة أو غير صالحة.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("تعذر قراءة بنود الحصر.");
  }
  if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 5000) {
    throw new Error("عدد بنود الحصر غير صالح.");
  }

  const items: TakeoffItem[] = parsed.map((value, index) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("يوجد بند غير صالح.");
    }
    const item = value as Record<string, unknown>;
    const quantity = item.quantity;
    const description = String(item.description || "").trim();
    const category = String(item.category || "غير مصنف").trim();
    const unit = String(item.unit || "");

    if (
      !description ||
      description.length > 180 ||
      !category ||
      category.length > 80 ||
      !["م", "م²", "عدد"].includes(unit) ||
      typeof quantity !== "number" ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > 1e12
    ) {
      throw new Error("راجع وصف وتصنيف ووحدة وكمية البند رقم " + (index + 1) + ".");
    }

    return {
      code: "CAD-" + String(index + 1).padStart(4, "0"),
      description,
      category,
      unit,
      quantity,
      unit_price: 0,
      total: 0,
      formula: "كمية مستخرجة من عناصر مخطط DXF بعد مراجعة المهندس",
      basis: "حصر هندسي أولي؛ يجب اعتماد القياسات والمواصفات قبل التسعير والتنفيذ.",
      layer: String(item.layer || "0").slice(0, 80),
      entity_type: String(item.entity_type || "").slice(0, 40),
    };
  });

  const { data: membership, error: membershipError } = await supabase
    .from("company_members")
    .select("role")
    .eq("company_id", companyId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    membershipError ||
    !membership ||
    !ESTIMATE_CREATE_ROLES.includes(membership.role as typeof ESTIMATE_CREATE_ROLES[number])
  ) {
    throw new Error("صلاحيتك الحالية لا تسمح بإنشاء تقدير في هذه الشركة. يلزم دور مالك أو مدير أو مهندس.");
  }

  if (projectId) {
    if (!/^[0-9a-f-]{36}$/i.test(projectId)) {
      throw new Error("معرّف المشروع غير صالح.");
    }
    const { data: project, error: projectError } = await supabase
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .eq("company_id", companyId)
      .maybeSingle();

    if (projectError || !project) {
      throw new Error("المشروع المحدد لا يتبع الشركة المختارة.");
    }
  }

  const itemsPayload = {
    source: "DXF_CAD",
    version: 1,
    items,
    review_required: true,
  };

  const { error } = await supabase.from("estimates").insert({
    company_id: companyId,
    project_id: projectId,
    title,
    description: "حصر كميات أولي مستخرج من مخطط DXF ومُعد للمراجعة والتسعير.",
    items: itemsPayload,
    subtotal: 0,
    tax: 0,
    total: 0,
    currency,
    status: "draft",
    created_by: user.id,
  });

  if (error) throw new Error(error.message);

  revalidatePath("/engineering");
  redirect("/engineering?saved=1");
}
