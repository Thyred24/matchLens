"use client";

import NextLink from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icons";

const sections = [["#onizleme", "Ürün"], ["#ozellikler", "Özellikler"], ["#nasil-calisir", "Nasıl çalışır"], ["#paketler", "Paketler"], ["#sss", "SSS"]];

export function LandingHeader({ signedIn }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const onKey = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("scroll", onScroll); document.removeEventListener("keydown", onKey); };
  }, []);
  return (
    <header className="lh" data-scrolled={scrolled || open}>
      <div className="lh__inner">
        <NextLink href="/" className="lh__brand" aria-label="MatchLens ana sayfa"><img src="/matchlens-logo-dark.png" alt="MatchLens" width="120" height="40" /></NextLink>
        <nav className="lh__nav" aria-label="Sayfa bölümleri">
          {sections.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
        </nav>
        <div className="lh__cta">
          {signedIn ? (
            <NextLink href="/dashboard" className="btn btn--primary">Dashboard <Icon name="arrowRight" /></NextLink>
          ) : (
            <>
              <NextLink href="/login" className="btn">Giriş yap</NextLink>
              <NextLink href="/register" className="btn btn--primary">7 gün Premium dene</NextLink>
            </>
          )}
        </div>
        <button type="button" className="btn btn--icon lh__toggle" aria-label={open ? "Menüyü kapat" : "Menüyü aç"} aria-expanded={open} aria-controls="lp-mobile-menu" onClick={() => setOpen((v) => !v)}>
          <Icon name={open ? "close" : "menu"} />
        </button>
      </div>
      {open && (
        <nav id="lp-mobile-menu" className="lh__mobile" aria-label="Mobil menü" onClick={() => setOpen(false)}>
          {sections.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          {signedIn ? <NextLink href="/dashboard" className="btn btn--primary btn--block">Dashboard</NextLink> : <><NextLink href="/login" className="btn btn--block">Giriş yap</NextLink><NextLink href="/register" className="btn btn--primary btn--block">Ücretsiz başla</NextLink></>}
        </nav>
      )}
    </header>
  );
}
