import { Mp3Tool } from "./Mp3Tool";
import { RichText } from "./rich-text";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";

type CopyItem = { title: string; body: string };
type CopySection = {
  id: string;
  title: string;
  body?: string;
  items?: CopyItem[];
  steps?: CopyItem[];
};
type CopyCta = { label: string; href: string; primary?: boolean };
type PageCopy = {
  title: string;
  description: string;
  h1: string;
  heroText: string;
  ctas: CopyCta[];
  sections: CopySection[];
  faq?: { question: string; answer: string }[];
};

type PageProps = {
  content: unknown;
  config: { language?: string; [key: string]: unknown };
  route: { path: string };
};

export function HomePage({ content, config, route }: PageProps) {
  const copy = content as PageCopy;
  const t = uiStringsFor(config.language || "en");
  const path = route?.path ?? "/";
  const sections = copy.sections ?? [];
  const toolSection = sections.find((section) => section.id === "tool");
  const rest = sections.filter((section) => section.id !== "tool");
  const ctas = copy.ctas ?? [];

  return (
    <>
      <a className="skip-link" href="#main">
        {t.skipToContent}
      </a>
      <SiteHeader config={config as never} path={path} />

      <main id="main">
        <section className="hero" id="tool">
          <div className="container">
            <h1>{copy.h1}</h1>
            <p className="hero__lede">{copy.heroText}</p>

            <div className="instrument">
              <Mp3Tool strings={t} />
            </div>

            {toolSection ? (
              <div className="hero__note">
                <p>
                  <RichText text={toolSection.body} />
                </p>
                {toolSection.items ? (
                  <ul className="hero__list">
                    {toolSection.items.map((item) => (
                      <li key={item.title}>
                        <strong>{item.title}.</strong> <RichText text={item.body} />
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            <div className="hero__actions">
              {ctas.map((cta) =>
                cta.primary ? (
                  <a className="link-quiet" key={cta.href + cta.label} href={cta.href}>
                    {cta.label}
                  </a>
                ) : (
                  <a className="btn btn--secondary" key={cta.href + cta.label} href={cta.href}>
                    {cta.label}
                  </a>
                ),
              )}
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
                {section.body ? (
                  <p>
                    <RichText text={section.body} />
                  </p>
                ) : null}
                {section.items ? (
                  <ul className="pointlist">
                    {section.items.map((item) => (
                      <li key={item.title}>
                        <p className="pointlist__title">{item.title}</p>
                        <p>
                          <RichText text={item.body} />
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {section.steps ? (
                  <ol className="steps">
                    {section.steps.map((step) => (
                      <li key={step.title}>
                        <h3>{step.title}</h3>
                        <p>
                          <RichText text={step.body} />
                        </p>
                      </li>
                    ))}
                  </ol>
                ) : null}
                {section.id === "convert-now" ? (
                  <p className="closer">
                    <a className="btn btn--primary" href="#tool">
                      {t.startConvert}
                    </a>
                  </p>
                ) : null}
              </div>
            </div>
          </section>
        ))}

        {copy.faq && copy.faq.length ? (
          <section className="section tone-soft" id="faq">
            <div className="container">
              <div className="section__head">
                <h2>{t.faqHeading}</h2>
              </div>
              <div className="section__body faq-list">
                {copy.faq.map((item) => (
                  <div className="faq-item" key={item.question}>
                    <h3>{item.question}</h3>
                    <p>
                      <RichText text={item.answer} />
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </main>

      <SiteFooter config={config as never} />
    </>
  );
}
