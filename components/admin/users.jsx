"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icons";
import { Alert, EmptyState } from "@/components/ui";
import { EXTRA_BADGES, MAX_EXTRA_BADGES } from "@/lib/plans.mjs";
import { ExtraBadges, PlanBadge } from "@/components/membership";
import { CopyBox, ExportButtons, Pager, adminSend, useAdminFetch } from "./shared";
import { useI18n } from "@/components/i18n";

function ConfirmDialog({ action, onCancel, onConfirm, busy }) {
  const [typed, setTyped] = useState("");
  const { t, rich } = useI18n();
  useEffect(() => { setTyped(""); }, [action]);
  if (!action) return null;
  const needsType = Boolean(action.typeToConfirm);
  return (
    <div className="dialog-backdrop" onMouseDown={onCancel}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" onMouseDown={(e) => e.stopPropagation()}>
        <div className="dialog__head"><h2 id="confirm-title" className="h2">{action.title}</h2></div>
        <p className="muted">{action.text}</p>
        {needsType && (
          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="confirm-type">{rich("admin.typeToConfirm", { b: (x) => <b>{x}</b> }, { value: action.typeToConfirm })}</label>
            <input id="confirm-type" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </div>
        )}
        <div className="dialog__foot">
          <button type="button" className="btn btn--ghost" onClick={onCancel} autoFocus>{t("common.cancel")}</button>
          <button type="button" className={`btn ${action.danger ? "btn--danger" : "btn--primary"}`} onClick={onConfirm} disabled={busy || (needsType && typed.trim().toLowerCase() !== action.typeToConfirm.toLowerCase())}>{busy ? <><span className="spinner" /> {t("admin.processing")}</> : action.confirm}</button>
        </div>
      </div>
    </div>
  );
}

const initials = (name) => String(name || "?").split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toLocaleUpperCase("tr");
const DURATIONS = [["1m", "dur1"], ["3m", "dur3"], ["6m", "dur6"], ["12m", "dur12"], ["unlimited", "durUnlimited"]];

function UserEditor({ user, self, onClose, onAction, busy }) {
  const m = user.membership;
  const { t, fmt, message } = useI18n();
  const durationLabel = (v) => t(`admin.${DURATIONS.find(([x]) => x === v)[1]}`);
  const [duration, setDuration] = useState("1m");
  const [badges, setBadges] = useState(user.badges || []);
  useEffect(() => { setBadges(user.badges || []); }, [user]);
  const toggleBadge = (b) => setBadges((list) => (list.includes(b) ? list.filter((x) => x !== b) : list.length >= MAX_EXTRA_BADGES ? list : [...list, b]));
  const badgesChanged = JSON.stringify([...badges].sort()) !== JSON.stringify([...(user.badges || [])].sort());
  return (
    <div className="dialog-backdrop" onMouseDown={onClose}>
      <div className="dialog dialog--wide user-editor" role="dialog" aria-modal="true" aria-labelledby="editor-title" onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === "Escape" && onClose()}>
        <div className="dialog__head">
          <div className="row" style={{ "--gap": "12px", minWidth: 0 }}>
            <span className="avatar avatar--md" aria-hidden="true">{initials(user.name)}</span>
            <div style={{ minWidth: 0 }}>
              <h2 id="editor-title" className="h3 truncate">{user.name}{self && <span className="subtle xs">{t("admin.you")}</span>}</h2>
              <span className="subtle xs truncate">{user.email}</span>
              <div className="row row--wrap" style={{ "--gap": "6px", marginTop: 6 }}><PlanBadge membership={m} size="sm" /><ExtraBadges badges={m.extraBadges} /></div>
            </div>
          </div>
          <button type="button" className="btn btn--icon btn--ghost btn--sm" onClick={onClose} aria-label={t("common.close")}><Icon name="close" /></button>
        </div>

        <div className="editor-grid">
          <section className="editor-block">
            <h3><Icon name="sparkles" /> {t("admin.membership")}</h3>
            {m.isAdmin ? <p className="subtle small">{t("admin.adminsAll")}</p> : (
              <>
                <p className="subtle small">{m.tier === "premium" ? (m.trial ? t("admin.trialLeft", { days: m.daysLeft }) : m.expiresAt ? t("admin.premiumUntil", { date: fmt.dateTime(m.expiresAt, { day: "numeric", month: "long", year: "numeric" }) }) : t("admin.premiumForever")) : t("admin.freeMember")}{user.signupPlan === "premium" ? t("admin.choseAtSignup") : ""}</p>
                <div className="row row--wrap" style={{ "--gap": "8px", alignItems: "flex-end" }}>
                  <div className="field"><label htmlFor="ed-duration">{t("admin.duration")}</label><div className="select-wrap"><select id="ed-duration" className="select" value={duration} onChange={(e) => setDuration(e.target.value)}>{DURATIONS.map(([v, l]) => <option key={v} value={v}>{t(`admin.${l}`)}</option>)}</select></div></div>
                  <button type="button" className="btn btn--primary btn--sm" disabled={busy} onClick={() => onAction({ kind: "patch", patch: { plan: "premium", duration }, title: t("admin.givePremiumQ"), text: t("admin.givePremiumText", { email: user.email, duration: fmt.lower(durationLabel(duration)) }), confirm: t("admin.givePremium") })}><Icon name="sparkles" /> {t("admin.givePremium")}</button>
                  {m.tier === "premium" && <button type="button" className="btn btn--sm" disabled={busy} onClick={() => onAction({ kind: "patch", patch: { plan: "free" }, title: t("admin.toFreeQ"), text: t("admin.toFreeText", { email: user.email, trial: m.trial ? t("admin.trialEnds") : "" }), confirm: t("admin.makeMember"), danger: true })}>{t("admin.toFree")}</button>}
                </div>
              </>
            )}
          </section>

          <section className="editor-block">
            <h3><Icon name="award" /> {t("admin.badgesTitle")} <span className="subtle xs">{t("admin.maxBadges", { n: MAX_EXTRA_BADGES })}</span></h3>
            {!m.isPremium ? <p className="subtle small">{t("admin.badgesPremiumOnly")}</p> : (
              <>
                <div className="badge-picker">
                  {EXTRA_BADGES.map((b) => (
                    <button key={b} type="button" aria-pressed={badges.includes(b)} disabled={!badges.includes(b) && badges.length >= MAX_EXTRA_BADGES} onClick={() => toggleBadge(b)}><Icon name={badges.includes(b) ? "check" : "award"} />{message(b)}</button>
                  ))}
                </div>
                <button type="button" className="btn btn--sm" style={{ marginTop: 10 }} disabled={!badgesChanged || busy} onClick={() => onAction({ kind: "patch", patch: { badges }, title: t("admin.badgesQ"), text: badges.length ? `${user.email}: ${badges.map(message).join(", ")}` : t("admin.badgesRemoved", { email: user.email }), confirm: t("common.save") })}>{t("admin.saveBadges")}</button>
              </>
            )}
          </section>

          <section className="editor-block">
            <h3><Icon name="shield" /> {t("admin.roleAccess")}</h3>
            <div className="row row--wrap" style={{ "--gap": "8px" }}>
              <button type="button" className="btn btn--sm" disabled={self || busy} title={self ? t("admin.ownRole") : undefined} onClick={() => onAction({ kind: "patch", patch: { role: user.role === "admin" ? "user" : "admin" }, title: user.role === "admin" ? t("admin.removeAdminQ") : t("admin.giveAdminQ"), text: user.role === "admin" ? t("admin.removeAdminText", { email: user.email }) : t("admin.giveAdminText", { email: user.email }), confirm: user.role === "admin" ? t("admin.removeRight") : t("admin.makeAdmin"), danger: user.role === "admin" })}>{user.role === "admin" ? t("admin.makeMember") : t("admin.makeAdmin")}</button>
              <button type="button" className={`btn btn--sm ${user.status === "active" ? "btn--danger" : ""}`} disabled={self || busy} onClick={() => onAction({ kind: "patch", patch: { status: user.status === "active" ? "disabled" : "active" }, title: user.status === "active" ? t("admin.blockQ") : t("admin.unblockQ"), text: user.status === "active" ? t("admin.blockText", { email: user.email }) : t("admin.unblockText", { email: user.email }), confirm: user.status === "active" ? t("admin.block") : t("admin.unblock"), danger: user.status === "active" })}>{user.status === "active" ? <><Icon name="lock" /> {t("admin.block")}</> : t("admin.unblock")}</button>
              <button type="button" className="btn btn--sm btn--ghost" disabled={user.status !== "active" || busy} onClick={() => onAction({ kind: "reset", title: t("admin.resetQ"), text: t("admin.resetText", { email: user.email }), confirm: t("admin.createLink") })}><Icon name="key" /> {t("admin.resetLink")}</button>
            </div>
          </section>

          <section className="editor-block editor-block--danger">
            <h3><Icon name="trash" /> {t("admin.deleteTitle")}</h3>
            <p className="subtle small">{t("admin.deleteText")}</p>
            <button type="button" className="btn btn--danger btn--sm" disabled={self || busy} onClick={() => onAction({ kind: "delete", title: t("admin.deleteQ"), text: t("admin.deleteConfirmText", { name: user.name, email: user.email }), confirm: t("admin.deleteForever"), danger: true, typeToConfirm: user.email })}>{t("admin.deleteUser")}</button>
          </section>
        </div>
        <p className="subtle xs" style={{ marginTop: 14 }}>{t("admin.userMeta", { created: fmt.dateTime(user.createdAt), seen: fmt.relative(user.lastSeenAt || user.lastLoginAt), team: user.favoriteTeam ? t("admin.userTeam", { team: user.favoriteTeam }) : "" })}</p>
      </div>
    </div>
  );
}

export function AdminUsers({ currentUserId }) {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [plan, setPlan] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [resetLink, setResetLink] = useState(null);
  const { t, fmt } = useI18n();
  useEffect(() => { const timer = setTimeout(() => { setQuery(q.trim()); setPage(1); }, 300); return () => clearTimeout(timer); }, [q]);
  const url = `/api/admin/users?page=${page}&q=${encodeURIComponent(query)}&role=${role}&status=${status}&plan=${plan}`;
  const { data, error, loading, reload } = useAdminFetch(url);

  const run = async () => {
    if (!pending) return;
    const user = editing;
    setBusy(true);
    try {
      if (pending.kind === "reset") {
        const result = await adminSend(`/api/admin/users/${user.id}/reset-link`, "POST");
        setResetLink({ email: user.email, ...result });
        setNotice({ tone: "success", text: t("admin.linkCreated", { email: user.email }) });
        setEditing(null);
      } else if (pending.kind === "delete") {
        await adminSend(`/api/admin/users/${user.id}`, "DELETE");
        setNotice({ tone: "success", text: t("admin.deleted", { email: user.email }) });
        setEditing(null);
        reload();
      } else {
        const result = await adminSend(`/api/admin/users/${user.id}`, "PATCH", pending.patch);
        setNotice({ tone: "success", text: t("admin.updated", { email: user.email }) });
        if (result?.user) setEditing(result.user);
        reload();
      }
    } catch (err) {
      setNotice({ tone: "danger", text: err.message });
    } finally {
      setBusy(false);
      setPending(null);
    }
  };

  return (
    <div className="stack stack-lg">
      <div className="toolbar reveal">
        <div className="field field--grow">
          <label htmlFor="user-search">{t("admin.search")}</label>
          <div className="input-icon"><Icon name="search" /><input id="user-search" className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("admin.searchPlaceholder")} /></div>
        </div>
        <div className="field">
          <label htmlFor="user-plan">{t("admin.membership")}</label>
          <div className="select-wrap"><select id="user-plan" className="select" value={plan} onChange={(e) => { setPlan(e.target.value); setPage(1); }}><option value="">{t("admin.allMemberships")}</option><option value="premium">{t("admin.premiumInclTrial")}</option><option value="free">{t("admin.free")}</option></select></div>
        </div>
        <div className="field">
          <label htmlFor="user-role">{t("admin.role")}</label>
          <div className="select-wrap"><select id="user-role" className="select" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}><option value="">{t("admin.allRoles")}</option><option value="admin">{t("admin.roleAdmin")}</option><option value="user">{t("admin.roleUser")}</option></select></div>
        </div>
        <div className="field">
          <label htmlFor="user-status">{t("admin.status")}</label>
          <div className="select-wrap"><select id="user-status" className="select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">{t("admin.allStatuses")}</option><option value="active">{t("admin.statusActive")}</option><option value="disabled">{t("admin.statusBlocked")}</option></select></div>
        </div>
        <div className="toolbar__end"><ExportButtons type="users" /></div>
      </div>

      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {resetLink && (
        <div className="card card--pad reveal">
          <div className="card-head"><div><span className="eyebrow">{t("admin.oneTimeLink")}</span><h2 className="h3">{resetLink.email}</h2></div><button type="button" className="btn btn--icon btn--ghost btn--sm" onClick={() => setResetLink(null)} aria-label={t("common.close")}><Icon name="close" /></button></div>
          <CopyBox value={resetLink.link} note={t("admin.linkNote", { hours: resetLink.validHours })} />
        </div>
      )}

      <section className="card card--pad reveal" style={{ "--i": 1 }} aria-label={t("admin.userListLabel")}>
        {error && !data ? <Alert tone="danger">{error}</Alert> : !data ? (
          <div className="stack stack-sm">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 52 }} />)}</div>
        ) : data.rows.length ? (
          <>
            <div className="table-wrap" aria-busy={loading}>
              <table className="table" style={{ minWidth: 900 }}>
                <thead><tr><th>{t("admin.thUser")}</th><th>{t("admin.thMembership")}</th><th>{t("admin.thStatus")}</th><th>{t("admin.thJoined")}</th><th>{t("admin.thLastActive")}</th><th style={{ textAlign: "right" }}>{t("admin.thActions")}</th></tr></thead>
                <tbody>
                  {data.rows.map((user) => {
                    const self = String(user.id) === String(currentUserId);
                    return (
                      <tr key={user.id}>
                        <td>
                          <div className="cell-team">
                            <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
                            <div style={{ minWidth: 0 }}><div className="cell-team__name">{user.name}{self && <span className="subtle xs">{t("admin.you")}</span>}</div><div className="cell-team__meta truncate">{user.email}</div></div>
                          </div>
                        </td>
                        <td>
                          <div className="row row--wrap" style={{ "--gap": "6px" }}><PlanBadge membership={user.membership} size="sm" /><ExtraBadges badges={user.membership?.extraBadges} /></div>
                          {user.membership?.trial && <div className="subtle xs" style={{ marginTop: 4 }}>{t("admin.trialDaysLeft", { days: user.membership.daysLeft })}</div>}
                        </td>
                        <td><span className={`badge badge--dot ${user.status === "active" ? "badge--success" : "badge--danger"}`}>{user.status === "active" ? t("admin.statusActive") : t("admin.statusBlocked")}</span></td>
                        <td className="small" title={fmt.dateTime(user.createdAt)}>{fmt.dateTime(user.createdAt, { day: "numeric", month: "short", year: "numeric" })}</td>
                        <td className="small" title={user.lastSeenAt ? fmt.dateTime(user.lastSeenAt) : undefined}>{fmt.relative(user.lastSeenAt || user.lastLoginAt)}</td>
                        <td><div className="row row--end"><button type="button" className="btn btn--sm" onClick={() => setEditing(user)}><Icon name="edit" /> {t("admin.edit")}</button></div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
          </>
        ) : <EmptyState icon="users" title={t("admin.noUserFound")}>{query || role || status || plan ? t("admin.noUserFiltered") : t("admin.noUsers")}</EmptyState>}
      </section>
      <p className="subtle xs">{t("admin.usersPrivacy")}</p>
      {editing && <UserEditor user={editing} self={String(editing.id) === String(currentUserId)} busy={busy} onClose={() => setEditing(null)} onAction={setPending} />}
      <ConfirmDialog action={pending} busy={busy} onCancel={() => setPending(null)} onConfirm={run} />
    </div>
  );
}
