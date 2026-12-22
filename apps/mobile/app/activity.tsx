import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { accountActivity, activityFacts, activityTitle, errorText, formatDateTime, formatMoney, isolate, t, type ActivityRow } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { Button } from "../components/Button";
import { Gate } from "../components/Gate";
import { IconCheck, IconContact, IconGear, IconPlus, IconTrash, IconUndo } from "../components/Icons";
import { ScreenHead } from "../components/ScreenHead";
import { Text } from "../components/Text";

const PAGE = 50;
const ICON: Record<ActivityRow["action"], typeof IconPlus> = {
  charge: IconPlus, payment: IconCheck, undo: IconUndo, edited: IconGear, debt_deleted: IconTrash, customer_deleted: IconTrash, trash_emptied: IconTrash,
  debt_restored: IconUndo, customer_restored: IconUndo, joined: IconContact, left: IconContact, role: IconContact,
};

export default function ActivityScreen() {
  return <Gate><Activity /></Gate>;
}

/** Everything that happened in the account, newest first, with who did it. */
function Activity() {
  const { locale, ui, c, account } = useApp();
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [more, setMore] = useState(true);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const id = account!.id, db = supabase!;

  const load = useCallback(async (before?: string) => {
    setBusy(true); setError(null);
    try {
      const got = await accountActivity(db, id, before, PAGE);
      setRows((r) => (before ? [...r, ...got] : got));
      setMore(got.length >= PAGE);
    } catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(false); }
  }, [db, id, locale]);
  useEffect(() => { load(); }, [load]);
  const last = rows[rows.length - 1];

  return (
    <SafeAreaView style={ui.screen}>
      {/* Two things can share a moment, so the place in the list is part of the key. */}
      <FlatList data={rows} keyExtractor={(a, i) => `${a.at}-${i}`} contentContainerStyle={{ padding: 16, paddingBottom: 48 }} initialNumToRender={14}
        ListHeaderComponent={<View style={{ paddingBottom: 14 }}><ScreenHead title={t(locale, "act.title")} help={t(locale, "act.help")} /></View>}
        renderItem={({ item: a, index }) => {
          const Icon = ICON[a.action];
          const color = a.action === "payment" ? c.paid : a.action === "charge" ? c.debt : c.muted;
          return (
            <Pressable accessibilityRole={a.debt_id ? "button" : undefined} disabled={!a.debt_id} onPress={() => router.push(`/debt/${a.debt_id}`)}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: c.surface, opacity: pressed ? 0.6 : 1, borderTopWidth: index ? 1 : 0, borderColor: c.line,
                borderTopLeftRadius: index ? 0 : 20, borderTopRightRadius: index ? 0 : 20, borderBottomLeftRadius: a === last ? 20 : 0, borderBottomRightRadius: a === last ? 20 : 0 })}>
              <View style={{ width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: a.action === "payment" ? c.paidBg : /deleted|emptied/.test(a.action) ? c.overdueBg : c.surface2 }}>
                <Icon color={a.action === "payment" ? c.paid : /deleted|emptied/.test(a.action) ? c.overdue : c.muted} size={18} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={ui.label}>{activityTitle(locale, a)}{a.subject ? ` · ${isolate(a.subject)}` : ""}</Text>
                <Text style={ui.muted}>{[formatDateTime(locale, a.at), a.is_me ? t(locale, "act.you") : a.who ? isolate(a.who) : t(locale, "act.gone"), ...activityFacts(locale, a).map(isolate)].join(" · ")}</Text>
              </View>
              {a.amount !== null && a.currency ? <Text style={{ fontWeight: "700", color }}>{formatMoney(Math.abs(a.amount), a.currency, locale)}</Text> : null}
            </Pressable>
          );
        }}
        ListFooterComponent={
          <View style={{ paddingTop: 14, gap: 14 }}>
            {error && <Text style={ui.error}>{error}</Text>}
            {busy ? <ActivityIndicator color={c.primary} /> : error ? <Button ghost title={t(locale, "common.retry")} onPress={() => load(last?.at)} />
              : rows.length === 0 ? <Text style={ui.muted}>{t(locale, "act.none")}</Text> : more ? <Button kind="soft" title={t(locale, "act.older")} onPress={() => load(last?.at)} /> : null}
          </View>
        } />
    </SafeAreaView>
  );
}
