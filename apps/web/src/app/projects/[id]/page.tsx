import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

const dateLabel = (value: string | null) =>
  value ? new Date(value).toLocaleDateString("ar-SD") : "غير محدد";

export default async function ProjectDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: project, error } = await supabase
    .from("projects")
    .select("id, company_id, client_id, contractor_company_id, name, description, location, status, currency, start_date, end_date, land_area, built_area, floors, building_type")
    .eq("id", id)
    .maybeSingle();

  if (error || !project) notFound();

  const { data: membership } = await supabase
    .from("company_members")
    .select("company_id, role")
    .eq("company_id", project.company_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership) notFound();
  const canViewPrivate = ["owner", "admin", "manager"].includes(membership.role);
  const { data: privateDetails } = canViewPrivate
    ? await supabase.from("project_private_details").select("budget, notes")
        .eq("project_id", id).eq("company_id", project.company_id).maybeSingle()
    : { data: null };

  const [{ data: company }, { data: client }, { data: contractorCompany }] = await Promise.all([
    supabase.from("companies").select("name").eq("id", project.company_id).maybeSingle(),
    project.client_id
      ? supabase.from("clients").select("name").eq("id", project.client_id).eq("company_id", project.company_id).maybeSingle()
      : Promise.resolve({ data: null }),
    project.contractor_company_id
      ? supabase.from("companies").select("name").eq("id", project.contractor_company_id).maybeSingle()
      : Promise.resolve({ data: null })
  ]);

  const { data: estimates } = await supabase
    .from("estimates")
    .select("id,title,total,currency,status,created_at")
    .eq("project_id", id)
    .eq("company_id", project.company_id)
    .order("created_at", { ascending: false })
    .limit(20);

  const status =
    project.status === "active" ? "قيد التنفيذ" :
    project.status === "completed" ? "مكتمل" :
    project.status === "paused" ? "متوقف" :
    project.status === "archived" ? "مؤرشف" : "مسودة";
  const money = Number(privateDetails?.budget || 0).toLocaleString("ar-SD");
  const area = (value: number | null) => value == null ? "غير محدد" : Number(value).toLocaleString("ar-SD") + " م²";

  return (
    <main className="project-shell" dir="rtl">
      <header className="project-header">
        <Link href="/" className="project-brand">
          <span className="project-logo">ع</span>
          <span>ATBARA BUILD SYSTEM
            <small>منصة إدارة مشاريع البناء</small>
          </span>
        </Link>
        <Link href="/projects" className="project-link">كل المشاريع ←</Link>
      </header>

      <section className="project-hero">
        <span className="project-eyebrow">ملف المشروع الهندسي</span>
        <h1>{project.name}</h1>
        <p>{company?.name || "الشركة المسجلة"} · {status}</p>
        {project.location && <p>⌖ {project.location}</p>}
      </section>

      <section className="project-stats">
        {canViewPrivate && privateDetails && <article className="stat-card">
          <span>الميزانية المعتمدة</span>
          <strong>{money}</strong>
        </article>}
        <article className="stat-card">
          <span>عملة المشروع</span>
          <strong>{project.currency || "SDG"}</strong>
        </article>
        <article className="stat-card">
          <span>حالة المشروع</span>
          <strong className="detail-status">{status}</strong>
        </article>
      </section>

      <section id="project-details" className="project-card detail-card">
        <div className="section-title">
          <span className="section-icon">▤</span>
          <div>
            <h3>معلومات المشروع</h3>
            <p>البيانات الأساسية والتعاقدية للمشروع</p>
          </div>
        </div>

        <div className="detail-row"><span>اسم المشروع</span><strong>{project.name}</strong></div>
        <div className="detail-row"><span>الشركة المالكة للسجل</span><strong>{company?.name || "—"}</strong></div>
        <div className="detail-row"><span>العميل</span><strong>{client?.name || "بدون عميل محدد"}</strong></div>
        <div className="detail-row"><span>الشركة المنفذة</span><strong>{contractorCompany?.name || "غير محددة"}</strong></div>
        <div className="detail-row"><span>نوع المبنى</span><strong>{project.building_type || "غير محدد"}</strong></div>
        <div className="detail-row"><span>الموقع</span><strong>{project.location || "غير محدد"}</strong></div>
        <div className="detail-row"><span>مساحة الأرض</span><strong>{area(project.land_area)}</strong></div>
        <div className="detail-row"><span>المساحة المبنية</span><strong>{area(project.built_area)}</strong></div>
        <div className="detail-row"><span>عدد الطوابق</span><strong>{project.floors ?? "غير محدد"}</strong></div>
        <div className="detail-row"><span>تاريخ البداية</span><strong>{dateLabel(project.start_date)}</strong></div>
        <div className="detail-row"><span>تاريخ النهاية المستهدف</span><strong>{dateLabel(project.end_date)}</strong></div>
        {canViewPrivate && privateDetails && <div className="detail-row"><span>الميزانية</span><strong>{money} {project.currency || "SDG"}</strong></div>}
        <div className="detail-row"><span>الحالة</span><strong>{status}</strong></div>
        {project.description && <div className="detail-row"><span>الوصف</span><strong>{project.description}</strong></div>}
        {canViewPrivate && privateDetails?.notes && <div className="detail-row"><span>ملاحظات</span><strong>{privateDetails.notes}</strong></div>}
      </section>

      <section className="project-card detail-card">
        <div className="section-title">
          <span className="section-icon">▦</span>
          <div><h3>التقديرات الهندسية وحصر الكميات</h3><p>التقديرات المرتبطة بهذا المشروع وتكلفتها المسجلة</p></div>
        </div>
        {(estimates || []).length ? (estimates || []).map((estimate) => (
          <div className="detail-row" key={estimate.id}>
            <span>{estimate.title} · {estimate.status === "draft" ? "مسودة" : estimate.status}</span>
            <strong>{Number(estimate.total || 0).toLocaleString("ar-SD")} {estimate.currency || project.currency || "SDG"}</strong>
          </div>
        )) : <p>لا توجد تقديرات مرتبطة بهذا المشروع حتى الآن.</p>}
        <Link href="/engineering" className="project-button">فتح الحسابات الهندسية وإضافة تقدير ←</Link>
      </section>

      <section className="project-card detail-card">
        <div className="section-title">
          <span className="section-icon">◷</span>
          <div><h3>مساحة التنفيذ</h3><p>الوصول المباشر إلى متابعة الأعمال والمنافسات</p></div>
        </div>
        <p>تابع مراحل المشروع، وأعمال التنفيذ المباشر، والأعمال المسندة للمقاولين، والعروض والترسية من مساحة تنفيذ واحدة.</p>
        <Link href={`/projects/${id}/execution`} className="project-button">
          إدارة مراحل التنفيذ والأعمال ←
        </Link>
      </section>

      <h2 className="detail-heading">وحدات إدارة المشروع</h2>
      <section className="detail-modules">
        <Link href="#project-details" className="detail-module" aria-label="فتح بيانات المشروع">
          <span>⌂</span><h3>بيانات المشروع</h3>
          <p>العميل والموقع والمساحة والتفاصيل الأساسية</p><small>عرض بيانات المشروع ←</small>
        </Link>
        <Link href={`/engineering?project_id=${id}#basic-estimate`} className="detail-module" aria-label="فتح الحصر الهندسي وجداول الكميات">
          <span>▦</span><h3>الحصر الهندسي BOQ</h3>
          <p>الكميات والأعمال والمواد والتكلفة التقديرية</p><small>فتح مساحة الحصر الهندسي ←</small>
        </Link>
        <Link href={`/projects/${id}/execution`} className="detail-module" aria-label="فتح مراحل تنفيذ المشروع">
          <span>◷</span><h3>مراحل التنفيذ</h3>
          <p>متابعة مراحل العمل ونسب الإنجاز</p><small>فتح مساحة التنفيذ ←</small>
        </Link>
        <article className="detail-module detail-module-disabled" aria-disabled="true">
          <span>◇</span><h3>الميزانية والمصروفات</h3>
          <p>تسجيل المصروفات ومتابعة الرصيد</p><small>ضمن خطة التطوير · غير متاحة حالياً</small>
        </article>
      </section>

      <Link href="/projects" className="project-button detail-back">العودة إلى قائمة المشاريع</Link>
      <footer className="project-footer">
        © {new Date().getFullYear()} م. مهند الصادق محمد — عطبرة، السودان
      </footer>
    </main>
  );
}
