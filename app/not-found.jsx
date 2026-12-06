import NextLink from "next/link";
import { Icon } from "@/components/ui/icons";

export const metadata = { title: "Sayfa bulunamadı" };

export default function NotFound() {
  return (
    <main id="main" className="container container--narrow" style={{ minHeight: "70vh", display: "grid", placeItems: "center", paddingBlock: 48 }}>
      <div className="card card--pad-lg reveal" style={{ width: "min(560px, 100%)", textAlign: "center" }}>
        <div className="stack" style={{ alignItems: "center" }}>
          <span className="empty__icon"><Icon name="pitch" /></span>
          <span className="eyebrow eyebrow--plain">404 · Ofsayt</span>
          <h1 className="h1">Aradığınız sayfa sahada yok</h1>
          <p className="muted">Bağlantı değişmiş veya sayfa kaldırılmış olabilir.</p>
          <div className="row row--wrap" style={{ justifyContent: "center", marginTop: 8 }}>
            <NextLink href="/" className="btn btn--ghost"><Icon name="home" /> Ana sayfa</NextLink>
            <NextLink href="/dashboard" className="btn btn--primary">Dashboard <Icon name="arrowRight" /></NextLink>
          </div>
        </div>
      </div>
    </main>
  );
}
