"use client";

import NextLink from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PageHead, EmptyState, SectionHead, ProbBar, TablePager } from "@/components/ui";
import { Icon } from "@/components/ui/icons";
import { TeamCrest } from "@/components/team-crest";
import { PremiumGate, useMembership } from "@/components/membership";
import { PickStatus } from "@/components/analysis/picks-panel";
import { MIN_RATED_PICKS } from "@/lib/plans.mjs";
import { formatDateTime } from "@/lib/ui-format";
import { formatDate } from "@/lib/football";
import { downloadCsv } from "@/lib/csv";

const KIND = { main: "Ana tahmin", risk: "Zor alternatif", own: "Kendi tahminim" };
const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("tr").replace(/ı/g, "i");

function SummaryCard({ title, tone, s }) {
  return (
    <div className={`sum-card sum-card--${tone}`}>
      <span className="sum-card__title">{title}</span>
      <div className="sum-card__main">
        <strong className={s && !s.enough ? "is-dim" : undefined} title={s && !s.enough ? "Az veri: oran henüz anlamlı değil" : undefined}>{s?.settled ? `%${(s.rate * 100).toFixed(1).replace(".", ",")}` : "—"}</strong>
        <span>{s?.won ?? 0} doğru / {s?.settled ?? 0} sonuçlanan</span>
      </div>
      {s?.settled ? <ProbBar value={s.rate} /> : null}
      <div className="sum-card__foot">
        <span><Icon name="clock" /> {s?.pending ?? 0} sonuç bekliyor</span>
        {s?.voided ? <span>{s.voided} puanlanamadı</span> : null}
      </div>
      {s && !s.enough && <p className="sum-card__warn">Başarı oranı için henüz yeterli sonuçlanmış tahmin yok ({s.settled}/{MIN_RATED_PICKS}).</p>}
    </div>
  );
}

export default function PredictionsPage() {
  const ms = useMembership();
  const [data, setData] = useState(null);
  const [community, setCommunity] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("matchlens");
  const [q, setQ] = useState("");
  const [league, setLeague] = useState("all");
  const [kind, setKind] = useState("all");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [tab, q, league, kind, status, from, to]);

  useEffect(() => {
    if (!ms.isPremium) return;
    let active = true;
    (async () => {
      const [mine, pool] = await Promise.all([
        fetch("/api/picks", { cache: "no-store" }).catch(() => null),
        fetch("/api/picks/community", { cache: "no-store" }).catch(() => null),
      ]);
      if (!active) return;
      if (mine?.ok) setData(await mine.json()); else setError((await mine?.json().catch(() => ({})))?.error || "Kayıtlar yüklenemedi.");
      if (pool?.ok) setCommunity(await pool.json());
    })();
    return () => { active = false; };
  }, [ms.isPremium]);

  const picks = data?.picks || [];
  const leagues = useMemo(() => [...new Set(picks.map((p) => p.competition).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr")), [picks]);
  const scoped = picks.filter((p) => (tab === "own" ? p.kind === "own" : p.kind !== "own"));
  const visible = scoped.filter((p) =>
    (league === "all" || p.competition === league) && (kind === "all" || p.kind === kind) && (status === "all" || p.status === status) &&
    (!from || p.matchDate >= from) && (!to || p.matchDate <= to) && (!q || fold(`${p.home} ${p.away} ${p.label}`).includes(fold(q))));

  if (!ms.isPremium) {
    return (
      <div className="stack stack-lg">
        <PageHead eyebrow="Premium" title="Kişisel" accent="Tahminlerim" description="MatchLens tahminlerini ve kendi tahminlerini kaydet, sonuç geldikçe performansını izle." />
        <PremiumGate title="Kişisel Tahminlerim Premium üyelere özeldir">Ana tahmin ve zor alternatifi ayrı ayrı takip et, kendi tahminini ve notunu ekle; sonuçlar otomatik değerlendirilir. Topluluk tahminleri havuzu da burada.</PremiumGate>
      </div>
    );
  }

  const exportCsv = () => downloadCsv(`matchlens-tahminlerim-${new Date().toISOString().slice(0, 10)}.csv`, [
    ["Maç tarihi", "Turnuva", "Ev sahibi", "Deplasman", "Tür", "Seçim", "Skor", "Durum", "Kaydedilme", "Not"],
    ...visible.map((p) => [p.matchDate, p.competition, p.home, p.away, KIND[p.kind], p.label, p.score || "", { won: "Tuttu", lost: "Tutmadı", pending: "Sonuç bekleniyor", void: "Puanlanamadı" }[p.status], p.createdAt, p.note || ""]),
  ]);
  const s = data?.summary;

  return (
    <div className="stack stack-lg">
      <PageHead
        eyebrow="Premium · Kişisel takip"
        title="Kişisel"
        accent="Tahminlerim"
        description="Kaydettiğin seçimler maç sonucu geldiğinde otomatik değerlendirilir. Bu sayfa gerçek para yatırma veya bahis tutarı takibi değildir; yalnızca kaydettiğin tahminlerin sonuçlarını gösterir."
        loading={!data && !error}
        stats={data ? [
          { label: "Toplam kayıt", value: picks.length, icon: "bookmark" },
          { label: "MatchLens seçimi", value: picks.filter((p) => p.kind !== "own").length, icon: "target", tone: "brand" },
          { label: "Kendi tahminim", value: picks.filter((p) => p.kind === "own").length, icon: "edit" },
          { label: "Sonuç bekleyen", value: picks.filter((p) => p.status === "pending").length, icon: "clock", tone: "amber" },
        ] : null}
      />
      {error && <div className="card card--pad"><EmptyState icon="alert" title="Kayıtlar yüklenemedi">{error}</EmptyState></div>}

      <div className="tabs tabs--lg" role="tablist" aria-label="Tahmin bölümleri">
        <button type="button" role="tab" aria-selected={tab === "matchlens"} onClick={() => { setTab("matchlens"); setKind("all"); }}><Icon name="target" /> MatchLens tahminlerim</button>
        <button type="button" role="tab" aria-selected={tab === "own"} onClick={() => { setTab("own"); setKind("all"); }}><Icon name="edit" /> Kendi tahminlerim</button>
        <button type="button" role="tab" aria-selected={tab === "community"} onClick={() => setTab("community")}><Icon name="users" /> Topluluk tahminleri</button>
      </div>

      {tab === "community" ? (
        <section className="card card--pad-lg reveal" aria-labelledby="community-title">
          <SectionHead eyebrow="Ölçüm havuzu" title="Topluluk tahminleri" id="community-title" description="Üyelerin kendi tahminleri ayrı bir havuzda ölçülür. MatchLens modeline, Elo hesabına veya MatchLens başarı oranına katılmaz." />
          {!community ? <div className="skeleton" style={{ height: 180, borderRadius: 18 }} /> : (
            <div className="stack">
              <div className="grid-3" style={{ "--gap": "12px" }}>
                <SummaryCard title={`Tüm topluluk · ${community.contributors} üye`} tone="community" s={community.summary} />
                <div className="sum-card sum-card--plain"><span className="sum-card__title">Lig bazında</span>{community.byLeague.length ? community.byLeague.slice(0, 6).map((l) => <div key={l.name} className="mini-row"><span className="truncate">{l.name}</span><b>{l.settled ? `%${Math.round(l.rate * 100)}` : "—"}</b><em>{l.won}/{l.settled}</em></div>) : <p className="subtle xs">Henüz kayıt yok.</p>}</div>
                <div className="sum-card sum-card--plain"><span className="sum-card__title">Tahmin türüne göre</span>{community.byFamily.length ? community.byFamily.map((l) => <div key={l.name} className="mini-row"><span className="truncate">{l.name}</span><b>{l.settled ? `%${Math.round(l.rate * 100)}` : "—"}</b><em>{l.won}/{l.settled}</em></div>) : <p className="subtle xs">Henüz kayıt yok.</p>}</div>
              </div>
              <p className="subtle xs">Topluluk verisi ileride modele katılmak istenirse önce yeterli ve kaliteli veri birikmesi, kullanıcı ve tahmin türü bazında tutarlılığın ölçülmesi, geçmiş maçlarda geriye dönük test ve mevcut sistemle karşılaştırma gerekir; ölçülebilir iyileşme olmadan canlı tahmine aktarılmaz.</p>
            </div>
          )}
        </section>
      ) : (
        <>
          <div className="grid-2" style={{ "--gap": "14px" }}>
            {tab === "matchlens" ? (
              <>
                <SummaryCard title="Ana tahmin" tone="main" s={s?.main} />
                <SummaryCard title="Zor alternatif" tone="risk" s={s?.risk} />
              </>
            ) : (
              <>
                <SummaryCard title="Kendi tahminlerim" tone="own" s={s?.own} />
                <div className="sum-card sum-card--plain">
                  <span className="sum-card__title">Nasıl hesaplanır?</span>
                  <p className="small muted">Başarı yüzdesi = doğru sonuçlanan ÷ değerlendirilmiş toplam. Sonuç bekleyen ve serbest metin (otomatik puanlanamayan) tahminler orana katılmaz. Birleşik tahminler tüm koşullar gerçekleşirse doğru sayılır.</p>
                </div>
              </>
            )}
          </div>
          {tab === "matchlens" && <p className="subtle xs">Aynı maçta hem ana tahmini hem zor alternatifi eklediysen bunlar iki ayrı seçim olarak sayılır; tek kupon anlamına gelmez.</p>}

          <div className="toolbar">
            <div className="field field--grow"><label htmlFor="pk-q">Maç ara</label><div className="input-icon"><Icon name="search" /><input id="pk-q" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Takım veya tahmin" /></div></div>
            <div className="field"><label htmlFor="pk-league">Lig</label><div className="select-wrap"><select id="pk-league" className="select" value={league} onChange={(e) => setLeague(e.target.value)}><option value="all">Tüm ligler</option>{leagues.map((l) => <option key={l}>{l}</option>)}</select></div></div>
            {tab === "matchlens" && <div className="field"><label htmlFor="pk-kind">Tür</label><div className="select-wrap"><select id="pk-kind" className="select" value={kind} onChange={(e) => setKind(e.target.value)}><option value="all">Ana + zor</option><option value="main">Ana tahmin</option><option value="risk">Zor alternatif</option></select></div></div>}
            <div className="field"><label htmlFor="pk-status">Durum</label><div className="select-wrap"><select id="pk-status" className="select" value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">Tümü</option><option value="won">Tuttu</option><option value="lost">Tutmadı</option><option value="pending">Sonuç bekleniyor</option><option value="void">Puanlanamadı</option></select></div></div>
            <div className="field"><label htmlFor="pk-from">Başlangıç</label><input id="pk-from" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
            <div className="field"><label htmlFor="pk-to">Bitiş</label><input id="pk-to" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div>
            <div className="toolbar__end"><button type="button" className="btn" onClick={exportCsv} disabled={!visible.length}><Icon name="download" /> CSV</button></div>
          </div>

          <section className="card card--pad" aria-label="Kayıtlar">
            {!data ? <div className="skeleton" style={{ height: 220, borderRadius: 18 }} /> : visible.length ? (
              <div className="table-wrap">
                <table className="table" style={{ minWidth: 860 }}>
                  <thead><tr><th>Maç</th><th>Tür</th><th>Seçim</th><th>Maç sonucu</th><th>Durum</th><th>Kaydedilme</th></tr></thead>
                  <tbody>
                    {visible.slice((page - 1) * 10, page * 10).map((p) => (
                      <tr key={p.id}>
                        <td>
                          <NextLink href={`/analysis?id=${encodeURIComponent(p.matchId)}`} className="match-cell"><TeamCrest name={p.home} size={24} appearance="tile" /><span>{p.home}</span><em>vs</em><TeamCrest name={p.away} size={24} appearance="tile" /><span>{p.away}</span></NextLink>
                          <div className="subtle xs" style={{ marginTop: 4 }}>{p.matchDate ? formatDate(p.matchDate, { day: "numeric", month: "short", year: "numeric" }) : "—"} · {p.competition || "—"}</div>
                        </td>
                        <td><span className={`mypick__kind mypick__kind--${p.kind}`}>{KIND[p.kind]}</span></td>
                        <td><div className="pick-cell"><b>{p.label}</b>{p.modelP != null && <span>Model olasılığı %{Math.round(p.modelP * 100)}</span>}{p.note && <span className="note-line"><Icon name="message" /> {p.note}</span>}</div></td>
                        <td className="num">{p.score || "—"}</td>
                        <td><PickStatus status={p.status} /></td>
                        <td className="subtle xs">{formatDateTime(p.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <TablePager page={page} pageSize={10} total={visible.length} onPage={setPage} label="kayıt" />
              </div>
            ) : (
              <EmptyState icon="bookmark" title={scoped.length ? "Filtreyle eşleşen kayıt yok" : "Henüz kayıt yok"} actions={<NextLink href="/matches" className="btn btn--primary btn--sm">Maçlara git</NextLink>}>
                {scoped.length ? "Filtreleri değiştirerek tekrar dene." : tab === "own" ? "Bir maç analizinde “Kendi tahminim” alanından tahminini kaydedebilirsin." : "Bir maç analizinde “Tahminlerime ekle” ile MatchLens tahminlerini takip etmeye başla."}
              </EmptyState>
            )}
          </section>
        </>
      )}
    </div>
  );
}
