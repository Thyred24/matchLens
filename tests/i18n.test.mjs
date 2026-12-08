import test from "node:test";
import assert from "node:assert/strict";
import catalog from "../lib/i18n/messages/index.mjs";
import serverMessages from "../lib/i18n/messages/server.mjs";
import { createI18n, localizeMessage, premiumPrice, translate } from "../lib/i18n/index.mjs";
import { normalizeLocale } from "../lib/i18n/config.mjs";
import { localizeMarket } from "../lib/i18n/markets.mjs";
import { PREMIUM_PRICES, premiumPriceFor } from "../lib/plans.mjs";

const placeholders = (value) => [...JSON.stringify(value).matchAll(/\{(\w+)[|}]/g)].map((m) => m[1]).sort().join(",");
const tags = (value) => JSON.stringify(value).match(/<\/?\w+>/g)?.sort().join(",") || "";
const shape = (value) => (Array.isArray(value) ? value.map(shape) : typeof value);

test("every catalog entry has Turkish and English text with matching placeholders, markup and shape", () => {
  let count = 0;
  for (const [ns, entries] of Object.entries(catalog)) {
    for (const [key, pair] of Object.entries(entries)) {
      const id = `${ns}.${key}`;
      assert.ok(Array.isArray(pair) && pair.length === 2, `${id} must be [tr, en]`);
      const [tr, en] = pair;
      assert.ok(tr !== undefined && tr !== "" && en !== undefined && en !== "", `${id} has an empty side`);
      assert.deepEqual(shape(en), shape(tr), `${id} Turkish/English shape differs`);
      assert.equal(placeholders(en), placeholders(tr), `${id} placeholders differ`);
      assert.equal(tags(en), tags(tr), `${id} markup differs`);
      count += 1;
    }
  }
  assert.ok(count > 1000);
});

test("server message pairs are complete and unique", () => {
  const seen = new Set();
  for (const [tr, en] of serverMessages) {
    assert.ok(tr && en, `empty pair for ${tr}`);
    assert.ok(!seen.has(tr), `duplicate server message: ${tr}`);
    seen.add(tr);
  }
});

test("Turkish is the default and unknown locales fall back to it", () => {
  assert.equal(normalizeLocale(undefined), "tr");
  assert.equal(normalizeLocale("de"), "tr");
  assert.equal(normalizeLocale("EN"), "en");
  assert.equal(translate("xx", "nav.matches"), "Maçlar");
  assert.equal(translate("en", "nav.matches"), "Matches");
});

test("Premium prices are defined per language and never converted", () => {
  assert.deepEqual({ ...PREMIUM_PRICES.tr }, { amount: 99, currency: "TRY", interval: "month" });
  assert.deepEqual({ ...PREMIUM_PRICES.en }, { amount: 1.99, currency: "USD", interval: "month" });
  assert.equal(premiumPriceFor("en").amount, 1.99);
  assert.equal(premiumPriceFor("tr").amount, 99);
  assert.equal(premiumPriceFor("fr").currency, "TRY");
  assert.equal(premiumPrice("tr").perMonth, "99 TL / aylık");
  assert.equal(premiumPrice("en").perMonth, "$1.99 / month");
  assert.equal(createI18n("en").price.trialDays, 7);
});

test("market labels and server messages are translated for display only", () => {
  const match = { home: "Arsenal", away: "Chelsea" };
  assert.equal(localizeMarket("MS1 + 2.5 Üst", "en", match), "Arsenal to win + Over 2.5");
  assert.equal(localizeMarket("MS1 + 2.5 Üst", "tr", match), "Arsenal kazanır + 2.5 Üst");
  assert.equal(localizeMarket("Beraberlik + KG Var", "en"), "Draw + BTTS: Yes");
  assert.equal(localizeMarket("Fenerbahçe 1.5 Üst", "en"), "Fenerbahçe over 1.5");
  assert.equal(localizeMarket("Skor 2–1", "en"), "Score 2–1");
  assert.equal(localizeMarket("İY/MS 1/X", "en"), "HT/FT 1/X");
  assert.equal(localizeMessage("Kayıt bulunamadı.", "en"), "Record not found.");
  assert.equal(localizeMessage("Kayıt bulunamadı.", "tr"), "Kayıt bulunamadı.");
  assert.match(localizeMessage("Bugünkü 3 analiz hakkını kullandın. Yarın yenilenir veya Premium'a geçebilirsin.", "en"), /3 analyses/);
});

test("number and date formats follow the language", () => {
  const tr = createI18n("tr").fmt, en = createI18n("en").fmt;
  assert.equal(en.elo(1523.4), "1,523");
  assert.equal(tr.elo(1523.4), "1.523");
  assert.equal(en.percent(0.612), "61.2%");
  assert.equal(tr.percent(0.612), "%61,2");
  assert.match(en.date("2026-12-07", { day: "numeric", month: "long" }), /December 7/);
  assert.match(tr.date("2026-12-07", { day: "numeric", month: "long" }), /7 Aralık/);
});

test("English counts use singular and plural nouns", () => {
  assert.equal(translate("en", "dashboard.matchesN", { n: 1 }), "1 match");
  assert.equal(translate("en", "dashboard.matchesN", { n: 3 }), "3 matches");
  assert.equal(translate("tr", "dashboard.matchesN", { n: 3 }), "3 maç");
  assert.equal(translate("en", "nav.trialChip", { days: 1 }), "Premium trial · 1 day");
});
