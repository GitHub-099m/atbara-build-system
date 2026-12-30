import Link from "next/link";
import { quickEstimate } from "@atbara/engineering";
import ConstructionScene from "./components/construction-scene";

export default function Home() {
  const sample = quickEstimate({
    builtAreaM2: 180,
    floors: 2,
    rates: {
      concreteM3PerM2: 0.18,
      cementTonPerM2: 0.12,
      blockUnitsPerM2: 12.5,
    },
    prices: {
      concreteM3: 95000,
      cementTon: 480000,
      blockUnit: 1800,
    },
    wastePercent: 5,
  });

  const modules = [
    { n: "01", title: "الشركات والمستخدمون", desc: "إدارة الشركة الرئيسية والفرق والصلاحيات", href: "/companies", icon: "▦" },
    { n: "02", title: "العملاء", desc: "ملفات العملاء وبيانات التواصل", href: "/clients", icon: "♙" },
    { n: "03", title: "المشاريع", desc: "إنشاء المشاريع ومتابعة بياناتها", href: "/projects", icon: "⌂" },
    { n: "04", title: "الحسابات الهندسية", desc: "التقدير الأولي وحصر الكميات BOQ", href: "/engineering", icon: "⌗" },
    { n: "05", title: "التنفيذ والمقاولون", desc: "إدارة فرق العمل وإسناد الأعمال", href: "/projects", icon: "⚒" },
    { n: "06", title: "الميزانيات والتقارير", desc: "الميزانيات والمصروفات والإيرادات ومستحقات المقاولين", href: "/finance", icon: "▤" },
    { n: "07", title: "رِواق | العمارة والتصميم", desc: "تصميم المساحات الداخلية وتوليد تصورات معمارية بالذكاء الاصطناعي", href: "/components", icon: "⌂" },
  ];

  return (
    <main className="shell home-shell">
      <header className="topbar home-topbar">
        <div className="brand-mark">م</div>
        <div className="home-brand-copy">
          <p className="eyebrow">ATBARA BUILD SYSTEM</p>
          <h1>منصة إدارة مشاريع البناء</h1>
          <p className="muted">م. مهند الصادق محمد · عطبرة، السودان</p>
        </div>
        <span className="market-tag">السودان أولاً</span>
      </header>

      <section className="home-hero">
        <div className="home-hero-copy">
          <span className="home-kicker">منصة المقاول الرئيسي · ATBARA</span>
          <h2>من أول خطوة<br />إلى تسليم المفتاح</h2>
          <p>
            منظومة هندسية لإدارة شركات البناء والعملاء والمشاريع والمهندسين
            وفرق التنفيذ والمقاولين الفرعيين، من مكان واحد.
          </p>
          <div className="home-actions">
            <Link href="/projects" className="home-action home-action-primary">استكشف المشاريع <span>←</span></Link>
            <Link href="/clients" className="home-action home-action-secondary">إدارة العملاء</Link>
          </div>
          <div className="home-highlights">
            <div><strong>01</strong><span>إدارة المشاريع</span></div>
            <div><strong>02</strong><span>الحصر الهندسي</span></div>
            <div><strong>03</strong><span>إدارة التنفيذ</span></div>
          </div>
        </div>

        <div className="home-scene">
          <div className="home-scene-label">
            <span className="scene-static-dot" />
            ATBARA · ENGINEERING SITE
          </div>
          <ConstructionScene />
          <div className="home-scene-caption">
            <span>رؤية هندسية متكاملة لموقع البناء</span>
            <b>BUILD · MANAGE · DELIVER</b>
          </div>
        </div>
      </section>

      <section className="home-section-heading" id="modules">
        <span>منظومة متكاملة</span>
        <h2>كل أدوات إدارة البناء في مكان واحد</h2>
        <p>منصة تجمع الإدارة الهندسية والمالية والتشغيلية في تجربة واحدة.</p>
      </section>

      <section className="home-content-grid">
        <article className="panel home-modules-panel">
          <div className="home-panel-heading">
            <div><span>WORKSPACE</span><h3>وحدات المنصة</h3></div>
            <b>07 وحدات</b>
          </div>
          <div className="home-module-list">
            {modules.map((item) => (
              <Link href={item.href} className="home-module" key={item.n}>
                <span className="home-module-icon">{item.icon}</span>
                <span className="home-module-copy">
                  <strong>{item.title}</strong>
                  <small>{item.desc}</small>
                </span>
                <span className="home-module-number">{item.n}</span>
              </Link>
            ))}
          </div>
        </article>

        <article className="panel home-estimate-panel">
          <div className="home-panel-heading">
            <div><span>ENGINEERING SNAPSHOT</span><h3>ملخص تقدير هندسي</h3></div>
            <b className="estimate-status">مثال توضيحي</b>
          </div>
          <p className="home-estimate-intro">نموذج تقديري لمبنى بمساحة 180 متر مربع وطابقين.</p>
          <div className="home-estimate-metrics">
            <div><span>مساحة البناء</span><strong>180 م²</strong></div>
            <div><span>عدد الطوابق</span><strong>2</strong></div>
            <div><span>خرسانة تقديرية</span><strong>{sample.quantities.concreteM3.toFixed(2)} م³</strong></div>
            <div><span>أسمنت تقديري</span><strong>{sample.quantities.cementTons.toFixed(2)} طن</strong></div>
            <div><span>بلوك تقديري</span><strong>{sample.quantities.blockUnits.toLocaleString("en-US")} وحدة</strong></div>
          </div>
          <p className="home-estimate-note">
            القيم افتراضية للتوضيح فقط، ولا تصلح للشراء أو التنفيذ دون مراجعة هندسية
            ومخططات معتمدة وأسعار السوق الفعلية.
          </p>
          <Link href="/engineering" className="home-estimate-link">افتح الحاسبة الهندسية وحصر الكميات ←</Link>
        </article>
      </section>

      <footer className="home-footer">
        <span>© {new Date().getFullYear()} م. مهند الصادق محمد</span>
        <span>منصة إدارة مشاريع البناء · عطبرة، السودان</span>
      </footer>
    </main>
  );
}
