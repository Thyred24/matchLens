"use client";

// Presentational building blocks shared by every MatchLens screen. Text comes from the i18n catalog.
import { Children } from "react";
import { Icon } from "./icons";
import { useI18n } from "@/components/i18n";
import { CountUp } from "@/components/landing/motion";

export { Icon };

/**
 * Page hero: eyebrow pill, display title (optional gradient `accent` words), description, actions and an
 * optional KPI strip. `stats` items: { label, value (number → count-up) | text, decimals, prefix, suffix,
 * hint, tone, icon }. Pass `stats={null}` while data loads to render placeholders.
 */
export function PageHead({ eyebrow, title, accent, description, actions, children, stats, loading }) {
  return (
    <header className="page-head">
      <div className="page-head__main reveal">
        <div className="page-head__titles">
          {eyebrow && <span className="pill-eyebrow"><i aria-hidden="true" />{eyebrow}</span>}
          <h1 className="page-title">{title}{accent && <> <span className="gradient-text">{accent}</span></>}</h1>
          {description && <p>{description}</p>}
          {children}
        </div>
        {actions && <div className="page-head__actions">{actions}</div>}
      </div>
      {(stats || loading) && (
        <div className="kpi-strip reveal" style={{ "--i": 1 }}>
          {(stats || [0, 1, 2, 3]).map((s, i) => (
            loading || !s ? (
              <div key={i} className="kpi"><div className="skeleton" style={{ height: 14, width: "50%" }} /><div className="skeleton" style={{ height: 30, width: "40%", marginTop: 10 }} /></div>
            ) : (
              <div key={s.label} className={`kpi ${s.tone ? `kpi--${s.tone}` : ""}`}>
                <span className="kpi__label">{s.icon && <Icon name={s.icon} />}{s.label}</span>
                <strong className="kpi__value">{Number.isFinite(s.value) ? <CountUp value={s.value} decimals={s.decimals || 0} prefix={s.prefix || ""} suffix={s.suffix || ""} duration={1200} delay={i * 90} /> : (s.text ?? "—")}</strong>
                {s.hint && <span className="kpi__hint">{s.hint}</span>}
              </div>
            )
          ))}
        </div>
      )}
    </header>
  );
}

export function SectionHead({ eyebrow, title, description, action, id }) {
  return (
    <div className="section-head">
      <div style={{ minWidth: 0 }}>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2 id={id} className="section-title">{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon = "info", title, children, actions }) {
  return (
    <div className="empty" role="status">
      <span className="empty__icon"><Icon name={icon} /></span>
      {title && <h3>{title}</h3>}
      {children && <p>{children}</p>}
      {actions && <div className="row row--wrap">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, tone, icon, className = "", style }) {
  return (
    <div className={`stat ${tone ? `stat--${tone}` : ""} ${className}`} style={style}>
      {icon && <span className="stat__icon"><Icon name={icon} /></span>}
      <span className="stat__label">{label}</span>
      <span className="stat__value">{value}</span>
      {hint && <span className="stat__hint">{hint}</span>}
    </div>
  );
}

const alertIcons = { info: "info", success: "checkCircle", warning: "alert", danger: "alert", neutral: "info" };
export function Alert({ tone = "info", title, children, role }) {
  // Server messages arrive in Turkish; plain-text children are shown in the active language.
  const { message } = useI18n();
  return (
    <div className={`alert alert--${tone}`} role={role || (tone === "danger" ? "alert" : "status")}>
      <Icon name={alertIcons[tone] || "info"} />
      <div>
        {title && <strong>{typeof title === "string" ? message(title) : title} </strong>}
        {Children.map(children, (c) => (typeof c === "string" ? message(c) : c))}
      </div>
    </div>
  );
}

export function Skeleton({ lines = 3, block = false }) {
  if (block) return <div className="skeleton skeleton--block" aria-hidden="true" />;
  return (
    <div className="stack stack-sm" aria-hidden="true">
      <div className="skeleton skeleton--title" />
      {Array.from({ length: lines }, (_, i) => <div key={i} className="skeleton skeleton--text" style={{ width: `${90 - i * 12}%` }} />)}
    </div>
  );
}

export function LoadingPage({ label }) {
  const { t } = useI18n();
  return (
    <div className="container page-loading" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label || t("common.loading")}</span>
      <div className="skeleton skeleton--title" style={{ width: 260, height: 30 }} />
      <div className="grid-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 96, borderRadius: "var(--r-lg)" }} />)}</div>
      <div className="skeleton skeleton--block" style={{ height: 320 }} />
    </div>
  );
}

export function SelectField({ label, value, onChange, children, id, className = "" }) {
  return (
    <div className={`field ${className}`}>
      {label && <label htmlFor={id}>{label}</label>}
      <div className="select-wrap">
        <select id={id} className="select" value={value} onChange={onChange}>{children}</select>
      </div>
    </div>
  );
}

export function FormDots({ results, size }) {
  const { t } = useI18n();
  const label = { W: t("common.formW"), D: t("common.formD"), L: t("common.formL") };
  const title = { W: t("common.win"), D: t("common.draw"), L: t("common.loss") };
  return (
    <span className="form-strip">
      {results.map((r, i) => (
        <span key={i} className={`form-dot form-dot--${r.toLowerCase()} ${size === "sm" ? "form-dot--sm" : ""}`} title={title[r]} aria-label={title[r]}>{label[r]}</span>
      ))}
    </span>
  );
}

export function ProbBar({ value, tone }) {
  const pct = Math.max(0, Math.min(100, Number(value) * 100 || 0));
  return <div className={`bar ${tone ? `bar--${tone}` : ""}`} role="presentation"><span style={{ "--value": `${pct}%` }} /></div>;
}

export function Forbidden({ title, children }) {
  const { t } = useI18n();
  return (
    <div className="forbidden card card--pad-lg reveal">
      <EmptyState icon="lock" title={title || t("ui.forbiddenTitle")} actions={<a className="btn btn--primary" href="/dashboard"><Icon name="arrowLeft" /> {t("ui.backToDashboard")}</a>}>
        {children || t("ui.forbiddenText")}
      </EmptyState>
    </div>
  );
}

/** Numbered pager for client-side lists. `page` is 1-based. */
export function TablePager({ page, pageSize, total, onPage, label }) {
  const { t } = useI18n();
  const pages = Math.max(1, Math.ceil((total || 0) / pageSize));
  if (total <= pageSize) return null;
  const start = (page - 1) * pageSize + 1, end = Math.min(total, page * pageSize);
  const nums = [];
  for (let p = 1; p <= pages; p += 1) if (p === 1 || p === pages || Math.abs(p - page) <= 1) nums.push(p);
  const items = [];
  nums.forEach((p, i) => { if (i && p - nums[i - 1] > 1) items.push(`gap-${p}`); items.push(p); });
  const go = (p) => { onPage(Math.min(pages, Math.max(1, p))); };
  return (
    <nav className="tpager" aria-label={t("common.pages")}>
      <span className="tpager__info">{t("ui.pagerInfo", { start, end, total, label: label || t("common.records") })}</span>
      <div className="tpager__pages">
        <button type="button" className="tpager__btn" disabled={page <= 1} onClick={() => go(page - 1)} aria-label={t("common.prevPage")}><Icon name="chevronLeft" /></button>
        {items.map((p) => typeof p === "string" ? <span key={p} className="tpager__gap">…</span> : (
          <button key={p} type="button" className="tpager__btn" aria-current={p === page ? "page" : undefined} onClick={() => go(p)}>{p}</button>
        ))}
        <button type="button" className="tpager__btn" disabled={page >= pages} onClick={() => go(page + 1)} aria-label={t("common.nextPage")}><Icon name="chevronRight" /></button>
      </div>
    </nav>
  );
}
