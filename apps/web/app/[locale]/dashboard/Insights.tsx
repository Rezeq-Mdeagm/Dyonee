"use client";

import { ageBuckets, formatMoney, monthlySeries, summarize, t, topContacts } from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";

const AGE_KEYS = ["current", "d1to30", "d31to60", "d60plus"] as const;
const AGE_COLORS: Record<(typeof AGE_KEYS)[number], string> = { current: "var(--primary)", d1to30: "var(--bar-2)", d31to60: "var(--amber)", d60plus: "var(--overdue)" };
const ADDED = "var(--chart-added)";
const COLLECTED = "var(--chart-collected)";

export function Insights({ locale, account, debts, txs }: AppCtx) {
  const money = (v: number) => formatMoney(v, account.currency, locale);
  const series = monthlySeries(txs);
  const open = debts.filter((d) => d.status === "open");
  const ages = ageBuckets(open);
  const top = topContacts(open);
  const sum = summarize(debts);
  const max = Math.max(1, ...series.flatMap((p) => [p.added, p.collected]));
  const month = (m: string) => new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(m + "-15"));
  const ageTotal = AGE_KEYS.reduce((s, k) => s + ages[k], 0);
  const H = 170;
  // With under two months of activity the chart is mostly empty, so say why instead of looking broken.
  const activeMonths = series.filter((p) => p.added > 0 || p.collected > 0).length;
  const bar = (v: number) => (v > 0 ? Math.max(4, (v / max) * (H - 8)) : 0);
  const dot = (c: string) => <span aria-hidden="true" style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: c, marginInlineEnd: 6 }} />;

  return (
    <>
      <div className="card" style={{ marginBottom: 16, background: sum.overdueCount ? "var(--overdue-bg)" : "var(--paid-bg)", boxShadow: "none" }}>
        <p style={{ margin: 0, color: sum.overdueCount ? "var(--overdue)" : "var(--paid)", fontWeight: 600 }}>
          {sum.overdueCount > 0 ? t(locale, "ins.overdueTip", { count: sum.overdueCount, amount: money(sum.overdue) }) : t(locale, "ins.allGood")}
        </p>
      </div>
      <div className="grid-2">
        <section className="card">
          <h2 style={{ fontSize: 18 }}>{t(locale, "ins.monthly")}</h2>
          <p className="muted">{dot(ADDED)}{t(locale, "ins.added")} &nbsp; {dot(COLLECTED)}{t(locale, "ins.collected")}</p>
          {activeMonths < 2 && <p className="muted" style={{ marginTop: -6 }}>{t(locale, "ins.monthlyFew")}</p>}
          {/* Flexbox bars, so the chart mirrors itself in right-to-left languages. */}
          <div role="img" aria-label={series.map((p) => `${month(p.month)}: ${money(p.added)} / ${money(p.collected)}`).join("; ")}
            style={{ display: "flex", alignItems: "flex-end", gap: 10, height: H, borderBottom: "1px solid var(--line-strong)" }}>
            {series.map((p) => (
              <div key={p.month} style={{ flex: 1, display: "flex", justifyContent: "center", alignItems: "flex-end", gap: 4, height: "100%" }}>
                <div title={money(p.added)} style={{ width: "34%", maxWidth: 22, height: bar(p.added), background: ADDED, borderRadius: "5px 5px 0 0" }} />
                <div title={money(p.collected)} style={{ width: "34%", maxWidth: 22, height: bar(p.collected), background: COLLECTED, borderRadius: "5px 5px 0 0" }} />
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {series.map((p) => <div key={p.month} className="muted" style={{ flex: 1, textAlign: "center", fontSize: 12, paddingTop: 6 }}>{month(p.month)}</div>)}
          </div>
        </section>

        <section className="card">
          <h2 style={{ fontSize: 18, marginBottom: 12 }}>{t(locale, "ins.age")}</h2>
          {ageTotal > 0 && (
            <div style={{ display: "flex", height: 14, borderRadius: 7, overflow: "hidden", gap: 2 }}>
              {AGE_KEYS.map((k) => ages[k] > 0 && <div key={k} style={{ width: `${(ages[k] / ageTotal) * 100}%`, background: AGE_COLORS[k] }} />)}
            </div>
          )}
          <ul className="history" style={{ marginTop: 8 }}>
            {AGE_KEYS.map((k) => <li key={k}><span>{dot(AGE_COLORS[k])}{t(locale, `ins.${k}`)}</span><b className="num">{money(ages[k])}</b></li>)}
          </ul>
        </section>

        <section className="card">
          <h2 style={{ fontSize: 18, marginBottom: 12 }}>{t(locale, "ins.top")}</h2>
          {top.top.length === 0 ? <p className="muted">{t(locale, "debt.empty")}</p> : (
            <>
              {top.top.map((c) => {
                const pct = top.top[0]!.balance > 0 ? (c.balance / top.top[0]!.balance) * 100 : 0;
                return (
                  <div key={c.name} style={{ marginBottom: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span>{c.name}</span><b className="num">{money(c.balance)}</b></div>
                    <div className="progress" style={{ marginBlock: 6 }}><div style={{ width: `${pct}%`, background: "var(--primary)" }} /></div>
                  </div>
                );
              })}
              {/* With five or fewer people the share is always 100%, which says nothing. */}
              {top.top.length >= 5 && top.sharePct < 100 && <p className="muted">{t(locale, "ins.topShare", { pct: top.sharePct })}</p>}
            </>
          )}
        </section>
      </div>
    </>
  );
}
