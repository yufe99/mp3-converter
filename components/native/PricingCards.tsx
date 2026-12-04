"use client";

import { useState } from "react";
import { RichText } from "./rich-text";
import type { UiStrings } from "../../lib/ui-strings";

export type PlanItem = {
  title: string;
  body: string;
  group: string;
  period: string;
  price: string;
  regularPrice?: string;
  priceNote: string;
  badge?: string;
  features?: string[];
};

const GROUPS = ["free", "pro", "studio", "starter"];

export function PricingCards({ plans, strings: t }: { plans: PlanItem[]; strings: UiStrings }) {
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");

  return (
    <>
      <div className="pricing-toggle" role="group" aria-label={t.billingPeriod}>
        <button
          type="button"
          className={`pricing-toggle__option${period === "monthly" ? " is-on" : ""}`}
          aria-pressed={period === "monthly"}
          onClick={() => setPeriod("monthly")}
        >
          {t.monthly}
        </button>
        <button
          type="button"
          className={`pricing-toggle__option${period === "yearly" ? " is-on" : ""}`}
          aria-pressed={period === "yearly"}
          onClick={() => setPeriod("yearly")}
        >
          {t.yearly}
        </button>
      </div>

      <div className="plans">
        {GROUPS.map((group) =>
          plans
            .filter((plan) => plan.group === group)
            .map((plan, index) => {
              const switchable = plan.group === "pro" || plan.group === "studio";
              const hidden = switchable && plan.period !== period;
              return (
                <article
                  className={`plan${plan.badge ? " plan--featured" : ""}`}
                  key={`${plan.group}-${plan.period}-${index}`}
                  hidden={hidden}
                >
                  {plan.badge ? <p className="plan__tag">{plan.badge}</p> : null}
                  <h3 className="plan__name">{plan.title}</h3>
                  <p className="plan__price">
                    {plan.regularPrice ? (
                      <span className="plan__was">
                        <s>{plan.regularPrice}</s>
                      </span>
                    ) : null}
                    {plan.price}
                  </p>
                  <p className="plan__note">{plan.priceNote}</p>
                  {plan.features && plan.features.length ? (
                    <ul className="plan__features">
                      {plan.features.map((feature) => (
                        <li key={feature}>{feature}</li>
                      ))}
                    </ul>
                  ) : null}
                  <p className="plan__body">
                    <RichText text={plan.body} />
                  </p>
                  {plan.group === "free" ? (
                    <a className="btn btn--primary" href="/#tool">
                      {t.startConvert}
                    </a>
                  ) : null}
                </article>
              );
            }),
        )}
      </div>

      <p className="notice pricing-notice">{t.paidPlansNote}</p>
    </>
  );
}
