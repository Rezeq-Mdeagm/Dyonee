import { useState } from "react";
import { Alert, Linking, Share, View } from "react-native";
import { createStatementLink, errorText, reminderLinks, statementUrl, stopStatementLink, t, withStatementLink } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { Button } from "./Button";
import { Text } from "./Text";
import { IconSend, IconShare } from "./Icons";

/** The customer's private page with their balance and history: create the link, send it, or turn it off. */
export function LiveStatement({ from, canEdit, contactId, name, phone, token, onToken }: {
  /** the shop's name */
  from: string; canEdit: boolean; contactId: string; name: string; phone: string | null | undefined; token: string | null; onToken: (token: string | null) => void;
}) {
  const { locale, ui, c } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!supabase || (!token && !canEdit)) return null;
  const db = supabase;

  async function run(fn: () => Promise<string | null>) {
    setBusy(true); setError(null);
    try { onToken(await fn()); }
    catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(false); }
  }

  const open = (url: string) => { Linking.openURL(url).catch((e) => setError(errorText(locale, e))); };

  function askStop() {
    Alert.alert(t(locale, "live.stopQ"), t(locale, "live.stopBody", { name }), [
      { text: t(locale, "debt.cancel"), style: "cancel" },
      { text: t(locale, "live.stop"), style: "destructive", onPress: () => { run(async () => { await stopStatementLink(db, contactId); return null; }); } },
    ]);
  }

  const message = token ? withStatementLink(locale, t(locale, "live.message", { name, from }), token) : "";
  const whatsapp = reminderLinks(phone, message)?.whatsapp;
  return (
    <View style={ui.card}>
      <Text style={ui.h2}>{t(locale, "live.title")}</Text>
      <Text style={ui.muted}>{t(locale, "live.help", { name })} {t(locale, "live.sees")}</Text>
      {error && <Text style={ui.error}>{error}</Text>}
      {token ? (
        <>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {whatsapp && <Button flex title={t(locale, "reminder.whatsapp")} icon={<IconSend color={c.primaryInk} size={18} />} onPress={() => open(whatsapp)} />}
            <Button flex kind="soft" title={t(locale, "hist.share")} icon={<IconShare color={c.primary} size={18} />} onPress={() => { Share.share({ message }).catch(() => null); }} />
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button flex ghost title={t(locale, "live.open")} onPress={() => open(statementUrl(locale, token))} />
            {canEdit && <Button flex kind="danger" busy={busy} title={t(locale, "live.stop")} onPress={askStop} />}
          </View>
        </>
      ) : <Button kind="soft" busy={busy} title={t(locale, "live.create")} onPress={() => run(() => createStatementLink(db, contactId))} />}
    </View>
  );
}
