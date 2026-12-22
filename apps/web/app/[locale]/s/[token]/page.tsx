import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { appName, balanceText, formatMoney, formatTotals, getPublicStatement, isLocale, sumByCurrency, t, type Locale } from "@dyonee/core";
import { SiteHeader } from "../../../components/SiteHeader";
import { PrintButton } from "./PrintButton";
import "./statement.css";

// Always the current balance, never a saved copy.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string; token: string }> };

/** The page title and the page itself both need the statement; this asks the database once per visit. */
const load = cache(async (token: string) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return "error" as const;
  try { return await getPublicStatement(createClient(url, key, { auth: { persistSession: false } }), token); }
  catch (e) { console.error("statement page:", (e as Error).message); return "error" as const; }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, token } = await params;
  if (!isLocale(locale)) return {};
  const s = await load(token);
  const title = s && s !== "error" ? t(locale, "stmt.pageTitle", { from: s.account }) : appName(locale);
  // A private page: keep it out of search engines, and don't pass its address on to other sites.
  // The preview in WhatsApp names the shop, never the customer or the amount.
  return {
    title: { absolute: title }, description: t(locale, "brand.tagline"), robots: { index: false, follow: false }, referrer: "no-referrer",
    openGraph: { title, description: t(locale, "brand.tagline"), images: [`/og-${locale}.png`] },
  };
}

// The page is drawn on the server, so dates use the shops' time zone instead of the server's.
const day = (locale: Locale, iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Asia/Jerusalem" }).format(new Date(iso));
const dayTime = (locale: Locale, iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", hour12: false, timeZone: "Asia/Jerusalem" }).format(new Date(iso));

export default async function StatementPage({ params }: Props) {
  const { locale, token } = await params;
  if (!isLocale(locale)) notFound();
  const s = await load(token);
  const app = appName(locale);

  if (s === "error" || !s) {
    return (
      <div className="shell">
        <SiteHeader locale={locale} showAuth={false} />
        <main className="stmt">
          <div className="card empty">
            <h1 style={{ fontSize: 22 }}>{s ? t(locale, "stmt.error") : t(locale, "stmt.gone")}</h1>
            {!s && <p className="muted">{t(locale, "stmt.goneBody")}</p>}
          </div>
        </main>
      </div>
    );
  }

  const owed = sumByCurrency(s.debts.filter((d) => d.balance > 0), (d) => d.balance);
  const credit = sumByCurrency(s.debts.filter((d) => d.balance < 0), (d) => -d.balance);
  // A customer who was added with nothing owed has an empty debt; there is nothing to show for it.
  const shown = s.debts.filter((d) => d.entries.length > 0 || d.balance !== 0);

  return (
    <div className="shell">
      <div className="no-print"><SiteHeader locale={locale} showAuth={false} /></div>
      <main className="stmt">
        <div className="stmt-head">
          <h1>{s.account}</h1>
          <p className="muted">{t(locale, "stmt.for", { name: s.customer })}</p>
        </div>

        <section className="card hero">
          <div className="kpi-label">{t(locale, owed.length ? "stmt.balance" : "stmt.settled")}</div>
          <div className="kpi-value num">{formatTotals(owed, locale, s.debts[0]?.currency)}</div>
          {credit.length > 0 && <div className="kpi-label" style={{ marginTop: 6 }}>{t(locale, "debt.credit", { amount: formatTotals(credit, locale) })}</div>}
          <div className="kpi-label" style={{ marginTop: 10 }}>{t(locale, "stmt.updated", { date: dayTime(locale, new Date().toISOString()) })}</div>
        </section>

        {shown.length === 0 && <section className="card"><p className="muted" style={{ margin: 0 }}>{t(locale, "stmt.noEntries")}</p></section>}
        {shown.map((d, i) => (
          <section className="card" key={i}>
            {(shown.length > 1 || d.title || d.due_date) && (
              <div className="stmt-debt">
                <span>
                  {d.title && <b>{d.title}</b>}
                  {d.due_date && d.balance > 0 && <span className="muted" style={{ display: "block" }}>{t(locale, "debt.dueOn", { date: day(locale, d.due_date) })}</span>}
                </span>
                {shown.length > 1 && <b className="num">{balanceText(locale, d.balance, d.currency)}</b>}
              </div>
            )}
            <ul className="history">
              {d.entries.map((x, j) => (
                <li key={j}>
                  <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{t(locale, x.kind === "payment" ? "debt.payment" : "debt.charge")}
                    <br /><span className="muted">{day(locale, x.at)}{x.note ? ` · ${x.note}` : ""}</span></span>
                  <span className={`num ${x.kind === "payment" ? "minus" : "plus"}`} style={{ whiteSpace: "nowrap" }}>{x.kind === "payment" ? "−" : "+"}{formatMoney(x.amount, d.currency, locale)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <PrintButton label={t(locale, "stmt.print")} />
        <p className="muted" style={{ textAlign: "center", margin: 0 }}>{t(locale, "stmt.question", { from: s.account })}</p>

        <section className="invite-card no-print">
          <span style={{ flex: 1, minWidth: 200 }}><b>{t(locale, "stmt.promoTitle")}</b><br /><span className="muted">{t(locale, "stmt.promoBody", { app })}</span></span>
          <Link className="btn btn-primary" href={`/${locale}/auth?mode=signup`}>{t(locale, "web.getStarted")}</Link>
        </section>
      </main>
    </div>
  );
}
