import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { acceptInvitation } from "@/app/companies/actions";

export default async function AcceptInvitationPage({searchParams}:{searchParams:Promise<{token?:string}>}) {
 const {token=""}=await searchParams;const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();
 return <main className="project-shell" dir="rtl"><section className="project-card" style={{maxWidth:620,margin:"8vh auto"}}><span className="project-eyebrow">ATBARA · TEAM INVITATION</span><h1>قبول دعوة الانضمام</h1>{!token?<p>رابط الدعوة غير مكتمل.</p>:!user?<><p>سجّل الدخول بالبريد الإلكتروني الذي استلم الدعوة، ثم افتح الرابط مرة أخرى.</p><Link href="/login" className="project-button">تسجيل الدخول</Link></>:<><p>الحساب الحالي: {user.email}</p><p>سيتم ربط حسابك بالشركة بالدور المحدد في الدعوة.</p><form action={acceptInvitation}><input type="hidden" name="token" value={token}/><button className="project-button">قبول الدعوة والانضمام ←</button></form></>}</section></main>;
}
