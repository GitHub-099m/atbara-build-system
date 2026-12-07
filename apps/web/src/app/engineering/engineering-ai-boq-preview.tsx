"use client";

import { useMemo, useState } from "react";
import { saveAiEngineeringEstimate } from "./ai-estimate-actions";

type BoqItem = {
  item_name: string;
  formula: string;
  inputs: string;
  quantity: number;
  unit: string;
  unit_price: number;
  assumptions: string;
};

function parseBoq(text: string): BoqItem[] {
  const cleaned = text.replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return [];
  try {
    const data = JSON.parse(cleaned.slice(start, end + 1));
    if (!Array.isArray(data.items)) return [];
    return data.items.slice(0, 100).map((item: Record<string, unknown>) => ({
      item_name: String(item.item_name || ""),
      formula: String(item.formula || ""),
      inputs: String(item.inputs || ""),
      quantity: Number.isFinite(Number(item.quantity)) && Number(item.quantity) >= 0 ? Number(item.quantity) : 0,
      unit: String(item.unit || ""),
      unit_price: Number.isFinite(Number(item.unit_price)) && Number(item.unit_price) >= 0 ? Number(item.unit_price) : 0,
      assumptions: String(item.assumptions || ""),
    }));
  } catch {
    return [];
  }
}

export default function EngineeringAiBoqPreview({
  text, companyId, projectId,
}: { text: string; companyId: string; projectId: string }) {
  const initial = useMemo(() => parseBoq(text), [text]);
  const [items, setItems] = useState<BoqItem[]>(initial);
  const total = items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const fmt = (value: number) => new Intl.NumberFormat("ar-SD", { maximumFractionDigits: 2 }).format(value);

  if (!items.length) return null;

  const update = (index: number, key: keyof BoqItem, value: string) => {
    setItems(current => current.map((item, i) => i === index
      ? { ...item, [key]: key === "quantity" || key === "unit_price" ? Math.max(0, Number(value) || 0) : value }
      : item));
  };

  return (
    <section className="project-card detail-card" style={{ marginTop: 14 }}>
      <div className="section-title"><span className="section-icon">▤</span><div>
        <h3>معاينة جدول الكميات المستخرج</h3>
        <p>راجع البنود وعدّل الكميات والأسعار؛ الإجماليات يعاد حسابها محلياً.</p>
      </div></div>
      <div className="boq-table-wrap"><table className="boq-table">
        <thead><tr><th>البند</th><th>الكمية</th><th>الوحدة</th><th>سعر الوحدة</th><th>الإجمالي</th><th>المعادلة والمدخلات والافتراضات</th></tr></thead>
        <tbody>{items.map((item, index) => <tr key={index}>
          <td><input aria-label="اسم البند" value={item.item_name} onChange={e => update(index, "item_name", e.target.value)} /></td>
          <td><input aria-label="الكمية" type="number" min="0" step="0.001" value={item.quantity} onChange={e => update(index, "quantity", e.target.value)} /></td>
          <td><input aria-label="الوحدة" value={item.unit} onChange={e => update(index, "unit", e.target.value)} /></td>
          <td><input aria-label="سعر الوحدة" type="number" min="0" step="0.01" value={item.unit_price} onChange={e => update(index, "unit_price", e.target.value)} /></td>
          <td>{fmt(item.quantity * item.unit_price)}</td>
          <td><strong>{item.formula || "—"}</strong><small>{item.inputs}</small><small>{item.assumptions}</small></td>
        </tr>)}</tbody>
        <tfoot><tr><th colSpan={4}>الإجمالي التقديري بعد التعديل</th><th>{fmt(total)}</th><th>قبل الاعتماد والمراجعة الهندسية</th></tr></tfoot>
      </table></div>
      <form action={saveAiEngineeringEstimate} className="project-form" style={{ marginTop: 16 }}>
        <input type="hidden" name="company_id" value={companyId} />
        <input type="hidden" name="project_id" value={projectId} />
        <input type="hidden" name="items" value={JSON.stringify(items)} />
        <label>عنوان التقدير<input name="title" required minLength={2} maxLength={160} defaultValue="حصر كميات بمساعدة الذكاء الاصطناعي" /></label>
        <label>عملة التقدير<select name="currency" defaultValue="SDG"><option value="SDG">جنيه سوداني (SDG)</option><option value="USD">دولار أمريكي (USD)</option><option value="SAR">ريال سعودي (SAR)</option></select></label>
        <button className="project-button" type="submit">اعتماد المراجعة وحفظ كمسودة ←</button>
      </form>
      <p className="standards-notice" style={{ marginTop: 12 }}>الحفظ ينشئ مسودة فقط. يعاد التحقق من الصلاحيات والبنود وحساب الإجمالي على الخادم. لا يُعد التقدير اعتماداً هندسياً أو مستند شراء أو تنفيذ؛ يلزم تدقيق مهندس مختص.</p>
    </section>
  );
}
