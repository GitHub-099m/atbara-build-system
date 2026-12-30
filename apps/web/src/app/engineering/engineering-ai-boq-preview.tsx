"use client";
import { useEffect, useMemo, useState } from "react";
import { saveAiEngineeringEstimate } from "./ai-estimate-actions";

type BoqItem = { item_name: string; formula: string; inputs: string; quantity: number; unit: string; unit_price: number; assumptions: string };
const ALLOWED_UNITS = ["م3", "م²", "م2", "م", "عدد", "كجم", "طن", "لتر", "م³"];

function parseBoq(text: string): BoqItem[] {
  const cleaned = text.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("تنسيق JSON غير مكتمل.");
  const data: unknown = JSON.parse(cleaned.slice(start, end + 1));
  if (!data || typeof data !== "object" || !Array.isArray((data as { items?: unknown }).items)) throw new Error("لم يتم العثور على قائمة بنود صحيحة.");
  const rows = (data as { items: unknown[] }).items;
  if (!rows.length || rows.length > 100) throw new Error("جدول البنود فارغ أو يتجاوز 100 بند.");
  return rows.map((raw, index) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("البند " + (index + 1) + " غير صالح.");
    const x = raw as Record<string, unknown>;
    const name = typeof x.item_name === "string" ? x.item_name.trim() : "";
    const unit = typeof x.unit === "string" ? x.unit.trim() : "";
    if (!name || name.length > 180) throw new Error("اسم البند " + (index + 1) + " غير صالح.");
    if (!ALLOWED_UNITS.includes(unit)) throw new Error("وحدة البند " + name + " غير معتمدة: " + unit);
    if (typeof x.quantity !== "number" || !Number.isFinite(x.quantity) || x.quantity <= 0 || x.quantity > 1e12) throw new Error("كمية البند " + name + " غير محسوبة أو غير صالحة. راجع القياسات قبل الحفظ.");
    if (typeof x.unit_price !== "number" || !Number.isFinite(x.unit_price) || x.unit_price < 0 || x.unit_price > 1e12) throw new Error("سعر البند " + name + " غير صالح.");
    return { item_name: name, formula: String(x.formula || ""), inputs: String(x.inputs || ""), quantity: x.quantity, unit, unit_price: x.unit_price, assumptions: String(x.assumptions || "") };
  });
}

export default function EngineeringAiBoqPreview({ text, companyId, projectId }: { text: string; companyId: string; projectId: string }) {
  const parsed = useMemo(() => {
    try { return { items: parseBoq(text), error: "" }; }
    catch (e) { return { items: [] as BoqItem[], error: e instanceof Error ? e.message : "تعذر قراءة جدول الكميات." }; }
  }, [text]);
  const [items, setItems] = useState<BoqItem[]>(parsed.items);
  const [formError, setFormError] = useState("");
  useEffect(() => { setItems(parsed.items); setFormError(""); }, [parsed]);
  const invalidIndex = items.findIndex(x => !x.item_name.trim() || x.item_name.length > 180 || !ALLOWED_UNITS.includes(x.unit) || !Number.isFinite(x.quantity) || x.quantity <= 0 || x.quantity > 1e12 || !Number.isFinite(x.unit_price) || x.unit_price < 0 || x.unit_price > 1e12);
  const total = items.reduce((sum, x) => sum + (Number.isFinite(x.quantity) && Number.isFinite(x.unit_price) ? x.quantity * x.unit_price : 0), 0);
  const fmt = (n: number) => new Intl.NumberFormat("ar-SD", { maximumFractionDigits: 2 }).format(n);
  const update = (index: number, key: "item_name" | "quantity" | "unit" | "unit_price", value: string) => {
    setItems(cur => cur.map((x, i) => i !== index ? x : { ...x, [key]: key === "quantity" || key === "unit_price" ? (value.trim() === "" ? Number.NaN : Number(value)) : value }));
    setFormError("");
  };
  if (parsed.error) return <p role="alert" className="standards-notice" style={{ marginTop: 14 }}>لم نعتمد المخرجات: {parsed.error} أعد الطلب أو راجع قياسات الإدخال.</p>;
  if (!items.length) return null;
  return <section className="project-card detail-card" style={{ marginTop: 14 }}>
    <div className="section-title"><span className="section-icon">▤</span><div><h3>معاينة جدول الكميات المستخرج</h3><p>راجع البنود والكميات والوحدات والأسعار قبل الحفظ.</p></div></div>
    <div className="boq-table-wrap"><table className="boq-table"><thead><tr><th>البند</th><th>الكمية</th><th>الوحدة</th><th>سعر الوحدة</th><th>الإجمالي</th><th>المعادلة والمدخلات والافتراضات</th></tr></thead>
      <tbody>{items.map((x, i) => <tr key={i}>
        <td><input aria-label={"اسم البند " + (i + 1)} value={x.item_name} onChange={e => update(i, "item_name", e.target.value)} /></td>
        <td><input aria-label={"كمية البند " + (i + 1)} type="number" min="0.001" step="0.001" value={Number.isFinite(x.quantity) ? x.quantity : ""} onChange={e => update(i, "quantity", e.target.value)} /></td>
        <td><select aria-label={"وحدة البند " + (i + 1)} value={x.unit} onChange={e => update(i, "unit", e.target.value)}>{ALLOWED_UNITS.map(unit => <option key={unit} value={unit}>{unit}</option>)}</select></td>
        <td><input aria-label={"سعر الوحدة " + (i + 1)} type="number" min="0" step="0.01" value={Number.isFinite(x.unit_price) ? x.unit_price : ""} onChange={e => update(i, "unit_price", e.target.value)} /></td>
        <td>{Number.isFinite(x.quantity) && Number.isFinite(x.unit_price) ? fmt(x.quantity * x.unit_price) : "—"}</td>
        <td><strong>{x.formula || "—"}</strong><small>{x.inputs}</small><small>{x.assumptions}</small></td>
      </tr>)}</tbody>
      <tfoot><tr><th colSpan={4}>الإجمالي التقديري</th><th>{fmt(total)}</th><th>مسودة للمراجعة</th></tr></tfoot></table></div>
    {invalidIndex >= 0 && <p role="alert" className="standards-notice">لا يمكن الحفظ: يجب أن تكون الكمية أكبر من صفر، مع اسم ووحدة معتمدين وسعر وحدة صالح، في البند رقم {invalidIndex + 1}.</p>}
    {formError && <p role="alert" className="standards-notice">{formError}</p>}
    <form action={saveAiEngineeringEstimate} className="project-form" style={{ marginTop: 16 }} onSubmit={e => {
      if (invalidIndex >= 0 || !Number.isFinite(total) || total > Number.MAX_SAFE_INTEGER) { e.preventDefault(); setFormError("صحح القيم غير الصالحة قبل الحفظ."); }
    }}>
      <input type="hidden" name="company_id" value={companyId} /><input type="hidden" name="project_id" value={projectId} />
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <label>عنوان التقدير<input name="title" required minLength={2} maxLength={160} defaultValue="حصر كميات بمساعدة الذكاء الاصطناعي" /></label>
      <label>عملة التقدير<select name="currency" defaultValue="SDG"><option value="SDG">جنيه سوداني (SDG)</option><option value="USD">دولار أمريكي (USD)</option><option value="SAR">ريال سعودي (SAR)</option></select></label>
      <button className="project-button" type="submit" disabled={invalidIndex >= 0 || !Number.isFinite(total) || total > Number.MAX_SAFE_INTEGER}>حفظ التقدير كمسودة ←</button>
    </form>
    <p className="standards-notice" style={{ marginTop: 12 }}>المخرجات أولية ولا تمثل اعتماداً هندسياً. راجع الأبعاد والمعادلات والوحدات والأسعار قبل الحفظ والتنفيذ.</p>
  </section>;
}
