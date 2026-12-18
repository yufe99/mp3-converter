"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { uiStringsFor } from "../../lib/ui-strings";

type NavLink = { label?: string; href: string };
type FooterGroup = { title: string; links: { label: string; href: string }[] };
type ChromeConfig = {
  nav?: NavLink[];
  brandLogo?: string;
  brandName?: string;
  footerGroups?: FooterGroup[];
  footerNote?: string;
  language?: string;
};

function labelOf(link: NavLink): string {
  return link.label ?? "";
}

export function SiteHeader({
  config,
  path,
  currentPath,
}: {
  config: ChromeConfig;
  path?: string;
  currentPath?: string;
}) {
  const t = uiStringsFor(config.language || "en");
  const [open, setOpen] = useState(false);
  // aria-current is resolved from the router, not from each page passing a
  // path; `path` is kept for the native pages that already pass it.
  const pathname = usePathname();
  const active = currentPath ?? path ?? pathname;
  const nav = config.nav ?? [];
  const groups = config.footerGroups ?? [];
  const extra = groups.flatMap((group) => group.links).filter((link) => !nav.some((item) => item.href === link.href));

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <a className="brand" href="/">
          {config.brandLogo ? (
            <img className="brand__logo" src={config.brandLogo} alt="" width={30} height={30} />
          ) : null}
          <span className="brand__name">{config.brandName || t.brandHome}</span>
        </a>

        <nav className="site-nav" aria-label={t.mainNavigation}>
          {nav.map((link) => (
            <a key={link.href} href={link.href} aria-current={active === link.href ? "page" : undefined}>
              {labelOf(link)}
            </a>
          ))}
        </nav>

        <div className="site-header__actions">
          <a className="btn btn--secondary btn--small" href="/#tool">
            {t.convertCta}
          </a>
          <button
            type="button"
            className="nav-toggle"
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? t.menuClose : t.menuOpen}
          </button>
        </div>
      </div>

      <div className="container">
        <nav className="site-menu" id="site-menu" hidden={!open} aria-label={t.mainNavigation}>
          {[...nav, ...extra].map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={path === link.href ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {labelOf(link)}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: ChromeConfig }) {
  const t = uiStringsFor(config.language || "en");
  const groups = config.footerGroups ?? [];
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          {groups.map((group) => (
            <div className="footer-col" key={group.title}>
              <h3>{group.title}</h3>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {config.footerNote ? <p className="footer-note">{config.footerNote}</p> : null}
        <p className="footer-credit">
          <a href="https://shipsite.ai" rel="nofollow noopener">
            {t.builtWith}
          </a>
        </p>
      </div>
    </footer>
  );
}
