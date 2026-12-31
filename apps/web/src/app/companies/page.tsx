import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createCompany, createInvitation, assignProjectMember, removeProjectMember } from "./actions";
import AiWorkspace from "./ai-workspace";

const roleNames: Record<string, string> = {
  owner: "مالك الشركة", admin: "مدير النظام", manager: "مدير",
  engineer: "مهندس", supervisor: "مهندس مشرف", client: "عميل", contractor: "مقاول",
};

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; invite?: string; joined?: string; error?: string; mail?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return (
    <main className="project-shell" dir="rtl">
      <section className="project-card">
        <h1>الشركات والمستخدمون</h1>
        <p>سجّل الدخول لإدارة الشركات والفرق.</p>
        <Link className="project-button" href="/login">تسجيل الدخول</Link>
      </section>
    </main>
  );

  const { data: memberships, error } = await supabase
    .from("company_members").select("company_id,role").eq("user_id", user.id);

  if (error) return (
    <main className="project-shell" dir="rtl">
      <section className="project-card">تعذر تحميل عضوياتك: {error.message}</section>
    </main>
  );

  const ids = [...new Set((memberships || []).map((m) => m.company_id))];
  const { data: companies } = ids.length
    ? await supabase.from("companies").select("id,name,slug,created_at")
        .in("id", ids).order("created_at", { ascending: false })
    : { data: [] };

  const { data: allMembers } = ids.length
    ? await supabase.from("company_members").select("id,company_id,user_id,role,created_at")
        .in("company_id", ids).order("created_at")
    : { data: [] };

  const userIds = [...new Set((allMembers || []).map((m) => m.user_id))];
  const { data: profiles } = userIds.length
    ? await supabase.from("profiles").select("id,full_name,phone").in("id", userIds)
    : { data: [] };

  const profileMap = new Map((profiles || []).map((p) => [p.id, p]));
  const manageable = new Set(
    (memberships || []).filter((m) => ["owner", "admin"].includes(m.role)).map((m) => m.company_id),
  );
  const assignmentManageable = new Set(
    (memberships || []).filter((m) => ["owner", "admin", "manager"].includes(m.role)).map((m) => m.company_id),
  );

  const { data: invitations } = ids.length
    ? await supabase.from("company_invitations")
        .select("id,company_id,email,role,status,expires_at,token")
        .in("company_id", ids).eq("status", "pending").order("created_at", { ascending: false })
    : { data: [] };

  const { data: clients } = ids.length
    ? await supabase.from("clients").select("id,company_id,name,email,user_id")
        .in("company_id", ids).order("name")
    : { data: [] };

  const { data: projects } = ids.length
    ? await supabase.from("projects").select("id,company_id,name")
        .in("company_id", ids).order("created_at", { ascending: false })
    : { data: [] };

  const projectIds = (projects || []).map((project) => project.id);
  const { data: projectAssignments } = projectIds.length
    ? await supabase.from("project_members").select("id,project_id,user_id,role")
        .in("project_id", projectIds)
    : { data: [] };

  return (
    <main className="project-shell" dir="rtl">
      <header className="project-header">
        <Link href="/" className="project-brand">
          <span className="project-logo">ع</span>
          <span>ATBARA BUILD SYSTEM<small>الشركات والمستخدمون</small></span>
        </Link>
        <Link href="/projects" className="project-link">إدارة المشاريع ←</Link>
      </header>

      <section className="project-hero">
        <span className="project-eyebrow">COMPANY WORKSPACE</span>
        <h1>الشركات والفرق والصلاحيات</h1>
        <p>أنشئ شركتك، نظّم فريق العمل، وامنح كل عضو الصلاحية المناسبة.</p>
        <div className="project-shape shape-one"></div>
        <div className="project-shape shape-two"></div>
      </section>

      {params.created && <p className="project-card">تم إنشاء الشركة وربط حسابك بها كمالك.</p>}
      {params.joined && <p className="project-card">تم قبول الدعوة والانضمام إلى الشركة بنجاح.</p>}

      {params.error && (
        <section className="project-card" role="status" style={{ marginBottom: 20, borderRight: "4px solid #b7791f" }}>
          {params.error === "already_member" ? "هذا البريد مرتبط بعضوية حالية في الشركة؛ لا حاجة لإرسال دعوة جديدة."
            : params.error === "pending_invitation" ? "توجد دعوة معلقة لهذا البريد بالفعل. راجع روابط الدعوات الحالية في الشركة."
            : params.error === "client_record" ? "اختر سجل العميل المطابق للبريد قبل إنشاء الدعوة."
            : params.error === "invalid_email" ? "البريد الإلكتروني غير صحيح؛ راجعه ثم حاول مجدداً."
            : params.error === "no_permission" ? "ليس لديك صلاحية دعوة أعضاء لهذه الشركة."
            : params.error === "wrong_invited_email" ? "يجب قبول الدعوة باستخدام البريد الإلكتروني الذي وُجهت إليه."
            : params.error === "already_assigned" ? "هذا العضو مسند إلى المشروع بالفعل."
            : params.error === "invite_invalid" ? "رابط الدعوة غير صالح أو منتهي الصلاحية."
            : "تعذر إكمال العملية. راجع البيانات وحاول مرة أخرى."}
        </section>
      )}

      {params.invite && (
        <section className="project-card" style={{ marginBottom: 20 }}>
          <h2>رابط الدعوة جاهز</h2>
          {params.mail === "sent"
            ? <p role="status">تم إرسال الدعوة تلقائياً إلى البريد الإلكتروني بنجاح.</p>
            : params.mail === "not_configured"
              ? <p role="status">تم إنشاء الدعوة، لكن إرسال البريد غير مفعّل بعد. أضف إعدادات البريد في Cloudflare لإرسالها تلقائياً.</p>
              : params.mail === "failed"
                ? <p role="status">تم إنشاء الدعوة، لكن خدمة البريد لم تؤكد الإرسال. استخدم الرابط أدناه مؤقتاً.</p>
                : <p>يجب تسجيل الدخول بالبريد نفسه لقبول الدعوة.</p>}
          <p dir="ltr" style={{ overflowWrap: "anywhere" }}>
            {(process.env.NEXT_PUBLIC_SITE_URL || "https://atbara-build-system.mohanadmanga0905.workers.dev")}/invitations/accept?token={params.invite}
          </p>
          <Link className="project-button" href={"/invitations/accept?token=" + params.invite}>
            فتح صفحة قبول الدعوة
          </Link>
        </section>
      )}

      <section className="project-content-grid">
        <section className="project-card">
          <div className="section-title">
            <span className="section-icon">＋</span>
            <div><h3>إنشاء شركة جديدة</h3><p>سيصبح حسابك مالك الشركة تلقائياً.</p></div>
          </div>
          <form action={createCompany} className="project-form">
            <label>اسم الشركة<input name="name" required minLength={2} maxLength={160} placeholder="مثال: شركة عطبرة للمقاولات" /></label>
            <label>معرّف اختياري<input name="slug" maxLength={80} placeholder="atbara-contracting" /></label>
            <button className="project-button">إنشاء الشركة ←</button>
          </form>
        </section>

        <section className="project-card">
          <div className="section-title">
            <span className="section-icon">♙</span>
            <div><h3>الأدوار والصلاحيات</h3><p>لكل مستخدم مستوى وصول محدد.</p></div>
          </div>
          <div className="project-list">
            {Object.entries(roleNames).map(([key, label]) => (
              <article className="project-item" key={key}>
                <span className="project-number">•</span>
                <div className="project-item-info">
                  <strong>{label}</strong>
                  <small>{key === "owner" ? "ملكية وإدارة كاملة" : key === "admin" ? "إدارة الأعضاء والإعدادات" : "وصول بحسب الدور والمهام"}</small>
                </div>
              </article>
            ))}
          </div>
        </section>
      </section>

      {(companies || []).map((company) => {
        const mine = (memberships || []).find((m) => m.company_id === company.id);
        const members = (allMembers || []).filter((m) => m.company_id === company.id);
        const invites = (invitations || []).filter((i) => i.company_id === company.id);
        const companyClients = (clients || []).filter((c) => c.company_id === company.id && !c.user_id);
        const companyProjects = (projects || []).filter((project) => project.company_id === company.id);

        return (
          <section className="company-section" key={company.id}>
            <div className="company-heading">
              <div>
                <span className="project-eyebrow">COMPANY PROFILE · {roleNames[mine?.role || ""] || mine?.role}</span>
                <h2>{company.name}</h2>
              </div>
              <span className="company-mark">◆</span>
            </div>

            <AiWorkspace companyId={company.id} companyName={company.name} />

            {assignmentManageable.has(company.id) && <>
            <section className="project-card" style={{ marginTop: 18 }}>
              <div className="section-title">
                <span className="section-icon">⌖</span>
                <div><h3>إسناد المشاريع للمهندسين والمشرفين</h3><p>كل مهندس أو مشرف يرى المشاريع المسندة إليه فقط.</p></div>
              </div>
              {assignmentManageable.has(company.id) ? (
                companyProjects.length ? (
                  <div className="project-list">
                    {companyProjects.map((project) => {
                      const assigned = (projectAssignments || []).filter((item) => item.project_id === project.id);
                      const eligible = members.filter((member) => ["engineer", "supervisor"].includes(member.role));
                      return (
                        <article className="project-item" key={project.id}>
                          <div className="project-item-info">
                            <strong>{project.name}</strong>
                            <small>الأعضاء المسندون: {assigned.length}</small>
                            {assigned.map((item) => {
                              const profile = profileMap.get(item.user_id);
                              return (
                                <div key={item.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 6 }}>
                                  <small>{profile?.full_name || "عضو فريق"} · {roleNames[item.role] || item.role}</small>
                                  <form action={removeProjectMember}>
                                    <input type="hidden" name="project_id" value={project.id} />
                                    <input type="hidden" name="user_id" value={item.user_id} />
                                    <button type="submit" className="stage-delete">إزالة</button>
                                  </form>
                                </div>
                              );
                            })}
                            {eligible.length > 0 ? (
                              <form action={assignProjectMember} className="project-form" style={{ marginTop: 10 }}>
                                <input type="hidden" name="project_id" value={project.id} />
                                <label>إضافة مهندس أو مشرف
                                  <select name="user_id" defaultValue="" required>
                                    <option value="">اختر عضو الفريق</option>
                                    {eligible.filter((member) => !assigned.some((item) => item.user_id === member.user_id)).map((member) => {
                                      const profile = profileMap.get(member.user_id);
                                      return <option key={member.user_id} value={member.user_id}>{profile?.full_name || "عضو فريق"} — {roleNames[member.role]}</option>;
                                    })}
                                  </select>
                                </label>
                                <button className="project-button">إسناد للمشروع ←</button>
                              </form>
                            ) : <small>لا يوجد مهندسون أو مشرفون مؤهلون للإسناد بعد.</small>}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : <p>لا توجد مشاريع لهذه الشركة حتى الآن.</p>
              ) : <p>إدارة الإسناد متاحة لمالك الشركة والمدير المخوّل.</p>}
            </section>

            <div className="project-content-grid">
              <section className="project-card">
                <div className="section-title">
                  <span className="section-icon">♙</span>
                  <div><h3>أعضاء الشركة ({members.length})</h3><p>المستخدمون المرتبطون بهذه الشركة.</p></div>
                </div>
                <div className="project-list">
                  {members.map((m, index) => {
                    const profile = profileMap.get(m.user_id);
                    return (
                      <article className="project-item" key={m.id}>
                        <span className="project-number">{String(index + 1).padStart(2, "0")}</span>
                        <div className="project-item-info">
                          <strong>{profile?.full_name || "مستخدم مسجل"}</strong>
                          <small>{roleNames[m.role] || m.role}</small>
                          <small>{profile?.phone || (m.user_id === user.id ? user.email : "بيانات التواصل غير متاحة")}</small>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>

              <section className="project-card">
                <div className="section-title">
                  <span className="section-icon">✉</span>
                  <div><h3>دعوة عضو جديد</h3><p>رابط قبول آمن صالح لمدة 7 أيام.</p></div>
                </div>
                {manageable.has(company.id) ? (
                  <form action={createInvitation} className="project-form">
                    <input type="hidden" name="company_id" value={company.id} />
                    <label>البريد الإلكتروني<input name="email" type="email" required placeholder="name@example.com" /></label>
                    <label>الدور
                      <select name="role" defaultValue="engineer">
                        <option value="admin">مدير النظام</option>
                        <option value="manager">مدير</option>
                        <option value="engineer">مهندس</option>
                        <option value="supervisor">مهندس مشرف</option>
                        <option value="client">عميل</option>
                        <option value="contractor">مقاول</option>
                      </select>
                    </label>
                    <label>سجل العميل (مطلوب عند اختيار دور «عميل»)
                      <select name="client_id" defaultValue="">
                        <option value="">اختر سجل العميل</option>
                        {companyClients.map((client) => (
                          <option value={client.id} key={client.id}>
                            {client.name}{client.email ? " — " + client.email : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button className="project-button">إنشاء رابط الدعوة ←</button>
                  </form>
                ) : <p>تحتاج إلى صلاحية مالك أو مدير لدعوة أعضاء.</p>}

                {invites.length > 0 && (
                  <div className="project-list" style={{ marginTop: 16 }}>
                    {invites.map((inv) => (
                      <article className="project-item" key={inv.id}>
                        <span className="project-number">↗</span>
                        <div className="project-item-info">
                          <strong>{inv.email}</strong>
                          <small>{roleNames[inv.role] || inv.role} · تنتهي {new Date(inv.expires_at).toLocaleDateString("ar")}</small>
                          <small dir="ltr">/invitations/accept?token={inv.token}</small>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
            </>}
          </section>
        );
      })}

      <footer className="project-footer">
        © {new Date().getFullYear()} م. مهند الصادق محمد — عطبرة، السودان
      </footer>
    </main>
  );
}
