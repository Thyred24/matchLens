// MatchLens model adları ve sürümleri: tek kaynak.
// Yalnızca ekranda görünen adlardır; model kodu, Elo hesabı ve kayıtlı veriler bu dosyaya bağlı değildir.
// Bir modelin hesaplaması güncellendiğinde yalnızca ilgili "version" değeri artırılır (1.0 → 1.1 → 2.0).
// Teknik kimlikler (active / learned / hybrid) model-comparison.js içinde olduğu gibi kalır.
export const MODELS = Object.freeze({
  classic: Object.freeze({ id: "active", version: "1.0", name: { tr: "Lens Klasik", en: "Lens Classic" }, short: { tr: "Klasik", en: "Classic" } }),
  form: Object.freeze({ id: "learned", version: "1.0", name: { tr: "Lens Form", en: "Lens Form" }, short: { tr: "Form", en: "Form" } }),
  blend: Object.freeze({ id: "hybrid", version: "1.0", name: { tr: "Lens Karma", en: "Lens Blend" }, short: { tr: "Karma", en: "Blend" } }),
});

/** Ekranda kullanılan tam ad: "Lens Form v1.0". */
export const modelLabel = (key, locale = "tr") => {
  const model = MODELS[key];
  return model ? `${model.name[locale === "en" ? "en" : "tr"]} v${model.version}` : key;
};

/** Çeviri metinlerine otomatik eklenen yer tutucular: {mClassic}, {mForm}, {mBlend} ve kısa adlar {kClassic}… */
export function modelVars(locale = "tr") {
  const code = locale === "en" ? "en" : "tr";
  return {
    mClassic: modelLabel("classic", code), mForm: modelLabel("form", code), mBlend: modelLabel("blend", code),
    kClassic: MODELS.classic.short[code], kForm: MODELS.form.short[code], kBlend: MODELS.blend.short[code],
  };
}
