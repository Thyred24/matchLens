"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { canonicalTeamName, competitionNames, data, teamKey } from "@/lib/football";
import { useFootballStore } from "@/components/store";
import { useMembership } from "@/components/membership";
import { TeamCrest } from "@/components/team-crest";
import { Icon } from "@/components/ui/icons";
import { useI18n } from "@/components/i18n";

const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("tr").replace(/ı/g, "i");
const SKIP_KEY = "ml-favorite-team-skip";

/** All team names known to the app (Elo list + teams seen in fixtures/results). */
export function useTeamNames() {
  const { fixtures, results } = useFootballStore();
  return useMemo(() => {
    const map = new Map(data.ratings.map((r) => [teamKey(r.team), { name: r.team, meta: r.country || "" }]));
    for (const m of [...fixtures, ...results]) for (const n of [m.home, m.away]) if (n && !map.has(teamKey(n))) map.set(teamKey(n), { name: canonicalTeamName(n), meta: m.competition || "" });
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "tr"));
  }, [fixtures, results]);
}

export function useCompetitionNames() {
  const { fixtures, results } = useFootballStore();
  return useMemo(() => [...new Set([...competitionNames, ...fixtures.map((f) => f.competition), ...results.map((r) => r.competition)].filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr")), [fixtures, results]);
}

/** Searchable single-team picker. */
export function TeamPicker({ value, onChange, id = "team-picker", placeholder, exclude = [] }) {
  const teams = useTeamNames();
  const { t, status } = useI18n();
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const term = fold(q.trim());
    const ex = new Set(exclude.map(teamKey));
    return teams.filter((x) => !ex.has(teamKey(x.name)) && (!term || fold(x.name).includes(term) || fold(x.meta).includes(term) || fold(status(x.meta)).includes(term))).slice(0, 40);
  }, [q, teams, exclude, status]);
  return (
    <div className="team-picker">
      <div className="input-icon"><Icon name="search" /><input id={id} className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder || t("account.searchTeam")} autoComplete="off" /></div>
      <div className="team-picker__list" role="listbox" aria-label={t("account.teamsList")}>
        {list.map((team) => (
          <button key={team.name} type="button" role="option" aria-selected={value && teamKey(value) === teamKey(team.name)} className="team-picker__item" onClick={() => onChange(team.name)}>
            <TeamCrest name={team.name} size={26} appearance="tile" />
            <span className="truncate"><b>{team.name}</b><small>{status(team.meta)}</small></span>
            {value && teamKey(value) === teamKey(team.name) && <Icon name="check" />}
          </button>
        ))}
        {!list.length && <p className="subtle xs" style={{ padding: 12 }}>{t("account.noTeam")}</p>}
      </div>
    </div>
  );
}

/** After sign-in, Premium users who have not chosen a team are asked once which team they support. */
export function FavoriteTeamPrompt() {
  const m = useMembership();
  const { t, message } = useI18n();
  const [open, setOpen] = useState(false);
  const [team, setTeam] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef(null);
  useEffect(() => {
    if (!m.loaded || !m.isPremium || m.favoriteTeam || m.membership?.isAdmin) return;
    let skipped = false;
    try { skipped = sessionStorage.getItem(SKIP_KEY) === "1" || localStorage.getItem(SKIP_KEY) === "1"; } catch {}
    if (!skipped) setOpen(true);
  }, [m.loaded, m.isPremium, m.favoriteTeam]);
  useEffect(() => { if (open) dialogRef.current?.focus(); }, [open]);
  if (!open) return null;
  const skip = (forever) => { try { (forever ? localStorage : sessionStorage).setItem(SKIP_KEY, "1"); } catch {} setOpen(false); };
  const save = async () => {
    if (!team) return;
    setBusy(true); setError("");
    const result = await m.savePreferences({ favoriteTeam: team, notifyMatchDay: true });
    setBusy(false);
    if (!result.ok) setError(result.error ? message(result.error) : t(result.fallback)); else setOpen(false);
  };
  return (
    <div className="dialog-backdrop" onMouseDown={() => skip(false)}>
      <div className="dialog fav-dialog" role="dialog" aria-modal="true" aria-labelledby="fav-title" tabIndex={-1} ref={dialogRef} onMouseDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.key === "Escape" && skip(false)}>
        <div className="fav-dialog__head">
          <span className="tile-icon"><Icon name="heart" /></span>
          <div>
            <h2 id="fav-title" className="h3">{t("account.promptTitle")}</h2>
            <p className="muted small">{t("account.promptText")}</p>
          </div>
        </div>
        <TeamPicker value={team} onChange={setTeam} id="fav-team" />
        {error && <p className="text-red xs" style={{ marginTop: 8 }}>{error}</p>}
        <div className="row row--between row--wrap" style={{ marginTop: 16 }}>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => skip(true)}>{t("account.notNow")}</button>
          <button type="button" className="btn btn--primary" disabled={!team || busy} onClick={save}>{busy ? <><span className="spinner" /> {t("common.saving")}</> : <>{team ? t("account.saveTeam", { team }) : t("account.pickTeam")}</>}</button>
        </div>
      </div>
    </div>
  );
}
