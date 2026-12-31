import { createClient } from "@/lib/supabase/server";
import { createClientRecord, updateClientRecord } from "./actions";
import Link from "next/link";

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ updated?: string; saved?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return <main className="project-shell" dir="rtl">
      <section className="project-card">
        <h2>يرجى تسجيل الدخول أولاً</h2>
        <Link href="/login" className="project-button">تسجيل الدخول</Link>
      </section>
    </main>;
  }

  const { data: memberships, error } = await supabase
    .from("company_members")
    .select("company_id,role")
    .eq("user_id", user.id);

  if (error) throw new Error(error.message);
  const companyIds = [...new Set((memberships || []).map(m => m.company_id))];

  if (!companyIds.length) {
    return <main className="project-shell" dir="rtl">
      <section className="project-card">
        <h1>إدارة العملاء</h1>
        <p>لا توجد شركة مرتبطة بحسابك.</p>
        <Link href="/" className="project-link">الرئيسية</Link>
      </section>
    </main>;
  }

  const [
    { data: companies, error: companiesError },
    { data: clients, error: clientsError },
  ] = await Promise.all([
    supabase.from("companies").select("id, name").in("id", companyIds),
    supabase.from("clients")
      .select("id, company_id, user_id, name, phone, email, address, notes")
      .in("company_id", companyIds)
      .order("created_at", { ascending: false }),
  ]);

  if (companiesError) throw new Error(companiesError.message);
  if (clientsError) throw new Error(clientsError.message);

  return (
    <main className="project-shell" dir="rtl">
      <header className="project-header">
        <Link href="/" className="project-brand">
          <span className="project-logo">ع</span>
          <span>ATBARA BUILD SYSTEM<small>إدارة العملاء</small></span>
        </Link>
        <Link href="/projects" className="project-link">إدارة المشاريع ←</Link>
      </header>
      <section className="project-hero">
        <span className="project-eyebrow">قاعدة بيانات العملاء</span>
        <h1>إدارة العملاء</h1>
        <p>نظّم بيانات عملائك واربط كل عميل بمشاريعه الهندسية.</p>
        <div className="project-shape shape-one"></div>
        <div className="project-shape shape-two"></div>
      </section>
      {params.updated && <section className="project-card" role="status" style={{ marginBottom: 18 }}>تم تحديث بيانات العميل بنجاح.</section>}
      {params.saved && <section className="project-card" role="status" style={{ marginBottom: 18 }}>تمت إضافة العميل بنجاح.</section>}
      {(companies || []).map(company => {
        const companyClients = (clients || []).filter(c => c.company_id === company.id);
        return (
          <section className="company-section" key={company.id}>
            <div className="company-heading">
              <div>
                <span className="project-eyebrow">الشركة المسجلة</span>
                <h2>{company.name}</h2>
              </div>
              <span className="company-mark">◆</span>
            </div>
            <div className="project-content-grid">
              {[ "owner", "admin", "manager" ].includes((memberships || []).find(m => m.company_id === company.id)?.role || "") && <section className="project-card">
                <div className="section-title">
                  <span className="section-icon">＋</span>
                  <div><h3>إضافة عميل جديد</h3><p>بيانات العميل ووسائل التواصل</p></div>
                </div>
                <form action={createClientRecord} className="project-form">
                  <input type="hidden" name="company_id" value={company.id} />
                  <label>اسم العميل
                    <input name="name" required placeholder="الاسم الكامل" />
                  </label>
                  <label>رقم الهاتف
                    <input name="phone" type="tel" placeholder="رقم التواصل" />
                  </label>
                  <label>البريد الإلكتروني
                    <input name="email" type="email" placeholder="example@email.com" />
                  </label>
                  <label>العنوان
                    <input name="address" placeholder="المدينة أو العنوان" />
                  </label>
                  <label>ملاحظات
                    <textarea name="notes" rows={3} placeholder="معلومات إضافية عن العميل" />
                  </label>
                  <button className="project-button" type="submit">حفظ العميل ←</button>
                </form>
              </section>}
              <section className="project-card">
                <div className="section-title">
                  <span className="section-icon">▤</span>
                  <div><h3>سجل العملاء</h3><p>{companyClients.length} عميل مسجل</p></div>
                </div>
                {companyClients.length === 0 ? (
                  <div className="empty-projects">
                    <span>▧</span>
                    <p>لا يوجد عملاء مسجلون بعد.</p>
                  </div>
                ) : (
                  <div className="project-list">
                    {companyClients.map((client, index) => (
                      <article className="project-item" key={client.id}>
                        <span className="project-number">{String(index + 1).padStart(2, "0")}</span>
                        <div className="project-item-info">
                          <strong>{client.name}</strong>
                          <small>الهاتف: {client.phone || "غير مسجل"}</small>
                          <small>البريد: {client.email || "غير مسجل"}</small>
                          <small>العنوان: {client.address || "غير مسجل"}</small>
                          <div className="client-notes">
                            <strong>ملاحظات العميل:</strong>
                            <p>{client.notes || "لا توجد ملاحظات مسجلة"}</p>
                          </div>
                          {[ "owner", "admin", "manager" ].includes((memberships || []).find(m => m.company_id === company.id)?.role || "") && (
                            <details style={{ marginTop: 12 }}>
                              <summary style={{ cursor: "pointer", fontWeight: 700 }}>تعديل بيانات العميل</summary>
                              <form action={updateClientRecord} className="project-form" style={{ marginTop: 12 }}>
                                <input type="hidden" name="client_id" value={client.id} />
                                <label>اسم العميل<input name="name" required minLength={2} maxLength={160} defaultValue={client.name} /></label>
                                <label>رقم الهاتف<input name="phone" type="tel" maxLength={40} defaultValue={client.phone || ""} /></label>
                                {!client.user_id && <label>البريد الإلكتروني<input name="email" type="email" maxLength={254} defaultValue={client.email || ""} /></label>}
                                {client.user_id && <p>البريد مرتبط بحساب مستخدم ولا يمكن تغييره من هنا.</p>}
                                <label>العنوان<input name="address" maxLength={500} defaultValue={client.address || ""} /></label>
                                <label>ملاحظات<textarea name="notes" rows={3} maxLength={5000} defaultValue={client.notes || ""} /></label>
                                <button className="project-button" type="submit">حفظ بيانات العميل ←</button>
                              </form>
                            </details>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </section>
        );
      })}
      <footer className="project-footer">
        © {new Date().getFullYear()} م. مهند الصادق محمد — عطبرة، السودان
      </footer>
    </main>
  );
}
