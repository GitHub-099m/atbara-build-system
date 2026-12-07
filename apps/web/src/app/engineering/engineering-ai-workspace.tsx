"use client";

import { useActionState } from "react";
import EngineeringAiBoqPreview from "./engineering-ai-boq-preview";
import { askCompanyAi, type AiActionState } from "../companies/ai-actions";

const initialState: AiActionState = { ok: false, message: "" };

export default function EngineeringAiWorkspace({ companies, projects }: { companies: Array<{ id: string; name: string }>; projects: Array<{ id: string; company_id: string; name: string }> }) {
  const [state, action, pending] = useActionState(askCompanyAi, initialState);
  return (
    <section id="engineering-ai" className="project-card detail-card" style={{ marginTop: 18, border: "1px solid rgba(28,130,112,.28)" }}>
      <div className="section-title"><span className="section-icon">✦</span><div>
        <h3>المهندس الذكي · مساعد الحسابات الهندسية</h3>
        <p>Gemini وChatGPT وClaude لتحليل القياسات، إعداد جداول الكميات BOQ ومراجعة التكلفة.</p>
      </div></div>
      <div className="standards-notice" style={{ marginBottom: 14 }}>
        يساعد النموذج في التحليل وصياغة الحصر، بينما تنفذ أدوات الحصر الرقمية الحسابات المحددة. لن تُحفظ أي نتيجة تلقائياً؛ راجعها قبل نقلها إلى جداول الحصر والتسعير.
      </div>
      <form action={action} className="project-form">
        <label>الشركة<select name="company_id" required defaultValue={companies[0]?.id || ""}>
          {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
        </select></label>
        <label>المشروع المراد تحليله<select name="project_id" defaultValue=""><option value="">سياق الشركة بالكامل</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
        <label>نموذج الذكاء الاصطناعي<select name="provider" defaultValue="gemini">
          <option value="gemini">Gemini · Google</option><option value="openai">ChatGPT · OpenAI</option><option value="anthropic">Claude · Anthropic</option>
        </select></label>
        <label>نوع المهمة<select name="engineering_task" defaultValue="boq">
          <option value="boq">إعداد جدول كميات BOQ</option><option value="cost">تحليل التكلفة والتسعير</option>
          <option value="structural">حصر العناصر الإنشائية</option><option value="materials">حساب احتياجات المواد</option>
          <option value="review">مراجعة حسابات أو جدول كميات</option><option value="method">شرح معادلة أو طريقة حصر</option>
        </select></label>
        <label>بيانات المشروع والقياسات والأسعار المتاحة<textarea name="prompt" required minLength={10} maxLength={4000} rows={6}
          placeholder="مثال: مبنى سكني في عطبرة، إجمالي المساحة 360 م²، طابقان. أريد حصر الخرسانة للقواعد والأعمدة والكمرات والبلاطات. اذكر الأبعاد والأسعار المتاحة. وضّح المعادلات والوحدات والافتراضات والبيانات الناقصة."
          style={{ width: "100%", resize: "vertical", lineHeight: 1.9 }} /></label>
        <button className="project-button" type="submit" disabled={pending}>{pending ? "جارٍ التحليل الهندسي..." : "تحليل وحساب بواسطة النموذج المختار ←"}</button>
      </form>
      {state.message && <p role="status" style={{ marginTop: 14, color: state.ok ? "#16785f" : "#a43d35", lineHeight: 1.8 }}>{state.message}</p>}
      {state.ok && state.text && <EngineeringAiBoqPreview key={state.text} text={state.text} companyId={state.companyId || ""} projectId={state.projectId || ""} />}
      {state.ok && state.text && <article className="project-item" style={{ display: "block", marginTop: 14, whiteSpace: "pre-wrap", lineHeight: 1.95, overflowWrap: "anywhere" }}>
        <strong>{state.provider === "openai" ? "ChatGPT" : state.provider === "anthropic" ? "Claude" : "Gemini"} · {state.model}</strong>
        <p style={{ marginTop: 10 }}>{state.text}</p>
        <small>نتيجة استشارية أولية؛ تحقق من المعادلات والوحدات والأسعار والمخططات بواسطة مهندس مختص قبل الاعتماد أو التنفيذ.</small>
      </article>}
      <small style={{ display: "block", marginTop: 12, opacity: .75 }}>تطبق صلاحيات الشركة وحد الاستخدام الحالي (15 طلباً لكل ساعة). مفاتيح API تبقى في الخادم ولا تظهر في المتصفح.</small>
    </section>
  );
}
