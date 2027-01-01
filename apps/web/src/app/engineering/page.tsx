import Link from "next/link";
import EngineeringAiWorkspace from "./engineering-ai-workspace";
import CadWorkspace from "./cad-workspace";
import { createClient } from "@/lib/supabase/server";
import { createEngineeringEstimate } from "./actions";
import { createStructuralTakeoffEstimate } from "./structural-actions";
import { createTradeTakeoffEstimate } from "./trade-actions";
import { updateEstimatePricing } from "./pricing-actions";
import { createTasksFromEstimate } from "../projects/[id]/execution/actions";

const fmt=(n:number)=>new Intl.NumberFormat("ar-SD",{maximumFractionDigits:2}).format(Number(n||0));
export default async function EngineeringPage({searchParams}:{searchParams:Promise<{saved?:string;project_id?:string}>}){
 const params=await searchParams;
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="project-shell" dir="rtl"><section className="project-card"><h1>الحسابات الهندسية</h1><p>سجّل الدخول للوصول إلى الحصر والتقديرات.</p><Link className="project-button" href="/login">تسجيل الدخول</Link></section></main>;
 const {data:memberships,error}=await supabase.from("company_members").select("company_id,role").eq("user_id",user.id);
 const ids=[...new Set((memberships||[]).map(m=>m.company_id))];
 const [{data:rawCompanies},{data:projects},{data:estimates}]=await Promise.all([
  ids.length?supabase.from("companies").select("id,name").in("id",ids):Promise.resolve({data:[]}),
  ids.length?supabase.from("projects").select("id,company_id,name,built_area,floors,currency").in("company_id",ids).order("created_at",{ascending:false}):Promise.resolve({data:[]}),
  ids.length?supabase.from("estimates").select("id,company_id,project_id,title,items,subtotal,total,currency,status,created_at").in("company_id",ids).order("created_at",{ascending:false}).limit(30):Promise.resolve({data:[]})
 ]);
 const companies=rawCompanies||[]; const companyList=companies;
 const projectIds=(projects||[]).map(p=>p.id);
 const {data:stages}=projectIds.length?await supabase.from("project_stages").select("id,project_id,name").in("project_id",projectIds):{data:[]};
 const projectsByCompany=new Map((projects||[]).map(p=>[p.id,p.name]));
 return <main className="project-shell" dir="rtl">
 <header className="project-header"><Link href="/" className="project-brand"><span className="project-logo">ع</span><span>ATBARA BUILD SYSTEM<small>الحسابات الهندسية وحصر الكميات</small></span></Link><Link href="/projects" className="project-link">المشاريع ←</Link></header>
 <section className="project-hero"><span className="project-eyebrow">ENGINEERING & BOQ</span><h1>الحسابات الهندسية</h1><p>أنشئ تقديراً أولياً للكميات والتكلفة، واحفظه ضمن الشركة أو المشروع لمراجعته واعتماده.</p><div className="project-shape shape-one"></div><div className="project-shape shape-two"></div></section>
 <nav className="engineering-quick-actions" aria-label="اختصارات الحسابات الهندسية">
  <Link href="#basic-estimate" className="engineering-action engineering-action-primary"><span>▦</span><strong>تقدير سريع</strong><small>كميات وتكلفة أولية</small></Link>
  <Link href="#structural-takeoff" className="engineering-action"><span>⌖</span><strong>الحصر الإنشائي</strong><small>قواعد وأعمدة وكمرات</small></Link>
  <Link href="#trade-takeoff" className="engineering-action"><span>⌂</span><strong>حصر التخصصات</strong><small>سباكة وكهرباء وتشطيبات</small></Link>
  <Link href="#estimate-records" className="engineering-action"><span>▤</span><strong>سجل التقديرات</strong><small>المحفوظ والترحيل</small></Link>
 </nav>
 <EngineeringAiWorkspace companies={companies.map(c=>({id:c.id,name:c.name}))} projects={(projects||[]).map(p=>({id:p.id,company_id:p.company_id,name:p.name}))}/>
 <section id="cad-workspace" className="project-card detail-card" style={{marginTop:18}}><div className="section-title"><span className="section-icon">⌗</span><div><h3>قارئ المخططات الهندسية DXF</h3><p>افتح ملف DXF محلياً، اعرض طبقاته، قِس الأطوال والمساحات، واستخرج حصرًا أولياً للمراجعة.</p></div></div><CadWorkspace companies={companies.map(c=>({id:c.id,name:c.name}))} projects={(projects||[]).map(p=>({id:p.id,name:p.name,company_id:p.company_id}))} /></section>
 {params.saved&&<section className="project-card" style={{marginBottom:18}}>تم حفظ التقدير بنجاح ضمن سجلات الشركة.</section>}
 {!companyList.length?<section className="project-card"><h3>لا توجد شركة مرتبطة بحسابك</h3><p>أنشئ شركة أولاً أو اطلب دعوة من مالك الشركة.</p><Link href="/companies" className="project-button">إدارة الشركات ←</Link></section>:<>
 <section id="basic-estimate" className="project-card detail-card"><div className="section-title"><span className="section-icon">▦</span><div><h3>إنشاء تقدير كميات جديد</h3><p>القيم الافتراضية للمعدلات توضيحية ويمكن تعديلها حسب المخططات والمواصفات.</p></div></div>
 <form action={createEngineeringEstimate} className="project-form">
 <label>الشركة<select name="company_id" required defaultValue={companies[0].id}>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <label>المشروع المرتبط (اختياري)<select name="project_id" defaultValue={params.project_id || ""}><option value="">تقدير مستقل</option>{(projects||[]).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <label>عنوان التقدير<input name="title" required minLength={2} defaultValue="تقدير كميات مبنى" placeholder="مثال: تقدير مبنى سكني"/></label>
 <label>إجمالي المساحة المبنية (م²)<input name="built_area" type="number" min="0.01" step="0.01" required placeholder="مثال: 180"/></label>
 <label>عدد الطوابق<input name="floors" type="number" min="1" step="1" required defaultValue="2"/></label>
 <label>نسبة الهالك (%)<input name="waste" type="number" min="0" max="100" step="0.1" defaultValue="5"/></label>
 <div className="detail-row"><strong>معدلات تقديرية لكل متر مربع</strong><span>يمكن تعديلها</span></div>
 <label>خرسانة (م³ / م²)<input name="concrete_rate" type="number" min="0.001" step="0.001" defaultValue="0.18"/></label>
 <label>أسمنت (طن / م²)<input name="cement_rate" type="number" min="0.001" step="0.001" defaultValue="0.12"/></label>
 <label>بلوك (حبة / م²)<input name="block_rate" type="number" min="0.001" step="0.1" defaultValue="12.5"/></label>
 <div className="detail-row"><strong>أسعار الوحدة</strong><span>أدخل أسعار السوق الحالية</span></div>
 <label>سعر الخرسانة / م³<input name="concrete_price" type="number" min="0" step="0.01" defaultValue="0"/></label>
 <label>سعر الأسمنت / طن<input name="cement_price" type="number" min="0" step="0.01" defaultValue="0"/></label>
 <label>سعر البلوك / حبة<input name="block_price" type="number" min="0" step="0.01" defaultValue="0"/></label>
 <label>العملة<select name="currency" defaultValue="SDG"><option value="SDG">جنيه سوداني SDG</option><option value="USD">دولار أمريكي USD</option><option value="SAR">ريال سعودي SAR</option></select></label>
 <button className="project-button">حساب وحفظ التقدير الهندسي ←</button>
 </form></section>
 <section className="project-stats"><article className="stat-card"><span>المشاريع المرتبطة</span><strong>{projects?.length||0}</strong></article><article className="stat-card"><span>التقديرات المحفوظة</span><strong>{estimates?.length||0}</strong></article><article className="stat-card"><span>العملة الافتراضية</span><strong>SDG</strong></article></section>
 <section id="estimate-records" className="project-card detail-card"><div className="section-title"><span className="section-icon">▤</span><div><h3>سجل التقديرات الهندسية</h3><p>آخر التقديرات المسجلة في شركاتك.</p></div></div>
 {(estimates||[]).length?<div className="project-list">{estimates!.map((e,i)=><article className="project-item" key={e.id}><span className="project-number">{String(i+1).padStart(2,"0")}</span><div className="project-item-info"><strong>{e.title}</strong><small>{projectsByCompany.get(e.project_id||"")||"تقدير مستقل"} · {new Date(e.created_at).toLocaleDateString("ar-SD")}</small><small>{fmt(Number(e.total||0))} {e.currency||"SDG"} · {e.status==="draft"?"مسودة":e.status}</small>{(e.items as {built_area_m2?:number;floors?:number;waste_percent?:number}|null)?.built_area_m2 && <small>المساحة: {fmt(Number((e.items as {built_area_m2?:number}).built_area_m2))} م² · الطوابق: {Number((e.items as {floors?:number}).floors||0)} · الهالك: {fmt(Number((e.items as {waste_percent?:number}).waste_percent||0))}%</small>}{e.project_id && stages?.some(s=>s.project_id===e.project_id) && Array.isArray((e.items as {items?:unknown[]}|null)?.items) && <form action={createTasksFromEstimate} className="project-form" style={{marginTop:12,padding:12,background:"#f2f7f8",borderRadius:12}}><input type="hidden" name="project_id" value={e.project_id}/><input type="hidden" name="estimate_id" value={e.id}/><label>ترحيل بنود الحصر إلى خطة التنفيذ<select name="stage_id" required defaultValue=""><option value="" disabled>اختر مرحلة التنفيذ</option>{(stages||[]).filter(s=>s.project_id===e.project_id).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><button className="project-button">إنشاء أعمال من بنود الحصر ←</button><small>ينشئ عملاً لكل بند مع الكمية والوحدة والتكلفة ومعادلة الحصر، ولا يكرر الترحيل.</small></form>}{Array.isArray((e.items as {items?:unknown[]}|null)?.items) && <><form id={`pricing-${e.id}`} action={updateEstimatePricing} className="boq-pricing-form"><input type="hidden" name="estimate_id" value={e.id}/><strong>تسعير بنود الحصر</strong><span>أدخل سعر الوحدة لكل بند ثم احفظ لإعادة حساب الإجماليات.</span><button className="project-button" type="submit">حفظ الأسعار وحساب الإجمالي ←</button></form><div className="boq-table-wrap"><table className="boq-table"><thead><tr><th>البند</th><th>الوحدة</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th><th>معادلة الحصر وأساس التقدير</th></tr></thead><tbody>{((e.items as {items:Array<{description?:string;unit?:string;quantity?:number;unit_price?:number;total?:number;formula?:string;basis?:string}>}).items).map((item,j)=><tr key={j}><td>{item.description||"بند"}</td><td>{item.unit||"—"}</td><td>{fmt(Number(item.quantity||0))}</td><td><input form={`pricing-${e.id}`} name={`price_${j}`} type="number" min="0" step="0.01" required defaultValue={Number(item.unit_price||0)} aria-label={`سعر وحدة ${item.description||j+1}`}/></td><td>{fmt(Number(item.total||0))}</td><td><strong>{item.formula||"—"}</strong><small>{item.basis||"أساس تقديري غير معتمد"}</small></td></tr>)}</tbody></table></div></>}</div></article>)}</div>:<p>لا توجد تقديرات محفوظة حتى الآن.</p>}</section>
 </>}
 <section className="project-card standards-panel" style={{marginTop:18}}>
  <div className="section-title"><span className="section-icon">⌘</span><div><h3>مرجعيات الأكواد والمواصفات الهندسية</h3><p>مرجع واضح لكل نوع من الحسابات، مع الفصل بين قواعد القياس والحصر ومتطلبات التصميم الإنشائي.</p></div></div>
  <div className="standards-grid">
   <article><strong>ACI 318</strong><span>الخرسانة الإنشائية المسلحة — مرجع تصميم ومتانة وتفاصيل، وليس معادلة حصر كميات بحد ذاته.</span></article>
   <article><strong>ASCE 7</strong><span>الأحمال وتركيباتها — يتطلب تحديد موقع المشروع وفئته وظروفه.</span></article>
   <article><strong>EN 1992 / Eurocode 2</strong><span>تصميم المنشآت الخرسانية، مع مراعاة الملحق الوطني المعتمد.</span></article>
   <article><strong>EN 1991 / Eurocode 1</strong><span>الأحمال على المنشآت وتأثيراتها.</span></article>
   <article><strong>RICS NRM · POMI · CESMM</strong><span>قواعد قياس وحصر الأعمال وتكوين بنود جداول الكميات حسب نوع المشروع.</span></article>
   <article><strong>ISO 80000</strong><span>الكميات والوحدات والاتساق في التعبير عن القياسات.</span></article>
  </div>
  <div className="standards-notice"><strong>حالة التطبيق الحالية:</strong> تستخدم أدوات الحصر الحالية معادلات كمية أولية ووحدات قياس ومراجع عامة. لم يتم بعد ربط كل بند برقم إصدار وبند كود تم التحقق منه، كما أن التصميم الإنشائي والتحقق من الأحمال والمقاومة والخدمة غير منفذ تلقائياً. لا تعتبر النتائج اعتماداً كودياً أو بديلاً عن مراجعة المهندس المختص.</div>
 </section>
 <section className="project-card" style={{marginTop:18}}><h3>ملاحظة هندسية مهمة</h3><p>هذا الإصدار يقدم تقديراً أولياً مبسطاً للخرسانة والأسمنت والبلوك فقط. لا يغني عن المخططات الإنشائية والمعمارية، ولا يتضمن الحديد أو الحفر أو التشطيبات أو العمالة أو المعدات. يجب مراجعة الكميات والأسعار بواسطة مهندس مختص قبل اعتمادها.</p></section>

 <section id="structural-takeoff" className="project-card detail-card" style={{marginTop:18}}>
  <div className="section-title"><span className="section-icon">⌖</span><div><h3>الحصر التفصيلي للعناصر الإنشائية</h3><p>حساب كميات هندسية من أبعاد العناصر المدخلة، مع إظهار معادلة كل بند وأساس القياس.</p></div></div>
  <form action={createStructuralTakeoffEstimate} className="project-form">
   <label>الشركة<select name="company_id" required defaultValue={companies[0].id}>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <label>المشروع<select name="project_id" defaultValue=""><option value="">حصر مستقل</option>{(projects||[]).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
   <label>عنوان الحصر<input name="title" required minLength={2} defaultValue="حصر العناصر الإنشائية - المرحلة الأولى"/></label>
   <label>نسبة الهالك %<input name="waste_percent" type="number" min="0" max="100" step="0.5" defaultValue="5"/></label>
   <div className="detail-row"><strong>القواعد المنفصلة</strong><span>اترك العدد صفراً عند عدم الاستخدام</span></div>
   <label>عدد القواعد<input name="foundation_count" type="number" min="0" step="1" defaultValue="0"/></label>
   <label>الطول م<input name="foundation_length" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>العرض م<input name="foundation_width" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>السمك م<input name="foundation_thickness" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <div className="detail-row"><strong>الأعمدة</strong><span>مقطع مستطيل</span></div>
   <label>عدد الأعمدة<input name="column_count" type="number" min="0" step="1" defaultValue="0"/></label>
   <label>عرض العمود م<input name="column_width" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>عمق العمود م<input name="column_depth" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>ارتفاع العمود م<input name="column_height" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <div className="detail-row"><strong>الكمرات</strong><span>حصر الحجم والشدة الجانبية والسفلية</span></div>
   <label>عدد الكمرات<input name="beam_count" type="number" min="0" step="1" defaultValue="0"/></label>
   <label>عرض الكمرة م<input name="beam_width" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>عمق الكمرة م<input name="beam_depth" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>طول الكمرة م<input name="beam_length" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <div className="detail-row"><strong>البلاطات</strong><span>حجم الخرسانة ومساحة الشدة السفلية</span></div>
   <label>عدد البلاطات<input name="slab_count" type="number" min="0" step="1" defaultValue="0"/></label>
   <label>مساحة البلاطة م²<input name="slab_area" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>سمك البلاطة م<input name="slab_thickness" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <div className="detail-row"><strong>حديد التسليح من جدول القص والثني</strong><span>لا يتم تصميم التسليح تلقائياً</span></div>
   <label>قطر السيخ مم<input name="bar_diameter" type="number" min="0" step="1" defaultValue="16"/></label>
   <label>إجمالي أطوال الأسياخ م<input name="bar_total_length" type="number" min="0" step="0.1" defaultValue="0"/></label>
   <label>العملة<select name="currency" defaultValue="SDG"><option value="SDG">جنيه سوداني SDG</option><option value="USD">دولار USD</option><option value="SAR">ريال سعودي SAR</option></select></label>
   <button className="project-button">احسب الحصر واحفظ جدول الكميات ←</button>
  </form>
  <p>المعادلات: حجم الخرسانة = العدد × الأبعاد. وزن الحديد النظري = إجمالي الطول × (القطر² ÷ 162). الشدات محسوبة للأوجه الموضحة في أساس كل بند. لا تشمل هذه النسخة خصم الفتحات أو معالجة تقاطعات العناصر تلقائياً.</p>
 </section>
\n
 <section id="trade-takeoff" className="project-card detail-card trade-workspace" style={{marginTop:20}}>
  <div className="section-title"><span className="section-icon">⌂</span><div><h3>حصر بقية تخصصات المشروع</h3><p>المباني والتشطيبات والسباكة والكهرباء والتكييف والأعمال الخارجية في سجل BOQ موحد.</p></div></div>
  <div className="trade-intro"><strong>مساحة عمل متعددة التخصصات</strong><span>أدخل القياسات الإجمالية المتاحة؛ البنود التي تتركها صفراً لن تظهر في جدول الكميات.</span></div>
  <form action={createTradeTakeoffEstimate} className="project-form trade-form">
   <label>الشركة<select name="company_id" required defaultValue={companies[0].id}>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <label>المشروع<select name="project_id" defaultValue=""><option value="">حصر مستقل</option>{(projects||[]).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
   <label>عنوان الحصر<input name="title" required defaultValue="حصر الأعمال المعمارية والخدمات"/></label>
   <label>نسبة الهالك %<input name="trade_waste" type="number" min="0" max="100" step="0.5" defaultValue="5"/></label>
   <div className="trade-group"><span>01</span><div><strong>المباني والطوب والبلوك</strong><small>صافي مساحة الحوائط وعدد الوحدات التقديري</small></div></div>
   <label>إجمالي طول الحوائط م<input name="masonry_length" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>ارتفاع الحوائط م<input name="masonry_height" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>مساحة الفتحات م²<input name="masonry_openings" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>عدد البلوك/م²<input name="masonry_units_rate" type="number" min="0" step="0.1" defaultValue="12.5"/></label>
   <div className="trade-group"><span>02</span><div><strong>البياض والمحارة</strong><small>المساحات الصافية بعد خصم الفتحات</small></div></div>
   <label>مساحة الحوائط م²<input name="plaster_area" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>مساحة الفتحات م²<input name="plaster_openings" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <div className="trade-group"><span>03</span><div><strong>الأرضيات والتكسية والدهانات والعزل</strong><small>تدخل المساحات المقاسة لكل نطاق عمل</small></div></div>
   <label>مساحة الأرضيات والبلاط م²<input name="tile_area" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>مساحة الدهان م²<input name="paint_area" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>مساحة العزل م²<input name="waterproof_area" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <div className="trade-group"><span>04</span><div><strong>السباكة وشبكات المياه والصرف</strong><small>الأطوال حسب المسارات والأعداد حسب جدول التجهيزات</small></div></div>
   <label>مواسير مياه باردة م ط<input name="cold_pipe" type="number" min="0" step="0.1" defaultValue="0"/></label>
   <label>مواسير مياه ساخنة م ط<input name="hot_pipe" type="number" min="0" step="0.1" defaultValue="0"/></label>
   <label>مواسير صرف وتهوية م ط<input name="drain_pipe" type="number" min="0" step="0.1" defaultValue="0"/></label>
   <label>أدوات صحية وتجهيزات عدد<input name="plumbing_fixtures" type="number" min="0" step="1" defaultValue="0"/></label>
   <div className="trade-group"><span>05</span><div><strong>الكهرباء</strong><small>نقاط الإنارة والقوى ولوحات التوزيع</small></div></div>
   <label>نقاط الإنارة<input name="lighting_points" type="number" min="0" step="1" defaultValue="0"/></label>
   <label>نقاط المقابس والقوى<input name="socket_points" type="number" min="0" step="1" defaultValue="0"/></label>
   <label>لوحات التوزيع<input name="distribution_boards" type="number" min="0" step="1" defaultValue="0"/></label>
   <div className="trade-group"><span>06</span><div><strong>الأبواب والنوافذ والزجاج</strong><small>يراجع كل نوع ومقاس بجدول الفتحات</small></div></div>
   <label>عدد الأبواب<input name="doors_count" type="number" min="0" step="1" defaultValue="0"/></label>
   <label>عدد النوافذ<input name="windows_count" type="number" min="0" step="1" defaultValue="0"/></label>
   <label>مساحة الزجاج م²<input name="glazing_area" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <div className="trade-group"><span>07</span><div><strong>التكييف والتهوية</strong><small>عدد الوحدات ومساحة مجاري الهواء</small></div></div>
   <label>وحدات التكييف<input name="ac_units" type="number" min="0" step="1" defaultValue="0"/></label>
   <label>مساحة مجاري الهواء م²<input name="duct_area" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <div className="trade-group"><span>08</span><div><strong>الأعمال الخارجية</strong><small>الرصف والسور، مع حصر طبقاتهما كبنود مستقلة لاحقاً</small></div></div>
   <label>مساحة الرصف والإنترلوك م²<input name="paving_area" type="number" min="0" step="0.01" defaultValue="0"/></label>
   <label>طول السور م ط<input name="fence_length" type="number" min="0" step="0.1" defaultValue="0"/></label>
   <label>العملة<select name="currency" defaultValue="SDG"><option value="SDG">جنيه سوداني SDG</option><option value="USD">دولار USD</option><option value="SAR">ريال سعودي SAR</option></select></label>
   <button className="project-button">احسب واحفظ جدول كميات التخصصات ←</button>
  </form>
  <p className="trade-note">هذا الإصدار يحول القياسات المدخلة إلى بنود BOQ أولية. لا يحسب تصميم شبكات السباكة أو الأحمال الكهربائية أو سعات التكييف أو تفاصيل أنظمة الحريق. يجب تفصيل الأقطار والمواد والمقاسات والمواصفات وجداول المعدات والاختبارات قبل التسعير والشراء والتنفيذ.</p>
 </section>
\n <footer className="project-footer">© {new Date().getFullYear()} م. مهند الصادق محمد — عطبرة، السودان</footer>
 </main>;
}
