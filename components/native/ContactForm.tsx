"use client";

import { useState } from "react";
import type { UiStrings } from "../../lib/ui-strings";

type State = "idle" | "sending" | "sent" | "error";

export function ContactForm({ strings: t }: { strings: UiStrings }) {
  const [state, setState] = useState<State>("idle");
  const [status, setStatus] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!email || message.length < 10) {
      setState("error");
      setStatus(t.contactError);
      return;
    }
    setState("sending");
    setStatus(t.contactSending);
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, message }),
      });
      if (!response.ok) throw new Error(`status_${response.status}`);
      setState("sent");
      setStatus(t.contactSuccess);
      form.reset();
    } catch {
      setState("error");
      setStatus(t.contactError);
    }
  }

  return (
    <form className="form-card" data-shipsite-contact onSubmit={onSubmit} noValidate={false}>
      <div className="form-row">
        <label className="field__label" htmlFor="contact-email">
          {t.contactEmailLabel}
        </label>
        <input
          id="contact-email"
          className="field__input"
          type="email"
          name="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
        />
        <p className="field__hint">{t.contactEmailHint}</p>
      </div>

      <div className="form-row">
        <label className="field__label" htmlFor="contact-message">
          {t.contactMessageLabel}
        </label>
        <textarea
          id="contact-message"
          className="field__input field__input--area"
          name="message"
          rows={6}
          required
          minLength={10}
        />
        <p className="field__hint">{t.contactMessageHint}</p>
      </div>

      <button type="submit" className="btn btn--primary" data-tool-primary aria-busy={state === "sending"}>
        {state === "sending" ? t.contactSending : t.contactSubmit}
      </button>

      <p className="form-status" data-shipsite-status role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
