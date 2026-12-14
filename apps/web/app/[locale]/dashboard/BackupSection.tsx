"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  BACKUP_FREQUENCIES, BACKUP_HOURS, hourLabel, backupCsv, backupFileName, emailBackupNow, errorText, formatDateTime, getBackupSettings, loadBackupData, saveBackupSettings, t,
  type AccountRow, type BackupFrequency, type Locale,
} from "@dyonee/core";
import { IconDownload } from "../../components/Icons";

/** Download a copy any time, or get one by email every day, week or month. */
export function BackupSection({ db, locale, account, email, toast }: { db: SupabaseClient; locale: Locale; account: AccountRow; email: string; toast: (m: string) => void }) {
  const [freq, setFreq] = useState<BackupFrequency>("off");
  const [to, setTo] = useState(email);
  const [last, setLast] = useState<string | null>(null);
  const [hour, setHour] = useState(8);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getBackupSettings(db).then((s) => { setFreq(s.frequency); setTo(s.email ?? email); setLast(s.last_sent_at); setHour(s.send_hour ?? 8); }).catch(() => null);
  }, [db, email]);

  async function download() {
    setBusy("download"); setError(null);
    try {
      const { debts, txs } = await loadBackupData(db, account.id);
      const blob = new Blob([backupCsv(locale, account.name, debts, txs)], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = backupFileName(account.name);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(null); }
  }

  async function save(f: BackupFrequency, address = to, h = hour) {
    setFreq(f); setHour(h); setError(null);
    try { await saveBackupSettings(db, f, address, h); toast(t(locale, "toast.saved")); } catch (e) { setError(errorText(locale, e)); }
  }

  async function sendNow() {
    setBusy("email"); setError(null);
    try {
      await saveBackupSettings(db, freq, to, hour);
      const sentTo = await emailBackupNow(db);
      setLast(new Date().toISOString());
      toast(t(locale, "backup.sent", { email: sentTo }));
    } catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(null); }
  }

  return (
    <section className="card">
      <h2 style={{ fontSize: 18, marginBottom: 6 }}>💾 {t(locale, "backup.title")}</h2>
      <p className="muted" style={{ marginTop: 0 }}>{t(locale, "backup.help")}</p>
      <button className="btn btn-soft" onClick={download} disabled={busy === "download"}><IconDownload size={18} /> {t(locale, "backup.download")}</button>

      <h3 style={{ fontSize: 15, margin: "20px 0 8px" }}>{t(locale, "backup.auto")}</h3>
      <div className="chips" role="group" aria-label={t(locale, "backup.auto")} style={{ marginBottom: 12 }}>
        {BACKUP_FREQUENCIES.map((f) => <button type="button" key={f} className="chip-btn" aria-pressed={freq === f} onClick={() => save(f)}>{t(locale, `backup.${f}`)}</button>)}
      </div>
      {freq !== "off" && (
        <>
          <div className="muted" style={{ fontSize: 14, marginBottom: 6 }}>{t(locale, "backup.time")}</div>
          <div className="chips" role="group" aria-label={t(locale, "backup.time")} style={{ marginBottom: 12 }}>
            {BACKUP_HOURS.map((h) => <button type="button" key={h} className="chip-btn" aria-pressed={hour === h} onClick={() => save(freq, to, h)}>{hourLabel(locale, h)}</button>)}
          </div>
        </>
      )}
      <label className="field">{t(locale, "backup.sendTo")}
        <input type="email" dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} onBlur={() => { if (to.trim() && freq !== "off") save(freq, to); }} />
      </label>
      {last && <p className="muted" style={{ marginTop: -6, fontSize: 13 }}>{t(locale, "backup.last", { date: formatDateTime(locale, last) })}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn btn-ghost" onClick={sendNow} disabled={busy === "email"}>✉️ {t(locale, "backup.emailNow")}</button>
      <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>{t(locale, "backup.gmailTip")}</p>
    </section>
  );
}
