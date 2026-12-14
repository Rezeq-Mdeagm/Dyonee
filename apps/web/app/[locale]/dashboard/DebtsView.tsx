"use client";

import { useMemo, useState } from "react";
import { debtsToCsv, filterDebts, formatTotals, sumByCurrency, t, type DebtFilter, type DebtSort } from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { DebtItem } from "./DebtItem";
import { IconDownload, IconSearch } from "../../components/Icons";

const FILTERS: DebtFilter[] = ["all", "open", "overdue", "soon", "paid"];
const SORTS: DebtSort[] = ["due", "amount", "name", "recent"];

export function DebtsView({ locale, account, debts, openDebt, openQuick, canEdit }: AppCtx) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DebtFilter>("all");
  const [sort, setSort] = useState<DebtSort>("due");
  // Everyone is shown by default: open ones first and highlighted, settled ones after and dimmed.
  const rows = useMemo(() => [...filterDebts(debts, query, filter, sort)].sort((a, b) => Number(a.status === "paid") - Number(b.status === "paid")), [debts, query, filter, sort]);

  function exportCsv() {
    const csv = debtsToCsv(rows, [t(locale, "col.name"), t(locale, "debt.phone"), t(locale, "debt.note"), t(locale, "col.balance"), t(locale, "col.currency"), t(locale, "col.due"), t(locale, "col.status")]);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `dyonee-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section>
      <div className="toolbar">
        <label className="input" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <IconSearch size={18} />
          <span className="sr-only">{t(locale, "list.search")}</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(locale, "list.search")}
            style={{ border: 0, outline: 0, background: "transparent", flex: 1, minWidth: 0, minHeight: 44 }} />
        </label>
        <label className="sr-only" htmlFor="sort">{t(locale, "list.sort")}</label>
        <select id="sort" className="lang-select" value={sort} onChange={(e) => setSort(e.target.value as DebtSort)}>
          {SORTS.map((s) => <option key={s} value={s}>{t(locale, "list.sort")}: {t(locale, `sort.${s}`)}</option>)}
        </select>
        <button className="btn btn-ghost btn-sm" onClick={exportCsv} disabled={rows.length === 0}><IconDownload size={18} /> {t(locale, "list.export")}</button>
      </div>
      <div className="chips" role="group" style={{ marginBottom: 14 }}>
        {FILTERS.map((f) => (
          <button key={f} className="chip-btn" aria-pressed={filter === f} onClick={() => setFilter(f)}>{t(locale, `filter.${f}`)}</button>
        ))}
      </div>
      <p className="muted" aria-live="polite">{t(locale, "list.count", { count: rows.length })} · {formatTotals(sumByCurrency(rows.filter((d) => d.status === "open"), (d) => d.balance), locale)}</p>
      {rows.length === 0 ? (
        <div className="card empty"><p className="muted">{debts.length ? t(locale, "list.noResults") : t(locale, "debt.empty")}</p></div>
      ) : (
        <div className="list">{rows.map((d) => <DebtItem key={d.id} d={d} locale={locale} onOpen={() => openDebt(d.id)} onQuick={canEdit ? (k) => openQuick(d.id, k) : undefined} />)}</div>
      )}
    </section>
  );
}
