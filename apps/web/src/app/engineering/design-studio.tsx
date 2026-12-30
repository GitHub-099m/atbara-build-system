"use client";
import { useState, useTransition } from "react";
import { generateDesignImage } from "../components/actions";
const fieldStyle: React.CSSProperties = {display:"block",width:"100%",boxSizing:"border-box",marginTop:6,padding:10,border:"1px solid #d7dfd7",borderRadius:9,background:"#fbfcfa",font:"inherit"};
export default function DesignStudio() {
 const [room,setRoom]=useState("living"),[view,setView]=useState("3d"),[width,setWidth]=useState(6),[depth,setDepth]=useState(4.5),[tone,setTone]=useState("#d9c8aa");
 const [items,setItems]=useState({sofa:true,table:true,rug:true,plant:true}),[brief,setBrief]=useState(""),[message,setMessage]=useState(""),[imageUrl,setImageUrl]=useState(""),[model,setModel]=useState("");
 const [pending,startTransition]=useTransition(); const area=width*depth;
 const toggle=(key:keyof typeof items)=>setItems(old=>({...old,[key]:!old[key]}));
 function submit(){
  if(brief.trim().length<10){setMessage("اكتب وصفاً واضحاً للتصميم (10 أحرف على الأقل).");setImageUrl("");return;}
  const data=new FormData();data.set("room",room==="living"?"غرفة معيشة":room==="bedroom"?"غرفة نوم":"مطبخ");data.set("width",String(width));data.set("depth",String(depth));data.set("tone",tone);
  const names:Record<string,string>={sofa:"أريكة",table:"طاولة",rug:"سجادة",plant:"نبات داخلي"};data.set("furniture",Object.entries(items).filter(([,v])=>v).map(([k])=>names[k]).join("، "));data.set("brief",brief);
  setMessage("جارٍ إرسال طلب توليد الصورة إلى Gemini...");setImageUrl("");setModel("");
  startTransition(async()=>{try{const result=await generateDesignImage(data);if(result?.ok&&result.image?.startsWith("data:image/")){setImageUrl(result.image);setMessage(result.message||"تم توليد الصورة بنجاح.");setModel(result.model||"");}else{setImageUrl("");setMessage(result?.message||"لم تصل صورة مولّدة من Gemini. أعد المحاولة.");}}catch(error){setImageUrl("");setMessage(error instanceof Error?error.message:"حدث خطأ غير متوقع أثناء توليد الصورة. أعد المحاولة.");}});
 }
 return <section className="project-card detail-card" style={{marginTop:20,minWidth:0,overflow:"hidden"}}>
  <div className="section-title"><span className="section-icon">⌂</span><div><h3>رِواق | مساحة العمارة والتصميم</h3><p>أنشئ صورة واقعية أولية للتصميم الداخلي باستخدام مولّد الصور Gemini.</p></div></div>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,280px),1fr))",gap:16,minWidth:0}}>
   <div style={{background:"#edf1eb",borderRadius:16,padding:12,minWidth:0}}>
    <div style={{display:"flex",gap:8,justifyContent:"space-between",flexWrap:"wrap",marginBottom:12}}><strong>{room==="living"?"غرفة معيشة":room==="bedroom"?"غرفة نوم":"مطبخ"} · {area.toFixed(2)} م²</strong><div><button type="button" onClick={()=>setView("3d")}>معاينة فراغية</button> <button type="button" onClick={()=>setView("plan")}>مخطط علوي</button></div></div>
    {imageUrl?<img src={imageUrl} alt="صورة التصميم المولدة فعلياً بواسطة Gemini" style={{width:"100%",height:"auto",display:"block",borderRadius:12}}/>:<div>
     <svg viewBox="0 0 700 440" role="img" aria-label="معاينة تخطيطية وليست صورة ذكاء اصطناعي" style={{width:"100%",height:"auto",maxHeight:450,display:"block"}}>
      {view==="3d"?<><path d="M65 120L350 25L635 120L350 225Z" fill="#faf8f0" stroke="#8b9b8d" strokeWidth="3"/><path d="M65 120L350 225V410L65 305Z" fill={tone} stroke="#718678" strokeWidth="3"/><path d="M350 225L635 120V305L350 410Z" fill="#e8dfcf" stroke="#718678" strokeWidth="3"/><path d="M65 305L350 410L635 305L350 205Z" fill="#b99872" stroke="#718678" strokeWidth="3"/>{items.rug&&<path d="M180 315L350 250L510 310L340 380Z" fill="#e4d7bf" opacity=".9"/>}{items.sofa&&<path d="M190 260L320 215L420 255L290 305Z" fill="#657e6d" stroke="#405b49" strokeWidth="4"/>}{items.table&&<path d="M330 320L400 294L460 317L390 344Z" fill="#75573d"/>}{items.plant&&<g><path d="M530 260v50" stroke="#765d3c" strokeWidth="8"/><path d="M530 260q-45-50-55-10q10 25 55 10q40-48 55-12q-12 28-55 12" fill="#6c8a68"/><path d="M510 310h40l-5 24h-30Z" fill="#b98255"/></g>}</>:<><rect x="65" y="35" width="570" height="360" fill="#f5f0e6" stroke="#536e5a" strokeWidth="14"/>{items.rug&&<rect x="205" y="135" width="300" height="205" fill={tone} opacity=".7"/>}{items.sofa&&<rect x="230" y="160" width="240" height="95" rx="12" fill="#657e6d"/>}{items.table&&<rect x="310" y="275" width="95" height="40" rx="6" fill="#75573d"/>}{items.plant&&<circle cx="555" cy="320" r="25" fill="#6c8a68"/>}</>}
      <text x="350" y="430" textAnchor="middle" fill="#526458" fontSize="16">معاينة تخطيطية — ليست صورة مولّدة</text>
     </svg><p style={{fontSize:12,color:"#667568",margin:"8px 0 0"}}>هذه معاينة تخطيطية تفاعلية فقط. ستظهر الصورة الحقيقية هنا بعد نجاح توليد Gemini.</p>
    </div>}
   </div>
   <div style={{display:"grid",gap:12,alignContent:"start",minWidth:0}}>
    <div><strong>نوع الغرفة</strong><select value={room} onChange={e=>{const v=e.target.value;setRoom(v);setWidth(v==="bedroom"?4.5:v==="kitchen"?4:6);setDepth(v==="bedroom"?4:v==="kitchen"?3.5:4.5);}} style={fieldStyle}><option value="living">غرفة معيشة</option><option value="bedroom">غرفة نوم</option><option value="kitchen">مطبخ</option></select></div>
    <div><strong>العرض بالمتر</strong><input type="number" min="1" max="30" step=".1" value={width} onChange={e=>setWidth(Math.min(30,Math.max(1,Number(e.target.value)||1)))} style={fieldStyle}/></div>
    <div><strong>العمق بالمتر</strong><input type="number" min="1" max="30" step=".1" value={depth} onChange={e=>setDepth(Math.min(30,Math.max(1,Number(e.target.value)||1)))} style={fieldStyle}/></div>
    <div><strong>لون الجدران</strong><div style={{display:"flex",gap:8,marginTop:8,flexWrap:"wrap"}}>{["#d9c8aa","#e8e7dc","#d4e0d2","#d2d5d7"].map(c=><button key={c} type="button" aria-label={"اختيار اللون "+c} onClick={()=>setTone(c)} style={{width:34,height:34,borderRadius:50,background:c,border:tone===c?"3px solid #315744":"1px solid #bbb"}}/>)}</div></div>
    <div><strong>الأثاث</strong>{(["sofa","table","rug","plant"] as const).map((k,i)=><label key={k} style={{display:"flex",justifyContent:"space-between",gap:12,padding:"7px 0"}}>{["أريكة","طاولة","سجادة","نبات داخلي"][i]}<input type="checkbox" checked={items[k]} onChange={()=>toggle(k)}/></label>)}</div>
   </div>
  </div>
  <div style={{marginTop:16,display:"grid",gap:8,minWidth:0}}><strong>وصف التصميم المطلوب</strong><textarea rows={3} value={brief} onChange={e=>setBrief(e.target.value)} placeholder="مثلاً: غرفة معيشة عصرية بطابع سوداني، خامات طبيعية، إضاءة دافئة..." style={fieldStyle}/><button type="button" className="project-button" disabled={pending||brief.trim().length<10} onClick={submit}>{pending?"جارٍ توليد صورة التصميم...":"توليد صورة التصميم"}</button>{message&&<small role="status" aria-live="polite" style={{color:imageUrl?"#27623f":pending?"#526458":"#9a552b"}}>{message}{model?" · "+model:""}</small>}</div>
  <p style={{fontSize:12,color:"#78857b",marginBottom:0}}>الصورة المولّدة تصور بصري إرشادي وليست مخططاً هندسياً تنفيذياً. يجب مراجعة الأبعاد والمخططات هندسياً قبل التنفيذ.</p>
 </section>;
}
