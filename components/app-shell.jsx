"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useFootballStore } from "@/components/store";
import { Icon } from "@/components/ui/icons";
import { FeedbackDialog } from "@/components/feedback-dialog";
import { CommandPalette } from "@/components/command-palette";
import { PlanBadge, useMembership } from "@/components/membership";
import { FavoriteTeamPrompt } from "@/components/favorite-team";
import "./app.css";

const groups = [
  ["Analiz", [["/dashboard", "Dashboard", "grid"], ["/matches", "Maçlar", "calendar"], ["/elo", "Elo sıralaması", "trophy"], ["/performance", "Tahmin performansı", "chart"]]],
  ["Kişisel", [["/predictions", "Kişisel Tahminlerim", "bookmark", true], ["/premium", "Planlar", "sparkles"]]],
];
const extra = { "/account": ["Hesap", "Hesabım"], "/analysis": ["Analiz", "Maç analizi"], "/admin": ["Yönetim", "Yönetim paneli"] };

const initials = (name) => String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("tr") || "?";

async function logout() {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
  window.location.assign("/");
}

function crumbsFor(path) {
  for (const [group, links] of groups) for (const [href, label] of links) if (path === href || path.startsWith(`${href}/`)) return [group, label];
  for (const [href, pair] of Object.entries(extra)) if (path === href || path.startsWith(`${href}/`)) return pair;
  return ["MatchLens", ""];
}

// The admin panel is intentionally not linked here: administrators open /admin directly or from their account page.
function NavLinks({ active, isPremium, isAdmin }) {
  return (
    <>
      {groups.map(([label, links]) => (
        <div key={label} className="side-group">
          <span className="sidebar__label">{label}</span>
          <nav className="sidebar__nav" aria-label={label}>
            {links.filter(([href]) => !(isAdmin && href === "/premium")).map(([href, text, icon, premiumOnly]) => (
              <NextLink key={href} href={href} className="side-link" aria-current={active(href) ? "page" : undefined}>
                <span className="side-link__icon"><Icon name={icon} /></span>{text}
                {premiumOnly && !isPremium && <span className="side-link__lock" title="Premium"><Icon name="lock" /></span>}
              </NextLink>
            ))}
          </nav>
        </div>
      ))}
    </>
  );
}

function LiveCard() {
  const { fixtures, results, hydrated, cloudEnabled } = useFootballStore();
  return (
    <div className="live-card">
      <div className="live-card__head"><i aria-hidden="true" /> Canlı veri akışı</div>
      <div className="live-card__nums">
        <div><strong>{hydrated ? results.length : "—"}</strong><span>sonuç</span></div>
        <div><strong>{hydrated ? fixtures.length : "—"}</strong><span>fikstür</span></div>
      </div>
      <p>{cloudEnabled ? "Ortak bulut kaydı" : "Yerel maç veritabanı"} · yeni skorlar en geç 5 dakikada işlenir.</p>
    </div>
  );
}

export function AppShell({ user, children }) {
  const path = usePathname() || "";
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef(null);
  const { membership, isPremium } = useMembership();
  const active = (href) => path === href || path.startsWith(`${href}/`) || (href === "/matches" && path.startsWith("/analysis"));
  const [section, page] = crumbsFor(path);
  const pages = [
    ...groups.flatMap(([group, links]) => links.map(([href, label, icon]) => ({ href, label, icon, group }))),
    { href: "/account", label: "Hesabım", icon: "user", group: "Hesap" },
  ];
  const today = new Intl.DateTimeFormat("tr-TR", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Istanbul" }).format(new Date());

  useEffect(() => { setMenuOpen(false); setDrawerOpen(false); setPaletteOpen(false); }, [path]);
  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setPaletteOpen((v) => !v); return; }
      if (event.key === "Escape") { setMenuOpen(false); setDrawerOpen(false); }
    };
    const onClick = (event) => { if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false); };
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick); window.removeEventListener("scroll", onScroll); };
  }, []);
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [drawerOpen]);

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Uygulama menüsü">
        <div className="sidebar__inner">
          <NextLink href="/dashboard" className="sidebar__brand" aria-label="MatchLens maç merkezi"><img src="/matchlens-logo-dark.png" alt="MatchLens" width="132" height="44" /></NextLink>
          <button type="button" className="side-search" onClick={() => setPaletteOpen(true)}>
            <Icon name="search" /><span>Hızlı ara</span><kbd>Ctrl K</kbd>
          </button>
          <NavLinks active={active} isPremium={isPremium} isAdmin={membership?.isAdmin} />
          {!isPremium && <NextLink href="/premium" className="upsell-card"><span><Icon name="sparkles" /> Premium</span><strong>Tüm ligler, ısı haritası ve kişisel tahminler</strong><em>Ayda 99 TL · Planları gör</em></NextLink>}
          <LiveCard />
        </div>
      </aside>

      <div className="shell-main">
        <header className="topbar" data-scrolled={scrolled || drawerOpen}>
          <NextLink href="/dashboard" className="topbar__logo" aria-label="MatchLens maç merkezi"><img src="/matchlens-logo-dark.png" alt="MatchLens" width="96" height="32" /></NextLink>
          <nav className="crumbs" aria-label="Konum">
            <span>{section}</span>
            {page && <><Icon name="chevronRight" /><strong aria-current="page">{page}</strong></>}
          </nav>
          <button type="button" className="top-search" onClick={() => setPaletteOpen(true)} aria-label="Takım, maç veya sayfa ara">
            <Icon name="search" /><span>Takım, maç veya sayfa ara…</span><kbd>Ctrl K</kbd>
          </button>
          <div className="topbar__end">
            {membership?.trial && <NextLink href="/premium" className="trial-chip"><Icon name="sparkles" />Premium deneme · {membership.daysLeft} gün</NextLink>}
            {!isPremium && <NextLink href="/premium" className="trial-chip trial-chip--free"><Icon name="sparkles" />Premium'a geç</NextLink>}
            <span className="date-chip"><Icon name="calendar" />{today}</span>
            <button type="button" className="icon-btn" aria-label="Geri bildirim gönder" title="Geri bildirim" onClick={() => setFeedbackOpen(true)}><Icon name="message" /></button>
            <div className="user-menu" ref={menuRef}>
              <button type="button" className="user-btn" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
                <span className="avatar" aria-hidden="true">{initials(user?.name)}</span>
                <span className="user-btn__text"><strong className="truncate">{user?.name}</strong><PlanBadge membership={membership} size="xs" /></span>
                <Icon name="chevronDown" />
              </button>
              {menuOpen && (
                <div className="user-menu__panel" role="menu">
                  <div className="user-menu__head"><strong>{user?.name}</strong><span className="user-menu__email">{user?.email}</span><div className="user-menu__badges"><PlanBadge membership={membership} size="sm" /></div></div>
                  <NextLink className="menu-item" role="menuitem" href="/account"><Icon name="user" /> Hesabım</NextLink>
                  <NextLink className="menu-item" role="menuitem" href="/predictions"><Icon name="bookmark" /> Kişisel Tahminlerim</NextLink>
                  {!membership?.isAdmin && <NextLink className="menu-item" role="menuitem" href="/premium"><Icon name="sparkles" /> {isPremium && !membership?.trial ? "Planım" : "Premium'a geç"}</NextLink>}
                  <button type="button" className="menu-item" role="menuitem" onClick={() => { setMenuOpen(false); setFeedbackOpen(true); }}><Icon name="message" /> Geri bildirim gönder</button>
                  <hr className="divider" style={{ margin: "6px 0" }} />
                  <button type="button" className="menu-item menu-item--danger" role="menuitem" onClick={logout}><Icon name="logout" /> Çıkış yap</button>
                </div>
              )}
            </div>
            <button type="button" className="icon-btn topbar__menu" aria-label={drawerOpen ? "Menüyü kapat" : "Menüyü aç"} aria-expanded={drawerOpen} aria-controls="mobile-nav" onClick={() => setDrawerOpen((v) => !v)}>
              <Icon name={drawerOpen ? "close" : "menu"} />
            </button>
          </div>
        </header>
        {drawerOpen && (
          <div id="mobile-nav" className="mobile-nav">
            <button type="button" className="side-search" onClick={() => { setDrawerOpen(false); setPaletteOpen(true); }}><Icon name="search" /><span>Hızlı ara</span></button>
            <NavLinks active={active} isPremium={isPremium} isAdmin={membership?.isAdmin} />
            <div className="side-group">
              <span className="sidebar__label">Hesap</span>
              <NextLink href="/account" className="side-link" aria-current={active("/account") ? "page" : undefined}><span className="side-link__icon"><Icon name="user" /></span>Hesabım</NextLink>
              <button type="button" className="side-link" onClick={() => { setDrawerOpen(false); setFeedbackOpen(true); }}><span className="side-link__icon"><Icon name="message" /></span>Geri bildirim gönder</button>
              <button type="button" className="side-link" onClick={logout}><span className="side-link__icon"><Icon name="logout" /></span>Çıkış yap</button>
            </div>
          </div>
        )}
        <main id="main" className="shell-content" tabIndex={-1}>{children}</main>
        <footer className="shell-footer">
          <div className="app-footer__links">
            <a href="https://sportscore.com/" rel="noopener" target="_blank">Powered by SportScore</a>
            <span className="dot-sep" aria-hidden="true" />
            <span>MatchLens by MTE</span>
          </div>
          <div className="app-footer__links">
            <span>Model olasılıkları sonuç garantisi değildir.</span>
            <button type="button" className="footer-button" onClick={() => setFeedbackOpen(true)}>Geri bildirim</button>
          </div>
        </footer>
      </div>
      {paletteOpen && <CommandPalette pages={pages} onClose={() => setPaletteOpen(false)} />}
      {feedbackOpen && <FeedbackDialog onClose={() => setFeedbackOpen(false)} />}
      <FavoriteTeamPrompt />
    </div>
  );
}
