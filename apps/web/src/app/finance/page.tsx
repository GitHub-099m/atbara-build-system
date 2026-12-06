import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createFinancialEntry } from "./actions";

const fmt = (n: number) => new Intl.NumberFormat("ar-SD", { maximumFractionDigits: 2 }).format(n || 0);
const types: Record<string, string> = {
  budget: "اعتماد ميزانية", expense: "مصروف", income: "إيراد",
  contractor_payment: "مستحقات مقاول", material_purchase: "شراء مواد",
};

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <main className="project-shell" dir="rtl"><section className="project-card"><h1>الميزانيات والتقارير</h1><p>سجّل الدخول للوصول إلى السجل المالي.</p><Link href="/login" className="project-button">تسجيل الدخول</Link></section></main>;

  const { data: members } = await supabase.from("company_members").select("company_id,role").eq("user_id", user.id);
  const ids = [...new Set((members || []).map(m => m.company_id))];
  const [companyResult, projectResult, entryResult] = await Promise.all([
    ids.length ? supabase.from("companies").select("id,name").in("id", ids) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("projects").select("id,company_id,name,currency,budget").in("company_id", ids).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("project_financial_entries").select("id,company_id,project_id,entry_type,category,description,amount,currency,transaction_date,reference,related_company_id").in("company_id", ids).order("transaction_date", { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
  ]);
  const companies = companyResult.data || [];
  const projects = projectResult.data || [];
  const entries = entryResult.data || [];
  const projectIds = projects.map(p => p.id);
  let contractors: { id: string; name: string }[] = [];
  if (projectIds.length) {
    const { data: links } = await supabase.from("project_contractors").select("contractor_company_id").in("project_id", projectIds).eq("status", "accepted");
    const contractorIds = [...new Set((links || []).map(x => x.contractor_company_id))];
    if (contractorIds.length) {
      const { data } = await supabase.from("companies").select("id,name").in("id", contractorIds);
      contractors = data || [];
    }
  }
  const canWrite = (members || []).some(m => ["owner", "admin", "manager"].includes(m.role));
  const totals = entries.reduce((a, e) => {
    const k = e.currency || "SDG";
    a[k] ??= { budget: 0, spent: 0, income: 0 };
    if (e.entry_type === "budget") a[k].budget += Number(e.amount);
    if (["expense", "material_purchase", "contractor_payment"].includes(e.entry_type)) a[k].spent += Number(e.amount);
    if (e.entry_type === "income") a[k].income += Number(e.amount);
    return a;
  }, {} as Record<string, { budget: number; spent: number; income: number }>);

  return <main className="project-shell" dir="rtl">
    <header className="project-header"><Link href="/" className="project-brand"><span className="project-logo">ع</span><span>ATBARA BUILD SYSTEM<small>الإدارة المالية للمشاريع</small></span></Link><Link href="/projects" className="project-link">المشاريع ←</Link></header>
    <section className="project-hero"><span className="project-eyebrow">FINANCE & CONTROL</span><h1>الميزانيات والتقارير</h1><p>تابع الميزانيات والمصروفات والإيرادات ومستحقات المقاولين وشراء المواد في سجل مالي موحد.</p><div className="project-shape shape-one"></div><div className="project-shape shape-two"></div></section>
    {params.saved && <section className="project-card" style={{ marginBottom: 18 }}>تم تسجيل الحركة المالية بنجاح.</section>}
    {!companies.length ? <section className="project-card"><h3>لا توجد شركة مرتبطة بحسابك</h3><Link href="/companies" className="project-button">إدارة الشركات ←</Link></section> : <>
      {canWrite && <section className="project-card detail-card"><div className="section-title"><span className="section-icon">＋</span><div><h3>تسجيل حركة مالية</h3><p>سجّل اعتماد ميزانية أو مصروفاً أو إيراداً أو مستحقات مقاول أو شراء مواد.</p></div></div>
        <form action={createFinancialEntry} className="project-form">
          <label>الشركة<select name="company_id" required defaultValue={companies[0].id}>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>المشروع<select name="project_id" required defaultValue={projects[0]?.id || ""}>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>نوع الحركة<select name="entry_type" defaultValue="expense">{Object.entries(types).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>المقاول المستحق<select name="related_company_id" defaultValue=""><option value="">— اختر المقاول عند الحاجة —</option>{contractors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>التصنيف<input name="category" required placeholder="خرسانة، أجور، نقل، كهرباء"/></label>
          <label>الوصف<input name="description" required minLength={2} placeholder="تفاصيل الحركة المالية"/></label>
          <label>المبلغ<input name="amount" type="number" min="0.01" step="0.01" required placeholder="0.00"/></label>
          <label>العملة<select name="currency" defaultValue="SDG"><option value="SDG">جنيه سوداني SDG</option><option value="USD">دولار أمريكي USD</option><option value="SAR">ريال سعودي SAR</option></select></label>
          <label>تاريخ الحركة<input name="transaction_date" type="date" defaultValue={new Date().toISOString().slice(0,10)}/></label>
          <label>رقم المستند / المرجع<input name="reference" placeholder="رقم فاتورة أو إيصال (اختياري)"/></label>
          <label>ملاحظات<input name="notes" placeholder="ملاحظات إضافية (اختياري)"/></label>
          <button className="project-button" disabled={!projects.length}>حفظ الحركة المالية ←</button>
          {!projects.length && <p>أضف مشروعاً أولاً حتى تتمكن من تسجيل حركاته المالية.</p>}
        </form></section>}
      <section className="project-stats">{Object.entries(totals).map(([currency,t]) => <article className="stat-card" key={currency}><span>الميزانية المعتمدة · {currency}</span><strong>{fmt(t.budget)}</strong><small>المصروفات: {fmt(t.spent)} · الإيرادات: {fmt(t.income)}</small><small>المتبقي من الميزانية: {fmt(t.budget-t.spent)}</small></article>)}{!Object.keys(totals).length && <article className="stat-card"><span>السجل المالي</span><strong>0</strong><small>ابدأ بتسجيل أول حركة مالية.</small></article>}</section>
      <section className="project-card detail-card"><div className="section-title"><span className="section-icon">▤</span><div><h3>سجل الحركات المالية</h3><p>آخر 100 حركة مسجلة في شركاتك.</p></div></div>
        {entries.length ? <div className="project-list">{entries.map((e,i) => <article className="project-item" key={e.id}><span className="project-number">{String(i+1).padStart(2,"0")}</span><div className="project-item-info"><strong>{types[e.entry_type] || e.entry_type} · {e.category}</strong><small>{e.description}</small><small>{projects.find(p => p.id === e.project_id)?.name || "مشروع"} · {e.transaction_date}{e.reference ? " · مرجع " + e.reference : ""}{e.related_company_id ? " · " + (contractors.find(c => c.id === e.related_company_id)?.name || "مقاول") : ""}</small></div><b>{fmt(Number(e.amount))} {e.currency}</b></article>)}</div> : <p>لا توجد حركات مالية حتى الآن.</p>}
      </section>
    </>}
    <section className="project-card" style={{ marginTop: 18 }}><h3>حدود هذا الإصدار</h3><p>هذه وحدة تسجيل ومتابعة مالية أولية. لا تنفذ تحويلات بنكية أو صرفاً تلقائياً، ولا تمثل اعتماداً محاسبياً أو ضريبياً. يجب مطابقة المستندات والإيصالات واعتماد الصرف وفق إجراءات الشركة.</p></section>
    <footer className="project-footer">م. مهند الصادق محمد — منصة إدارة مشاريع البناء</footer>
  </main>;
}
