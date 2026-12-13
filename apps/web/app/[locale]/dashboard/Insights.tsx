"use client";

import {
  ageBuckets, formatMoney, monthlySeries, summarize, t, topContacts,
  type AccountRow, type AccountTxRow, type DebtRow, type Locale,
} from "@dyonee/core";

const COLORS = { added: "#4338CA", collected: "#9FB0F9", current: "#4338CA", d1to30: "#9FB0F9", d31to60: "#F59E0B", d60plus: "#C2410C" };

export function Insights({ locale, account, debts, txs }: { locale: Locale; account: AccountRow; debts: DebtRow[]; txs: AccountTxRow[] }) {
  const money = (v: number) => formatMoney(v, account.currency, locale);
  const series = monthlySeries(txs);
  const ages = ageBuckets(debts);
  const top = topContacts(debts);
  const sum = summarize(debts);
  const max = Math.max(1, ...series.flatMap((p) => [p.added, p.collected]));
  const monthName = (m: string) => new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(m + "-15"));
  const ageTotal = ages.current + ages.d1to30 + ages.d31to60 + ages.d60plus;
  const ageKeys = ["current", "d1to30", "d31to60", "d60plus"] as const;
  const H = 160;

  return (
    <>
      <h2 style={{ marginTop: 32 }}>{t(locale, "nav.insights")}</h2>
      <div className="layout">
        <section className="card main">
          <h3 style={{ marginTop: 0 }}>{t(locale, "ins.monthly")}</h3>
          <div className="actions muted" style={{ marginBottom: 8 }}>
            <span><span aria-hidden="true" style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: COLORS.added }} /> {t(locale, "ins.added")}</span>
            <span><span aria-hidden="true" style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: COLORS.collected }} /> {t(locale, "ins.collected")}</span>
          </div>
          {/* Bars are laid out with flexbox so the chart mirrors itself in right-to-left languages. */}
          <div role="img" aria-label={series.map((p) => `${monthName(p.month)}: ${money(p.added)} / ${money(p.collected)}`).join("; ")}
            style={{ display: "flex", alignItems: "flex-end", gap: 12, height: H + 24, borderBottom: "1px solid #c9cbe0" }}>
            {series.map((p) => (
              <div key={p.month} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: H }}>
                  <div title={money(p.added)} style={{ width: 18, height: Math.max(2, (p.added / max) * H), background: COLORS.added, borderRadius: 4 }} />
                  <div title={money(p.collected)} style={{ width: 18, height: Math.max(2, (p.collected / max) * H), background: COLORS.collected, borderRadius: 4 }} />
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            {series.map((p) => <div key={p.month} className="muted" style={{ flex: 1, textAlign: "center", fontSize: 12, paddingTop: 6 }}>{monthName(p.month)}</div>)}
          </div>
        </section>

        <section className="card side">
          <p style={{ marginTop: 0, lineHeight: 1.5 }}>
            {sum.overdueCount > 0 ? t(locale, "ins.overdueTip", { count: sum.overdueCount, amount: money(sum.overdue) }) : t(locale, "ins.allGood")}
          </p>
          <h3>{t(locale, "ins.age")}</h3>
          {ageTotal > 0 && (
            <div style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", gap: 2 }}>
              {ageKeys.map((k) => ages[k] > 0 && <div key={k} style={{ width: `${(ages[k] / ageTotal) * 100}%`, background: COLORS[k] }} />)}
            </div>
          )}
          <ul className="history" style={{ marginTop: 8 }}>
            {ageKeys.map((k) => (
              <li key={k}><span><span aria-hidden="true" style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: COLORS[k] }} /> {t(locale, `ins.${k}`)}</span><b>{money(ages[k])}</b></li>
            ))}
          </ul>
          <h3>{t(locale, "ins.top")}</h3>
          <ul className="history">
            {top.top.map((c) => <li key={c.name}><span>{c.name}</span><b>{money(c.balance)}</b></li>)}
          </ul>
          {top.top.length > 0 && <p className="muted">{t(locale, "ins.topShare", { pct: top.sharePct })}</p>}
        </section>
      </div>
    </>
  );
}
