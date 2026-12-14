import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import {
  BACKUP_FREQUENCIES, BACKUP_HOURS, hourLabel, backupCsv, backupFileName, emailBackupNow, errorText, formatDateTime, getBackupSettings, loadBackupData, saveBackupSettings, t,
  type BackupFrequency,
} from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { Button } from "./Button";
import { Chips } from "./Chips";
import { Field } from "./Field";

/** Share a copy any time, or get one by email every day, week or month. */
export function BackupCard() {
  const { locale, ui, c, account, session } = useApp();
  const myEmail = session?.user.email ?? "";
  const [freq, setFreq] = useState<BackupFrequency>("off");
  const [to, setTo] = useState(myEmail);
  const [last, setLast] = useState<string | null>(null);
  const [hour, setHour] = useState(8);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!supabase) return;
    getBackupSettings(supabase).then((s) => { setFreq(s.frequency); setTo(s.email ?? myEmail); setLast(s.last_sent_at); setHour(s.send_hour ?? 8); }).catch(() => null);
  }, [myEmail]);
  if (!supabase || !account) return null;
  const db = supabase;

  async function share() {
    setBusy("share"); setMsg(null);
    try {
      const { debts, txs } = await loadBackupData(db, account!.id);
      const file = new File(Paths.cache, backupFileName(account!.name));
      if (file.exists) file.delete();
      file.create();
      file.write(backupCsv(locale, account!.name, debts, txs));
      await Sharing.shareAsync(file.uri, { mimeType: "text/csv", dialogTitle: t(locale, "backup.title"), UTI: "public.comma-separated-values-text" });
    } catch (e) { setMsg({ ok: false, text: errorText(locale, e) }); }
    finally { setBusy(null); }
  }

  async function save(f: BackupFrequency, h = hour) {
    setFreq(f); setHour(h); setMsg(null);
    try { await saveBackupSettings(db, f, to, h); setMsg({ ok: true, text: t(locale, "toast.saved") }); }
    catch (e) { setMsg({ ok: false, text: errorText(locale, e) }); }
  }

  async function sendNow() {
    setBusy("email"); setMsg(null);
    try {
      await saveBackupSettings(db, freq, to, hour);
      const sentTo = await emailBackupNow(db);
      setLast(new Date().toISOString());
      setMsg({ ok: true, text: t(locale, "backup.sent", { email: sentTo }) });
    } catch (e) { setMsg({ ok: false, text: errorText(locale, e) }); }
    finally { setBusy(null); }
  }

  return (
    <View style={ui.card}>
      <Text style={ui.h2}>💾 {t(locale, "backup.title")}</Text>
      <Text style={ui.muted}>{t(locale, "backup.help")}</Text>
      <Button kind="soft" title={t(locale, "backup.download")} onPress={share} busy={busy === "share"} />
      <Text style={[ui.label, { marginTop: 8 }]}>{t(locale, "backup.auto")}</Text>
      <Chips options={BACKUP_FREQUENCIES.map((f) => ({ value: f, label: t(locale, `backup.${f}`) }))} value={freq} onChange={save} />
      {freq !== "off" && <Text style={ui.label}>{t(locale, "backup.time")}</Text>}
      {freq !== "off" && <Chips scroll options={BACKUP_HOURS.map((h) => ({ value: String(h), label: hourLabel(locale, h) }))} value={String(hour)} onChange={(v) => save(freq, Number(v))} />}
      <Field label={t(locale, "backup.sendTo")} value={to} onChangeText={setTo} keyboardType="email-address" autoCapitalize="none"
        onEndEditing={() => { if (to.trim() && freq !== "off") save(freq); }} />
      {last && <Text style={ui.muted}>{t(locale, "backup.last", { date: formatDateTime(locale, last) })}</Text>}
      {msg && <Text style={[ui.error, msg.ok ? { color: c.paid, backgroundColor: c.paidBg } : null]}>{msg.ok ? "✓ " : ""}{msg.text}</Text>}
      <Button ghost title={`✉️ ${t(locale, "backup.emailNow")}`} onPress={sendNow} busy={busy === "email"} />
      <Text style={[ui.muted, { fontSize: 12 }]}>{t(locale, "backup.gmailTip")}</Text>
    </View>
  );
}
