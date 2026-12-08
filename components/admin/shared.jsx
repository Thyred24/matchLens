"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/ui/icons";
import { useI18n } from "@/components/i18n";

// [href, catalog key in the admin namespace, icon]
export const ADMIN_TABS = [
  ["/admin", "tabOverview", "grid"],
  ["/admin/users", "tabUsers", "users"],
  ["/admin/plans", "tabPlans", "sparkles"],
  ["/admin/data", "tabData", "database"],
  ["/admin/settings", "tabSettings", "layers"],
  ["/admin/performance", "tabPerformance", "chart"],
  ["/admin/feedback", "tabFeedback", "message"],
  ["/admin/audit", "tabAudit", "shield"],
];

export function AdminTabs() {
  const path = usePathname();
  const { t } = useI18n();
  return (
    <nav className="tabs" aria-label={t("admin.sections")}>
      {ADMIN_TABS.map(([href, label, icon]) => (
        <NextLink key={href} href={href} aria-current={path === href ? "page" : undefined}><Icon name={icon} /> {t(`admin.${label}`)}</NextLink>
      ))}
    </nav>
  );
}

export function useAdminFetch(url) {
  const [state, setState] = useState({ data: null, error: "", loading: true });
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: "" }));
    try {
      const response = await fetch(url, { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `İstek başarısız (HTTP ${response.status}).`);
      setState({ data: payload, error: "", loading: false });
    } catch (error) {
      setState((s) => ({ data: s.data, error: error.message, loading: false }));
    }
  }, [url]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

export async function adminSend(url, method, body) {
  const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "İşlem tamamlanamadı.");
  return payload;
}

export function Pager({ page, pageSize, total, onPage }) {
  const { t } = useI18n();
  const pages = Math.max(1, Math.ceil((total || 0) / pageSize));
  const start = total ? (page - 1) * pageSize + 1 : 0;
  const end = Math.min(total || 0, page * pageSize);
  return (
    <div className="pager">
      <span>{total ? t("admin.pagerRange", { start, end, total }) : t("admin.noRecords")}</span>
      <div className="row">
        <button type="button" className="btn btn--sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t("common.prevPage")}><Icon name="chevronLeft" /></button>
        <span className="small">{t("admin.pageOf", { page, pages })}</span>
        <button type="button" className="btn btn--sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t("common.nextPage")}><Icon name="chevronRight" /></button>
      </div>
    </div>
  );
}

export function CopyBox({ value, note }) {
  const [copied, setCopied] = useState(false);
  const { t } = useI18n();
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  };
  return (
    <div className="stack stack-xs">
      <div className="copy-box"><code>{value}</code><button type="button" className="btn btn--sm" onClick={copy}><Icon name={copied ? "check" : "copy"} /> {copied ? t("common.copied") : t("common.copy")}</button></div>
      {note && <span className="field__hint">{note}</span>}
    </div>
  );
}

// Label lookups for stored codes; texts live in lib/i18n/messages/admin.mjs. Unknown codes are shown as-is.
const KNOWN_AUDIT = new Set(["auth.register", "auth.login", "auth.login_failed", "auth.logout", "auth.reset_request", "auth.password_reset", "auth.admin_bootstrap", "account.profile", "account.password_change", "account.favorite_team", "admin.user_role", "admin.user_status", "admin.user_plan", "admin.user_badges", "admin.user_delete", "admin.reset_link", "admin.export", "admin.feedback_status", "admin.football_sync", "admin.notifications_run", "admin.plan_request_reject", "admin.session", "plan.request", "plan.unlock", "pick.create", "pick.update", "pick.delete"]);
export const auditLabel = (t, action) => (KNOWN_AUDIT.has(action) ? t(`admin.audit.${action}`) : action);
const ROLE_KEYS = { admin: "admin.roleAdmin", user: "admin.roleUser" };
const STATUS_KEYS = { active: "admin.statusActive", disabled: "admin.statusDisabled" };
const KIND_KEYS = { feedback: "admin.kindFeedback", error: "admin.kindError", reset_request: "admin.kindReset" };
export const roleLabel = (t, value) => (ROLE_KEYS[value] ? t(ROLE_KEYS[value]) : value);
export const statusLabel = (t, value) => (STATUS_KEYS[value] ? t(STATUS_KEYS[value]) : value);
export const kindLabel = (t, value) => (KIND_KEYS[value] ? t(KIND_KEYS[value]) : value);

export function ExportButtons({ type }) {
  return (
    <div className="row row--wrap" style={{ "--gap": "8px" }}>
      <a className="btn btn--sm" href={`/api/admin/export?type=${type}&format=csv`}><Icon name="download" /> CSV</a>
      <a className="btn btn--sm btn--ghost" href={`/api/admin/export?type=${type}&format=json`}><Icon name="download" /> JSON</a>
    </div>
  );
}
