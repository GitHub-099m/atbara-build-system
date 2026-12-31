
import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { createStage, createTask, updateTaskDetails, updateTaskProgress, updateContractorTaskProgress } from "./actions";
import { createTenderTask, submitTenderBid, awardTenderBid, withdrawTenderBid } from "./tender-actions";
import styles from "./execution.module.css";

const categories = ["الأعمال الصحية والسباكة","الأعمال الكهربائية","الحفر والردم","الخرسانة والهيكل الإنشائي","المباني والبلوك","اللياسة والمحارة","الأرضيات والسيراميك","الدهانات والتشطيبات","العزل المائي والحراري","الألمنيوم والزجاج","النجارة والأبواب","التكييف والتهوية","مكافحة الحريق","المصاعد","الأعمال الخارجية واللاندسكيب","أعمال أخرى"];
const units = ["م²","م³","م طولي","عدد","حبة","نقطة","طقم","مقطوعية","كجم","طن"];
const number = (v:number) => new Intl.NumberFormat("ar",{maximumFractionDigits:2}).format(Number(v||0));
const field: React.CSSProperties = {width:"100%",padding:10,border:"1px solid #d7e2e8",borderRadius:9,background:"#fff",font:"inherit",boxSizing:"border-box"};
const btn: React.CSSProperties = {padding:"11px 16px",border:0,borderRadius:9,background:"#164d63",color:"#fff",font:"inherit",fontWeight:700,cursor:"pointer"};

export default async function ExecutionPage({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const {data:project}=await supabase.from("projects").select("id,name,company_id,currency").eq("id",id).maybeSingle();
  if(!project) notFound();
  const {data:membership}=await supabase.from("company_members").select("role").eq("company_id",project.company_id).eq("user_id",user.id).maybeSingle();
  const canManage=!!membership&&["owner","admin","manager"].includes(membership.role);
  const isOwner=canManage;
  const {data:projectAssignment}=membership && ["engineer","supervisor"].includes(membership.role)
    ? await supabase.from("project_members").select("id").eq("project_id",id).eq("user_id",user.id).maybeSingle()
    : {data:null};
  const isAssignedStaff=!!projectAssignment;
  const canBid=!membership || membership.role==="contractor";
  const [{data:stages},{data:tasks,error:tasksError},{data:contractors},{data:myMemberships}] = await Promise.all([
    supabase.from("project_stages").select("*").eq("project_id",id).order("sort_order"),
    supabase.from("project_tasks").select("*").eq("project_id",id).order("created_at"),
    isOwner ? supabase.from("project_contractors").select("contractor_company_id").eq("project_id",id).eq("status","accepted") : Promise.resolve({data:[] as {contractor_company_id:string}[]}),
    supabase.from("company_members").select("company_id").eq("user_id",user.id)
  ]);
  const stageList=stages||[];
  const taskList=tasks||[];
  const contractorIds=(contractors||[]).map(x=>x.contractor_company_id);
  const companyIds=[...new Set((myMemberships||[]).map(x=>x.company_id))];
  const {data:companies}=companyIds.length?await supabase.from("companies").select("id,name").in("id",companyIds):{data:[]};
  const names=new Map((companies||[]).map(c=>[c.id,c.name]));
  const {data:bids}=isOwner?await supabase.from("project_task_bids").select("id,task_id,contractor_company_id,amount,currency,duration_days,notes,status").eq("project_id",id):{data:[]};
  const {data:comparison}=isOwner?await supabase.rpc("get_project_task_bid_comparison",{p_project_id:id}):{data:[]};
  const progress=taskList.length?Math.round(taskList.reduce((s,t)=>s+Number(t.progress||0),0)/taskList.length):0;
  const completed=taskList.filter(t=>Number(t.progress)===100).length;
  const budget=taskList.reduce((s,t)=>s+Number(t.budget||0),0);
  const openTasks=taskList.filter(t=>t.bidding_status==="open"&&!t.assigned_company_id&&(!t.bid_deadline||new Date(t.bid_deadline).getTime()>Date.now()));
  const assignedTasks=taskList.filter(t=>!isOwner&&!!t.assigned_company_id&&companyIds.includes(t.assigned_company_id)&&t.bidding_status==="awarded");
  const ownBidCompanies=companyIds.filter(cid=>cid!==project.company_id);
  const {data:ownBids}=ownBidCompanies.length?await supabase.from("project_task_bids").select("id,task_id,status,amount,currency,duration_days").eq("project_id",id).in("contractor_company_id",ownBidCompanies):{data:[]};

  return <main className={styles.page} dir="rtl">
    <header className={styles.header}><Link href={"/projects/"+id} className={styles.back}>← العودة إلى المشروع</Link><div className={styles.brand}><span className={styles.logo}>ع</span><span>عطبرة<small>لإدارة مشاريع البناء</small></span></div></header>
    <section className={styles.hero}><div className={styles.orbit}/><span className={styles.kicker}>إدارة ومتابعة الأعمال</span><h1>تنفيذ المشروع</h1><p>{project.name}</p><div className={styles.heroFoot}><span>مراحل التنفيذ والمنافسات وعروض المقاولين</span><span className={styles.heroTag}>منصة عطبرة</span></div></section>
    {isOwner&&<section className={styles.stats}>
      <article className={styles.stat}><span>نسبة الإنجاز الكلية</span><strong>{number(progress)}<small>%</small></strong><div className={styles.track}><i style={{width:progress+"%"}}/></div></article>
      <article className={styles.stat}><span>مراحل المشروع</span><strong>{number(stageList.length)}</strong><small>مرحلة مسجلة</small></article>
      <article className={styles.stat}><span>الأعمال المكتملة</span><strong>{number(completed)} <small>/ {number(taskList.length)}</small></strong><small>عمل مكتمل</small></article>
      <article className={styles.stat}><span>إجمالي الميزانيات</span><strong className={styles.money}>{number(budget)}</strong><small>{project.currency||"SDG"}</small></article>
    </section>}

    {canManage&&<section className={styles.panel} style={{marginBottom:22}}>
      <div className={styles.panelHead}><div><span className={styles.kickerDark}>01 / المراحل</span><h2>إضافة مرحلة جديدة</h2><p>قسّم المشروع إلى مراحل تنفيذ واضحة.</p></div><b className={styles.symbol}>＋</b></div>
      <form action={createStage} className={styles.form}><input type="hidden" name="project_id" value={id}/><label>اسم المرحلة<input name="name" placeholder="مثال: أعمال التأسيس" required/></label><label>وصف المرحلة<textarea name="description" rows={2}/></label><button className={styles.primary}>إضافة المرحلة ←</button></form>
    </section>}

    <section className={styles.stages}>
      <div className={styles.sectionHead}><div><span className={styles.kickerDark}>02 / خطة العمل</span><h2>{isOwner?"مراحل التنفيذ والأعمال":isAssignedStaff?"الأعمال في المشروع المسند إليك":"بنود مطروحة للمنافسة"}</h2><p>{isOwner?"تابع الأعمال ونسب الإنجاز أو اطرح بنوداً للمقاولين.":isAssignedStaff?"استعرض مراحل المشروع والأعمال المسندة إليك دون بيانات الميزانية أو أدوات الإدارة.":"قدّم عرض شركتك على أي بند مفتوح."}</p></div><span className={styles.count}>{number(isOwner||isAssignedStaff?stageList.length:openTasks.length)} {isOwner||isAssignedStaff?"مراحل":"بنود مفتوحة"}</span></div>
      {tasksError&&<p className={styles.error}>تعذر تحميل الأعمال: {tasksError.message}</p>}
      {(isOwner||isAssignedStaff)&&stageList.map((stage,index)=>{
        const items=taskList.filter(t=>t.stage_id===stage.id);
        return <article className={styles.stage} key={stage.id}>
          <div className={styles.stageHead}><div className={styles.stageName}><b>{String(index+1).padStart(2,"0")}</b><div><h3>{stage.name}</h3><p>{stage.description||"لا يوجد وصف"}</p></div></div><span className={styles.status}>{stage.status}</span></div>
          <div className={styles.taskHeading}><h4>الأعمال التابعة للمرحلة</h4><span>{number(items.length)} أعمال</span></div>
          {items.map(task=><div className={styles.task} key={task.id}>
            <div className={styles.taskTitle}><strong>{task.name}</strong><span>{task.trade_category||"عمل عام"}</span></div>
            <p className={styles.muted}>{task.specifications||task.description||"لا توجد مواصفات إضافية"}</p>
            <div className={styles.meta}><span>الكمية<b>{task.quantity??"—"} {task.unit||""}</b></span>{isOwner&&<span>الميزانية<b>{number(task.budget)} {project.currency||"SDG"}</b></span>}<span>التنفيذ<b>{task.execution_mode==="direct"?"مباشر":"مقاول فرعي"}</b></span></div>
            {canManage&&<form action={updateTaskProgress} className={styles.update}><input type="hidden" name="project_id" value={id}/><input type="hidden" name="task_id" value={task.id}/><label>نسبة الإنجاز %<input name="progress" type="number" min="0" max="100" defaultValue={task.progress} required/></label><button className={styles.secondary}>حفظ التحديث</button></form>}
            {canManage&&Number(task.progress||0)===0&&!["open","awarded"].includes(task.bidding_status)&&!(bids||[]).some(b=>b.task_id===task.id)&&<details className={styles.add} style={{marginTop:10}}><summary>✎ تعديل بيانات العمل</summary><form action={updateTaskDetails} className={styles.form}><input type="hidden" name="project_id" value={id}/><input type="hidden" name="task_id" value={task.id}/><label>اسم العمل<input name="name" defaultValue={task.name} required maxLength={160}/></label><label>وصف العمل<textarea name="description" rows={2} defaultValue={task.description||""}/></label><div className={styles.formCols}><label>التخصص<select name="trade_category" defaultValue={task.trade_category||""}><option value="">عمل عام</option>{task.trade_category&&!categories.includes(task.trade_category)&&<option value={task.trade_category}>{task.trade_category}</option>}{categories.map(c=><option key={c} value={c}>{c}</option>)}</select></label><label>الكمية<input name="quantity" type="number" min="0.001" step="0.001" defaultValue={task.quantity??""}/></label><label>الوحدة<select name="unit" defaultValue={task.unit||""}><option value="">غير محددة</option>{units.map(u=><option key={u} value={u}>{u}</option>)}</select></label><label>الميزانية<input name="budget" type="number" min="0" step="0.01" defaultValue={task.budget??0}/></label></div><label>المواصفات<textarea name="specifications" rows={3} defaultValue={task.specifications||""} disabled={String(task.specifications||"").startsWith("estimate:")}/></label>{String(task.specifications||"").startsWith("estimate:")&&<small>مواصفات هذا البند مرتبطة بسجل الحصر الأصلي، لذلك تبقى محمية من التغيير.</small>}<button className={styles.primary}>حفظ تعديل العمل ←</button></form></details>}
            {task.bidding_status==="open"&&<div style={{marginTop:8,color:"#18765f",fontWeight:700}}>مفتوح للمنافسة · {(bids||[]).filter(b=>b.task_id===task.id).length} عروض</div>}
            {canManage&&<div style={{marginTop:12}}>{(bids||[]).filter(b=>b.task_id===task.id&&["pending","accepted"].includes(b.status)).map(b=>{const rank=(comparison||[]).find((c: any)=>c.task_id===b.task_id&&c.contractor_company_id===b.contractor_company_id&&c.currency===b.currency);return <div key={b.id} style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap",padding:"8px 0",borderTop:"1px solid #e5ecef"}}><span>{rank?"الترتيب "+rank.rank_in_currency+" · ":""}{names.get(b.contractor_company_id)||"شركة مقاولات"} — <b>{number(b.amount)} {b.currency}</b> — {b.duration_days} يوم ({b.status}){rank&&rank.within_budget!==null?(rank.within_budget?" · ضمن الميزانية":" · أعلى من الميزانية"):""}</span>{b.status==="pending"&&<form action={awardTenderBid}><input type="hidden" name="project_id" value={id}/><input type="hidden" name="bid_id" value={b.id}/><button style={btn}>اعتماد العرض</button></form>}</div>})}</div>}
          </div>)}
          {canManage&&<details className={styles.add}><summary>＋ إضافة عمل إلى المرحلة</summary><form action={createTask} className={styles.form}><input type="hidden" name="project_id" value={id}/><input type="hidden" name="stage_id" value={stage.id}/><label>اسم العمل<input name="name" required placeholder="مثال: أعمال الحفر"/></label><label>وصف العمل<textarea name="description" rows={2}/></label><div className={styles.formCols}><label>طريقة التنفيذ<select name="execution_mode" defaultValue="direct"><option value="direct">تنفيذ مباشر</option><option value="subcontractor">مقاول فرعي</option></select></label><label>الميزانية<input name="budget" type="number" min="0" defaultValue="0"/></label></div><label>المقاول الفرعي<select name="assigned_company_id" defaultValue=""><option value="">اختر المقاول</option>{(companies||[]).filter(c=>contractorIds.includes(c.id)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button className={styles.primary}>إضافة العمل ←</button></form></details>}
        </article>
      })}
      {isOwner&&!stageList.length&&<div className={styles.empty}><h3>أضف المرحلة الأولى</h3><p>بعد إضافة المرحلة يمكنك تسجيل بنود المشروع وطرحها للمنافسة.</p></div>}
      {canBid&&openTasks.map(task=><article className={styles.stage} key={task.id}><span className={styles.kickerDark}>{task.trade_category||"أعمال عامة"}</span><h3>{task.name}</h3><p className={styles.muted}>{task.specifications||task.description}</p><div className={styles.meta}><span>الكمية<b>{task.quantity} {task.unit}</b></span><span>الميزانية التقديرية<b>{number(task.budget)} {project.currency||"SDG"}</b></span><span>إغلاق المنافسة<b>{task.bid_deadline?new Date(task.bid_deadline).toLocaleString("ar"):"غير محدد"}</b></span></div>{(ownBids||[]).filter(b=>b.task_id===task.id).map(b=><div key={b.id} style={{marginTop:12,padding:10,background:"#f1f7f8",borderRadius:9}}><b>عرض شركتك:</b> {number(b.amount)} {b.currency} · {b.duration_days} يوم · {b.status}{b.status==="pending"&&<form action={withdrawTenderBid} style={{marginTop:8}}><input type="hidden" name="project_id" value={id}/><input type="hidden" name="bid_id" value={b.id}/><button className={styles.secondary}>سحب العرض</button></form>}</div>)}{ownBidCompanies.length>0&&!(ownBids||[]).some(b=>b.task_id===task.id)&&<form action={submitTenderBid} className={styles.form} style={{marginTop:14}}><input type="hidden" name="project_id" value={id}/><input type="hidden" name="task_id" value={task.id}/><label>الشركة المقدمة<select name="contractor_company_id" style={field}>{ownBidCompanies.map(cid=><option key={cid} value={cid}>{names.get(cid)||"شركتي"}</option>)}</select></label><div className={styles.formCols}><label>قيمة العرض<input name="amount" type="number" min="0.01" step="0.01" required style={field}/></label><label>العملة<select name="currency" style={field}><option>SDG</option><option>USD</option><option>SAR</option></select></label><label>مدة التنفيذ (يوم)<input name="duration_days" type="number" min="1" required style={field}/></label></div><label>ملاحظات<textarea name="notes" rows={2}/></label><button className={styles.primary}>إرسال عرض السعر ←</button></form>}</article>)}
      {canBid&&assignedTasks.length>0&&<section className={styles.panel} style={{marginTop:20}}>
        <div className={styles.panelHead}><div><span className={styles.kickerDark}>04 / الأعمال المسندة</span><h2>الأعمال المعتمدة لشركتك</h2><p>حدّث نسبة الإنجاز للأعمال التي تم ترسيتها على شركتك.</p></div><b className={styles.symbol}>✓</b></div>
        <div className={styles.form}>{assignedTasks.map(task=><article key={task.id} className={styles.stage}>
          <div className={styles.taskTitle}><strong>{task.name}</strong><span>عمل مسند لشركتك</span></div>
          <p className={styles.muted}>{task.specifications||task.description||"لا توجد مواصفات إضافية"}</p>
          <div className={styles.meta}><span>الكمية<b>{task.quantity??"—"} {task.unit||""}</b></span><span>الميزانية المعتمدة<b>{number(task.budget)} {project.currency||"SDG"}</b></span><span>الإنجاز الحالي<b>{number(task.progress)}%</b></span></div>
          <form action={updateContractorTaskProgress} className={styles.update}>
            <input type="hidden" name="project_id" value={id}/><input type="hidden" name="task_id" value={task.id}/>
            <label>نسبة الإنجاز الجديدة %<input name="progress" type="number" min="0" max="100" defaultValue={task.progress} required/></label>
            <button className={styles.secondary}>إرسال تحديث الإنجاز</button>
          </form>
        </article>)}</div>
      </section>}
      {canBid&&!openTasks.length&&!assignedTasks.length&&<div className={styles.empty}><h3>لا توجد أعمال متاحة حالياً</h3><p>ستظهر هنا المنافسات المفتوحة والأعمال التي تم إسنادها إلى شركتك.</p></div>}
    </section>

    {canManage&&<section className={styles.panel} style={{marginTop:24}}>
      <div className={styles.panelHead}><div><span className={styles.kickerDark}>03 / المنافسات</span><h2>طرح بند جديد للمقاولين</h2><p>حدد نوع العمل والكمية والمواصفات والموعد النهائي لاستقبال العروض.</p></div><b className={styles.symbol}>٪</b></div>
      <form action={createTenderTask} className={styles.form}><input type="hidden" name="project_id" value={id}/>
        <div className={styles.formCols}><label>المرحلة<select name="stage_id" required style={field}>{stageList.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>نوع الأعمال<select name="trade_category" style={field}>{categories.map(c=><option key={c}>{c}</option>)}</select></label></div>
        <label>اسم البند<input name="name" required placeholder="مثال: تمديد شبكة تغذية المياه" style={field}/></label>
        <div className={styles.formCols}><label>الكمية<input name="quantity" type="number" min="0.001" step="0.001" required style={field}/></label><label>الوحدة<select name="unit" style={field}>{units.map(u=><option key={u}>{u}</option>)}</select></label><label>الميزانية التقديرية<input name="budget" type="number" min="0" defaultValue="0" style={field}/></label></div>
        <label>موعد إغلاق المنافسة<input name="bid_deadline" type="datetime-local" style={field}/></label>
        <label>المواصفات ونطاق العمل<textarea name="specifications" rows={3} style={field} placeholder="المواد والمقاسات ومعايير الجودة وما يشمله السعر..."/></label>
        <button className={styles.primary}>نشر البند للمنافسة ←</button>
      </form>
    </section>}
    <footer className={styles.footer}>عطبرة لإدارة مشاريع البناء <span>•</span> إدارة دقيقة وتنفيذ أوضح</footer>
  </main>;
}
