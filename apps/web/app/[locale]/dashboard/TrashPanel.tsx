"use client";

import { useCallback, useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { balanceText, emptyTrash, errorText, listTrash, restoreFromTrash, t, trashDaysLeft, type TrashRow } from "@dyonee/core";
import { IconClose, IconTrash } from "../../components/Icons";
import { Overlay } from "../../components/Overlay";
import type { AppCtx } from "./DashboardApp";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./ConfirmDialog";

/** Deleted customers and debts: put them back, or (the owner) remove them for good right away. */
export function TrashPanel({ db, locale, account, canEdit, reload, toast, onClose }: AppCtx & { db: SupabaseClient; onClose: () => void }) {
  const [rows, setRows] = useState<TrashRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [emptying, setEmptying] = useState(false);

  const load = useCallback(async () => {
    try { setRows(await listTrash(db, account.id)); } catch (e) { setError(errorText(locale, e)); }
  }, [db, account.id, locale]);
  useEffect(() => { load(); }, [load]);

  async function restore(r: TrashRow) {
    setBusy(r.id); setError(null);
    try { await restoreFromTrash(db, r); toast(t(locale, "trash.restored", { name: r.name })); await Promise.all([load(), reload()]); }
    catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(null); }
  }

  return (
    <Overlay place="end" onClose={onClose}>
      <div className="drawer" role="dialog" aria-modal="true" aria-labelledby="trash-title" tabIndex={-1}>
        <div className="drawer-head">
          <h2 id="trash-title">{t(locale, "trash.title")}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t(locale, "common.close")}><IconClose /></button>
        </div>
        <p className="muted" style={{ marginTop: 0 }}>{t(locale, "trash.help")}</p>
        {error && <p className="error" role="alert">{error}</p>}
        {!rows ? !error && <p className="muted">{t(locale, "common.loading")}</p> : rows.length === 0 ? (
          <div className="section empty"><IconTrash size={40} /><p className="muted">{t(locale, "trash.empty")}</p></div>
        ) : (
          <>
            <ul className="section trash-list">
              {rows.map((r) => (
                <li key={r.id}>
                  <Avatar name={r.name} />
                  <span className="row-main">
                    <bdi className="row-name">{r.name}</bdi>
                    <span className="muted">
                      {r.kind === "customer" ? `${t(locale, "trash.customer")} · ${t(locale, "list.count", { count: r.debts })}`
                        : <>{t(locale, "trash.debt")} · {balanceText(locale, r.balance ?? 0, r.currency ?? "ILS")}{r.title && <> · <bdi>{r.title}</bdi></>}</>}
                      <br />{t(locale, "debt.daysLeft", { count: trashDaysLeft(r.deleted_at) })}{r.deleted_by && <> · {t(locale, "trash.by", { who: "" }).trim()} <bdi dir="ltr">{r.deleted_by}</bdi></>}
                    </span>
                  </span>
                  {canEdit && <button className="btn btn-sm btn-soft" disabled={busy !== null} onClick={() => restore(r)}>{t(locale, "trash.restore")}</button>}
                </li>
              ))}
            </ul>
            {account.role === "owner" && <button className="btn btn-sm btn-ghost" style={{ color: "var(--overdue)" }} onClick={() => setEmptying(true)}><IconTrash size={16} /> {t(locale, "trash.emptyNow")}</button>}
          </>
        )}
        {emptying && (
          <ConfirmDialog locale={locale} icon={<IconTrash />} title={t(locale, "trash.emptyQ")} body={t(locale, "trash.emptyBody")}
            confirmLabel={t(locale, "trash.emptyNow")} cancelLabel={t(locale, "debt.cancel")} onCancel={() => setEmptying(false)}
            onConfirm={async () => { await emptyTrash(db, account.id); setEmptying(false); toast(t(locale, "trash.emptied")); await load(); }} />
        )}
      </div>
    </Overlay>
  );
}
