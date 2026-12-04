import { RichText } from "./rich-text";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { SectionBody, type PageCopy } from "./page-parts";
import { uiStringsFor } from "../../lib/ui-strings";

type PageProps = {
  content: unknown;
  config: { language?: string; [key: string]: unknown };
  route: { path: string };
};

function LegalPageView({ content, config, route }: PageProps) {
  const copy = content as PageCopy;
  const t = uiStringsFor(config.language || "en");
  const path = route?.path ?? "/";
  const sections = copy.sections ?? [];

  return (
    <>
      <a className="skip-link" href="#main">
        {t.skipToContent}
      </a>
      <SiteHeader config={config as never} path={path} />

      <main id="main" className="legal">
        <section className="hero hero--page">
          <div className="container measure">
            <h1>{copy.h1}</h1>
            {copy.heroText ? <p className="hero__lede">{copy.heroText}</p> : null}
            {copy.updated ? (
              <p className="legal-meta">
                Last updated: <time dateTime={copy.updated}>{copy.updated}</time>
              </p>
            ) : null}
          </div>
        </section>

        <article className="legal__body">
          {sections.map((section) => (
            <section className="section section--tight" id={section.id} key={section.id}>
              <div className="container measure">
                <div className="section__head">
                  <h2>{section.title}</h2>
                </div>
                <div className="section__body">
                  <SectionBody section={section} />
                </div>
              </div>
            </section>
          ))}
        </article>

        {copy.ctas && copy.ctas.length ? (
          <section className="section section--tight closing">
            <div className="container measure">
              <p>
                <a className="btn btn--primary" href={copy.ctas[0].href}>
                  {copy.ctas[0].label}
                </a>
              </p>
            </div>
          </section>
        ) : null}
      </main>

      <SiteFooter config={config as never} />
    </>
  );
}

export function PrivacyPage(props: PageProps) {
  return <LegalPageView {...props} />;
}

export function TermsPage(props: PageProps) {
  return <LegalPageView {...props} />;
}

export function RefundPage(props: PageProps) {
  return <LegalPageView {...props} />;
}

export function AcceptableUsePage(props: PageProps) {
  return <LegalPageView {...props} />;
}

export { RichText };
