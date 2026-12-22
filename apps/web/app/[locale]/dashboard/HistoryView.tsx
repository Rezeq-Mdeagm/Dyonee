"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  HISTORY_KINDS, HISTORY_PERIODS, dayTitle, errorText, filterHistory, formatTotals, historyDays, historyFacts, historyItems, historyReaches, historyTime, historyToCsv, historyTotals,
  listHistory, localIsoDate, periodDays, signedAmount, t, type Days, type HistoryData, type HistoryItem, type HistoryKind, type HistoryPeriod,
} from "@dyonee/core";
import { keepHistory, keptHistory } from "../../../lib/cache";
import { csvName, downloadCsv } from "../../../lib/download";
import type { AppCtx } from "./DashboardApp";
import { IconDownload, IconPlus, IconSearch } from "../../components/Icons";
import { Avatar } from "./Avatar";
import { ListSkeleton } from "./Skeleton";
import { Totals } from "./Totals";
import { usePeople } from "./usePeople";

const KIND_LABEL = { all: "filter.all", charge: "hist.onlyAdded", payment: "hist.onlyPaid" } as const;
const PERIOD_LABEL = { all: "hist.allTime", today: "tx.today", week: "hist.week", month: "hist.month", last: "hist.lastMonth", pick: "hist.pick" } as const;
/** How many entries are drawn at first, and with each step further down. */
const STEP = 100;

/** Every entry of every customer, newest first, day by day. */
export function HistoryView({ db, locale, account, debts, openDebt, openAdd, canEdit }: AppCtx & { db: SupabaseClient }) {
  const [data, setData] = useState<HistoryData | null>(() => keptHistory(account.id));
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<HistoryKind>("all");
  const [period, setPeriod] = useState<HistoryPeriod>("all");
  const [picked, setPicked] = useState<Days>({ from: null, to: null });
  const people = usePeople(db, account.id, locale);

  const [tries, setTries] = useState(0);
  const retry = () => { setError(null); setTries((n) => n + 1); };
  // A saved entry, an undo or a deletion brings a new list of debts, so that is when the history is read again.
  useEffect(() => {
    let latest = true;
    // Say it at once; the request below only gives up after a few tries.
    if (!navigator.onLine) setError(t(locale, "common.offline"));
    // What is on screen stays until the fresh copy is whole; only an empty screen fills up part by part.
    listHistory(db, account.id, (part) => { if (latest) setData((d) => (d?.complete ? d : part)); }).then(
      (all) => { if (latest) { keepHistory(account.id, all); setData(all); setError(null); } },
      (e) => { if (latest) setError(errorText(locale, e)); });
    return () => { latest = false; };
  }, [db, account.id, locale, debts, tries]);

  const items = useMemo(() => (data ? historyItems(data) : []), [data]);
  const days = useMemo(() => periodDays(period, picked), [period, picked]);
  // Typing stays smooth with thousands of entries: the list catches up a moment later.
  const search = useDeferredValue(query);
  const found = useMemo(() => filterHistory(items, { query: search, kind, days }), [items, search, kind, days]);
  const totals = useMemo(() => historyTotals(found), [found]);
  const byDay = useMemo(() => historyDays(found), [found]);

  // Whole days, until there is enough to fill the screen a few times over. A new search starts at the top again.
  const view = [search, kind, period, days.from, days.to].join("|");
  const [drawn, setDrawn] = useState({ view, count: STEP });
  const count = drawn.view === view ? drawn.count : STEP;
  let shown = 0, last = 0;
  while (last < byDay.length && shown < count) shown += byDay[last++]!.items.length;
  const older = useRef<HTMLButtonElement>(null);
  const more = useCallback(() => setDrawn({ view, count: shown + STEP }), [view, shown]);
  useEffect(() => {
    const el = older.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const eye = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) more(); }, { rootMargin: "900px" });
    eye.observe(el);
    return () => eye.disconnect();
  }, [more]);

  if (!data) {
    return error
      ? <div className="card empty" role="alert"><p>{error}</p><button className="btn btn-primary" onClick={retry}>{t(locale, "common.retry")}</button></div>
      : <><p className="sr-only" role="status">{t(locale, "common.loading")}</p><ListSkeleton /></>;
  }
  if (data.complete && items.length === 0) {
    return (
      <div className="card empty">
        <p className="muted">{t(locale, "hist.empty")}</p>
        {canEdit && debts.length === 0 && <button className="btn btn-primary" onClick={openAdd}><IconPlus /> {t(locale, account.kind === "shop" ? "action.addCustomer" : "action.addDebt")}</button>}
      </div>
    );
  }

  const whole = historyReaches(data, days);
  const today = localIsoDate();
  function pickPeriod(p: HistoryPeriod) {
    // Choosing dates starts from what is on screen, so nothing jumps.
    if (p === "pick" && period !== "pick") setPicked({ from: days.from ?? items[items.length - 1]?.day ?? today, to: days.to ?? today });
    setPeriod(p);
  }
  const showAll = () => { setQuery(""); setKind("all"); setPeriod("all"); };
  const dateField = (which: keyof Days, label: string) => (
    <label className="hist-date">{label}<input type="date" className="input" min="2000-01-01" max={today} value={picked[which] ?? ""} onChange={(e) => setPicked({ ...picked, [which]: e.target.value || null })} /></label>
  );

  return (
    <section>
      <div className="toolbar">
        <label className="search-box">
          <IconSearch size={18} />
          <span className="sr-only">{t(locale, "hist.search")}</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(locale, "hist.search")} />
        </label>
        <button className="icon-btn" disabled={!whole || found.length === 0} aria-label={t(locale, "hist.export")} title={t(locale, "hist.export")}
          onClick={() => downloadCsv(historyToCsv(locale, found, people), csvName(`${account.name} ${t(locale, "nav.history")}`))}><IconDownload size={19} /></button>
      </div>
      <div className="hist-filters">
        <div className="seg" role="group" aria-label={t(locale, "col.type")}>
          {HISTORY_KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{t(locale, KIND_LABEL[k])}</button>)}
        </div>
        <div className="chips scroll" role="group" aria-label={t(locale, "col.date")}>
          {HISTORY_PERIODS.map((p) => <button key={p} type="button" className="chip-btn" aria-pressed={period === p} onClick={() => pickPeriod(p)}>{t(locale, PERIOD_LABEL[p])}</button>)}
        </div>
      </div>
      {period === "pick" && <div className="hist-dates">{dateField("from", t(locale, "hist.from"))}{dateField("to", t(locale, "hist.to"))}</div>}
      {/* Offline with everything here already: the line at the top of the page says so. */}
      {error && !(data.complete && error === t(locale, "common.offline")) && <div className="error with-btn" role="alert"><span>{error}</span><button className="btn btn-sm btn-ghost" onClick={retry}>{t(locale, "common.retry")}</button></div>}

      <dl className="hist-sum" aria-live="polite" aria-busy={!whole}>
        {kind !== "payment" && <div><dt>{t(locale, "hist.onlyAdded")}</dt><dd className="plus">{whole ? <Totals parts={totals.added} locale={locale} /> : <span className="skel" />}</dd></div>}
        {kind !== "charge" && <div><dt>{t(locale, "hist.onlyPaid")}</dt><dd className="minus">{whole ? <Totals parts={totals.paid} locale={locale} /> : <span className="skel" />}</dd></div>}
        <div className="hist-count"><dt className="sr-only">{t(locale, "nav.history")}</dt><dd>{whole ? t(locale, "hist.count", { count: found.length }) : error ? "—" : t(locale, "common.loading")}</dd></div>
      </dl>

      {found.length === 0 ? (whole && (
        <div className="card empty"><p className="muted">{t(locale, "hist.none")}</p><button className="btn btn-soft" onClick={showAll}>{t(locale, "home.seeAll")}</button></div>
      )) : (
        <div className="list panel hist">
          {byDay.slice(0, last).map(({ day, items: entries }) => {
            const sum = entries.length > 1 ? historyTotals(entries) : null;
            return (
              <section key={day} aria-labelledby={`day-${day}`}>
                <h2 className="hist-day" id={`day-${day}`}>
                  <span>{dayTitle(locale, day)}</span>
                  {sum && (whole || day !== byDay[byDay.length - 1]!.day) && <span className="num">
                    {sum.added.length > 0 && <span className="plus">+{formatTotals(sum.added, locale)}</span>}
                    {sum.paid.length > 0 && <span className="minus">−{formatTotals(sum.paid, locale)}</span>}
                  </span>}
                </h2>
                <ul className="list">{entries.map((x) => <Entry key={x.id} x={x} locale={locale} by={x.created_by ? people[x.created_by] : undefined} onOpen={openDebt} />)}</ul>
              </section>
            );
          })}
        </div>
      )}
      {last < byDay.length && <button ref={older} className="btn btn-soft btn-block hist-older" onClick={more}>{t(locale, "act.older")}</button>}
      {last >= byDay.length && !data.complete && !error && found.length > 0 && <p className="muted hist-older" role="status">{t(locale, "common.loading")}</p>}
    </section>
  );
}

function Entry({ x, locale, by, onOpen }: { x: HistoryItem; locale: AppCtx["locale"]; by?: string; onOpen: (debtId: string) => void }) {
  return (
    <li>
      <button type="button" className="row-btn" onClick={() => onOpen(x.debt_id)}>
        <Avatar name={x.name} photo={x.photo} />
        <span className="row-main">
          <span className="row-name" dir="auto">{x.name}</span>
          <span className="hist-facts">
            {x.undone && <><b>{t(locale, "tx.undone")}</b> · </>}
            {historyFacts(locale, x, by).map((f, i) => <span key={i}>{i > 0 && " · "}<bdi>{f}</bdi></span>)}
          </span>
        </span>
        <span className="hist-end">
          <b className={`num ${x.undone ? "hist-undone" : x.kind === "payment" ? "minus" : "plus"}`}>{signedAmount(locale, x)}</b>
          <span className="num">{historyTime(locale, x)}</span>
        </span>
      </button>
    </li>
  );
}
