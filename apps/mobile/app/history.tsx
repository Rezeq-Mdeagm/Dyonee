import { memo, useCallback, useDeferredValue, useMemo, useState } from "react";
import { Alert, Linking, Pressable, RefreshControl, SectionList, Share, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import * as Clipboard from "expo-clipboard";
import {
  HISTORY_KINDS, HISTORY_PERIODS, KIND_LABEL, NO_MORE, PERIOD_LABEL, canEditRole, canUndo, countMore, dayTitle, errorText, filterHistory, formatMoney, formatTotals, historyChoices, historyDays, historyFacts, historyItems, historyMessage,
  historyReaches, historyTime, historyTitle, historyToCsv, historyTotals, historyWhatsapp, isolate, localIsoDate, periodDays, shortDay, signedAmount, sortHistory, t, undoTransaction,
  type CurrencyAmount, type Days, type HistoryItem, type HistoryKind, type HistoryMore, type HistoryPeriod, type HistorySort,
} from "@dyonee/core";
import { useApp } from "../lib/app";
import { useHistory, usePeople } from "../lib/data";
import { shareCsv } from "../lib/files";
import { supabase } from "../lib/supabase";
import { Avatar } from "../components/Avatar";
import { Button } from "../components/Button";
import { Chips } from "../components/Chips";
import { DayPicker } from "../components/DayPicker";
import { Gate } from "../components/Gate";
import { HistoryFilters } from "../components/HistoryFilters";
import { IconCopy, IconDownload, IconFilter, IconSearch, IconSend, IconShare, IconUndo } from "../components/Icons";
import { Segments } from "../components/Segments";
import { ListSkeleton } from "../components/Skeleton";
import { TabBar } from "../components/TabBar";
import { Text, TextInput } from "../components/Text";

export default function HistoryScreen() {
  return <Gate><History /></Gate>;
}

/** Every entry of every customer, newest first, day by day. */
function History() {
  const { account, locale, ui, c, toast, bump } = useApp();
  const { data, error, reload } = useHistory();
  const people = usePeople(account?.id);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<HistoryKind>("all");
  const [period, setPeriod] = useState<HistoryPeriod>("all");
  const [picked, setPicked] = useState<Days>({ from: null, to: null });
  const [more, setMore] = useState<HistoryMore>(NO_MORE);
  const [sort, setSort] = useState<HistorySort>("newest");
  const [open, setOpen] = useState(false);
  const [calendar, setCalendar] = useState<keyof Days | null>(null);

  const canEdit = canEditRole(account?.role);
  const askUndo = useCallback((x: HistoryItem) => {
    const undo = async () => {
      try { await undoTransaction(supabase!, x.id); toast(t(locale, "toast.undone")); bump(); } catch (e) { Alert.alert(t(locale, "tx.undo"), errorText(locale, e)); }
    };
    Alert.alert(t(locale, "tx.undo"), `${isolate(x.name)} · ${isolate(signedAmount(locale, x))}\n\n${t(locale, "tx.undoConfirm")}`, [
      { text: t(locale, "common.close"), style: "cancel" },
      { text: t(locale, "tx.undo"), onPress: () => { undo(); } },
    ]);
  }, [locale, toast, bump]);

  const items = useMemo(() => (data ? historyItems(data) : []), [data]);
  const days = useMemo(() => periodDays(period, picked), [period, picked]);
  const search = useDeferredValue(query); // typing stays smooth in long lists
  const found = useMemo(() => sortHistory(filterHistory(items, { query: search, kind, days, more }), sort), [items, search, kind, days, more, sort]);
  const choices = useMemo(() => historyChoices(items), [items]);
  const totals = useMemo(() => historyTotals(found), [found]);
  // Sorted by amount there are no days.
  const flat = sort === "largest" || sort === "smallest";
  const sections = useMemo(() => (flat ? (found.length ? [{ day: "", data: found }] : []) : historyDays(found).map((d) => ({ day: d.day, data: d.items }))), [found, flat]);

  const whole = !!data && historyReaches(data, days);
  const today = localIsoDate();
  // The day that may still miss some of its entries while the rest arrives.
  const partial = whole ? null : items[items.length - 1]?.day;
  const first = sections[0]?.day, last = sections[sections.length - 1]?.day;

  function pickPeriod(p: HistoryPeriod) {
    // Choosing dates starts from what is on screen, so nothing jumps.
    if (p === "pick" && period !== "pick") setPicked({ from: days.from ?? items[items.length - 1]?.day ?? today, to: days.to ?? today });
    setCalendar(null); setPeriod(p);
  }
  const showAll = () => { setQuery(""); setKind("all"); setPeriod("all"); setMore(NO_MORE); setCalendar(null); };

  const used = countMore(more) + (sort === "newest" ? 0 : 1);
  const none = !whole || found.length === 0;
  const customer = choices.contacts.find((x) => x.id === more.contact);
  const title = historyTitle(locale, account!.name, period, days, customer?.name);
  const action = (label: string, Icon: typeof IconSend, run: () => Promise<unknown>) => (
    <Pressable key={label} disabled={none} accessibilityRole="button" accessibilityState={{ disabled: none }} onPress={() => { run().catch((e) => toast(errorText(locale, e))); }}
      style={({ pressed }) => ({ flex: 1, minHeight: 56, borderRadius: 14, alignItems: "center", justifyContent: "center", gap: 4, backgroundColor: c.primarySoft, opacity: none ? 0.5 : pressed ? 0.6 : 1 })}>
      <Icon color={c.primary} size={18} /><Text style={{ fontSize: 13, fontWeight: "600", color: c.primary }} numberOfLines={1}>{label}</Text>
    </Pressable>
  );

  const sum = (label: string, parts: CurrencyAmount[], color: string) => {
    const lines = parts.filter((p) => p.amount !== 0);
    return (
      <View style={{ flex: 1 }}>
        <Text style={ui.muted}>{label}</Text>
        {!whole ? <View style={{ width: 90, height: 20, borderRadius: 7, backgroundColor: c.line, marginVertical: 5 }} />
          : (lines.length ? lines : [{ currency: parts[0]?.currency ?? ("ILS" as const), amount: 0 }]).map((p) => (
            <Text key={p.currency} style={{ fontSize: 21, lineHeight: 30, fontWeight: "700", color, textAlign: "left" }} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(p.amount, p.currency, locale)}</Text>
          ))}
      </View>
    );
  };

  const head = (
    <View style={{ gap: 10, paddingBottom: 12 }}>
      <Segments options={HISTORY_KINDS.map((k) => ({ value: k, label: t(locale, KIND_LABEL[k]) }))} value={kind} onChange={(k) => { setKind(k); if (k === "charge" && more.method) setMore({ ...more, method: "" }); }} />
      <Chips scroll options={HISTORY_PERIODS.map((p) => ({ value: p, label: t(locale, PERIOD_LABEL[p]) }))} value={period} onChange={pickPeriod} />
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}
        style={[ui.chip, { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" }, (open || used > 0) && { backgroundColor: c.primarySoft, borderColor: c.primary }]}>
        <IconFilter color={open || used ? c.primary : c.ink} size={16} /><Text style={[ui.chipText, (open || used > 0) && { color: c.primary, fontWeight: "600" }]}>{t(locale, "hist.filters")}{used ? ` (${used})` : ""}</Text>
      </Pressable>
      {open && <HistoryFilters choices={choices} people={people} more={more} onChange={(m) => { setMore(m); if (m.method && kind === "charge") setKind("all"); }} sort={sort} onSort={setSort} />}
      {period === "pick" && (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["from", "to"] as const).map((which) => (
            <Pressable key={which} onPress={() => setCalendar(calendar === which ? null : which)} accessibilityRole="button" accessibilityState={{ expanded: calendar === which }}
              style={[ui.input, { flex: 1, justifyContent: "center", paddingVertical: 6 }, calendar === which && { borderColor: c.primary, borderWidth: 2 }]}>
              <Text style={{ fontSize: 13, lineHeight: 18, color: c.muted, textAlign: "left" }}>{t(locale, which === "from" ? "hist.from" : "hist.to")}</Text>
              <Text style={ui.label}>{picked[which] ? shortDay(locale, picked[which]) : "…"}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {period === "pick" && calendar && (
        <View style={{ backgroundColor: c.surface, borderRadius: 16 }}>
          <DayPicker value={picked[calendar] ?? today} max={today} onChange={(day) => { setPicked({ ...picked, [calendar]: day }); setCalendar(null); }} />
        </View>
      )}
      {error && <View style={{ gap: 10 }}><Text style={ui.error}>{data?.complete && error === t(locale, "common.offline") ? t(locale, "common.oldCopy") : error}</Text><Button ghost title={t(locale, "common.retry")} onPress={reload} /></View>}
      <View style={[ui.card, { gap: 8, paddingVertical: 12 }]} accessibilityLiveRegion="polite">
        <View style={{ flexDirection: "row", gap: 16 }}>
          {kind !== "payment" && sum(t(locale, "hist.onlyAdded"), totals.added, c.debt)}
          {kind !== "charge" && sum(t(locale, "hist.onlyPaid"), totals.paid, c.paid)}
        </View>
        <Text style={[ui.muted, { borderTopWidth: 1, borderColor: c.line, paddingTop: 8 }]}>{whole ? t(locale, "hist.count", { count: found.length }) : error ? "—" : t(locale, "common.loading")}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {action(t(locale, "reminder.whatsapp"), IconSend, () => Linking.openURL(historyWhatsapp(locale, title, found, customer?.phone)))}
        {action(t(locale, "hist.share"), IconShare, () => Share.share({ message: historyMessage(locale, title, found) }))}
        {action(t(locale, "hist.excel"), IconDownload, () => shareCsv(historyToCsv(locale, found, people), `${customer?.name ?? account!.name} ${t(locale, "nav.history")}`))}
        {action(t(locale, "hist.copyShort"), IconCopy, async () => { await Clipboard.setStringAsync(historyMessage(locale, title, found, Infinity)); toast(t(locale, "hist.copied")); })}
      </View>
    </View>
  );

  return (
    <SafeAreaView style={ui.screen} edges={["top"]}>
      <View style={{ padding: 16, paddingBottom: 10, gap: 10 }}>
        <Text style={ui.h1} accessibilityRole="header">{t(locale, "nav.history")}</Text>
        {items.length > 0 && (
          <View style={[ui.input, { flexDirection: "row", alignItems: "center", gap: 8 }]}>
            <IconSearch color={c.muted} size={18} />
            <TextInput value={query} onChangeText={setQuery} placeholder={t(locale, "hist.search")} placeholderTextColor={c.placeholder}
              style={{ flex: 1, color: c.ink, fontSize: 16, textAlign: "left", minHeight: 46 }} accessibilityLabel={t(locale, "hist.search")} returnKeyType="search" />
          </View>
        )}
      </View>
      {!data ? (
        <View style={{ paddingHorizontal: 16, gap: 10 }}>{error ? <><Text style={ui.error}>{error}</Text><Button ghost title={t(locale, "common.retry")} onPress={reload} /></> : <ListSkeleton />}</View>
      ) : (
        <SectionList sections={sections} keyExtractor={(x) => x.id} initialNumToRender={12} maxToRenderPerBatch={16} windowSize={9} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 124 }}
          refreshControl={<RefreshControl refreshing={refreshing} tintColor={c.primary} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} />}
          ListHeaderComponent={items.length > 0 ? head : undefined}
          renderSectionHeader={({ section }) => <DayHead day={section.day} entries={section.data} first={section.day === first} whole={section.day !== partial} flat={flat} />}
          renderItem={({ item, index, section }) => <Entry x={item} by={item.created_by ? people[item.created_by] : undefined} last={section.day === last && index === section.data.length - 1} date={flat} top={flat && index === 0} onUndo={canEdit ? askUndo : undefined} />}
          ListEmptyComponent={!whole ? undefined : (
            <View style={{ gap: 12, marginTop: 20 }}>
              <Text style={[ui.muted, { textAlign: "center" }]}>{t(locale, items.length ? "hist.none" : "hist.empty")}</Text>
              {items.length > 0 && <Button kind="soft" title={t(locale, "home.seeAll")} onPress={showAll} />}
            </View>
          )}
          ListFooterComponent={data.complete || error || sections.length === 0 ? undefined : <Text style={[ui.muted, { textAlign: "center", paddingTop: 14 }]}>{t(locale, "common.loading")}</Text>} />
      )}
      <TabBar />
    </SafeAreaView>
  );
}

/** "Today", with what was added and paid that day when there is more than one entry to add up. */
const DayHead = memo(function DayHead({ day, entries, first, whole, flat }: { day: string; entries: HistoryItem[]; first: boolean; whole: boolean; flat: boolean }) {
  const { c, locale } = useApp();
  if (flat) return null;
  const sum = entries.length > 1 && whole ? historyTotals(entries) : null;
  return (
    // The page's own color behind it keeps the rows out of the rounded corners where the title stays in view.
    <View style={{ backgroundColor: c.bg }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 38, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: c.surface2, borderWidth: 1, borderBottomWidth: 0, borderColor: c.line, borderTopLeftRadius: first ? 20 : 0, borderTopRightRadius: first ? 20 : 0 }}>
        <Text style={{ flex: 1, fontSize: 14, fontWeight: "600", color: c.ink, textAlign: "left" }} accessibilityRole="header">{dayTitle(locale, day)}</Text>
        {sum && sum.added.length > 0 && <Text style={{ fontSize: 14, fontWeight: "600", color: c.debt }}>+{formatTotals(sum.added, locale)}</Text>}
        {sum && sum.paid.length > 0 && <Text style={{ fontSize: 14, fontWeight: "600", color: c.paid }}>−{formatTotals(sum.paid, locale)}</Text>}
      </View>
    </View>
  );
});

const Entry = memo(function Entry({ x, by, last, date, top, onUndo }: { top: boolean; x: HistoryItem; by?: string; last: boolean; /** the day, in a list without days */ date: boolean; /** left out for people who may only look */ onUndo?: (x: HistoryItem) => void }) {
  const { c, locale } = useApp();
  const time = date ? shortDay(locale, x.day) : historyTime(locale, x);
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/debt/${x.debt_id}`)}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 68, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: pressed ? c.surface2 : c.surface, borderWidth: 1, borderBottomWidth: last ? 1 : 0, borderColor: c.line,
        borderTopLeftRadius: top ? 20 : 0, borderTopRightRadius: top ? 20 : 0, borderBottomLeftRadius: last ? 20 : 0, borderBottomRightRadius: last ? 20 : 0 })}>
      <Avatar name={x.name} photo={x.photo} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, lineHeight: 23, fontWeight: "600", color: c.ink, textAlign: "left" }} numberOfLines={1}>{x.name}</Text>
        <Text style={{ fontSize: 14, lineHeight: 20, color: c.muted, textAlign: "left" }} numberOfLines={2}>
          {x.undone ? <><Text style={{ fontWeight: "600", color: c.ink }}>{t(locale, "tx.undone")}</Text> · </> : null}{historyFacts(locale, x, by).map(isolate).join(" · ")}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={[{ fontSize: 16, lineHeight: 23, fontWeight: "600", color: x.undone || x.undoes ? c.muted : x.kind === "payment" ? c.paid : c.debt }, x.undone && { textDecorationLine: "line-through" }]}>{signedAmount(locale, x)}</Text>
        {time ? <Text style={{ fontSize: 14, lineHeight: 20, color: c.muted }}>{time}</Text> : null}
      </View>
      {onUndo && canUndo(x) && (
        <Pressable onPress={() => onUndo(x)} accessibilityRole="button" accessibilityLabel={`${t(locale, "tx.undo")}: ${x.name}, ${signedAmount(locale, x)}`}
          style={({ pressed }) => ({ width: 62, minHeight: 48, marginEnd: -8, alignItems: "center", justifyContent: "center", gap: 2, borderRadius: 12, backgroundColor: pressed ? c.primarySoft : "transparent" })}>
          <IconUndo color={c.primary} size={16} /><Text style={{ fontSize: 12, lineHeight: 17, fontWeight: "600", color: c.primary }} numberOfLines={1}>{t(locale, "tx.undo")}</Text>
        </Pressable>
      )}
    </Pressable>
  );
});
