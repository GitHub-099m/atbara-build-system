"use server";
import { createClient } from "@/lib/supabase/server";
import { calculateStructuralTakeoff } from "@atbara/engineering";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const numberField = (fd: FormData, name: string, fallback = 0) => {
  const value = Number(fd.get(name) ?? fallback);
  if (!Number.isFinite(value)) throw new Error("قيمة رقمية غير صحيحة: " + name);
  return value;
};

export async function createStructuralTakeoffEstimate(fd: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const companyId = String(fd.get("company_id") || "");
  const projectId = String(fd.get("project_id") || "") || null;
  const title = String(fd.get("title") || "").trim();
  const currency = String(fd.get("currency") || "SDG");
  if (!companyId || title.length < 2 || !["SDG", "USD", "SAR"].includes(currency)) {
    throw new Error("أكمل الشركة والعنوان والعملة بصورة صحيحة.");
  }

  const { data: member, error: memberError } = await supabase.from("company_members")
    .select("company_id,role").eq("company_id", companyId).eq("user_id", user.id).maybeSingle();
  if (memberError) throw new Error(memberError.message);
  if (!member) throw new Error("لا تملك عضوية في الشركة المحددة.");
  if (!["owner", "admin", "manager", "engineer"].includes(member.role)) {
    throw new Error("إنشاء الحصر متاح للمهندس أو إدارة الشركة.");
  }
  if (member.role === "engineer" && !projectId) {
    throw new Error("المهندس يستطيع إنشاء الحصر داخل مشروع مسند إليه فقط.");
  }

  if (projectId) {
    const { data: project, error } = await supabase.from("projects").select("id,company_id,currency")
      .eq("id", projectId).eq("company_id", companyId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!project) throw new Error("المشروع المحدد لا يتبع الشركة أو غير مسند إليك.");
    if (project.currency && project.currency !== currency) throw new Error("عملة الحصر يجب أن تطابق عملة المشروع.");
  }

  const input = {
    wastePercent: numberField(fd, "waste_percent", 5),
    foundations: [{ count: numberField(fd, "foundation_count"), lengthM: numberField(fd, "foundation_length"), widthM: numberField(fd, "foundation_width"), thicknessM: numberField(fd, "foundation_thickness") }],
    columns: [{ count: numberField(fd, "column_count"), widthM: numberField(fd, "column_width"), depthM: numberField(fd, "column_depth"), heightM: numberField(fd, "column_height") }],
    beams: [{ count: numberField(fd, "beam_count"), widthM: numberField(fd, "beam_width"), depthM: numberField(fd, "beam_depth"), lengthM: numberField(fd, "beam_length") }],
    slabs: [{ count: numberField(fd, "slab_count"), areaM2: numberField(fd, "slab_area"), thicknessM: numberField(fd, "slab_thickness") }],
    reinforcement: [{ diameterMm: numberField(fd, "bar_diameter"), totalLengthM: numberField(fd, "bar_total_length") }],
  };
  const hasGeometry = input.foundations[0].count + input.columns[0].count + input.beams[0].count + input.slabs[0].count > 0;
  const hasSteel = input.reinforcement[0].totalLengthM > 0;
  if (!hasGeometry && !hasSteel) throw new Error("أدخل بيانات عنصر إنشائي واحد على الأقل.");
  const normalized = {
    ...input,
    foundations: input.foundations.filter(x => x.count > 0),
    columns: input.columns.filter(x => x.count > 0),
    beams: input.beams.filter(x => x.count > 0),
    slabs: input.slabs.filter(x => x.count > 0),
    reinforcement: input.reinforcement.filter(x => x.totalLengthM > 0),
  };
  const result = calculateStructuralTakeoff(normalized);
  const items = result.lines.map(line => ({
    code: line.code, description: line.description, unit: line.unit,
    quantity: line.quantity, unit_price: 0, total: 0,
    formula: line.formula, basis: line.basis,
  }));
  const payload = {
    calculation_type: "structural_geometry_takeoff",
    inputs: normalized,
    totals: result.totals,
    items,
    references: result.references,
    disclaimer: result.disclaimer,
  };
  const { error } = await supabase.from("estimates").insert({
    company_id: companyId, project_id: projectId, title,
    description: "حصر هندسي تفصيلي للأبعاد المدخلة للعناصر الإنشائية",
    items: payload, subtotal: 0, tax: 0, total: 0,
    currency, status: "draft", created_by: user.id,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/engineering");
  redirect("/engineering?saved=structural");
}
