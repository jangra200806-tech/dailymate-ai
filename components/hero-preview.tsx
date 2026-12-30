import { BatteryMedium, Sparkles } from "lucide-react";

const PREVIEW_ROWS = [
  {
    start: "09:00",
    tag: "Focus",
    title: "Shape the campaign brief",
    type: "focus",
  },
  {
    start: "10:15",
    tag: "Break",
    title: "Step away from the screen",
    type: "break",
  },
  {
    start: "10:30",
    tag: "Focus",
    title: "Review the first draft",
    type: "focus",
  },
  {
    start: "11:30",
    tag: "Admin",
    title: "Clear the inbox",
    type: "admin",
  },
] as const;

export function HeroPreview() {
  return (
    <div className="hero-visual" aria-hidden="true">
      <div className="hero-blob" />

      <article className="preview-card">
        <header className="preview-head">
          <p className="preview-kicker">A sample day · 09:00 — 17:00</p>
          <h2>A calm, focused day.</h2>
        </header>

        <p className="preview-summary">
          Three priorities. Clear focus windows. Room to breathe.
        </p>

        <ol className="preview-timeline">
          {PREVIEW_ROWS.map((row) => (
            <li
              key={`${row.start}-${row.title}`}
              className={`preview-row preview-${row.type}`}
            >
              <span className="preview-time">{row.start}</span>
              <span className="preview-rail">
                <span className="preview-dot" />
              </span>
              <span className="preview-info">
                <span className="preview-tag">{row.tag}</span>
                <span className="preview-title">{row.title}</span>
              </span>
            </li>
          ))}
        </ol>

        <footer className="preview-footer">
          <div className="preview-metric-group">
            <span className="preview-metric">2h 15m</span>
            <span className="preview-metric-label">protected focus</span>
          </div>
          <div className="preview-metric-group">
            <span className="preview-metric">3</span>
            <span className="preview-metric-label">priorities, ordered</span>
          </div>
          <span className="preview-pill">
            <Sparkles size={12} />
            DailyMate plan
          </span>
        </footer>
      </article>

      <div className="floating-card energy-card">
        <span className="energy-icon">
          <BatteryMedium size={19} strokeWidth={2.1} />
        </span>
        <span className="energy-copy">
          <span className="float-eyebrow">Energy</span>
          <strong>Steady &amp; clear</strong>
          <small>Deep work first</small>
        </span>
      </div>

      <div className="floating-pill">
        <span className="floating-pill-icon">
          <Sparkles size={13} />
        </span>
        A plan that fits your day
      </div>
    </div>
  );
}
