"use client";

import { useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_CURRENCY, MAX_IMPORT_ROWS, addDebt, errorText, formatMoney, newId, parseImport, t, type CurrencyCode, type ImportRow } from "@dyonee/core";
import type { AppCtx } from "./DashboardApp";
import { IconClose, IconDownload } from "../../components/Icons";
import { Overlay } from "../../components/Overlay";
import { CurrencyPicker } from "./Totals";

const AT_ONCE = 4;

/** Paste a list (or pick a CSV file), check what was understood, then add everyone in one go. */
export function ImportCustomers({ db, locale, account, debts, reload, toast, go, onClose }: AppCtx & { db: SupabaseClient; onClose: () => void }) {
  const [text, setText] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(DEFAULT_CURRENCY);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const busy = done !== null;

  const existing = useMemo(() => debts.map((d) => ({ name: d.contact?.name ?? "", phone: d.contact?.phone ?? null })), [debts]);
  const rows = useMemo(() => parseImport(text, existing), [text, existing]);
  const good = rows.filter((r) => !r.problem);
  const bad = rows.filter((r) => r.problem);
  const tooMany = good.length > MAX_IMPORT_ROWS;

  /** Each row keeps its own key, so adding it again after a lost connection saves it once. */
  const keys = useRef(new Map<string, string>()).current;
  const keyOf = (r: ImportRow) => { const id = [r.name, r.phone, r.amount, currency].join("|"); return keys.get(id) ?? keys.set(id, newId()).get(id)!; };

  async function add() {
    setError(null); setDone(0);
    const failed: ImportRow[] = [];
    let message = "";
    let added = 0;
    const queue = [...good];
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let r = queue.shift(); r; r = queue.shift()) {
        try {
          await addDebt(db, { accountId: account.id, contactName: r.name, contactPhone: r.phone, direction: "owed_to_me", amount: r.amount, currency }, { key: keyOf(r) });
          setDone(++added);
        } catch (e) { failed.push(r); message = errorText(locale, e); }
      }
    }));
    await reload();
    setDone(null);
    if (failed.length === 0) { toast(t(locale, "imp.done", { count: added })); go("debts"); return onClose(); }
    // Keep only the ones that failed, so trying again can't add anyone twice.
    setText(failed.map((r) => [r.name, r.phone, (r.amount / 100).toFixed(2)].join("\t")).join("\n"));
    setError(t(locale, "imp.partial", { done: added, left: failed.length, message }));
  }

  return (
    <Overlay onClose={onClose} locked={busy} keepOnPress={!!text}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="imp-title" tabIndex={-1} style={{ textAlign: "start", width: "min(560px, 100%)", maxHeight: "92vh", overflowY: "auto" }}>
        <div className="drawer-head">
          <h2 id="imp-title">{t(locale, "imp.title")}</h2>
          <button type="button" className="icon-btn" disabled={busy} onClick={onClose} aria-label={t(locale, "common.close")}><IconClose /></button>
        </div>
        <label className="field">{t(locale, "imp.paste")}
          <textarea dir="auto" rows={6} autoFocus value={text} disabled={busy} placeholder={t(locale, "imp.example")} onChange={(e) => setText(e.target.value)} style={{ paddingBlock: 12, resize: "vertical" }} />
          <span className="hint">{t(locale, "imp.hint")}</span>
        </label>
        <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => fileRef.current?.click()} style={{ marginBottom: 14 }}>
          <IconDownload size={16} /> {t(locale, "imp.file")}
        </button>
        <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setText(await f.text()); }} />

        {rows.length > 0 && (
          <>
            <CurrencyPicker label={t(locale, "settings.currency")} value={currency} onChange={setCurrency} />
            <div className="chips" style={{ marginBlock: 14 }}>
              <span className="chip ok">{t(locale, "imp.ready", { count: good.length })}</span>
              {bad.length > 0 && <span className="chip overdue">{t(locale, "imp.skipped", { count: bad.length })}</span>}
            </div>
            <div style={{ maxHeight: 240, overflowY: "auto", marginBottom: 14 }}>
              <ul className="history">
                {/* Problems first, so they are seen even in a long list. */}
                {[...bad, ...good].slice(0, 100).map((r) => (
                  <li key={r.line} style={{ alignItems: "center" }}>
                    <span style={{ minWidth: 0, overflowWrap: "anywhere" }}><b>{r.name || "—"}</b>{r.phone && <><br /><span className="muted" dir="ltr">{r.phone}</span></>}</span>
                    {r.problem ? <span className="chip overdue">{t(locale, `imp.${r.problem}`)}</span> : <b className="num">{formatMoney(r.amount, currency, locale)}</b>}
                  </li>
                ))}
              </ul>
              {rows.length > 100 && <p className="muted">{t(locale, "ins.more", { count: rows.length - 100 })}</p>}
            </div>
          </>
        )}
        {tooMany && <p className="error" role="alert">{t(locale, "imp.tooMany", { max: MAX_IMPORT_ROWS })}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="button" className="btn btn-primary btn-block" disabled={busy || good.length === 0 || tooMany} onClick={add}>
          {busy ? t(locale, "imp.adding", { done, count: good.length }) : t(locale, "imp.add", { count: good.length })}
        </button>
      </div>
    </Overlay>
  );
}
