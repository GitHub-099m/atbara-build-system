import { createClient } from "@/lib/supabase/server";
import { createProject } from "./actions";
import { submitTenderBid } from "./[id]/execution/tender-actions";
import Link from "next/link";

const money = (v: number) => new Intl.NumberFormat("ar", { maximumFractionDigits: 2 }).format(Number(v || 0));

export default async function ProjectsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <main className="project-shell" dir="rtl"><section className="project-card"><h2>يرجى تسجيل الدخول أولاً</h2><Link href="/login" className="project-button">تسجيل الدخول</Link></section></main>;

  const { data: memberships, error } = await supabase.from("company_members").select("company_id,role").eq("user_id", user.id);
  if (error) return <main className="project-shell" dir="rtl"><section className="project-card">تعذر تحميل الشركات: {error.message}</section></main>;
  const companyIds = [...new Set((memberships || []).map(m => m.company_id))];
  if (!companyIds.length) return <main className="project-shell" dir="rtl"><section className="project-card"><h1>إدارة المشاريع</h1><p>لا يوجد حساب شركة مرتبط بحسابك حتى الآن.</p><Link href="/" className="project-link">العودة للرئيسية</Link></section></main>;

  const [{ data: companies }, { data: clients, error: clientsError }, { data: projects, error: projectsError }, { data: tenders, error: tendersError }] = await Promise.all([
    supabase.from("companies").select("id, name").in("id", companyIds),
    supabase.from("clients").select("id, company_id, name").in("company_id", companyIds).order("created_at", { ascending: false }),
    supabase.from("projects").select("id, company_id, client_id, name, status, currency").in("company_id", companyIds).order("created_at", { ascending: false }),
    supabase.rpc("list_open_project_task_tenders")
  ]);
  if (clientsError) return <main className="project-shell" dir="rtl"><section className="project-card">تعذر تحميل العملاء: {clientsError.message}</section></main>;
  if (projectsError) return <main className="project-shell" dir="rtl"><section className="project-card">تعذر تحميل المشاريع: {projectsError.message}</section></main>;

  const { data: privateDetails } = await supabase
    .from("project_private_details")
    .select("project_id, company_id, budget")
    .in("company_id", companyIds);
  const privateBudgetByProject = new Map((privateDetails || []).map(row => [row.project_id, Number(row.budget || 0)]));
  const allProjects = projects || [];
  type OpenTender = { task_id: string; project_id: string; task_name: string; trade_category: string | null; quantity: number | null; unit: string | null; specifications: string | null; budget: number | null; currency: string | null; bid_deadline: string | null; stage_name: string | null; };
  const openTenders = (tenders || []) as OpenTender[];
  return (
    <main className="project-shell" dir="rtl">
      <header className="project-header">
        <Link href="/" className="project-brand"><span className="project-logo">ع</span><span>ATBARA BUILD SYSTEM<small>منصة إدارة مشاريع البناء</small></span></Link>
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
          <a href="#tender-market" className="project-link">فرص المقاولات المفتوحة ({openTenders.length})</a>
          <Link href="/" className="project-link">الرئيسية ←</Link>
        </div>
      </header>
      <section className="project-hero">
        <span className="project-eyebrow">مساحة العمل الهندسية</span><h1>إدارة المشاريع والبناء</h1>
        <p>كل مشاريعك وميزانياتك في مساحة عمل واحدة، من الفكرة إلى التنفيذ.</p>
        <div className="project-shape shape-one"></div><div className="project-shape shape-two"></div>
      </section>

      {(companies || []).map(company => {
        const companyProjects = allProjects.filter(p => p.company_id === company.id);
        const companyClients = (clients || []).filter(c => c.company_id === company.id);
        const companyRole = memberships?.find(m => m.company_id === company.id)?.role || "";
        const canViewPrivate = ["owner", "admin", "manager"].includes(companyRole);
        return (
          <section className="company-section" key={company.id}>
            <div className="company-heading"><div><span className="project-eyebrow">الشركة المسجلة</span><h2>{company.name}</h2></div><span className="company-mark">◆</span></div>
            <div className="project-stats">
              <article className="stat-card"><span>إجمالي المشاريع</span><strong>{companyProjects.length}</strong></article>
              <article className="stat-card"><span>مشاريع قيد التنفيذ</span><strong>{companyProjects.filter(p => p.status === "active").length}</strong></article>
              {canViewPrivate && <article className="stat-card"><span>مجموع الميزانيات</span><strong>{companyProjects.reduce((sum,p)=>sum+(privateBudgetByProject.get(p.id)||0),0).toLocaleString("en-US")}</strong></article>}
            </div>
            <div className="project-content-grid">
              <section className="project-card">
                <div className="section-title"><span className="section-icon">＋</span><div><h3>إنشاء مشروع جديد</h3><p>أدخل البيانات الأساسية للبدء</p></div></div>
                {["owner", "admin", "manager"].includes(memberships?.find(m => m.company_id === company.id)?.role || "") ? (
                <form action={createProject} className="project-form">
                  <input type="hidden" name="company_id" value={company.id}/>
                  <label>اسم المشروع<input name="name" required placeholder="مثال: مشروع عمارة سكنية"/></label>
                  <label>العميل<select name="client_id" defaultValue=""><option value="">بدون عميل محدد</option>{companyClients.map(client=><option key={client.id} value={client.id}>{client.name}</option>)}</select></label>
                  <label>الشركة المنفذة<select name="contractor_company_id" defaultValue={company.id}>{(companies||[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                  <label>موقع المشروع<input name="location" placeholder="المدينة أو الحي"/></label>
                  <label>مساحة الأرض (م²)<input name="land_area" type="number" min="0" step="0.01"/></label>
                  <label>المساحة المبنية (م²)<input name="built_area" type="number" min="0" step="0.01"/></label>
                  <label>عدد الطوابق<input name="floors" type="number" min="0" step="1"/></label>
                  <label>نوع المبنى<select name="building_type" defaultValue=""><option value="">اختر نوع المبنى</option><option value="residential">سكني</option><option value="commercial">تجاري</option><option value="administrative">إداري</option><option value="industrial">صناعي</option><option value="mixed">متعدد الاستخدامات</option><option value="other">أخرى</option></select></label>
                  <label>ملاحظات هندسية<textarea name="notes" rows={3}/></label>
                  <label>الميزانية التقديرية<input name="budget" type="number" min="0" step="0.01" defaultValue="0" required/></label>
                  <label>عملة المشروع<select name="currency" defaultValue="SDG"><option value="SDG">الجنيه السوداني (SDG)</option><option value="USD">الدولار الأمريكي (USD)</option><option value="SAR">الريال السعودي (SAR)</option></select></label>
                  <button className="project-button" type="submit">حفظ المشروع ←</button>
                </form>
                ) : <p>إنشاء المشاريع متاح لمالك الشركة والمديرين المخوّلين فقط.</p>}
                <p className="form-note">يمكنك إضافة التفاصيل الهندسية في الخطوات القادمة.</p>
              </section>
              <section className="project-card">
                <div className="section-title"><span className="section-icon">▤</span><div><h3>مشاريع الشركة</h3><p>سجل المشاريع وحالاتها</p></div></div>
                {companyProjects.length===0?<div className="empty-projects"><span>▧</span><p>لا توجد مشاريع مسجلة بعد.</p></div>:<div className="project-list">
                  {companyProjects.map((project,index)=><article className="project-item" key={project.id}>
                    <span className="project-number">{String(index+1).padStart(2,"0")}</span>
                    <div className="project-item-info">
                      <Link href={`/projects/${project.id}`} className="project-item-link"><strong>{project.name}</strong></Link>
                      <small>العميل: {(clients||[]).find(c=>c.id===project.client_id)?.name||"بدون عميل محدد"}</small>
                      <small>الحالة: {project.status==="active"?"قيد التنفيذ":project.status==="completed"?"مكتمل":"مسودة"}</small>
                      {canViewPrivate && privateBudgetByProject.has(project.id) && <small>الميزانية: {privateBudgetByProject.get(project.id)?.toLocaleString("en-US")} {project.currency}</small>}
                    </div>
                  </article>)}
                </div>}
              </section>
            </div>
          </section>
        );
      })}

      <section id="tender-market" style={{marginTop:34,padding:24,borderRadius:22,background:"linear-gradient(135deg,#103b49,#176d70)",color:"#fff",boxShadow:"0 18px 42px #103b4924"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:14,flexWrap:"wrap",marginBottom:18}}>
          <div><span style={{fontSize:11,color:"#a8d9cf",fontWeight:800}}>ATBARA · OPEN TENDERS</span><h2 style={{margin:"7px 0",fontSize:25}}>سوق فرص المقاولات</h2><p style={{margin:0,color:"#d5e8e4",fontSize:13}}>منافسات مفتوحة من الشركات الرئيسية، متاحة لشركات المقاولات المسجلة.</p></div>
          <strong style={{fontSize:30}}>{openTenders.length}<small style={{display:"block",fontSize:11,fontWeight:500}}>فرصة متاحة</small></strong>
        </div>
        {tendersError?<p>تعذر تحميل المنافسات: {tendersError.message}</p>:!openTenders.length?<div style={{padding:20,border:"1px solid #ffffff30",borderRadius:14,color:"#d8e9e5"}}>لا توجد منافسات مفتوحة حالياً. ستظهر الفرص الجديدة هنا عند طرحها.</div>:<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,300px),1fr))",gap:14}}>
          {openTenders.map(t=><article key={t.task_id} style={{padding:17,borderRadius:15,background:"#ffffff",color:"#173b45"}}>
            <div style={{display:"flex",justifyContent:"space-between",gap:8,fontSize:11,color:"#26776d"}}><b>{t.trade_category||"أعمال عامة"}</b><span>{t.stage_name||"مرحلة تنفيذ"}</span></div>
            <h3 style={{margin:"12px 0 7px",fontSize:18}}>{t.task_name}</h3>
            <p style={{fontSize:12,lineHeight:1.8,color:"#667b80",minHeight:42}}>{t.specifications||"لا توجد مواصفات إضافية."}</p>
            <div style={{display:"flex",gap:14,flexWrap:"wrap",fontSize:11,margin:"12px 0",color:"#526b72"}}>
              <span>الكمية: <b>{money(t.quantity ?? 0)} {t.unit}</b></span><span>الميزانية: <b>{money(t.budget ?? 0)} {t.currency}</b></span>
              <span>الإغلاق: <b>{t.bid_deadline?new Date(t.bid_deadline).toLocaleString("ar"):"غير محدد"}</b></span>
            </div>
            <form action={submitTenderBid} style={{display:"grid",gap:9,borderTop:"1px solid #e5eeee",paddingTop:12}}>
              <input type="hidden" name="project_id" value={t.project_id}/><input type="hidden" name="task_id" value={t.task_id}/>
              <label style={{fontSize:12}}>الشركة المقدمة<select name="contractor_company_id" required style={{width:"100%",padding:9,border:"1px solid #d9e5e5",borderRadius:8,marginTop:5}}>{(companies||[]).filter(c=>c.id!==null).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                <label style={{fontSize:12}}>قيمة العرض<input name="amount" type="number" min="0.01" step="0.01" required style={{width:"100%",padding:9,border:"1px solid #d9e5e5",borderRadius:8,marginTop:5}}/></label>
                <label style={{fontSize:12}}>العملة<select name="currency" defaultValue={t.currency||"SDG"} style={{width:"100%",padding:9,border:"1px solid #d9e5e5",borderRadius:8,marginTop:5}}><option>SDG</option><option>USD</option><option>SAR</option></select></label>
              </div>
              <label style={{fontSize:12}}>مدة التنفيذ (يوم)<input name="duration_days" type="number" min="1" step="1" required style={{width:"100%",padding:9,border:"1px solid #d9e5e5",borderRadius:8,marginTop:5}}/></label>
              <label style={{fontSize:12}}>ملاحظات<textarea name="notes" rows={2} maxLength={2000} style={{width:"100%",padding:9,border:"1px solid #d9e5e5",borderRadius:8,marginTop:5}}/></label>
              <button type="submit" style={{padding:11,border:0,borderRadius:9,background:"#146b68",color:"#fff",fontWeight:800}}>إرسال عرض السعر ←</button>
            </form>
          </article>)}
        </div>}
      </section>
      <footer className="project-footer">© {new Date().getFullYear()} م. مهند الصادق محمد — عطبرة، السودان</footer>
    </main>
  );
}
