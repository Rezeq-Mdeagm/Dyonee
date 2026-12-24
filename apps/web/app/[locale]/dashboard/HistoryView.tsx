"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  HISTORY_KINDS, HISTORY_PERIODS, HISTORY_SORTS, KIND_LABEL, NO_MORE, PERIOD_LABEL, canUndo, countMore, dayTitle, errorText, filterHistory, formatTotals, historyChoices, historyDays, historyFacts, historyItems, historyMessage,
  historyReaches, historyTime, historyTitle, historyToCsv, historyTotals, historyWhatsapp, listHistory, localIsoDate, periodDays, shortDay, signedAmount, sortHistory, t, undoTransaction,
  type Days, type HistoryData, type HistoryItem, type HistoryKind, type HistoryMore, type HistoryPeriod, type HistorySort, latinNumbers,
} from "@dyonee/core";
import { keepHistory, keptHistory } from "../../../lib/cache";
import { csvName, downloadCsv } from "../../../lib/download";
import type { AppCtx } from "./DashboardApp";
import { IconCopy, IconDownload, IconFilter, IconPlus, IconSearch, IconSend, IconShare, IconUndo } from "../../components/Icons";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./ConfirmDialog";
import { ListSkeleton } from "./Skeleton";
import { Totals } from "./Totals";
import { usePeople } from "./usePeople";

/** How many entries are drawn at first, and with each step further down. */
const STEP = 100;

/** Every entry of every customer, newest first, day by day. */
export function HistoryView({ db, locale, account, debts, openDebt, openAdd, canEdit, toast, reload }: AppCtx & { db: SupabaseClient }) {
  const [data, setData] = useState<HistoryData | null>(() => keptHistory(account.id));
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<HistoryKind>("all");
  const [period, setPeriod] = useState<HistoryPeriod>("all");
  const [picked, setPicked] = useState<Days>({ from: null, to: null });
  const [more, setMore] = useState<HistoryMore>(NO_MORE);
  const [sort, setSort] = useState<HistorySort>("newest");
  const [open, setOpen] = useState(false);
  const [undoing, setUndoing] = useState<HistoryItem | null>(null);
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
  const found = useMemo(() => sortHistory(filterHistory(items, { query: search, kind, days, more }), sort), [items, search, kind, days, more, sort]);
  const choices = useMemo(() => historyChoices(items), [items]);
  const totals = useMemo(() => historyTotals(found), [found]);
  // Sorted by amount there are no days, only pages.
  const flat = sort === "largest" || sort === "smallest";
  const byDay = useMemo(() => (flat ? Array.from({ length: Math.ceil(found.length / STEP) }, (_, i) => ({ day: `part ${i}`, items: found.slice(i * STEP, (i + 1) * STEP) })) : historyDays(found)), [found, flat]);

  // Whole days, until there is enough to fill the screen a few times over. A new search starts at the top again.
  const view = [search, kind, period, days.from, days.to, sort, ...Object.values(more)].join("|");
  const [drawn, setDrawn] = useState({ view, count: STEP });
  const count = drawn.view === view ? drawn.count : STEP;
  let shown = 0, last = 0;
  while (last < byDay.length && shown < count) shown += byDay[last++]!.items.length;
  const older = useRef<HTMLButtonElement>(null);
  const further = useCallback(() => setDrawn({ view, count: shown + STEP }), [view, shown]);
  useEffect(() => {
    const el = older.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const eye = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) further(); }, { rootMargin: "900px" });
    eye.observe(el);
    return () => eye.disconnect();
  }, [further]);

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
  const showAll = () => { setQuery(""); setKind("all"); setPeriod("all"); setMore(NO_MORE); };
  const used = countMore(more) + (sort === "newest" ? 0 : 1);
  const none = !whole || found.length === 0;
  // The day that may still miss some of its entries while the rest arrives.
  const partial = whole ? null : items[items.length - 1]?.day;
  const customer = choices.contacts.find((x) => x.id === more.contact);
  const title = historyTitle(locale, account.name, period, days, customer?.name);
  async function copy() { try { await navigator.clipboard.writeText(historyMessage(locale, title, found, Infinity)); toast(t(locale, "hist.copied")); } catch (e) { toast(errorText(locale, e)); } }
  async function share() { if (navigator.share) await navigator.share({ text: historyMessage(locale, title, found) }).catch(() => null); else await copy(); }
  const pick = (key: keyof HistoryMore, label: string, options: [string, string][]) => (
    <label className={`field${key === "contact" ? " wide" : ""}`}>{label}
      <select value={more[key]} onChange={(e) => { setMore({ ...more, [key]: e.target.value }); if (key === "method" && e.target.value && kind === "charge") setKind("all"); }}>
        <option value="">{t(locale, "filter.all")}</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );
  const amountField = (key: "min" | "max", label: string) => <label className="field">{label}<input inputMode="decimal" dir="ltr" maxLength={20} value={more[key]} onChange={(e) => setMore({ ...more, [key]: latinNumbers(e.target.value) })} /></label>;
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
      </div>
      <div className="hist-filters">
        <div className="seg" role="group" aria-label={t(locale, "col.type")}>
          {HISTORY_KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); if (k === "charge" && more.method) setMore({ ...more, method: "" }); }}>{t(locale, KIND_LABEL[k])}</button>)}
        </div>
        <button type="button" className={`chip-btn hist-more-btn${used ? " on" : ""}`} aria-expanded={open} aria-controls="hist-more" onClick={() => setOpen(!open)}><IconFilter size={16} /> {t(locale, "hist.filters")}{used ? ` (${used})` : ""}</button>
        <div className="chips scroll" role="group" aria-label={t(locale, "col.date")}>
          {HISTORY_PERIODS.map((p) => <button key={p} type="button" className="chip-btn" aria-pressed={period === p} onClick={() => pickPeriod(p)}>{t(locale, PERIOD_LABEL[p])}</button>)}
        </div>
      </div>
      {period === "pick" && <div className="hist-dates">{dateField("from", t(locale, "hist.from"))}{dateField("to", t(locale, "hist.to"))}</div>}
      {open && (
        <div className="hist-more" id="hist-more">
          {pick("contact", t(locale, "col.customer"), choices.contacts.map((x) => [x.id, choices.contacts.some((y) => y !== x && y.name === x.name) && x.phone ? `${x.name} · ${x.phone}` : x.name]))}
          {pick("method", t(locale, "col.method"), choices.methods.map((m) => [m, t(locale, `method.${m}`)]))}
          {choices.by.length > 1 && pick("by", t(locale, "col.by"), choices.by.map((id) => [id, people[id] ?? t(locale, "act.gone")]))}
          {choices.currencies.length > 1 && pick("currency", t(locale, "col.currency"), choices.currencies.map((x) => [x, x]))}
          {pick("state", t(locale, "hist.state"), [["valid", t(locale, "hist.valid")], ["undone", t(locale, "hist.undone")]])}
          <label className="field">{t(locale, "list.sort")}<select value={sort} onChange={(e) => setSort(e.target.value as HistorySort)}>{HISTORY_SORTS.map((x) => <option key={x} value={x}>{t(locale, `hist.${x}`)}</option>)}</select></label>
          {amountField("min", t(locale, "hist.min"))}{amountField("max", t(locale, "hist.max"))}
          {used > 0 && <button type="button" className="btn btn-soft wide" onClick={() => { setMore(NO_MORE); setSort("newest"); }}>{t(locale, "hist.clear")}</button>}
        </div>
      )}
      {/* Offline with everything here already: the line at the top of the page says so. */}
      {error && !(data.complete && error === t(locale, "common.offline")) && <div className="error with-btn" role="alert"><span>{error}</span><button className="btn btn-sm btn-ghost" onClick={retry}>{t(locale, "common.retry")}</button></div>}

      <dl className="hist-sum" aria-live="polite" aria-busy={!whole}>
        {kind !== "payment" && <div><dt>{t(locale, "hist.onlyAdded")}</dt><dd className="plus">{whole ? <Totals parts={totals.added} locale={locale} /> : <span className="skel" />}</dd></div>}
        {kind !== "charge" && <div><dt>{t(locale, "hist.onlyPaid")}</dt><dd className="minus">{whole ? <Totals parts={totals.paid} locale={locale} /> : <span className="skel" />}</dd></div>}
        <div className="hist-count"><dt className="sr-only">{t(locale, "nav.history")}</dt><dd>{whole ? t(locale, "hist.count", { count: found.length }) : error ? "—" : t(locale, "common.loading")}</dd></div>
      </dl>

      <div className="hist-send">
        <a className="btn btn-sm btn-soft" aria-disabled={none} href={none ? undefined : historyWhatsapp(locale, title, found, customer?.phone)} target="_blank" rel="noreferrer"><IconSend size={16} /> {t(locale, "reminder.whatsapp")}</a>
        <button className="btn btn-sm btn-soft" disabled={none} onClick={share}><IconShare size={16} /> {t(locale, "hist.share")}</button>
        <button className="btn btn-sm btn-ghost" disabled={none} onClick={() => downloadCsv(historyToCsv(locale, found, people), csvName(`${customer?.name ?? account.name} ${t(locale, "nav.history")}`))}><IconDownload size={16} /> {t(locale, "hist.excel")}</button>
        <button className="btn btn-sm btn-ghost" disabled={none} onClick={copy}><IconCopy size={16} /> {t(locale, "hist.copyShort")}</button>
      </div>

      {found.length === 0 ? (whole && (
        <div className="card empty"><p className="muted">{t(locale, "hist.none")}</p><button className="btn btn-soft" onClick={showAll}>{t(locale, "home.seeAll")}</button></div>
      )) : (
        <div className="list panel hist">
          {byDay.slice(0, last).map(({ day, items: entries }) => {
            const sum = entries.length > 1 ? historyTotals(entries) : null;
            return (
              <section key={day} aria-labelledby={flat ? undefined : `day-${day}`}>
                {!flat && <h2 className="hist-day" id={`day-${day}`}>
                  <span>{dayTitle(locale, day)}</span>
                  {sum && day !== partial && <span className="num">
                    {sum.added.length > 0 && <span className="plus">+{formatTotals(sum.added, locale)}</span>}
                    {sum.paid.length > 0 && <span className="minus">−{formatTotals(sum.paid, locale)}</span>}
                  </span>}
                </h2>}
                <ul className="list">{entries.map((x) => <Entry key={x.id} x={x} locale={locale} by={x.created_by ? people[x.created_by] : undefined} date={flat} onOpen={openDebt} onUndo={canEdit ? setUndoing : undefined} />)}</ul>
              </section>
            );
          })}
        </div>
      )}
      {last < byDay.length && <button ref={older} className="btn btn-soft btn-block hist-older" onClick={further}>{t(locale, "act.older")}</button>}
      {last >= byDay.length && !data.complete && !error && found.length > 0 && <p className="muted hist-older" role="status">{t(locale, "common.loading")}</p>}
      {undoing && (
        <ConfirmDialog locale={locale} tone="primary" icon={<IconUndo />}
          title={t(locale, "tx.undo")}
          body={<><p><b><bdi>{undoing.name}</bdi></b> · <bdi className="num">{signedAmount(locale, undoing)}</bdi></p><p>{t(locale, "tx.undoConfirm")}</p></>}
          confirmLabel={t(locale, "tx.undo")} cancelLabel={t(locale, "common.close")}
          onCancel={() => setUndoing(null)}
          onConfirm={async () => { await undoTransaction(db, undoing.id); setUndoing(null); toast(t(locale, "toast.undone")); await reload(); }} />
      )}
    </section>
  );
}

function Entry({ x, locale, by, date, onOpen, onUndo }: { x: HistoryItem; locale: AppCtx["locale"]; by?: string; /** the day, in a list without days */ date?: boolean; onOpen: (debtId: string) => void; /** left out for people who may only look */ onUndo?: (x: HistoryItem) => void }) {
  return (
    <li className="hist-row">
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
          <b className={`num ${x.undone ? "hist-undone" : x.undoes ? "hist-undo" : x.kind === "payment" ? "minus" : "plus"}`}>{signedAmount(locale, x)}</b>
          <span className="num">{date ? shortDay(locale, x.day) : historyTime(locale, x)}</span>
        </span>
      </button>
      {/* On a wide screen the empty place keeps the amounts under each other. */}
      {onUndo && (canUndo(x) ? <button type="button" className="hist-undo-btn" aria-label={`${t(locale, "tx.undo")}: ${x.name}, ${signedAmount(locale, x)}`} onClick={() => onUndo(x)}><IconUndo size={16} /><span>{t(locale, "tx.undo")}</span></button> : <span className="hist-undo-btn" aria-hidden="true" />)}
    </li>
  );
}
