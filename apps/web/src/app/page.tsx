import { quickEstimate } from "@atbara/engineering";

export default function Home() {
  const sample = quickEstimate({
    builtAreaM2: 180,
    floors: 2,
    rates: { concreteM3PerM2: 0.18, cementTonPerM2: 0.12, blockUnitsPerM2: 12.5 },
    prices: { concreteM3: 95000, cementTon: 480000, blockUnit: 1800 },
    wastePercent: 5,
  });

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand-mark">م</div>
        <div>
          <p className="eyebrow">ATBARA BUILD SYSTEM</p>
          <h1>منصة إدارة مشاريع البناء</h1>
          <p className="muted">م. مهند الصادق محمد · عطبرة، السودان</p>
        </div>
      </header>

      <section className="hero">
        <span className="pill">النسخة الثانية · تأسيس النظام</span>
        <h2>من الحصر الهندسي إلى إدارة المشروع</h2>
        <p>مساحة عمل موحدة للعملاء والمهندسين ومدير النظام، مع حاسبة تقديرية ومحرك حصر تفصيلي قابل للتوسع.</p>
      </section>

      <section className="grid">
        <article className="panel">
          <h3>وحدات النظام</h3>
          <ul className="modules">
            <li><b>01</b><span>العملاء والمستخدمون</span><small>حسابات وصلاحيات</small></li>
            <li><b>02</b><span>إدارة المشاريع</span><small>بيانات ومرفقات المشروع</small></li>
            <li><b>03</b><span>الحسابات الهندسية</span><small>تقدير سريع وحصر BOQ</small></li>
            <li><b>04</b><span>الأسعار والموارد</span><small>الموردون وتاريخ السعر</small></li>
            <li><b>05</b><span>الميزانية والتنفيذ</span><small>مصروفات ونسب إنجاز</small></li>
            <li><b>06</b><span>التقارير</span><small>PDF وExcel</small></li>
          </ul>
        </article>

        <article className="panel estimate">
          <div className="panel-heading">
            <div><h3>اختبار محرك التقدير</h3><p className="muted">بيانات افتراضية للتأكد من عمل الهيكل</p></div>
            <span className="status">تجريبي</span>
          </div>
          <div className="metric"><span>مساحة البناء</span><strong>180 م²</strong></div>
          <div className="metric"><span>عدد الطوابق</span><strong>2</strong></div>
          <div className="metric"><span>خرسانة تقديرية</span><strong>{sample.quantities.concreteM3.toFixed(2)} م³</strong></div>
          <div className="metric"><span>أسمنت تقديري</span><strong>{sample.quantities.cementTons.toFixed(2)} طن</strong></div>
          <div className="metric"><span>بلوك تقديري</span><strong>{sample.quantities.blockUnits.toLocaleString("en-US")} وحدة</strong></div>
          <p className="notice">هذه قيم اختبار توضيحية فقط، وليست حصرًا صالحًا للتنفيذ أو الشراء.</p>
        </article>
      </section>

      <footer>© {new Date().getFullYear()} م. مهند الصادق محمد — منصة إدارة مشاريع البناء</footer>
    </main>
  );
}
