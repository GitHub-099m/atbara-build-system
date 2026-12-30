"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import styles from "./progress-board.module.css";

type Stage = { id: string; name: string; progress: number };

const initialStages: Stage[] = [
  { id: "site", name: "تجهيز الموقع", progress: 100 },
  { id: "excavation", name: "أعمال الحفر", progress: 65 },
  { id: "foundation", name: "الأساسات", progress: 0 },
  { id: "structure", name: "الهيكل الخرساني", progress: 0 },
  { id: "block", name: "أعمال المباني", progress: 0 },
  { id: "finishing", name: "التشطيبات", progress: 0 },
];

const STORAGE_KEY = "atbara-demo-project-stages-v1";

export default function ProgressBoard() {
  const [stages, setStages] = useState<Stage[]>(initialStages);
  const [newStage, setNewStage] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Stage[];
        if (Array.isArray(parsed) && parsed.every((s) =>
          typeof s.id === "string" && typeof s.name === "string" &&
          Number.isFinite(s.progress) && s.progress >= 0 && s.progress <= 100
        )) setStages(parsed);
      }
    } catch {}
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stages)); } catch {}
  }, [stages, ready]);

  const overall = useMemo(
    () => stages.length ? Math.round(stages.reduce((sum, stage) => sum + stage.progress, 0) / stages.length) : 0,
    [stages],
  );

  function updateProgress(id: string, progress: number) {
    setStages((current) => current.map((stage) =>
      stage.id === id ? { ...stage, progress } : stage
    ));
  }

  function addStage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newStage.trim();
    if (!name) return;
    setStages((current) => [...current, {
      id: "stage-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
      name,
      progress: 0,
    }]);
    setNewStage("");
  }

  return (
    <div className={styles.board}>
      <section className="progress-panel" aria-labelledby="progress-title">
        <div className="progress-header">
          <div>
            <span className="section-kicker">متابعة التنفيذ</span>
            <h2 id="progress-title">مراحل إنجاز المشروع</h2>
            <p>أضف بنود العمل وحدّث نسبة التنفيذ لكل مرحلة.</p>
          </div>
          <div className="overall-progress">
            <strong>{overall}%</strong>
            <span>الإنجاز الكلي</span>
          </div>
        </div>
        <div className="overall-track" role="progressbar" aria-label="نسبة الإنجاز الكلية" aria-valuenow={overall} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: String(overall) + "%" }} />
        </div>
        <div className="stage-list">
          {stages.map((stage, index) => (
            <article className="stage-item" key={stage.id}>
              <div className="stage-topline">
                <div className="stage-name">
                  <span className="stage-number">{String(index + 1).padStart(2, "0")}</span>
                  <strong>{stage.name}</strong>
                </div>
                <span className={"stage-state " + (stage.progress === 100 ? "is-done" : stage.progress > 0 ? "is-active" : "")}>
                  {stage.progress === 100 ? "مكتملة" : stage.progress > 0 ? "قيد التنفيذ" : "لم تبدأ"}
                </span>
              </div>
              <div className="stage-controls">
                <input
                  aria-label={"نسبة إنجاز " + stage.name}
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={stage.progress}
                  onChange={(event) => updateProgress(stage.id, Number(event.target.value))}
                />
                <strong>{stage.progress}%</strong>
                <button type="button" className="stage-delete" onClick={() =>
                  setStages((current) => current.filter((item) => item.id !== stage.id))
                } aria-label={"حذف مرحلة " + stage.name}>حذف</button>
              </div>
            </article>
          ))}
          {stages.length === 0 && <p className="empty-stages">لا توجد مراحل بعد. أضف أول بند عمل من الحقل أدناه.</p>}
        </div>
        <form className="add-stage-form" onSubmit={addStage}>
          <label htmlFor="new-stage">إضافة عمل جديد</label>
          <div>
            <input id="new-stage" value={newStage} onChange={(event) => setNewStage(event.target.value)} placeholder="مثال: أعمال العزل المائي" maxLength={70} />
            <button type="submit" disabled={!newStage.trim()}>إضافة المرحلة <span aria-hidden="true">＋</span></button>
          </div>
        </form>
        <p className="local-note">هذه بيانات عرض محلية محفوظة على هذا المتصفح، وليست مرتبطة بقاعدة البيانات بعد.</p>
      </section>
    </div>
  );
}
