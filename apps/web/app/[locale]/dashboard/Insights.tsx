"use client";

import { useState } from "react";
import { ageBuckets, currenciesIn, dateFormat, formatMoney, insightSummary, reminderLinks, t, topContacts, type CurrencyCode, type InsightDebt } from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { IconSend } from "../../components/Icons";
import { Avatar } from "./Avatar";
import { remindedText } from "./DebtItem";

const AGE_KEYS = ["current", "d1to30", "d31to60", "d60plus"] as const;
const AGE_COLORS: Record<(typeof AGE_KEYS)[number], string> = { current: "var(--amber)", d1to30: "#f87171", d31to60: "var(--debt)", d60plus: "#7f1d1d" };
const LIST_MAX = 5;

export function Insights({ locale, account, debts: allDebts, txs: allTxs, openDebt, reminded, remind }: AppCtx) {
  // Different currencies are never added together: pick which one to look at.
  const used = currenciesIn([...allDebts, ...allTxs]);
  const [picked, setPicked] = useState<CurrencyCode>(used[0]!);
  const cur = used.includes(picked) ? picked : used[0]!;
  const debts = allDebts.filter((d) => d.currency === cur);
  const txs = allTxs.filter((x) => x.currency === cur);
  const money = (v: number) => formatMoney(v, cur, locale);
  const shop = account.kind === "shop";
  const s = insightSummary(debts, txs);
  const open = debts.filter((d) => d.status === "open");
  const ages = ageBuckets(open);
  const top = topContacts(open);
  const max = Math.max(1, ...s.series.flatMap((p) => [p.added, p.collected]));
  const month = (m: string) => dateFormat(locale, { month: "short" }).format(new Date(m + "-15"));
  const monthLong = (m: string) => dateFormat(locale, { month: "long" }).format(new Date(m + "-15"));
  const ageTotal = AGE_KEYS.reduce((sum, k) => sum + ages[k], 0);
  const H = 170;
  const dot = (c: string) => <span aria-hidden="true" style={{ display: "inline-block", width: 10, height: 10, borderRadius: 3, background: c, marginInlineEnd: 6 }} />;

  const vs = s.changePct === null ? t(locale, "ins.vsNone")
    : Math.abs(s.changePct) < 5 ? t(locale, "ins.vsSame")
    : t(locale, s.changePct > 0 ? "ins.vsUp" : "ins.vsDown", { pct: Math.abs(s.changePct) });

  const byId = new Map(debts.map((d) => [d.id, d]));
  /** The WhatsApp reminder for one of the rows below, when the customer has a phone number. */
  const reminder = (r: InsightDebt) => (shop ? reminderLinks(byId.get(r.id)?.contact?.phone, t(locale, "reminder.message", { name: r.name, from: account.name, amount: money(r.balance) }))?.whatsapp : undefined);
  const list = (rows: InsightDebt[], sub: (r: InsightDebt) => string, color: string) => (
    <ul className="ins-list">
      {rows.map((r) => {
        const link = reminder(r);
        const sent = remindedText(locale, reminded[r.id]);
        return (
          <li key={r.id}>
            <button className="ins-row" onClick={() => openDebt(r.id)}>
              <Avatar name={r.name} photo={byId.get(r.id)?.contact?.photo_path} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <bdi className="ins-name">{r.name}</bdi>
                <span className="ins-sub"><b style={{ color }}>{sub(r)}</b>{sent && <> · {sent}</>}</span>
              </span>
              <b className="num">{money(r.balance)}</b>
            </button>
            {link && <a className="quick-btn" href={link} target="_blank" rel="noreferrer" onClick={() => remind(r.id, "whatsapp")} aria-label={t(locale, "remind.send", { name: r.name })} title={t(locale, "remind.send", { name: r.name })}><IconSend size={17} /></a>}
          </li>
        );
      })}
    </ul>
  );
  const [allLate, setAllLate] = useState(false);
  const late = allLate ? s.late : s.late.slice(0, LIST_MAX);

  return (
    <>
      {used.length > 1 && (
        <div className="chips" role="group" aria-label={t(locale, "ins.currency")} style={{ marginBottom: 14, alignItems: "center" }}>
          <span className="muted">{t(locale, "ins.currency")}</span>
          {used.map((c) => <button key={c} type="button" className="chip-btn" aria-pressed={c === cur} onClick={() => setPicked(c)}>{c}</button>)}
        </div>
      )}
      <div className="kpis">
        <div className="card">
          <div className="kpi-label">{t(locale, "ins.glance")}</div>
          <div className="kpi-value num" style={{ color: "var(--paid)" }}>{money(s.thisMonth.collected)}</div>
          <div className="muted">{t(locale, shop ? "ins.glanceShop" : "ins.glanceMe", { collected: money(s.thisMonth.collected), added: money(s.thisMonth.added) })}</div>
          <div className="muted" style={{ marginTop: 4, fontWeight: 600 }}>{vs}</div>
        </div>
        <div className="card">
          <div className="kpi-label">{t(locale, "ins.owedNow")}</div>
          <div className="kpi-value num" style={{ color: "var(--debt)" }}>{money(s.total)}</div>
          <div className="muted">{t(locale, "ins.owedBody", { count: s.customers })}</div>
        </div>
        <div className="card">
          <div className="kpi-label">{t(locale, "ins.paidBack")}</div>
          <div className="kpi-value num" style={{ color: "var(--paid)" }}>{s.paidBackPct === null ? "—" : `${s.paidBackPct}%`}</div>
          {s.paidBackPct !== null && <div className="progress" style={{ marginBlock: 8 }}><div style={{ width: `${s.paidBackPct}%`, background: "var(--paid)" }} /></div>}
          <div className="muted">{s.paidBackPct === null ? t(locale, "ins.paidBackNone") : t(locale, "ins.paidBackBody", { collected: money(s.collected6), added: money(s.added6) })}</div>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: 16 }}>
        <section className="card">
          <h2>{t(locale, shop ? "ins.remindFirst" : "ins.payFirst")}</h2>
          {s.late.length === 0 ? <p className="notice ok">{t(locale, "ins.allGood")}</p> : (
            <>
              <p className="muted" style={{ marginTop: 0 }}>{t(locale, "ins.remindHelp")}</p>
              {list(late, (r) => t(locale, "ins.daysLate", { count: r.days }), "var(--overdue)")}
              {s.late.length > late.length && <button className="btn btn-sm btn-soft" style={{ marginTop: 8 }} onClick={() => setAllLate(true)}>{t(locale, "ins.more", { count: s.late.length - late.length })}</button>}
            </>
          )}
        </section>
        <section className="card">
          <h2>{t(locale, "ins.thisWeek")}</h2>
          {s.soon.length === 0 ? <p className="muted">{t(locale, "ins.nothingThisWeek")}</p>
            : list(s.soon, (r) => r.days === 0 ? t(locale, "ins.dueToday") : t(locale, "ins.dueIn", { count: r.days }), "var(--amber)")}
        </section>
      </div>

      <div className="grid-2">
        <section className="card">
          <h2>{t(locale, "ins.monthly")}</h2>
          <p className="muted" style={{ marginTop: 0 }}>{t(locale, "ins.monthlyHelp")}</p>
          <p className="muted">{dot("var(--debt)")}{t(locale, "ins.added")} &nbsp; {dot("var(--paid)")}{t(locale, "ins.collected")}</p>
          {/* Flexbox bars, so the chart mirrors itself in right-to-left languages. */}
          <div role="img" aria-label={s.series.map((p) => `${month(p.month)}: ${money(p.added)} / ${money(p.collected)}`).join("; ")}
            style={{ display: "flex", alignItems: "flex-end", gap: 10, height: H, borderBottom: "1px solid var(--line-strong)" }}>
            {s.series.map((p) => (
              <div key={p.month} style={{ flex: 1, display: "flex", justifyContent: "center", alignItems: "flex-end", gap: 4, height: "100%" }}>
                <div title={`${t(locale, "ins.added")}: ${money(p.added)}`} style={{ width: "34%", maxWidth: 22, height: Math.max(3, (p.added / max) * (H - 8)), background: "var(--debt)", borderRadius: "5px 5px 0 0" }} />
                <div title={`${t(locale, "ins.collected")}: ${money(p.collected)}`} style={{ width: "34%", maxWidth: 22, height: Math.max(3, (p.collected / max) * (H - 8)), background: "var(--paid)", borderRadius: "5px 5px 0 0" }} />
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {s.series.map((p) => <div key={p.month} className="muted" style={{ flex: 1, textAlign: "center", fontSize: 12, paddingTop: 6 }}>{month(p.month)}</div>)}
          </div>
          {s.bestMonth && <p style={{ marginBottom: 0 }}>{t(locale, "ins.best", { month: monthLong(s.bestMonth.month), amount: money(s.bestMonth.collected) })}</p>}
        </section>

        <section className="card">
          <h2>{t(locale, "ins.age")}</h2>
          <p style={{ marginTop: 0, fontWeight: 600, color: s.latePct > 0 ? "var(--overdue)" : "var(--paid)" }}>
            {s.latePct > 0 ? t(locale, "ins.lateShare", { pct: s.latePct }) : t(locale, "ins.noneLate")}
          </p>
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
          <h2>{t(locale, "ins.top")}</h2>
          {top.top.length === 0 ? <p className="muted">{t(locale, "debt.empty")}</p> : (
            <>
              {top.top.map((c) => {
                const pct = s.total > 0 ? Math.round((c.balance / s.total) * 100) : 0;
                return (
                  <div key={c.id} style={{ marginBottom: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14 }}>
                      <bdi>{c.name}</bdi>
                      <span><b className="num">{money(c.balance)}</b> <span className="muted num">· {pct}%</span></span>
                    </div>
                    <div className="progress" style={{ marginBlock: 6 }}><div style={{ width: `${pct}%`, background: "var(--debt)" }} /></div>
                  </div>
                );
              })}
              <p className="muted">{t(locale, "ins.topShare", { pct: top.sharePct })}</p>
            </>
          )}
        </section>
      </div>
    </>
  );
}
