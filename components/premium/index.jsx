"use client";

import NextLink from "next/link";
import { PageHead } from "@/components/ui";
import { Icon } from "@/components/ui/icons";
import { ExtraBadges, PlanBadge, useMembership } from "@/components/membership";
import { PricingCards } from "@/components/pricing";
import { useI18n } from "@/components/i18n";
import { FREE_COMPETITION, FREE_DAILY_UNLOCKS, TRIAL_DAYS } from "@/lib/plans.mjs";

// [catalog key, free plan, premium plan]; strings in the plan columns are catalog keys too.
const COMPARE = [
  ["cmpElo", true, true],
  ["cmpLeague", "cmpPerDay", "cmpUnlimited"],
  ["cmpOther", false, true],
  ["cmpPicks", true, true],
  ["cmpHeat", false, true],
  ["cmpPerf", true, true],
  ["cmpFilters", false, true],
  ["cmpRange", false, true],
  ["cmpWatch", false, true],
  ["cmpMail", false, true],
  ["cmpPredictions", false, true],
  ["cmpCsv", false, true],
];

export default function PremiumPage() {
  const m = useMembership();
  const { t } = useI18n();
  const vars = { league: FREE_COMPETITION, n: FREE_DAILY_UNLOCKS };
  const cell = (v) => (v === true ? <Icon name="check" className="cmp-yes" /> : v === false ? <span className="cmp-no">—</span> : <b>{t(`pricing.${v}`, vars)}</b>);
  return (
    <div className="stack stack-lg">
      <PageHead
        eyebrow={t("pricing.pageEyebrow")}
        title={t("pricing.pageTitle")}
        accent={t("pricing.pageAccent")}
        description={t("pricing.pageDesc")}
        actions={<div className="row row--wrap" style={{ "--gap": "8px" }}><PlanBadge membership={m.membership} /><ExtraBadges badges={m.membership?.extraBadges} /></div>}
      />
      <PricingCards mode="app" membership={m.membership} openRequest={m.openRequest} onRequested={m.refresh} />
      <section className="card card--pad-lg reveal" aria-labelledby="compare-title">
        <h2 id="compare-title" className="section-title" style={{ marginBottom: 14 }}>{t("pricing.compareTitle")}</h2>
        <div className="table-wrap">
          <table className="table compare-table">
            <thead><tr><th>{t("pricing.feature")}</th><th>{t("pricing.freeName")}</th><th>Premium</th></tr></thead>
            <tbody>{COMPARE.map(([label, free, premium]) => <tr key={label}><td>{t(`pricing.${label}`, vars)}</td><td>{cell(free)}</td><td>{cell(premium)}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
      <p className="subtle xs">{t("pricing.pageFootnote", { days: TRIAL_DAYS })} <NextLink href="/account" className="link-quiet">{t("nav.account")}</NextLink></p>
    </div>
  );
}
