"use client";

import NextLink from "next/link";
import { PageHead } from "@/components/ui";
import { Icon } from "@/components/ui/icons";
import { ExtraBadges, PlanBadge, useMembership } from "@/components/membership";
import { PricingCards } from "@/components/pricing";
import { FREE_COMPETITION, FREE_DAILY_UNLOCKS } from "@/lib/plans.mjs";

const COMPARE = [
  ["Temel Elo sıralaması", true, true],
  [`${FREE_COMPETITION} maç analizi`, `Günde ${FREE_DAILY_UNLOCKS}`, "Sınırsız"],
  ["Diğer ligler ve UEFA turnuvaları", false, true],
  ["Ana tahmin ve zor alternatif", true, true],
  ["Skor olasılık ısı haritası", false, true],
  ["Tahmin performansı genel özeti", true, true],
  ["Eski maç ayrıntıları, lig / pazar / dönem filtresi", false, true],
  ["Elo ve form değişimi (tarih aralığı)", false, true],
  ["Takım ve lig takip listeleri", false, true],
  ["Tuttuğun takımın maç günü e-postası", false, true],
  ["Kişisel Tahminlerim ve Topluluk Tahminleri", false, true],
  ["Karşılaştırma grafikleri ve CSV raporları", false, true],
];

export default function PremiumPage() {
  const m = useMembership();
  const cell = (v) => (v === true ? <Icon name="check" className="cmp-yes" /> : v === false ? <span className="cmp-no">—</span> : <b>{v}</b>);
  return (
    <div className="stack stack-lg">
      <PageHead
        eyebrow="Planlar"
        title="Daha çok analiz,"
        accent="daha az tahmin yükü."
        description="Ücretsiz plan MatchLens'i tanımak için yeterli; Premium tüm ligleri, skor olasılık analizini ve kişisel takip araçlarını açar."
        actions={<div className="row row--wrap" style={{ "--gap": "8px" }}><PlanBadge membership={m.membership} /><ExtraBadges badges={m.membership?.extraBadges} /></div>}
      />
      <PricingCards mode="app" membership={m.membership} openRequest={m.openRequest} onRequested={m.refresh} />
      <section className="card card--pad-lg reveal" aria-labelledby="compare-title">
        <h2 id="compare-title" className="section-title" style={{ marginBottom: 14 }}>Plan karşılaştırması</h2>
        <div className="table-wrap">
          <table className="table compare-table">
            <thead><tr><th>Özellik</th><th>Ücretsiz</th><th>Premium</th></tr></thead>
            <tbody>{COMPARE.map(([label, free, premium]) => <tr key={label}><td>{label}</td><td>{cell(free)}</td><td>{cell(premium)}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
      <p className="subtle xs">Çevrim içi ödeme altyapısı henüz bağlı değil: Premium talebi yönetici onayıyla etkinleşir. Yeni kayıtlar ilk 7 gün Premium özelliklerini ücretsiz kullanır. Olasılıklar sonuç garantisi değildir. <NextLink href="/account" className="link-quiet">Hesabım</NextLink></p>
    </div>
  );
}
