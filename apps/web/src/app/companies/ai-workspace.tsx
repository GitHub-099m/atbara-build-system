"use client";

import { useActionState } from "react";
import { askCompanyAi, type AiActionState } from "./ai-actions";

const initialState: AiActionState = { ok: false, message: "" };

export default function AiWorkspace({
  companyId,
  companyName,
}: {
  companyId: string;
  companyName: string;
}) {
  const [state, action, pending] = useActionState(askCompanyAi, initialState);

  return (
    <section className="project-card" style={{ marginBottom: 20, border: "1px solid rgba(28,130,112,.25)" }}>
      <div className="section-title">
        <span className="section-icon">✦</span>
        <div>
          <h3>مساعد الذكاء الاصطناعي</h3>
          <p>مساحة مساعدة مركزية لشركة {companyName}</p>
        </div>
      </div>

      <div role="note" style={{ margin: "12px 0", padding: "12px 14px", borderRadius: 10, background: "rgba(28,130,112,.07)", lineHeight: 1.8 }}>
        <strong>إعداد الخدمة:</strong> Gemini متاح عبر مفتاح المنصة المحفوظ في الخادم. لا يُطلب من أعضاء الشركة إدخال مفاتيح API شخصية، وتبقى المفاتيح خارج المتصفح.
      </div>

      <form action={action} className="project-form">
        <input type="hidden" name="company_id" value={companyId} />
        <label>
          نموذج الذكاء الاصطناعي
          <select name="provider" defaultValue="gemini">
            <option value="gemini">Gemini · Google</option>
            <option value="openai">ChatGPT · OpenAI</option>
            <option value="anthropic">Claude · Anthropic</option>
          </select>
        </label>
        <label>
          ما الذي تريد المساعدة فيه؟
          <textarea
            name="prompt"
            required
            minLength={1}
            maxLength={4000}
            rows={4}
            placeholder="مثال: راجع خطة تنفيذ المشروع وحدد المخاطر الهندسية التي ينبغي على المهندس التحقق منها..."
            style={{ width: "100%", resize: "vertical", lineHeight: 1.8 }}
          />
        </label>
        <button className="project-button" type="submit" disabled={pending}>
          {pending ? "جارٍ إعداد الإجابة..." : "إرسال إلى المساعد ←"}
        </button>
      </form>

      {state.message && (
        <p role="status" style={{ marginTop: 14, color: state.ok ? "#16785f" : "#a43d35", lineHeight: 1.8 }}>
          {state.message}
        </p>
      )}
      {state.ok && state.text && (
        <article
          className="project-item"
          style={{ display: "block", marginTop: 14, whiteSpace: "pre-wrap", lineHeight: 1.9, overflowWrap: "anywhere" }}
        >
          <strong>
            {state.provider === "openai" ? "ChatGPT" : state.provider === "anthropic" ? "Claude" : "Gemini"} · {state.model}
          </strong>
          <p style={{ marginTop: 10 }}>{state.text}</p>
          <small>مخرجات استشارية للمراجعة، وليست اعتماداً هندسياً أو أمراً لتنفيذ تغييرات تلقائية.</small>
        </article>
      )}
      <small style={{ display: "block", marginTop: 12, opacity: 0.75 }}>
        بيانات الطلب لا تُحفظ في سجل الاستخدام؛ يسجل النظام المزود وحالة الطلب فقط لأغراض الحماية ومراقبة الاستهلاك.
      </small>
    </section>
  );
}
