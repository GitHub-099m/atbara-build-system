"use server";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const num=(v:FormDataEntryValue|null,fallback=0)=>{const n=Number(v??fallback);return Number.isFinite(n)?n:fallback;};

export async function createEngineeringEstimate(formData:FormData){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user) redirect("/login");
 const companyId=String(formData.get("company_id")||"");
 const projectId=String(formData.get("project_id")||"")||null;
 const title=String(formData.get("title")||"").trim();
 const area=num(formData.get("built_area"));
 const floors=num(formData.get("floors"),1);
 const waste=num(formData.get("waste"),5);
 const currency=String(formData.get("currency")||"SDG");
 if(!companyId||title.length<2||area<=0||floors<1||!Number.isInteger(floors)||waste<0||waste>100) throw new Error("راجع اسم التقدير والمساحة والطوابق ونسبة الهالك.");
 const rates={concreteM3PerM2:num(formData.get("concrete_rate"),0.18),cementTonPerM2:num(formData.get("cement_rate"),0.12),blockUnitsPerM2:num(formData.get("block_rate"),12.5)};
 const prices={concreteM3:num(formData.get("concrete_price")),cementTon:num(formData.get("cement_price")),blockUnit:num(formData.get("block_price"))};
 if(Object.values(rates).some(v=>v<=0)||Object.values(prices).some(v=>v<0)) throw new Error("معدلات الكميات يجب أن تكون موجبة والأسعار لا تقل عن صفر.");
 const factor=1+waste/100;
 const quantities={concreteM3:area*rates.concreteM3PerM2*factor,cementTons:area*rates.cementTonPerM2*factor,blockUnits:Math.ceil(area*rates.blockUnitsPerM2*factor)};
 const items=[
  {code:"CONCRETE",description:"الخرسانة",unit:"م³",quantity:quantities.concreteM3,unit_price:prices.concreteM3,total:quantities.concreteM3*prices.concreteM3,formula:"المساحة المبنية × معدل الخرسانة × معامل الهالك",basis:"معدل إدخال تقديري لكل متر مربع؛ يلزم ضبطه وفق العناصر والمخططات"},
  {code:"CEMENT",description:"الأسمنت",unit:"طن",quantity:quantities.cementTons,unit_price:prices.cementTon,total:quantities.cementTons*prices.cementTon,formula:"المساحة المبنية × معدل الأسمنت × معامل الهالك",basis:"معدل استهلاك تقديري؛ يتغير حسب الخلطات والمواصفات"},
  {code:"BLOCK",description:"البلوك",unit:"حبة",quantity:quantities.blockUnits,unit_price:prices.blockUnit,total:quantities.blockUnits*prices.blockUnit,formula:"المساحة المبنية × معدل البلوك × معامل الهالك ثم التقريب لأعلى",basis:"معدل وحدات تقديري؛ يعتمد الحصر الدقيق على أطوال وارتفاعات الحوائط والفتحات"}
 ];
 const subtotal=items.reduce((s,x)=>s+x.total,0);
 const payload={built_area_m2:area,floors,rates,prices,waste_percent:waste,quantities,items,disclaimer:"تقدير أولي توضيحي وليس حصرًا إنشائيًا معتمدًا أو مستند شراء أو تنفيذ. يجب مراجعة المخططات والمواصفات بواسطة مهندس مختص."};
 const {data:membership}=await supabase.from("company_members").select("company_id").eq("company_id",companyId).eq("user_id",user.id).maybeSingle();
 if(!membership) throw new Error("لا تملك عضوية في الشركة المحددة.");
 if(projectId){const {data:project}=await supabase.from("projects").select("id").eq("id",projectId).eq("company_id",companyId).maybeSingle();if(!project) throw new Error("المشروع المحدد لا يتبع هذه الشركة.");}
 const {error}=await supabase.from("estimates").insert({company_id:companyId,project_id:projectId,title,description:"تقدير كميات أولي حسب المساحة ومعدلات الإدخال",items:payload,subtotal,tax:0,total:subtotal,currency,status:"draft",created_by:user.id});
 if(error) throw new Error(error.message);
 revalidatePath("/engineering");
 redirect("/engineering?saved=1");
}
