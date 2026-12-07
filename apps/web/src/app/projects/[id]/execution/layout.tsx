import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import { createTasksFromEstimate } from "./actions";

const panel: React.CSSProperties = {
  margin: "0 0 22px", padding: "22px", border: "1px solid #d8e5e8",
  borderRadius: "16px", background: "linear-gradient(135deg,#f5faf9 0%,#ffffff 72%)",
  boxShadow: "0 8px 24px rgba(20,65,78,.06)",
};
const field: React.CSSProperties = {
  width: "100%", minWidth: 0, padding: "11px 12px", border: "1px solid #cfdbdf",
  borderRadius: "9px", background: "#fff", font: "inherit", boxSizing: "border-box",
};
const button: React.CSSProperties = {
  padding: "11px 17px", border: 0, borderRadius: "9px", background: "#164d63",
  color: "#fff", font: "inherit", fontWeight: 700, cursor: "pointer",
};

export default async function ExecutionLayout({
  children, params,
}: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: { user } }, { data: project }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("projects").select("id,company_id").eq("id", id).maybeSingle(),
  ]);

  let transferPanel: ReactNode = null;
  if (user && project) {
    const { data: membership } = await supabase.from("company_members")
      .select("role").eq("company_id", project.company_id).eq("user_id", user.id).maybeSingle();

    if (membership && ["owner", "admin", "manager"].includes(membership.role)) {
      const [{ data: estimates }, { data: stages }] = await Promise.all([
        supabase.from("estimates").select("id,title,currency")
          .eq("project_id", id).eq("company_id", project.company_id)
          .order("created_at", { ascending: false }),
        supabase.from("project_stages").select("id,name")
          .eq("project_id", id).order("sort_order"),
      ]);

      if (estimates?.length && stages?.length) {
        transferPanel = (
          <section dir="rtl" style={panel}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div>
                <span style={{ color: "#39806f", fontSize: 12, fontWeight: 800 }}>من التقدير إلى التنفيذ</span>
                <h2 style={{ margin: "5px 0", color: "#173e4b", fontSize: 21 }}>ترحيل بنود حصر الكميات</h2>
                <p style={{ margin: 0, color: "#61747b", fontSize: 13 }}>حوّل بنود التقدير إلى أعمال تنفيذية مرتبطة بمرحلة محددة، مع الاحتفاظ بالكميات والوحدات والميزانيات والمواصفات.</p>
              </div>
              <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 42, height: 42, borderRadius: 12, background: "#e4f1ed", color: "#246b5d", fontSize: 22 }}>↗</span>
            </div>
            <form action={createTasksFromEstimate} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12, alignItems: "end", marginTop: 17 }}>
              <input type="hidden" name="project_id" value={id} />
              <label style={{ display: "grid", gap: 6, color: "#36535d", fontSize: 13, fontWeight: 700 }}>
                التقدير الهندسي
                <select name="estimate_id" required style={field} defaultValue="">
                  <option value="" disabled>اختر التقدير</option>
                  {estimates.map((estimate) => <option key={estimate.id} value={estimate.id}>{estimate.title || "تقدير بدون عنوان"}{estimate.currency ? " · " + estimate.currency : ""}</option>)}
                </select>
              </label>
              <label style={{ display: "grid", gap: 6, color: "#36535d", fontSize: 13, fontWeight: 700 }}>
                مرحلة التنفيذ
                <select name="stage_id" required style={field} defaultValue="">
                  <option value="" disabled>اختر المرحلة المستهدفة</option>
                  {stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
                </select>
              </label>
              <button type="submit" style={button}>ترحيل البنود إلى خطة العمل ←</button>
            </form>
            <p style={{ margin: "11px 0 0", color: "#718188", fontSize: 12 }}>توجد حماية من ترحيل التقدير نفسه مرتين. راجع البنود والميزانيات قبل إسنادها أو طرحها للمنافسة.</p>
          </section>
        );
      }
    }
  }

  return <>{transferPanel}{children}</>;
}
