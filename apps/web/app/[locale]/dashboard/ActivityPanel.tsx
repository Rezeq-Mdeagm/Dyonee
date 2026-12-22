"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accountActivity, activityFacts, activityTitle, errorText, formatDateTime, formatMoney, t, type ActivityRow } from "@dyonee/core";
import { IconCheck, IconClose, IconGear, IconPlus, IconTrash, IconUndo, IconUsers } from "../../components/Icons";
import { Overlay } from "../../components/Overlay";
import type { AppCtx } from "./DashboardApp";

const PAGE = 50;
const ICON: Record<ActivityRow["action"], React.ReactNode> = {
  charge: <IconPlus size={18} />, payment: <IconCheck size={18} />, undo: <IconUndo size={18} />, edited: <IconGear size={18} />,
  debt_deleted: <IconTrash size={18} />, customer_deleted: <IconTrash size={18} />, trash_emptied: <IconTrash size={18} />, debt_restored: <IconUndo size={18} />, customer_restored: <IconUndo size={18} />,
  joined: <IconUsers size={18} />, left: <IconUsers size={18} />, role: <IconUsers size={18} />,
};

/** Everything that happened in the account, newest first, with who did it. */
export function ActivityPanel({ db, locale, account, openDebt, onClose }: AppCtx & { db: SupabaseClient; onClose: () => void }) {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [more, setMore] = useState(true);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (before?: string) => {
    setBusy(true); setError(null);
    try {
      const got = await accountActivity(db, account.id, before, PAGE);
      setRows((r) => (before ? [...r, ...got] : got));
      setMore(got.length >= PAGE);
    } catch (e) { setError(errorText(locale, e)); setMore(false); }
    finally { setBusy(false); }
  }, [db, account.id, locale]);
  useEffect(() => { load(); }, [load]);

  return (
    <Overlay place="end" onClose={onClose}>
      <div className="drawer" role="dialog" aria-modal="true" aria-labelledby="act-title" tabIndex={-1}>
        <div className="drawer-head">
          <h2 id="act-title">{t(locale, "act.title")}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t(locale, "common.close")}><IconClose /></button>
        </div>
        <p className="muted" style={{ marginTop: 0 }}>{t(locale, "act.help")}</p>
        {error && <p className="error" role="alert">{error}</p>}
        {rows.length === 0 && !error && <p className="muted">{t(locale, busy ? "common.loading" : "act.none")}</p>}
        {rows.length > 0 && (
          <ul className="section act-list">
            {rows.map((a, i) => {
              const line = (
                <>
                  <span className={`act-icon ${a.action}`} aria-hidden="true">{ICON[a.action]}</span>
                  <span className="row-main">
                    <span className="act-title">{activityTitle(locale, a)}{a.subject && <> · <bdi>{a.subject}</bdi></>}</span>
                    <span className="muted">{formatDateTime(locale, a.at)} · {a.is_me ? t(locale, "act.you") : a.who ? <bdi dir="ltr">{a.who}</bdi> : t(locale, "act.gone")}{activityFacts(locale, a).map((f) => <span key={f}> · <bdi>{f}</bdi></span>)}</span>
                  </span>
                  {a.amount !== null && a.currency && <b className={`num ${a.action === "payment" ? "minus" : a.action === "charge" ? "plus" : "muted"}`}>{formatMoney(Math.abs(a.amount), a.currency, locale)}</b>}
                </>
              );
              // Two things can share a moment, so the place in the list is part of the key.
              return <li key={`${a.at}-${i}`}>{a.debt_id ? <button type="button" onClick={() => { onClose(); openDebt(a.debt_id!); }}>{line}</button> : <div>{line}</div>}</li>;
            })}
          </ul>
        )}
        {more && rows.length > 0 && <button className="btn btn-soft btn-block" disabled={busy} onClick={() => load(rows[rows.length - 1]!.at)}>{t(locale, "act.older")}</button>}
      </div>
    </Overlay>
  );
}
