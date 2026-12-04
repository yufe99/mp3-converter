import { RichText } from "./rich-text";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { PricingCards, type PlanItem } from "./PricingCards";
import { SectionBody, type PageCopy } from "./page-parts";
import { uiStringsFor } from "../../lib/ui-strings";

type PageProps = {
  content: unknown;
  config: { language?: string; [key: string]: unknown };
  route: { path: string };
};

export function PricingPage({ content, config, route }: PageProps) {
  const copy = content as PageCopy & { sections: PageCopy["sections"] };
  const t = uiStringsFor(config.language || "en");
  const path = route?.path ?? "/pricing/";
  const sections = copy.sections ?? [];
  const planSection = sections.find((section) => section.id === "plans");
  const rest = sections.filter((section) => section.id !== "plans");
  const plans = ((planSection?.items ?? []) as unknown as PlanItem[]).filter(
    (plan) => plan && plan.group && plan.price,
  );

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

        <section className="section section--tight" id="plans">
          <div className="container">
            {planSection ? (
              <>
                <div className="section__head">
                  <h2>{planSection.title}</h2>
                </div>
                <div className="section__body">
                  {planSection.body ? (
                    <p>
                      <RichText text={planSection.body} />
                    </p>
                  ) : null}
                  <PricingCards plans={plans} strings={t} />
                </div>
              </>
            ) : null}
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
                {section.id === "faq" && copy.faq && copy.faq.length ? (
                  <div className="faq-list">
                    {copy.faq.map((item) => (
                      <div className="faq-item" key={item.question}>
                        <h3>{item.question}</h3>
                        <p>
                          <RichText text={item.answer} />
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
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
      </main>

      <SiteFooter config={config as never} />
    </>
  );
}
