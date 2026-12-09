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
    ids.length ? supabase.from("project_financial_entries").select("id,company_id,project_id,entry_type,category,description,amount,currency,transaction_date,reference,related_company_id,related_bid_id,related_task_id").in("company_id", ids).order("transaction_date", { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
  ]);
  const companies = companyResult.data || [];
  const projects = projectResult.data || [];
  const entries = entryResult.data || [];
  const projectIds = projects.map(p => p.id);
  let contractors: { id: string; name: string }[] = [];
  let bids: { id: string; project_id: string; task_id: string; contractor_company_id: string; amount: number; currency: string }[] = [];
  let taskNames: Record<string, string> = {};
  let directTasks: { id: string; project_id: string; name: string; assigned_company_id: string; budget: number }[] = [];
  if (projectIds.length) {
    const [linksResult, bidsResult, tasksResult] = await Promise.all([
      supabase.from("project_contractors").select("contractor_company_id").in("project_id", projectIds).eq("status", "accepted"),
      supabase.from("project_task_bids").select("id,project_id,task_id,contractor_company_id,amount,currency").in("project_id", projectIds).eq("status", "accepted"),
      supabase.from("project_tasks").select("id,name,project_id,execution_mode,assigned_company_id,bidding_status,budget").in("project_id", projectIds),
    ]);
    const contractorIds = [...new Set([
      ...(linksResult.data || []).map(x => x.contractor_company_id),
      ...(bidsResult.data || []).map(x => x.contractor_company_id),
      ...(tasksResult.data || []).map(t => t.assigned_company_id).filter(Boolean),
    ])];
    if (contractorIds.length) {
      const { data } = await supabase.from("companies").select("id,name").in("id", contractorIds);
      contractors = data || [];
    }
    bids = (bidsResult.data || []) as typeof bids;
    taskNames = Object.fromEntries((tasksResult.data || []).map(t => [t.id, t.name]));
    directTasks = (tasksResult.data || [])
      .filter(t => t.execution_mode === "subcontractor" && t.bidding_status === "awarded" &&
        !!t.assigned_company_id && !bids.some(b => b.task_id === t.id))
      .map(t => ({ id: t.id, project_id: t.project_id, name: t.name,
        assigned_company_id: t.assigned_company_id, budget: Number(t.budget) }));
  }
  const contractorNames = Object.fromEntries(contractors.map(c => [c.id, c.name]));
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
      {canWrite && <section className="project-card detail-card"><div className="section-title"><span className="section-icon">＋</span><div><h3>تسجيل حركة مالية</h3><p>تُربط دفعات المقاولين بعرض معتمد أو بمهمة مسندة مباشرة، مع منع تجاوز قيمة المرجع المالي.</p></div></div>
        <form action={createFinancialEntry} className="project-form">
          <label>الشركة<select name="company_id" required defaultValue={companies[0].id}>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>المشروع<select name="project_id" required defaultValue={projects[0]?.id || ""}>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>نوع الحركة<select name="entry_type" defaultValue="expense">{Object.entries(types).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>المقاول المستحق<select name="related_company_id" defaultValue=""><option value="">— اختر المقاول عند الحاجة —</option>{contractors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>العرض المعتمد للدفعة (مسار المنافسة)<select name="related_bid_id" defaultValue=""><option value="">— اختر العرض عند الدفع عبر المنافسة —</option>{bids.map(b => <option key={b.id} value={b.id}>{taskNames[b.task_id] || "بند عمل"} · {contractorNames[b.contractor_company_id] || "مقاول"} · {fmt(Number(b.amount))} {b.currency}</option>)}</select></label>
          <label>المهمة المسندة مباشرة (بدون منافسة)<select name="related_task_id" defaultValue=""><option value="">— اختر المهمة عند الإسناد المباشر —</option>{directTasks.map(t => <option key={t.id} value={t.id}>{t.name} · {contractorNames[t.assigned_company_id] || "مقاول"} · {fmt(t.budget)} · {projects.find(p => p.id === t.project_id)?.name || "مشروع"}</option>)}</select></label>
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
        {entries.length ? <div className="project-list">{entries.map((e,i) => <article className="project-item" key={e.id}><span className="project-number">{String(i+1).padStart(2,"0")}</span><div className="project-item-info"><strong>{types[e.entry_type] || e.entry_type} · {e.category}</strong><small>{e.description}</small><small>{projects.find(p => p.id === e.project_id)?.name || "مشروع"} · {e.transaction_date}{e.reference ? " · مرجع " + e.reference : ""}{e.related_company_id ? " · " + (contractorNames[e.related_company_id] || "مقاول") : ""}{e.related_bid_id ? " · عرض معتمد" : e.related_task_id ? " · إسناد مباشر: " + (taskNames[e.related_task_id] || "مهمة") : ""}</small></div><b>{fmt(Number(e.amount))} {e.currency}</b></article>)}</div> : <p>لا توجد حركات مالية حتى الآن.</p>}
      </section>
    </>}
    <section className="project-card" style={{ marginTop: 18 }}><h3>ضوابط المستحقات</h3><p>تقبل دفعات المقاولين مرجعاً واحداً فقط: عرضاً معتمداً في المنافسة أو مهمة مسندة مباشرة. تتحقق قاعدة البيانات من المشروع والشركة والمقاول والعملة، وتمنع تجاوز قيمة العرض أو ميزانية المهمة حتى مع الدفعات المتزامنة. لا تنفذ المنصة تحويلات بنكية تلقائية.</p></section>
    <footer className="project-footer">م. مهند الصادق محمد — منصة إدارة مشاريع البناء</footer>
  </main>;
}
