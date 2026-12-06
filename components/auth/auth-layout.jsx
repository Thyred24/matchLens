import NextLink from "next/link";
import { Icon } from "@/components/ui/icons";

export function AuthLayout({ children, aside }) {
  return (
    <div className="auth">
      <aside className="auth-aside" aria-label="MatchLens hakkında">
        <NextLink href="/" className="brand"><img src="/matchlens-logo-light.png" alt="MatchLens" width="132" height="44" style={{ height: 40, width: "auto" }} /></NextLink>
        <div className="auth-aside__copy reveal">
          <span className="eyebrow">{aside?.eyebrow || "MatchLens"}</span>
          <h2 className="h-display" style={{ fontSize: "clamp(2rem, 3.4vw, 3rem)" }}>{aside?.title || <>Maçın hikâyesi <span className="gradient-text">sayılarda</span>.</>}</h2>
          <p>{aside?.text || "Elo sıralaması, maç öncesi olasılıklar ve ölçülebilir tahmin performansı tek bir analiz alanında."}</p>
          <ul className="auth-points">
            <li><Icon name="trophy" /> Beş büyük lig, Süper Lig ve UEFA turnuvaları için ortak Elo ölçeği</li>
            <li><Icon name="target" /> Ana tahmin ve zor alternatif aynı skor dağılımından</li>
            <li><Icon name="chart" /> Maç önü tahminler ve geriye dönük testler ayrı ölçülür</li>
          </ul>
        </div>
        <p className="subtle xs">Model olasılıkları sonuç garantisi değildir. Veri: <a className="link" href="https://sportscore.com/" target="_blank" rel="noopener">SportScore</a></p>
      </aside>
      <main id="main" className="auth-main">
        <div className="auth-main__top">
          <NextLink href="/" className="link-quiet"><Icon name="arrowLeft" /> Ana sayfa</NextLink>
          <NextLink href="/" className="brand show-mobile" aria-label="MatchLens"><img src="/matchlens-logo-dark.png" alt="MatchLens" width="96" height="32" style={{ height: 28, width: "auto" }} /></NextLink>
        </div>
        <div className="auth-main__body">{children}</div>
        <p className="auth-legal">MatchLens by MTE · Hesabınız için yalnızca ad, e-posta ve oturum zamanları saklanır.</p>
      </main>
    </div>
  );
}

export function safeNext(value) {
  const next = String(value || "");
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") && !next.startsWith("/api") ? next : "/dashboard";
}
