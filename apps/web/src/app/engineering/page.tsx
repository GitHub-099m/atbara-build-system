import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createEngineeringEstimate } from "./actions";
import { createTasksFromEstimate } from "../projects/[id]/execution/actions";

const fmt=(n:number)=>new Intl.NumberFormat("ar-SD",{maximumFractionDigits:2}).format(Number(n||0));
export default async function EngineeringPage({searchParams}:{searchParams:Promise<{saved?:string}>}){
 const params=await searchParams;
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return <main className="project-shell" dir="rtl"><section className="project-card"><h1>الحسابات الهندسية</h1><p>سجّل الدخول للوصول إلى الحصر والتقديرات.</p><Link className="project-button" href="/login">تسجيل الدخول</Link></section></main>;
 const {data:memberships,error}=await supabase.from("company_members").select("company_id,role").eq("user_id",user.id);
 const ids=[...new Set((memberships||[]).map(m=>m.company_id))];
 const [{data:companies},{data:projects},{data:estimates}]=await Promise.all([
  ids.length?supabase.from("companies").select("id,name").in("id",ids):Promise.resolve({data:[]}),
  ids.length?supabase.from("projects").select("id,company_id,name,built_area,floors,currency").in("company_id",ids).order("created_at",{ascending:false}):Promise.resolve({data:[]}),
  ids.length?supabase.from("estimates").select("id,company_id,project_id,title,items,subtotal,total,currency,status,created_at").in("company_id",ids).order("created_at",{ascending:false}).limit(30):Promise.resolve({data:[]})
 ]);
 const projectIds=(projects||[]).map(p=>p.id);
 const {data:stages}=projectIds.length?await supabase.from("project_stages").select("id,project_id,name").in("project_id",projectIds):{data:[]};
 const projectsByCompany=new Map((projects||[]).map(p=>[p.id,p.name]));
 return <main className="project-shell" dir="rtl">
 <header className="project-header"><Link href="/" className="project-brand"><span className="project-logo">ع</span><span>ATBARA BUILD SYSTEM<small>الحسابات الهندسية وحصر الكميات</small></span></Link><Link href="/projects" className="project-link">المشاريع ←</Link></header>
 <section className="project-hero"><span className="project-eyebrow">ENGINEERING & BOQ</span><h1>الحسابات الهندسية</h1><p>أنشئ تقديراً أولياً للكميات والتكلفة، واحفظه ضمن الشركة أو المشروع لمراجعته واعتماده.</p><div className="project-shape shape-one"></div><div className="project-shape shape-two"></div></section>
 {params.saved&&<section className="project-card" style={{marginBottom:18}}>تم حفظ التقدير بنجاح ضمن سجلات الشركة.</section>}
 {!companies?.length?<section className="project-card"><h3>لا توجد شركة مرتبطة بحسابك</h3><p>أنشئ شركة أولاً أو اطلب دعوة من مالك الشركة.</p><Link href="/companies" className="project-button">إدارة الشركات ←</Link></section>:<>
 <section className="project-card detail-card"><div className="section-title"><span className="section-icon">▦</span><div><h3>إنشاء تقدير كميات جديد</h3><p>القيم الافتراضية للمعدلات توضيحية ويمكن تعديلها حسب المخططات والمواصفات.</p></div></div>
 <form action={createEngineeringEstimate} className="project-form">
 <label>الشركة<select name="company_id" required defaultValue={companies[0].id}>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
 <label>المشروع المرتبط (اختياري)<select name="project_id" defaultValue=""><option value="">تقدير مستقل</option>{(projects||[]).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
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
 <section className="project-card detail-card"><div className="section-title"><span className="section-icon">▤</span><div><h3>سجل التقديرات الهندسية</h3><p>آخر التقديرات المسجلة في شركاتك.</p></div></div>
 {(estimates||[]).length?<div className="project-list">{estimates!.map((e,i)=><article className="project-item" key={e.id}><span className="project-number">{String(i+1).padStart(2,"0")}</span><div className="project-item-info"><strong>{e.title}</strong><small>{projectsByCompany.get(e.project_id||"")||"تقدير مستقل"} · {new Date(e.created_at).toLocaleDateString("ar-SD")}</small><small>{fmt(Number(e.total||0))} {e.currency||"SDG"} · {e.status==="draft"?"مسودة":e.status}</small>{(e.items as {built_area_m2?:number;floors?:number;waste_percent?:number}|null)?.built_area_m2 && <small>المساحة: {fmt(Number((e.items as {built_area_m2?:number}).built_area_m2))} م² · الطوابق: {Number((e.items as {floors?:number}).floors||0)} · الهالك: {fmt(Number((e.items as {waste_percent?:number}).waste_percent||0))}%</small>}{e.project_id && stages?.some(s=>s.project_id===e.project_id) && Array.isArray((e.items as {items?:unknown[]}|null)?.items) && <form action={createTasksFromEstimate} className="project-form" style={{marginTop:12,padding:12,background:"#f2f7f8",borderRadius:12}}><input type="hidden" name="project_id" value={e.project_id}/><input type="hidden" name="estimate_id" value={e.id}/><label>ترحيل بنود الحصر إلى خطة التنفيذ<select name="stage_id" required defaultValue=""><option value="" disabled>اختر مرحلة التنفيذ</option>{(stages||[]).filter(s=>s.project_id===e.project_id).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><button className="project-button">إنشاء أعمال من بنود الحصر ←</button><small>ينشئ عملاً لكل بند مع الكمية والوحدة والتكلفة ومعادلة الحصر، ولا يكرر الترحيل.</small></form>}{Array.isArray((e.items as {items?:unknown[]}|null)?.items) && <div className="boq-table-wrap"><table className="boq-table"><thead><tr><th>البند</th><th>الوحدة</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th><th>معادلة الحصر وأساس التقدير</th></tr></thead><tbody>{((e.items as {items:Array<{description?:string;unit?:string;quantity?:number;unit_price?:number;total?:number;formula?:string;basis?:string}>}).items).map((item,j)=><tr key={j}><td>{item.description||"بند"}</td><td>{item.unit||"—"}</td><td>{fmt(Number(item.quantity||0))}</td><td>{fmt(Number(item.unit_price||0))}</td><td>{fmt(Number(item.total||0))}</td><td><strong>{item.formula||"—"}</strong><small>{item.basis||"أساس تقديري غير معتمد"}</small></td></tr>)}</tbody></table></div>}</div></article>)}</div>:<p>لا توجد تقديرات محفوظة حتى الآن.</p>}</section>
 </>}
 <section className="project-card" style={{marginTop:18}}><h3>ملاحظة هندسية مهمة</h3><p>هذا الإصدار يقدم تقديراً أولياً مبسطاً للخرسانة والأسمنت والبلوك فقط. لا يغني عن المخططات الإنشائية والمعمارية، ولا يتضمن الحديد أو الحفر أو التشطيبات أو العمالة أو المعدات. يجب مراجعة الكميات والأسعار بواسطة مهندس مختص قبل اعتمادها.</p></section>
 <footer className="project-footer">© {new Date().getFullYear()} م. مهند الصادق محمد — عطبرة، السودان</footer>
 </main>;
}
