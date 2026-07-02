import "./ui.css";

export function Card({ children, className = "", ...props }) {
  return (
    <div className={`ui-card ${className}`} {...props}>
      {children}
    </div>
  );
}

export function StatCard({ label, value, sub, tone = "default" }) {
  return (
    <div className={`stat-card stat-${tone}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function Badge({ children, tone = "default" }) {
  return <span className={`ui-badge badge-${tone}`}>{children}</span>;
}

export function Button({ children, variant = "primary", ...props }) {
  return (
    <button className={`ui-btn btn-${variant}`} {...props}>
      {children}
    </button>
  );
}

export function Field({ label, children, hint }) {
  return (
    <div className="ui-field">
      <label className="field-label">{label}</label>
      {children}
      {hint && <div className="field-hint">{hint}</div>}
    </div>
  );
}

export function EmptyState({ title, body }) {
  return (
    <div className="empty-state">
      <div className="empty-title">{title}</div>
      {body && <div className="empty-body">{body}</div>}
    </div>
  );
}
