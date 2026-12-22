"use client";

import { useParams } from "next/navigation";
import { DEFAULT_LOCALE, isLocale, t, type MessageKey } from "@dyonee/core";
import { Logo } from "./Icons";

/** A whole page that only says what went wrong and offers a way on. */
export function Trouble({ title, body, onRetry }: { title: MessageKey; body: MessageKey; onRetry?: () => void }) {
  const { locale: param } = useParams<{ locale: string }>();
  const locale = isLocale(param) ? param : DEFAULT_LOCALE;
  return (
    <main className="shell auth-wrap">
      <div className="card empty" style={{ width: "min(440px, 100%)" }}>
        <Logo size={56} />
        <h1 style={{ fontSize: 22, marginTop: 16 }}>{t(locale, title)}</h1>
        <p className="muted" style={{ marginBlock: "8px 20px" }}>{t(locale, body)}</p>
        <div className="cta-row" style={{ justifyContent: "center" }}>
          {onRetry && <button className="btn btn-primary" onClick={onRetry}>{t(locale, "common.retry")}</button>}
          {/* A plain link: it starts the page afresh, and every page would otherwise carry the link code for this one along. */}
          <a className={`btn ${onRetry ? "btn-ghost" : "btn-primary"}`} href={`/${locale}`}>{t(locale, "page.home")}</a>
        </div>
      </div>
    </main>
  );
}
