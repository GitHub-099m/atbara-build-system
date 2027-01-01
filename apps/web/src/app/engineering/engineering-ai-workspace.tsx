"use client";
import { useState, useActionState } from "react";
import dynamic from "next/dynamic";
const EngineeringAiBoqPreview = dynamic(() => import("./engineering-ai-boq-preview"));
import { askCompanyAi, type AiActionState } from "../companies/ai-actions";
const initialState: AiActionState = { ok: false, message: "" };
function isValidBoqResponse(text: string) {
  try {
    const cleaned = text.replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, "").trim();
    const start = cleaned.indexOf("{"), end = cleaned.lastIndexOf("}");
    if (start < 0 || end <= start) return false;
    const data = JSON.parse(cleaned.slice(start, end + 1));
    return Array.isArray(data.items) && data.items.length > 0;
  } catch { return false; }
}
export default function EngineeringAiWorkspace({ companies, projects }: {
  companies: Array<{ id: string; name: string }>;
  projects: Array<{ id: string; company_id: string; name: string }>;
}) {
  const [state, action, pending] = useActionState(askCompanyAi, initialState);
  const [selectedCompanyId, setSelectedCompanyId] = useState(companies[0]?.id || "");
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const companyProjects = projects.filter(project => project.company_id === selectedCompanyId);
  const structured = state.ok && Boolean(state.text) && isValidBoqResponse(state.text || "");
  const expectsBoq = ["boq", "cost", "structural", "materials"].includes(state.taskCode || "");
  return (
    <section id="engineering-ai" className="project-card detail-card" style={{ marginTop: 18, border: "1px solid rgba(28,130,112,.28)" }}>
      <div className="section-title"><span className="section-icon">✦</span><div>
        <h3>المهندس الذكي · مساعد الحسابات الهندسية</h3>
        <p>Gemini وChatGPT وClaude لتحليل القياسات، إعداد جداول الكميات BOQ ومراجعة التكلفة.</p>
      </div></div>
      <div className="standards-notice" style={{ marginBottom: 14 }}>
        لا تُحسب كمية من مساحة إجمالية وحدها. أدخل الأبعاد والقياسات، وسيعرض المساعد المعادلات والبيانات الناقصة. راجع النتائج قبل اعتمادها.
      </div>
      <form action={action} className="project-form">
        <label>الشركة<select name="company_id" required value={selectedCompanyId} onChange={e => {
          setSelectedCompanyId(e.target.value);
          setSelectedProjectId("");
        }}>
          {companies.length === 0 && <option value="">لا توجد شركة مرتبطة بحسابك</option>}
          {companies.map(company => <option key={company.id} value={company.id}>{company.name}</option>)}
        </select></label>
        <label>المشروع المراد تحليله<select name="project_id" value={selectedProjectId} onChange={e => setSelectedProjectId(e.target.value)}>
          <option value="">لا تربط الطلب بمشروع محدد</option>
          {companyProjects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select></label>
        <label>نموذج الذكاء الاصطناعي<select name="provider" defaultValue="gemini">
          <option value="gemini">Gemini · Google</option><option value="openai">ChatGPT · OpenAI</option><option value="anthropic">Claude · Anthropic</option>
        </select></label>
        <label>نوع المهمة<select name="engineering_task" defaultValue="boq">
          <option value="boq">إعداد جدول كميات BOQ</option><option value="cost">تحليل التكلفة والتسعير</option>
          <option value="structural">حصر العناصر الإنشائية</option><option value="materials">حساب احتياجات المواد</option>
          <option value="review">مراجعة حسابات أو جدول كميات</option><option value="method">شرح معادلة أو طريقة حصر</option>
        </select></label>
        <label>بيانات المشروع والقياسات والأسعار المتاحة<textarea name="prompt" required minLength={10} maxLength={4000} rows={6}
          placeholder="مثال: قاعدة منفصلة أبعادها 2.0 × 2.0 × 0.5 متر. احسب حجم الخرسانة، وبيّن المعادلة والوحدة والبيانات الناقصة."
          style={{ width: "100%", resize: "vertical", lineHeight: 1.9 }} /></label>
        <button className="project-button" type="submit" disabled={pending || !selectedCompanyId}>{pending ? "جارٍ التحليل الهندسي..." : "تحليل وحساب بواسطة النموذج المختار ←"}</button>
      </form>
      {state.message && <p role="status" style={{ marginTop: 14, color: state.ok ? "#16785f" : "#a43d35", lineHeight: 1.8 }}>{state.message}</p>}
      {state.ok && state.text && structured && <EngineeringAiBoqPreview key={state.text} text={state.text} companyId={state.companyId || ""} projectId={state.projectId || ""} />}
      {state.ok && state.text && !expectsBoq && (
        <article className="project-item" style={{ display: "block", marginTop: 14, whiteSpace: "pre-wrap", lineHeight: 1.95, overflowWrap: "anywhere" }}>
          <strong>{state.provider === "openai" ? "ChatGPT" : state.provider === "anthropic" ? "Claude" : "Gemini"} · {state.model}</strong>
          <p style={{ marginTop: 10 }}>{state.text}</p>
          <small>نتيجة استشارية أولية؛ تحقق من المعادلات والوحدات والأسعار والمخططات بواسطة مهندس مختص قبل الاعتماد أو التنفيذ.</small>
        </article>
      )}
      {state.ok && state.text && expectsBoq && !structured && (
        <p role="status" className="standards-notice" style={{ marginTop: 12 }}>
          لم يُرجع النموذج جدول كميات منسقاً صالحاً للتحرير والحفظ. لم نعرض النص الخام حتى لا يُفهم على أنه جدول معتمد. أعد الطلب مع تحديد الأبعاد والوحدات، أو اختر مهمة المراجعة لعرض تحليل نصي.
        </p>
      )}
      <small style={{ display: "block", marginTop: 12, opacity: .75 }}>تطبق صلاحيات الشركة وحد الاستخدام الحالي (15 طلباً لكل ساعة). مفاتيح API تبقى في الخادم ولا تظهر في المتصفح.</small>
    </section>
  );
}
