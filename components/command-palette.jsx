"use client";

// Ctrl/⌘+K quick search over real data: app pages, teams (Elo list + teams seen in fixtures/results) and
// upcoming matches. Read-only; selecting an item only navigates.
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { canonicalTeamName, data, getAllMatches, hasScore, isoDate, localDate, matchTime, teamKey } from "@/lib/football";
import { useFootballStore } from "@/components/store";
import { TeamCrest } from "@/components/team-crest";
import { Icon } from "@/components/ui/icons";

const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("tr").replace(/ı/g, "i");

export function CommandPalette({ pages, onClose }) {
  const router = useRouter();
  const { fixtures, results } = useFootballStore();
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const teams = useMemo(() => {
    const map = new Map(data.ratings.map((r) => [teamKey(r.team), { name: r.team, meta: r.country || "" }]));
    for (const m of [...fixtures, ...results]) for (const n of [m.home, m.away]) if (n && !map.has(teamKey(n))) map.set(teamKey(n), { name: canonicalTeamName(n), meta: "Yeni katılan" });
    return [...map.values()];
  }, [fixtures, results]);
  const upcoming = useMemo(() => {
    const today = localDate();
    return getAllMatches(fixtures, results)
      .filter((m) => isoDate(m) >= today && !hasScore(m) && m.status !== "Tamamlandı")
      .sort((a, b) => `${isoDate(a)}${matchTime(a)}`.localeCompare(`${isoDate(b)}${matchTime(b)}`))
      .slice(0, 200);
  }, [fixtures, results]);

  const sections = useMemo(() => {
    const t = fold(q.trim());
    const pageItems = pages.filter((p) => !t || fold(p.label).includes(t)).map((p) => ({ type: "page", key: p.href, href: p.href, label: p.label, icon: p.icon, meta: p.group }));
    const teamItems = (t ? teams.filter((x) => fold(x.name).includes(t) || fold(x.meta).includes(t)) : teams.slice(0, 0)).slice(0, 7).map((x) => ({ type: "team", key: `t-${x.name}`, href: `/elo?team=${encodeURIComponent(x.name)}`, label: x.name, meta: x.meta, team: x.name }));
    const matchItems = (t ? upcoming.filter((m) => fold(`${m.home} ${m.away} ${m.competition}`).includes(t)) : upcoming).slice(0, t ? 7 : 5).map((m) => ({ type: "match", key: `m-${m.id}`, href: `/analysis?id=${encodeURIComponent(String(m.id))}`, label: `${m.home} – ${m.away}`, meta: `${m.competition || "Futbol"} · ${new Date(`${isoDate(m)}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" })} ${matchTime(m) || ""}`, home: m.home, away: m.away }));
    return [["Sayfalar", pageItems], ["Takımlar", teamItems], [t ? "Maçlar" : "Sıradaki maçlar", matchItems]].filter(([, items]) => items.length);
  }, [q, pages, teams, upcoming]);
  const flat = sections.flatMap(([, items]) => items);

  useEffect(() => { setIndex(0); }, [q]);
  useEffect(() => {
    inputRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const go = (item) => { if (!item) return; closeRef.current(); router.push(item.href); };
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); closeRef.current(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(flat.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); go(flat[index]); }
  };

  let n = -1;
  return (
    <div className="cmdk-backdrop" onMouseDown={onClose}>
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Hızlı arama" onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKey}>
        <div className="cmdk__input">
          <Icon name="search" />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Takım, maç veya sayfa ara…" aria-label="Ara" role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={flat[index] ? `cmdk-${index}` : undefined} />
          <kbd>Esc</kbd>
        </div>
        <div className="cmdk__list" id="cmdk-list" role="listbox" ref={listRef}>
          {flat.length === 0 && <p className="cmdk__empty">“{q}” için sonuç bulunamadı.</p>}
          {sections.map(([title, items]) => (
            <div key={title} className="cmdk__group" role="group" aria-label={title}>
              <span className="cmdk__title">{title}</span>
              {items.map((item) => {
                n += 1;
                const i = n;
                return (
                  <button key={item.key} id={`cmdk-${i}`} type="button" role="option" aria-selected={i === index} data-active={i === index} className="cmdk__item" onMouseMove={() => setIndex(i)} onClick={() => go(item)}>
                    {item.type === "page" && <span className="cmdk__icon"><Icon name={item.icon} /></span>}
                    {item.type === "team" && <TeamCrest name={item.team} size={30} appearance="tile" />}
                    {item.type === "match" && <span className="cmdk__pair"><TeamCrest name={item.home} size={24} appearance="tile" /><TeamCrest name={item.away} size={24} appearance="tile" /></span>}
                    <span className="cmdk__text"><b className="truncate">{item.label}</b>{item.meta && <small className="truncate">{item.meta}</small>}</span>
                    <Icon name="arrowRight" />
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="cmdk__foot"><span><kbd>↑</kbd><kbd>↓</kbd> gezin</span><span><kbd>Enter</kbd> aç</span><span><kbd>Ctrl</kbd><kbd>K</kbd> aç / kapat</span></div>
      </div>
    </div>
  );
}
