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
import { LanguageSwitcher, useI18n } from "@/components/i18n";
import "./app.css";

// Navigation keys point into the nav namespace of the i18n catalog.
const groups = [
  ["groupAnalysis", [["/dashboard", "dashboard", "grid"], ["/matches", "matches", "calendar"], ["/elo", "elo", "trophy"], ["/performance", "performance", "chart"]]],
  ["groupPersonal", [["/predictions", "predictions", "bookmark", true], ["/premium", "plans", "sparkles"]]],
];
const extra = { "/account": ["groupAccount", "account"], "/analysis": ["groupAnalysis", "analysis"], "/admin": ["groupAdmin", "admin"] };

const initials = (name) => String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("tr") || "?";

async function logout() {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
  window.location.assign("/");
}

function crumbsFor(path) {
  for (const [group, links] of groups) for (const [href, label] of links) if (path === href || path.startsWith(`${href}/`)) return [group, label];
  for (const [href, pair] of Object.entries(extra)) if (path === href || path.startsWith(`${href}/`)) return pair;
  return [null, null];
}

// The admin panel is intentionally not linked here: administrators open /admin directly or from their account page.
function NavLinks({ active, isPremium, isAdmin }) {
  const { t } = useI18n();
  return (
    <>
      {groups.map(([label, links]) => (
        <div key={label} className="side-group">
          <span className="sidebar__label">{t(`nav.${label}`)}</span>
          <nav className="sidebar__nav" aria-label={t(`nav.${label}`)}>
            {links.filter(([href]) => !(isAdmin && href === "/premium")).map(([href, text, icon, premiumOnly]) => (
              <NextLink key={href} href={href} className="side-link" aria-current={active(href) ? "page" : undefined}>
                <span className="side-link__icon"><Icon name={icon} /></span>{t(`nav.${text}`)}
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
  const { t } = useI18n();
  return (
    <div className="live-card">
      <div className="live-card__head"><i aria-hidden="true" /> {t("nav.liveFeed")}</div>
      <div className="live-card__nums">
        <div><strong>{hydrated ? results.length : "—"}</strong><span>{t("nav.results")}</span></div>
        <div><strong>{hydrated ? fixtures.length : "—"}</strong><span>{t("nav.fixtures")}</span></div>
      </div>
      <p>{cloudEnabled ? t("nav.cloudStore") : t("nav.localStore")} · {t("nav.feedNote")}</p>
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
  const { t, fmt, price } = useI18n();
  const active = (href) => path === href || path.startsWith(`${href}/`) || (href === "/matches" && path.startsWith("/analysis"));
  const [sectionKey, pageKey] = crumbsFor(path);
  const section = sectionKey ? t(`nav.${sectionKey}`) : "MatchLens";
  const page = pageKey ? t(`nav.${pageKey}`) : "";
  const pages = [
    ...groups.flatMap(([group, links]) => links.map(([href, label, icon]) => ({ href, label: t(`nav.${label}`), icon, group: t(`nav.${group}`) }))),
    { href: "/account", label: t("nav.account"), icon: "user", group: t("nav.groupAccount") },
  ];
  const today = fmt.dateTime(new Date(), { weekday: "short", day: "numeric", month: "short" });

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
      <aside className="sidebar" aria-label={t("nav.appMenu")}>
        <div className="sidebar__inner">
          <NextLink href="/dashboard" className="sidebar__brand" aria-label={t("nav.brandHome")}><img src="/matchlens-logo-dark.png" alt="MatchLens" width="132" height="44" /></NextLink>
          <button type="button" className="side-search" onClick={() => setPaletteOpen(true)}>
            <Icon name="search" /><span>{t("nav.quickSearch")}</span><kbd>Ctrl K</kbd>
          </button>
          <NavLinks active={active} isPremium={isPremium} isAdmin={membership?.isAdmin} />
          {!isPremium && <NextLink href="/premium" className="upsell-card"><span><Icon name="sparkles" /> Premium</span><strong>{t("nav.upsellTitle")}</strong><em>{t("nav.upsellPrice", { price: price.label })}</em></NextLink>}
          <LiveCard />
        </div>
      </aside>

      <div className="shell-main">
        <header className="topbar" data-scrolled={scrolled || drawerOpen}>
          <NextLink href="/dashboard" className="topbar__logo" aria-label={t("nav.brandHome")}><img src="/matchlens-logo-dark.png" alt="MatchLens" width="96" height="32" /></NextLink>
          <nav className="crumbs" aria-label={t("nav.location")}>
            <span>{section}</span>
            {page && <><Icon name="chevronRight" /><strong aria-current="page">{page}</strong></>}
          </nav>
          <button type="button" className="top-search" onClick={() => setPaletteOpen(true)} aria-label={t("nav.searchLabel")}>
            <Icon name="search" /><span>{t("nav.searchPlaceholder")}</span><kbd>Ctrl K</kbd>
          </button>
          <div className="topbar__end">
            {membership?.trial && <NextLink href="/premium" className="trial-chip"><Icon name="sparkles" />{t("nav.trialChip", { days: membership.daysLeft })}</NextLink>}
            {!isPremium && <NextLink href="/premium" className="trial-chip trial-chip--free"><Icon name="sparkles" />{t("nav.goPremium")}</NextLink>}
            <LanguageSwitcher className="topbar__lang" />
            <span className="date-chip"><Icon name="calendar" />{today}</span>
            <button type="button" className="icon-btn" aria-label={t("nav.sendFeedback")} title={t("nav.feedback")} onClick={() => setFeedbackOpen(true)}><Icon name="message" /></button>
            <div className="user-menu" ref={menuRef}>
              <button type="button" className="user-btn" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
                <span className="avatar" aria-hidden="true">{initials(user?.name)}</span>
                <span className="user-btn__text"><strong className="truncate">{user?.name}</strong><PlanBadge membership={membership} size="xs" /></span>
                <Icon name="chevronDown" />
              </button>
              {menuOpen && (
                <div className="user-menu__panel" role="menu">
                  <div className="user-menu__head"><strong>{user?.name}</strong><span className="user-menu__email">{user?.email}</span><div className="user-menu__badges"><PlanBadge membership={membership} size="sm" /></div></div>
                  <NextLink className="menu-item" role="menuitem" href="/account"><Icon name="user" /> {t("nav.account")}</NextLink>
                  <NextLink className="menu-item" role="menuitem" href="/predictions"><Icon name="bookmark" /> {t("nav.predictions")}</NextLink>
                  {!membership?.isAdmin && <NextLink className="menu-item" role="menuitem" href="/premium"><Icon name="sparkles" /> {isPremium && !membership?.trial ? t("nav.myPlan") : t("nav.goPremium")}</NextLink>}
                  <button type="button" className="menu-item" role="menuitem" onClick={() => { setMenuOpen(false); setFeedbackOpen(true); }}><Icon name="message" /> {t("nav.sendFeedback")}</button>
                  <hr className="divider" style={{ margin: "6px 0" }} />
                  <button type="button" className="menu-item menu-item--danger" role="menuitem" onClick={logout}><Icon name="logout" /> {t("nav.logout")}</button>
                </div>
              )}
            </div>
            <button type="button" className="icon-btn topbar__menu" aria-label={drawerOpen ? t("nav.closeMenu") : t("nav.openMenu")} aria-expanded={drawerOpen} aria-controls="mobile-nav" onClick={() => setDrawerOpen((v) => !v)}>
              <Icon name={drawerOpen ? "close" : "menu"} />
            </button>
          </div>
        </header>
        {drawerOpen && (
          <div id="mobile-nav" className="mobile-nav">
            <button type="button" className="side-search" onClick={() => { setDrawerOpen(false); setPaletteOpen(true); }}><Icon name="search" /><span>{t("nav.quickSearch")}</span></button>
            <LanguageSwitcher className="mobile-nav__lang" />
            <NavLinks active={active} isPremium={isPremium} isAdmin={membership?.isAdmin} />
            <div className="side-group">
              <span className="sidebar__label">{t("nav.groupAccount")}</span>
              <NextLink href="/account" className="side-link" aria-current={active("/account") ? "page" : undefined}><span className="side-link__icon"><Icon name="user" /></span>{t("nav.account")}</NextLink>
              <button type="button" className="side-link" onClick={() => { setDrawerOpen(false); setFeedbackOpen(true); }}><span className="side-link__icon"><Icon name="message" /></span>{t("nav.sendFeedback")}</button>
              <button type="button" className="side-link" onClick={logout}><span className="side-link__icon"><Icon name="logout" /></span>{t("nav.logout")}</button>
            </div>
          </div>
        )}
        <main id="main" className="shell-content" tabIndex={-1}>{children}</main>
        <footer className="shell-footer">
          <div className="app-footer__links">
            <a href="https://sportscore.com/" rel="noopener" target="_blank">{t("common.poweredBy")}</a>
            <span className="dot-sep" aria-hidden="true" />
            <span>MatchLens by MTE</span>
          </div>
          <div className="app-footer__links">
            <span>{t("common.disclaimer")}</span>
            <button type="button" className="footer-button" onClick={() => setFeedbackOpen(true)}>{t("nav.feedback")}</button>
          </div>
        </footer>
      </div>
      {paletteOpen && <CommandPalette pages={pages} onClose={() => setPaletteOpen(false)} />}
      {feedbackOpen && <FeedbackDialog onClose={() => setFeedbackOpen(false)} />}
      <FavoriteTeamPrompt />
    </div>
  );
}
