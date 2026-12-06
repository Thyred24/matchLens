import NextLink from "next/link";
import { Icon } from "@/components/ui/icons";
import { TeamCrest } from "@/components/team-crest";
import { LandingHeader } from "./landing-header";
import { HeroPitch } from "./hero-scene";
import { CountUp, EloRace, RevealObserver } from "./motion";
import { ProductPreview, TypedText } from "./interactive";
import { formatDate } from "@/lib/football";
import { formatElo, formatPercent, marketLabel } from "@/lib/ui-format";
import { PricingCards } from "@/components/pricing";
import { PREMIUM_PRICE_TRY, TRIAL_DAYS } from "@/lib/plans.mjs";
import "./landing.css";

const RING = 2 * Math.PI * 70;
const pct1 = (v) => (Number.isFinite(v) ? v * 100 : 0);
const dateShort = (d) => (d ? formatDate(d, { day: "numeric", month: "short" }) : "—");
const HEADLINE_PHRASES = ["olasılıkla okuyun.", "Elo ile ölçün.", "veriyle doğrulayın."];

/* ----------------------------------------------------------------- Hero card */
function PerformanceCard({ perf, sample, leader }) {
  if (!perf) {
    return (
      <div className="pc card">
        <span className="eyebrow">Tahmin performansı</span>
        <p className="muted small" style={{ marginTop: 12 }}>Performans özeti için henüz sonuçlanmış maç verisi yok. Eşitleme çalıştığında burada seçili modelin gerçek isabet oranı görünecek.</p>
      </div>
    );
  }
  const p = perf.main.accuracy;
  return (
    <div className="pc-wrap">
      <div className="pc card">
        <div className="pc__head">
          <div>
            <span className="eyebrow">Muhtemel tahmin isabeti</span>
            <p className="subtle xs" style={{ marginTop: 4 }}>Seçili model · {dateShort(perf.from)} – {dateShort(perf.to)}</p>
          </div>
          <span className="badge badge--mint badge--dot">{perf.evaluated} maç</span>
        </div>
        <div className="pc__body">
          <div className="pc__ring" style={{ "--c": RING, "--o": RING * (1 - p) }}>
            <svg viewBox="0 0 160 160" aria-hidden="true">
              <defs><linearGradient id="pcRing" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#0fa37f" /><stop offset="55%" stopColor="#13b8a4" /><stop offset="100%" stopColor="#3561f2" /></linearGradient></defs>
              <circle cx="80" cy="80" r="70" className="pc__track" />
              <circle cx="80" cy="80" r="70" className="pc__value" />
            </svg>
            <div className="pc__label">
              <CountUp className="pc__pct" value={pct1(p)} decimals={1} prefix="%" delay={500} duration={1900} />
              <span className="num">{perf.main.hits}/{perf.main.matches}</span>
            </div>
          </div>
          <dl className="pc__stats">
            {[["Zor alternatif", perf.risk.accuracy, `${perf.risk.hits}/${perf.risk.matches}`, "amber"], ["1X2 sonucu", perf.oneXtwo.accuracy, `${perf.oneXtwo.hits}/${perf.oneXtwo.matches}`, "blue"]].map(([label, value, sub, tone], i) => (
              <div key={label} style={{ "--i": i }}>
                <dt>{label}</dt>
                <dd><b className="num">{formatPercent(value)}</b><span className="num">{sub}</span></dd>
                <div className={`pc__mini pc__mini--${tone}`}><span style={{ "--w": `${pct1(value)}%` }} /></div>
              </div>
            ))}
            <div style={{ "--i": 2 }}>
              <dt>Brier skoru</dt>
              <dd><b className="num">{perf.brier.toFixed(3)}</b><span>düşük = iyi</span></dd>
            </div>
          </dl>
        </div>
        <div className="pc__recent">
          <div className="row row--between"><small>Son {perf.recent.length} tahmin</small><small className="subtle">● tuttu · ● tutmadı</small></div>
          <div className="pc__dots">
            {perf.recent.map((r, i) => (
              <span key={`${r.home}-${r.date}-${i}`} className={`pc__dot ${r.hit === true ? "is-hit" : r.hit === false ? "is-miss" : ""}`} style={{ "--i": i }} title={`${r.home} – ${r.away}: ${r.market}`} />
            ))}
          </div>
        </div>
        <div className="pc__leagues">
          {perf.leagues.slice(0, 4).map((l, i) => (
            <div key={l.name} className="pc__league" style={{ "--i": i }}>
              <span className="truncate">{l.name}</span>
              <div className="pc__league-bar"><span style={{ "--w": `${pct1(l.accuracy)}%` }} /></div>
              <b className="num">{formatPercent(l.accuracy)}</b>
            </div>
          ))}
        </div>
        <p className="pc__note">Geriye dönük değerlendirme: her maç yalnızca o tarihten önceki verilerle tahmin edildi. Gelecek için garanti değildir.</p>
      </div>
      {sample?.forecast?.main && (
        <div className="float-chip float-chip--a">
          <span className="float-chip__icon"><Icon name="target" /></span>
          <div>
            <small>{sample.kind === "upcoming" ? "Sıradaki maç tahmini" : "Örnek maç"} · {sample.match.competition}</small>
            <strong className="truncate">{sample.match.home} – {sample.match.away}</strong>
            <span>{marketLabel(sample.forecast.main.market, sample.match)} <b className="num">{formatPercent(sample.forecast.main.p)}</b></span>
          </div>
        </div>
      )}
      {leader && (
        <div className="float-chip float-chip--b">
          <TeamCrest name={leader.team} size={36} appearance="tile" />
          <div><small>Elo lideri</small><strong>{leader.team}</strong></div>
          <b className="num">{formatElo(leader.elo)}</b>
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------- Preview panels */
function PreviewDashboard({ snapshot }) {
  const leader = snapshot.top[0];
  return (
    <div className="ppd">
      <div className="ppd__leader">
        <span className="leader-rank">#1</span>
        <small>Elo lideri</small>
        {leader && <div className="row" style={{ "--gap": "14px" }}><TeamCrest name={leader.team} size={54} appearance="hero" /><div><strong>{leader.team}</strong><span className="num">{formatElo(leader.elo)} Elo</span></div></div>}
      </div>
      <div className="ppd__table">
        <small className="ppd__title">Elo ilk beş</small>
        {snapshot.top.slice(0, 5).map((t, i) => (
          <div key={t.team} className="ppd__row" style={{ "--i": i }}>
            <span className={`rank-badge ${i < 3 ? `rank-badge--${i + 1}` : ""}`}>{i + 1}</span>
            <TeamCrest name={t.team} size={28} appearance="tile" />
            <span className="truncate">{t.team}</span>
            <b className="num">{formatElo(t.elo)}</b>
          </div>
        ))}
      </div>
      <div className="ppd__fixtures">
        <small className="ppd__title">Gelecek maçlar</small>
        <div className="ppd__chips">
          {snapshot.upcoming.slice(0, 4).map((m, i) => (
            <div key={m.id} className="ppd__chip" style={{ "--i": i }}>
              <span className="truncate">{m.competition}</span>
              <strong className="truncate">{m.home} – {m.away}</strong>
              <em className="num">{dateShort(m.date)} · {m.time || "—"}</em>
            </div>
          ))}
          {!snapshot.upcoming.length && <p className="subtle small">Yaklaşan fikstür yok.</p>}
        </div>
      </div>
    </div>
  );
}

function PreviewAnalysis({ sample, grid }) {
  if (!sample) return <p className="muted small" style={{ padding: 24 }}>Örnek maç bulunamadı.</p>;
  const { match, forecast } = sample;
  const probs = forecast.probs || {};
  const top = grid?.top || [];
  const topMax = top[0]?.p || 1;
  return (
    <div className="ppa">
      <div className="ppa__match">
        <div><TeamCrest name={match.home} size={52} appearance="tile" /><strong>{match.home}</strong><span className="num">{formatElo(sample.homeElo)}</span></div>
        <span className="vs-chip">VS</span>
        <div><TeamCrest name={match.away} size={52} appearance="tile" /><strong>{match.away}</strong><span className="num">{formatElo(sample.awayElo)}</span></div>
      </div>
      <div className="ppa__grid">
        <div className="pick-main" style={{ gridTemplateColumns: "minmax(0,1fr) auto" }}>
          <div><small>Muhtemel tahmin</small><strong>{marketLabel(forecast.main?.market, match)}</strong></div>
          <div className="pick-main__prob"><small>Olasılık</small><strong>{formatPercent(forecast.main?.p)}</strong></div>
        </div>
        {forecast.risk && (
          <div className="risk-pick"><span className="risk-pick__icon"><Icon name="arrowUpRight" /></span><div style={{ minWidth: 0 }}><small>Zor alternatif</small><strong>{marketLabel(forecast.risk.market, match)}</strong></div><div className="risk-pick__prob"><small>Olasılık</small><strong>{formatPercent(forecast.risk.p)}</strong></div></div>
        )}
        <div className="ppa__probs">
          {[["Ev sahibi", probs.MS1, ""], ["Beraberlik", probs.Beraberlik, "blue"], ["Deplasman", probs.MS2, "violet"]].map(([label, value, tone]) => (
            <div key={label} className="prob-row"><span className="prob-row__label">{label}</span><div className={`bar ${tone ? `bar--${tone}` : ""}`}><span style={{ "--value": `${pct1(value)}%` }} /></div><span className="prob-row__value">{formatPercent(value)}</span></div>
          ))}
        </div>
        <div className="ppa__bars">
          {top.map((cell, i) => (
            <div key={`${cell.x}-${cell.y}`} className={`ppa__bar ${i === 0 ? "is-top" : ""}`} style={{ "--h": `${Math.max(10, (cell.p / topMax) * 100)}%`, "--i": i }}>
              <span className="num">{Math.round(cell.p * 100)}%</span><i /><em className="num">{cell.x}-{cell.y}</em>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PreviewElo({ snapshot }) {
  const rows = snapshot.race;
  const max = Math.max(...rows.map((r) => r.elo)), min = Math.min(...rows.map((r) => r.elo)) - 60;
  return (
    <div className="ppe">
      {rows.map((r, i) => (
        <div key={r.team} className="ppe__row" style={{ "--i": i }}>
          <span className={`rank-badge ${i < 3 ? `rank-badge--${i + 1}` : ""}`}>{i + 1}</span>
          <TeamCrest name={r.team} size={30} appearance="tile" />
          <span className="truncate">{r.team}</span>
          <div className="ppe__bar"><span style={{ "--w": `${((r.elo - min) / (max - min)) * 100}%` }} /></div>
          <b className="num">{formatElo(r.elo)}</b>
          <em className={`num ${r.elo - r.baseline > 0 ? "text-green" : r.elo - r.baseline < 0 ? "text-red" : "subtle"}`}>{Math.round(r.elo - r.baseline) > 0 ? "+" : ""}{Math.round(r.elo - r.baseline)}</em>
        </div>
      ))}
    </div>
  );
}

function PreviewPerformance({ perf }) {
  if (!perf) return <p className="muted small" style={{ padding: 24 }}>Henüz değerlendirilecek maç yok.</p>;
  return (
    <div className="ppp">
      <div className="ppp__cards">
        {[["Muhtemel tahmin", perf.main, "mint"], ["Zor alternatif", perf.risk, "amber"], ["1X2 sonucu", perf.oneXtwo, "blue"]].map(([label, s, tone], i) => (
          <div key={label} className={`ppp__card ppp__card--${tone}`} style={{ "--i": i }}>
            <small>{label}</small>
            <strong className="num">{formatPercent(s.accuracy)}</strong>
            <span className="num">{s.hits}/{s.matches} maç</span>
            <div className={`bar ${tone === "amber" ? "bar--amber" : tone === "blue" ? "bar--blue" : ""}`}><span style={{ "--value": `${pct1(s.accuracy)}%` }} /></div>
          </div>
        ))}
      </div>
      <div className="ppp__leagues">
        <small className="ppd__title">Organizasyonlara göre muhtemel tahmin isabeti</small>
        {perf.leagues.map((l, i) => (
          <div key={l.name} className="pc__league" style={{ "--i": i }}>
            <span className="truncate">{l.name}</span>
            <div className="pc__league-bar"><span style={{ "--w": `${pct1(l.accuracy)}%` }} /></div>
            <b className="num">{l.hits}/{l.matches}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- Sections */
function ScoreHeatmap({ sample, grid }) {
  if (!sample || !grid) return <div className="card card--pad-lg"><p className="muted small">Örnek için uygun maç bulunamadı.</p></div>;
  const best = grid.top[0];
  return (
    <div className="ls-visual card" data-animate>
      <div className="row row--between" style={{ marginBottom: 14 }}>
        <span className="eyebrow">Skor olasılık ızgarası</span>
        <span className="subtle xs truncate">{sample.match.home} – {sample.match.away}</span>
      </div>
      <div className="heat">
        <span className="heat__axis heat__axis--y">{sample.match.home} golü →</span>
        <div className="heat__grid" style={{ "--n": grid.size }}>
          <span className="heat__corner" />
          {Array.from({ length: grid.size }, (_, y) => <span key={`h${y}`} className="heat__colhead num">{y}</span>)}
          {Array.from({ length: grid.size }, (_, x) => [
            <span key={`r${x}`} className="heat__rowhead num">{x}</span>,
            ...Array.from({ length: grid.size }, (_, y) => {
              const cell = grid.cells.find((c) => c.x === x && c.y === y);
              const isBest = best && best.x === x && best.y === y;
              return <span key={`${x}-${y}`} className={`heat__cell ${isBest ? "is-best" : ""}`} style={{ "--s": (cell.p / grid.max).toFixed(3), "--i": x + y }} title={`${x}-${y}: %${(cell.p * 100).toFixed(1)}`}>{cell.p >= 0.04 ? Math.round(cell.p * 100) : ""}</span>;
            }),
          ])}
        </div>
        <span className="heat__axis heat__axis--x">{sample.match.away} golü →</span>
      </div>
      <div className="grid-3" style={{ "--gap": "10px", marginTop: 16 }}>
        <div className="metric"><small>Ev sahibi xG</small><strong className="text-mint"><CountUp value={sample.forecast.lh} decimals={2} /></strong></div>
        <div className="metric"><small>En olası skor</small><strong>{best.x}–{best.y}</strong></div>
        <div className="metric"><small>Deplasman xG</small><strong className="text-blue"><CountUp value={sample.forecast.la} decimals={2} /></strong></div>
      </div>
    </div>
  );
}

function Orbit({ names }) {
  return (
    <div className="orbit" data-animate aria-hidden="true">
      <div className="orbit__ring orbit__ring--1" />
      <div className="orbit__ring orbit__ring--2" />
      <div className="orbit__spin">
        {names.map((name, i) => (
          <div key={name} className="orbit__node" style={{ "--a": `${(360 / names.length) * i}deg` }}>
            <span><Icon name="ball" /> {name}</span>
          </div>
        ))}
      </div>
      <div className="orbit__core"><img src="/matchlens-logo-light.png" alt="" width="110" height="37" /><small>Tek Elo havuzu</small></div>
    </div>
  );
}

const features = [
  ["trophy", "Ortak Elo sıralaması", "Farklı liglerdeki kulüpler aynı ölçekte; ev sahibi avantajı ve maç tarihine göre güncelleme."],
  ["target", "Açıklanabilir maç analizi", "Elo farkı, son beş maçın formu ve iç saha performansı tek ekranda gerekçesiyle."],
  ["layers", "Ana tahmin + zor alternatif", "İkisi de aynı Poisson skor dağılımından; alternatif ana tahminle çelişmez."],
  ["chart", "Ölçülebilir performans", "Maç önü ve geriye dönük kayıt ayrı; isabet, Brier ve log loss ile."],
  ["search", "Veri kalitesi denetimi", "Gecikmiş sonuç, eksik skor ve eşleşmeyen takım adları yönetici panelinde."],
  ["shield", "Hesaplar ve yönetim", "Rol tabanlı erişim, denetim kaydı ve güvenli parola sıfırlama."],
];

const faqs = [
  ["Hero'daki isabet oranı nasıl hesaplanıyor?", "Başlangıç tarihinden sonra oynanmış her maç, yalnızca o maçtan önceki verilerle seçili modele yeniden tahmin ettirilir ve muhtemel tahmin gerçek skorla karşılaştırılır. Bu geriye dönük bir testtir; maçtan önce kaydedilen tahminler uygulamada ayrıca gösterilir."],
  ["Model yüzdeleri ne anlama geliyor?", "Yüzdeler, modelin geçmiş veriye dayanarak hesapladığı tahmini olasılıklardır. %60, benzer koşullarda yaklaşık her 10 maçın 6'sında o sonucun beklendiğini anlatır; tek bir maçı garanti etmez."],
  ["MatchLens bir bahis platformu mu?", "Hayır. Oran sunmaz, bahis almaz ve bahis şirketi oranlarını göstermez. Tahminler analiz ve model performansını izlemek içindir."],
  ["Veriler nereden geliyor?", "Fikstür ve skorlar SportScore'dan alınır ve veritabanına kaydedilir. Sağlayıcı verisi hatalı veya eksik olabilir; şüpheli kayıtlar yönetici panelinde işaretlenir."],
  ["Ücretsiz planda neler var?", "Temel Elo sıralaması, gün içinde oynanacak Süper Lig maçlarından günde 3 maç analizi (ana tahmin ve zor alternatif), tahmin performansının genel özeti ve SportScore kaynak bilgisi. Diğer ligler, skor olasılık haritası ve eski maç ayrıntıları Premium'dadır."],
  ["Premium ne kadar ve deneme var mı?", `Premium aylık ${PREMIUM_PRICE_TRY} TL. Kayıt olan herkes ilk ${TRIAL_DAYS} gün tüm Premium özelliklerini ücretsiz kullanır; deneme bitince hesap otomatik olarak ücretsiz plana döner. Çevrim içi ödeme altyapısı yakında; şimdilik Premium talepleri yönetici onayıyla etkinleşir.`],
  ["Model neleri hesaba katmıyor?", "Kadro, sakatlık, ceza, teknik direktör değişimi ve rotasyon modelde kapsamlı yer almaz. Az geçmişi olan yeni takımlarda form bilgisi sınırlıdır. Model geliştikçe bu kapsamları da eklemek mümkün olacaktır."],
];

export function Landing({ snapshot, signedIn }) {
  const { stats, sample, top, performance: perf } = snapshot;
  const primary = signedIn ? { href: "/dashboard", label: "Dashboard'a git" } : { href: "/register", label: "Ücretsiz hesap oluştur" };
  const chips = [...stats.competitionNames, ...stats.competitionNames];
  const tabs = [
    { id: "dashboard", path: "dashboard", label: "Dashboard", icon: "grid", content: <PreviewDashboard snapshot={snapshot} /> },
    { id: "analysis", path: "analysis", label: "Maç analizi", icon: "target", content: <PreviewAnalysis sample={sample} grid={snapshot.scoreGrid} /> },
    { id: "elo", path: "elo", label: "Elo sıralaması", icon: "trophy", content: <PreviewElo snapshot={snapshot} /> },
    { id: "performance", path: "performance", label: "Performans", icon: "chart", content: <PreviewPerformance perf={perf} /> },
  ];
  return (
    <div className="lp3">
      <RevealObserver />
      <div className="lp3-mesh" aria-hidden="true"><i /><i /><i /></div>
      <LandingHeader signedIn={signedIn} />
      <main id="main">
        {/* ------------------------------------------------------------ Hero */}
        <section className="hero container" aria-labelledby="hero-title">
          <div className="hero__copy">
            <span className="hero__chip rise" style={{ "--i": 0 }}><span className="hero__chip-dot" /> {perf ? `${perf.evaluated} bitmiş maçta ölçülmüş model` : "Elo tabanlı futbol analitiği"}</span>
            <h1 id="hero-title" className="hero__title rise" style={{ "--i": 1 }}>
              Maçı skordan önce<br />
              <TypedText phrases={HEADLINE_PHRASES} className="gradient-text" />
            </h1>
            <p className="hero__lead rise" style={{ "--i": 2 }}>
              MatchLens; beş büyük Avrupa ligi, Süper Lig ve UEFA turnuvalarındaki {stats.teams} kulübü tek bir Elo ölçeğinde sıralar, her maç için açıklanabilir olasılıklar üretir ve her tahminin sonucunu şeffafça ölçer.
            </p>
            <div className="hero__ctas rise" style={{ "--i": 3 }}>
              <NextLink href={primary.href} className="btn btn--primary btn--lg">{primary.label} <Icon name="arrowRight" /></NextLink>
              <a href="#onizleme" className="btn btn--lg">Canlı önizleme</a>
            </div>
            <ul className="hero__ticks rise" style={{ "--i": 4 }}>
              <li><Icon name="checkCircle" /> Ücretsiz hesap</li>
              <li><Icon name="checkCircle" /> Bahis platformu değil</li>
              <li><Icon name="checkCircle" /> Gerçek veriyle ölçüm</li>
            </ul>
          </div>
          <div className="hero__visual rise" style={{ "--i": 2 }}>
            <HeroPitch />
            <PerformanceCard perf={perf} sample={sample} leader={top[0]} />
          </div>
        </section>

        {/* ---------------------------------------------------- Competitions */}
        <section className="comp" aria-label="Kapsanan organizasyonlar">
          <p className="comp__title">{stats.competitions} organizasyon, tek güç ölçeği</p>
          <div className="comp__marquee">
            <div className="comp__track">
              {chips.map((name, i) => <span key={`${name}-${i}`} className="comp__chip" aria-hidden={i >= stats.competitionNames.length ? "true" : undefined}><Icon name="ball" /> {name}</span>)}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------- Product preview */}
        <section id="onizleme" className="sec container">
          <div className="sec__head" data-animate>
            <span className="eyebrow">Ürün</span>
            <h2 className="sec__title">Uygulamanın içi, canlı verilerle</h2>
            <p>Aşağıdaki ekranlar ekran görüntüsü değil; bu sayfa açılırken veritabanından hesaplandı.</p>
          </div>
          <ProductPreview tabs={tabs} />
        </section>

        {/* ----------------------------------------------------------- Stats */}
        <section className="container" aria-label="Veri kapsamı">
          <div className="ls-stats" data-animate>
            <div className="ls-stat card"><span className="stat__label">Elo havuzundaki takım</span><CountUp className="ls-stat__value" value={stats.teams} /><span className="stat__hint">ortak ölçekte sıralanıyor</span></div>
            <div className="ls-stat card"><span className="stat__label">Organizasyon</span><CountUp className="ls-stat__value" value={stats.competitions} duration={900} /><span className="stat__hint">6 lig + 3 UEFA turnuvası</span></div>
            <div className="ls-stat card"><span className="stat__label">Model eğitim maçı</span><CountUp className="ls-stat__value" value={stats.historyMatches} /><span className="stat__hint">başlangıç veri seti</span></div>
            <div className="ls-stat card"><span className="stat__label">{snapshot.live ? "Eşitlenmiş sonuç" : "Başlangıç tarihi"}</span>{snapshot.live ? <CountUp className="ls-stat__value" value={stats.liveResults} /> : <span className="ls-stat__value" style={{ fontSize: "1.4rem" }}>{formatDate(snapshot.asOf)}</span>}<span className="stat__hint">{snapshot.live ? `${stats.upcoming} yaklaşan fikstür` : "sonuçlar bu tarihten itibaren"}</span></div>
          </div>
        </section>

        {/* ----------------------------------------------------------- Orbit */}
        <section className="sec container orbit-sec">
          <div className="orbit-sec__copy" data-animate>
            <span className="eyebrow">Tek havuz</span>
            <h2 className="sec__title" style={{ textAlign: "left" }}>Dokuz organizasyon, tek Elo ölçeği</h2>
            <p className="muted">Premier League'deki bir kulüp ile Süper Lig'deki rakibi aynı puan sisteminde karşılaştırılır. Liglerin başlangıç Elo puanı ise ligin kalitesine göre belli olur. UEFA maçları ligler arası köprü kurar; her sonuç maç tarihine göre işlenir.</p>
            <ul className="bullet-list" style={{ marginTop: 18 }}>
              <li>Ev sahibi avantajı: +60 Elo puanı</li>
              <li>Puan değişimi: 20 × (sonuç − beklenti)</li>
              <li>Aynı gün oynanan maçlar toplu değerlendirilir</li>
              <li>Listede olmayan kulüp 1500 ile başlar</li>
            </ul>
          </div>
          <Orbit names={stats.competitionNames} />
        </section>

        {/* -------------------------------------------------------- Features */}
        <section id="ozellikler" className="sec container">
          <div className="sec__head" data-animate>
            <span className="eyebrow">Özellikler</span>
            <h2 className="sec__title">Analizden ölçüme ihtiyacınız olan her şey</h2>
            <p>Her ekran aynı veri akışını kullanır: sonuç geldiğinde Elo güncellenir, olasılıklar yeniden hesaplanır ve kayıtlı tahminler değerlendirilir.</p>
          </div>
          <div className="feat-grid">
            {features.map(([icon, title, text], i) => (
              <article key={title} className="feat card" data-animate style={{ "--i": i % 3 }}>
                <span className="feat__icon"><Icon name={icon} /></span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ------------------------------------------------------ Dark band */}
        <section className="band">
          <div className="container band__inner">
            <div className="band__copy" data-animate>
              <span className="eyebrow eyebrow--light">Neden MatchLens?</span>
              <h2>Bir yüzde vermek kolay.<br /><span className="band__muted">Onu ölçmek ve açıklamak zor.</span></h2>
              <p>Çoğu tahmin aracı tek bir sayıda durur. MatchLens o sayının nereden geldiğini, hangi alternatiflerin olduğunu ve geçmişte ne kadar tuttuğunu yan yana gösterir.</p>
              <NextLink href={primary.href} className="btn btn--light btn--lg">{primary.label} <Icon name="arrowRight" /></NextLink>
            </div>
            <div className="band__list" data-animate style={{ "--i": 1 }}>
              {["Hangi takım neden favori? Elo farkı, form ve iç saha", "En olası skor ve gol beklentisi (xG)", "Ana tahmin ve onu destekleyen zor alternatif", "Maç önü tahmin skor sonrası değiştirilmez", "Lig, tarih ve pazar bazında isabet", "Brier ve log loss ile olasılık kalitesi", "Eşleşmeyen takım ve gecikmiş skor uyarıları", "Rol tabanlı erişim ve denetim kaydı"].map((item, i) => (
                <div key={item} className="band__item spot" style={{ "--i": i }}><Icon name="checkCircle" /> {item}</div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------- Deep dives */}
        <section className="sec container">
          <div className="dive">
            <div className="dive__copy" data-animate>
              <span className="eyebrow">Maç analizi</span>
              <h2 className="sec__title" style={{ textAlign: "left" }}>Her skorun olasılığı görünür</h2>
              <p className="muted">Elo farkı, ev sahibi avantajı ve son beş maçın gol üretimi iki gol beklentisine dönüşür. Poisson skor ızgarasından 1X2, toplam gol ve karşılıklı gol olasılıkları çıkar.</p>
            </div>
            <ScoreHeatmap sample={sample} grid={snapshot.scoreGrid} />
          </div>
          <div className="dive dive--flip">
            <div className="dive__copy" data-animate>
              <span className="eyebrow">Elo hareketi</span>
              <h2 className="sec__title" style={{ textAlign: "left" }}>Sıralama sonuçlarla nefes alır</h2>
              <p className="muted">Başlangıç listesinden bugüne zirvedeki takımların nasıl yer değiştirdiğini izleyin. Her satır gerçek maç sonuçlarıyla güncellenen puanı gösterir.</p>
            </div>
            <div className="ls-visual card" data-animate><EloRace rows={snapshot.race} asOf={formatDate(snapshot.asOf, { day: "numeric", month: "short" })} /></div>
          </div>
        </section>

        {/* ------------------------------------------------------ How it works */}
        <section id="nasil-calisir" className="sec container">
          <div className="sec__head" data-animate>
            <span className="eyebrow">Nasıl çalışır</span>
            <h2 className="sec__title">Sağlayıcıdan ekrana dört adım</h2>
          </div>
          <ol className="steps">
            {[
              ["download", "Veriyi alma", "Dokuz organizasyon için fikstür, saat, durum ve skor SportScore'dan taranır."],
              ["database", "Saklama", "Maç kimliğiyle veritabanına yazılır; tekrar gelen kayıt güncellenir."],
              ["trophy", "Elo güncelleme", "Skorlar tarih sırasıyla işlenir; aynı günün maçları toplu değerlendirilir."],
              ["target", "Tahmin ve ölçüm", "Gol beklentisi, skor olasılıkları ve sonuç geldiğinde isabet."],
            ].map(([icon, title, text], i) => (
              <li key={title} className="step card" data-animate style={{ "--i": i }}>
                <div className="step__top"><span className="feat__icon"><Icon name={icon} /></span><span className="step__num num">0{i + 1}</span></div>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* --------------------------------------------------------- Pricing */}
        <section id="paketler" className="sec container pricing-sec">
          <div className="sec__head" data-animate>
            <span className="eyebrow">Paketler</span>
            <h2 className="sec__title">Ücretsiz başla, ihtiyacın büyüyünce <span className="gradient-text">Premium</span>'a geç</h2>
            <p className="sec__lead">Her yeni hesap ilk {TRIAL_DAYS} gün tüm Premium özelliklerini ücretsiz kullanır. Modelin geçmiş başarı oranı, örnek sayısı ve kapsadığı dönem her planda açıktır.</p>
          </div>
          <div data-animate style={{ "--i": 1 }}><PricingCards mode="landing" /></div>
        </section>

        {/* -------------------------------------------------------------- FAQ */}
        <section id="sss" className="sec container faq-sec">
          <div className="sec__head" data-animate><span className="eyebrow">SSS</span><h2 className="sec__title">Sık sorulanlar</h2></div>
          <div className="faq">
            {faqs.map(([q, a], i) => (
              <details key={q} className="card" data-animate style={{ "--i": i }} open={i === 0}>
                <summary>{q}<span aria-hidden="true" /></summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* -------------------------------------------------------------- CTA */}
        <section className="container" style={{ paddingBottom: "clamp(56px, 8vw, 110px)" }}>
          <div className="cta" data-animate>
            <HeroPitch uid="cta" />
            <span className="eyebrow eyebrow--light">Başlayın</span>
            <h2>Sıradaki maçı veriyle okuyun</h2>
            <p>Hesabınızı oluşturun; ilk {TRIAL_DAYS} gün tüm ligler, skor olasılık analizi ve kişisel tahmin takibi dahil Premium'u ücretsiz deneyin.</p>
            <div className="row row--wrap" style={{ justifyContent: "center" }}>
              <NextLink href={primary.href} className="btn btn--light btn--lg">{primary.label} <Icon name="arrowRight" /></NextLink>
              {!signedIn && <NextLink href="/login" className="btn btn--outline-light btn--lg">Giriş yap</NextLink>}
            </div>
          </div>
        </section>
      </main>

      <footer className="lf">
        <div className="container">
          <div className="lf__grid">
            <div className="stack stack-sm">
              <img src="/matchlens-logo-dark.png" alt="MatchLens" width="128" height="43" style={{ width: 128, height: "auto" }} />
              <p>Seçilmiş Avrupa ligleri ve UEFA turnuvaları için Elo sıralaması, maç öncesi olasılık analizi ve tahmin performansı takibi.</p>
            </div>
            <div><h4>Ürün</h4><ul><li><a href="#onizleme">Önizleme</a></li><li><a href="#ozellikler">Özellikler</a></li><li><a href="#nasil-calisir">Nasıl çalışır</a></li><li><a href="#paketler">Paketler</a></li><li><a href="#sss">SSS</a></li></ul></div>
            <div>
              <h4>Hesap</h4>
              <ul>
                {signedIn ? <li><NextLink href="/dashboard">Dashboard</NextLink></li> : <><li><NextLink href="/login">Giriş yap</NextLink></li><li><NextLink href="/register">Hesap oluştur</NextLink></li></>}
                <li><a href="https://sportscore.com/" target="_blank" rel="noopener">Powered by SportScore</a></li>
              </ul>
            </div>
          </div>
          <div className="lf__bottom"><span>© MatchLens by MTE</span><span>Model olasılıkları sonuç garantisi değildir · Bahis platformu değildir</span></div>
        </div>
      </footer>
    </div>
  );
}
