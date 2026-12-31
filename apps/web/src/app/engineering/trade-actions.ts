"use server";

import { createClient } from "@/lib/supabase/server";
import { calculateTradeTakeoff, type TradeTakeoffInput } from "@atbara/engineering";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const n = (fd: FormData, key: string) => {
  const raw = fd.get(key);
  const value = Number(raw ?? 0);
  if (!Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) {
    throw new Error("قيمة غير صالحة أو خارج النطاق الآمن: " + key);
  }
  return value;
};

export async function createTradeTakeoffEstimate(fd: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const companyId = String(fd.get("company_id") || "");
  const projectId = String(fd.get("project_id") || "") || null;
  const title = String(fd.get("title") || "حصر الأعمال المعمارية والخدمات").trim();
  const currency = String(fd.get("currency") || "SDG");

  if (!companyId || title.length < 2 || title.length > 160 || !["SDG", "USD", "SAR"].includes(currency)) {
    throw new Error("تحقق من الشركة والعنوان والعملة.");
  }

  const { data: member, error: memberError } = await supabase
    .from("company_members")
    .select("company_id,role")
    .eq("company_id", companyId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (memberError) throw new Error(memberError.message);
  if (!member || !["owner", "admin", "manager", "engineer"].includes(member.role)) {
    throw new Error("لا تملك صلاحية إنشاء الحصر لهذه الشركة.");
  }
  if (member.role === "engineer" && !projectId) {
    throw new Error("المهندس يستطيع إنشاء حصر التخصصات داخل مشروع مسند إليه فقط.");
  }

  if (projectId) {
    const { data: project, error } = await supabase
      .from("projects")
      .select("id,company_id,currency")
      .eq("id", projectId)
      .eq("company_id", companyId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!project) throw new Error("المشروع لا يتبع الشركة المحددة أو غير مسند إليك.");
    if (project.currency && project.currency !== currency) {
      throw new Error("عملة الحصر يجب أن تطابق عملة المشروع.");
    }
  }

  const input: TradeTakeoffInput = {
    wastePercent: n(fd, "trade_waste"),
    masonry: {
      wallLengthM: n(fd, "masonry_length"),
      wallHeightM: n(fd, "masonry_height"),
      openingsM2: n(fd, "masonry_openings"),
      unitsPerM2: n(fd, "masonry_units_rate"),
    },
    plaster: {
      wallAreaM2: n(fd, "plaster_area"),
      openingsM2: n(fd, "plaster_openings"),
    },
    tiles: { floorAreaM2: n(fd, "tile_area") },
    paint: { surfaceAreaM2: n(fd, "paint_area") },
    waterproofing: { areaM2: n(fd, "waterproof_area") },
    plumbing: {
      coldPipeM: n(fd, "cold_pipe"),
      hotPipeM: n(fd, "hot_pipe"),
      drainagePipeM: n(fd, "drain_pipe"),
      fixtures: n(fd, "plumbing_fixtures"),
    },
    electrical: {
      lightingPoints: n(fd, "lighting_points"),
      socketPoints: n(fd, "socket_points"),
      boards: n(fd, "distribution_boards"),
    },
    openings: {
      doors: n(fd, "doors_count"),
      windows: n(fd, "windows_count"),
      glazingM2: n(fd, "glazing_area"),
    },
    hvac: {
      acUnits: n(fd, "ac_units"),
      ductAreaM2: n(fd, "duct_area"),
    },
    external: {
      pavingM2: n(fd, "paving_area"),
      fenceLengthM: n(fd, "fence_length"),
    },
  };

  const result = calculateTradeTakeoff(input);
  if (!result.lines.length) {
    throw new Error("أدخل قياساً واحداً على الأقل قبل حفظ الحصر.");
  }

  const items = result.lines.map(line => ({
    ...line,
    unit_price: 0,
    total: 0,
    basis: line.basis + " | الهالك " + (line.wasteApplied ? input.wastePercent : 0) + "%",
  }));

  const payload = {
    calculation_type: "multi_discipline_takeoff",
    inputs: input,
    totals: result.totals,
    items,
    references: result.references,
    disclaimer: result.disclaimer,
  };

  const { error } = await supabase.from("estimates").insert({
    company_id: companyId,
    project_id: projectId,
    title,
    description: "حصر أولي لبنود المباني والتشطيبات والخدمات والأعمال الخارجية",
    items: payload,
    subtotal: 0,
    tax: 0,
    total: 0,
    currency,
    status: "draft",
    created_by: user.id,
  });

  if (error) throw new Error(error.message);
  revalidatePath("/engineering");
  redirect("/engineering?saved=trades");
}
