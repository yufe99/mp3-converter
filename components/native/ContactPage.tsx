import { RichText } from "./rich-text";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { ContactForm } from "./ContactForm";
import { SectionBody, type PageCopy } from "./page-parts";
import { uiStringsFor } from "../../lib/ui-strings";

type PageProps = {
  content: unknown;
  config: { language?: string; [key: string]: unknown };
  route: { path: string };
};

export function ContactPage({ content, config, route }: PageProps) {
  const copy = content as PageCopy;
  const t = uiStringsFor(config.language || "en");
  const path = route?.path ?? "/contact/";
  const sections = copy.sections ?? [];
  const first = sections[0];
  const rest = sections.slice(1);

  return (
    <>
      <a className="skip-link" href="#main">
        {t.skipToContent}
      </a>
      <SiteHeader config={config as never} path={path} />

      <main id="main">
        <section className="hero hero--page">
          <div className="container measure">
            <h1>{copy.h1}</h1>
            {copy.heroText ? <p className="hero__lede">{copy.heroText}</p> : null}
          </div>
        </section>

        <article className="contact__body">
        <section className="section section--tight" id="write-us">
          <div className="container">
            <div className="contact-grid">
              <div>
                <h2 className="contact-grid__heading">{first?.title ?? t.contactSubmit}</h2>
                {first?.body ? (
                  <p>
                    <RichText text={first.body} />
                  </p>
                ) : null}
                {first?.items ? (
                  <ul className="pointlist">
                    {first.items.map((item) => (
                      <li key={item.title}>
                        <p className="pointlist__title">{item.title}</p>
                        <p>
                          <RichText text={item.body} />
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <ContactForm strings={t} />
            </div>
          </div>
        </section>

        {rest.map((section) => (
          <section className="section" id={section.id} key={section.id}>
            <div className="container">
              <div className="section__head">
                <h2>{section.title}</h2>
              </div>
              <div className="section__body">
                <SectionBody section={section} />
              </div>
            </div>
          </section>
        ))}

        <section className="section section--tight closing">
          <div className="container">
            <p>
              <a className="btn btn--primary" href="/#tool">
                {t.startConvert}
              </a>
            </p>
          </div>
        </section>
        </article>
      </main>

      <SiteFooter config={config as never} />
    </>
  );
}
