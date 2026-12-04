// The shapes the pages read from the approved copy and the site config.
// The platform's own types stay in lib/; these are the narrow views the
// native pages use, so a page never reaches into a shape it does not render.

export type PageItem = string | { title?: string; body?: string; text?: string; label?: string };

export type PageTable = {
  columns?: string[];
  head?: string[];
  rows?: string[][];
  body?: string[][];
};

export type PageSection = {
  id?: string;
  title?: string;
  body?: string;
  items?: PageItem[];
  steps?: PageItem[];
  table?: PageTable;
  image?: string;
  caption?: string;
};

export type PageCta = { label: string; href: string; primary?: boolean };

export type PageContent = {
  title?: string;
  description?: string;
  h1?: string;
  eyebrow?: string;
  heroText?: string;
  ctas?: PageCta[];
  sections?: PageSection[];
  faq?: { question: string; answer: string }[];
};

export type SiteNavLink = { label: string; href: string };

export type SiteFooterGroup = { title: string; links: SiteNavLink[] };

export type SiteConfig = {
  title?: string;
  description?: string;
  brandName?: string;
  brandLogo?: string;
  nav?: SiteNavLink[];
  footerGroups?: SiteFooterGroup[];
  footerNote?: string;
  language?: string;
};
