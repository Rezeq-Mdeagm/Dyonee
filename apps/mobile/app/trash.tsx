import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { balanceText, emptyTrash, errorText, isolate, listTrash, restoreFromTrash, t, trashDaysLeft, type TrashRow } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { Avatar } from "../components/Avatar";
import { Button } from "../components/Button";
import { Gate } from "../components/Gate";
import { IconTrash } from "../components/Icons";
import { ScreenHead } from "../components/ScreenHead";
import { Text } from "../components/Text";

export default function TrashScreen() {
  return <Gate><Trash /></Gate>;
}

/** Deleted customers and debts: put them back, or (the owner) remove them for good right away. */
function Trash() {
  const { locale, ui, c, account, canEdit, bump, toast } = useApp();
  const [rows, setRows] = useState<TrashRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = account!.id, db = supabase!;

  const load = useCallback(async () => {
    try { setRows(await listTrash(db, id)); setError(null); } catch (e) { setError(errorText(locale, e)); }
  }, [db, id, locale]);
  useEffect(() => { load(); }, [load]);

  async function act(what: string, fn: () => Promise<void>, msg: string) {
    setBusy(what); setError(null);
    try { await fn(); toast(msg); bump(); await load(); } catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(null); }
  }

  function askEmpty() {
    Alert.alert(t(locale, "trash.emptyQ"), t(locale, "trash.emptyBody"), [
      { text: t(locale, "debt.cancel"), style: "cancel" },
      { text: t(locale, "trash.emptyNow"), style: "destructive", onPress: () => { act("all", () => emptyTrash(db, id), t(locale, "trash.emptied")); } },
    ]);
  }

  return (
    <SafeAreaView style={ui.screen}>
      <ScrollView contentContainerStyle={[ui.content, { paddingBottom: 48 }]}>
        <ScreenHead title={t(locale, "trash.title")} help={t(locale, "trash.help")} />
        {error && <Text style={ui.error}>{error}</Text>}
        {!rows ? error ? <Button ghost title={t(locale, "common.retry")} onPress={load} /> : <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} /> : rows.length === 0 ? (
          <View style={[ui.card, { alignItems: "center", paddingVertical: 36 }]}><IconTrash color={c.muted} size={36} /><Text style={ui.muted}>{t(locale, "trash.empty")}</Text></View>
        ) : (
          <View style={ui.sheet}>
            {rows.map((r, i) => (
              <View key={r.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
                <Avatar name={r.name} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={ui.label} numberOfLines={1}>{r.name}</Text>
                  <Text style={ui.muted}>{r.kind === "customer" ? `${t(locale, "trash.customer")} · ${t(locale, "list.count", { count: r.debts })}`
                    : `${t(locale, "trash.debt")} · ${balanceText(locale, r.balance ?? 0, r.currency ?? "ILS")}${r.title ? ` · ${isolate(r.title)}` : ""}`}</Text>
                  <Text style={ui.muted}>{t(locale, "debt.daysLeft", { count: trashDaysLeft(r.deleted_at) })}{r.deleted_by ? ` · ${t(locale, "trash.by", { who: isolate(r.deleted_by) })}` : ""}</Text>
                </View>
                {canEdit && <Button kind="soft" title={t(locale, "trash.restore")} busy={busy === r.id} disabled={busy !== null} onPress={() => act(r.id, () => restoreFromTrash(db, r), t(locale, "trash.restored", { name: r.name }))} />}
              </View>
            ))}
          </View>
        )}
        {rows && rows.length > 0 && account!.role === "owner" && <Button kind="danger" title={t(locale, "trash.emptyNow")} busy={busy === "all"} disabled={busy !== null} onPress={askEmpty} />}
      </ScrollView>
    </SafeAreaView>
  );
}
