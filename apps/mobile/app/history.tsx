import { memo, useDeferredValue, useMemo, useState } from "react";
import { Pressable, RefreshControl, SectionList, Share, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  HISTORY_KINDS, HISTORY_PERIODS, dateFormat, dayTitle, filterHistory, formatMoney, formatTotals, historyDays, historyFacts, historyItems, historyReaches, historyTime, historyToText, historyTotals,
  isolate, localIsoDate, periodDays, signedAmount, t, type CurrencyAmount, type Days, type HistoryItem, type HistoryKind, type HistoryPeriod,
} from "@dyonee/core";
import { useApp } from "../lib/app";
import { useHistory, usePeople } from "../lib/data";
import { Avatar } from "../components/Avatar";
import { Button } from "../components/Button";
import { Chips } from "../components/Chips";
import { DayPicker } from "../components/DayPicker";
import { Gate } from "../components/Gate";
import { IconSearch, IconShare } from "../components/Icons";
import { Segments } from "../components/Segments";
import { ListSkeleton } from "../components/Skeleton";
import { TabBar } from "../components/TabBar";
import { TabHead } from "../components/TabHead";
import { Text, TextInput } from "../components/Text";

const KIND_LABEL = { all: "filter.all", charge: "hist.onlyAdded", payment: "hist.onlyPaid" } as const;
const PERIOD_LABEL = { all: "hist.allTime", today: "tx.today", week: "hist.week", month: "hist.month", last: "hist.lastMonth", pick: "hist.pick" } as const;

export default function HistoryScreen() {
  return <Gate><History /></Gate>;
}

/** Every entry of every customer, newest first, day by day. */
function History() {
  const { account, locale, ui, c } = useApp();
  const { data, error, reload } = useHistory();
  const people = usePeople(account?.id);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<HistoryKind>("all");
  const [period, setPeriod] = useState<HistoryPeriod>("all");
  const [picked, setPicked] = useState<Days>({ from: null, to: null });
  const [calendar, setCalendar] = useState<keyof Days | null>(null);

  const items = useMemo(() => (data ? historyItems(data) : []), [data]);
  const days = useMemo(() => periodDays(period, picked), [period, picked]);
  const search = useDeferredValue(query); // typing stays smooth in long lists
  const found = useMemo(() => filterHistory(items, { query: search, kind, days }), [items, search, kind, days]);
  const totals = useMemo(() => historyTotals(found), [found]);
  const sections = useMemo(() => historyDays(found).map((d) => ({ day: d.day, data: d.items })), [found]);

  const whole = !!data && historyReaches(data, days);
  const today = localIsoDate();
  const shortDay = (day: string) => dateFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${day}T12:00:00`));
  const first = sections[0]?.day, last = sections[sections.length - 1]?.day;

  function pickPeriod(p: HistoryPeriod) {
    // Choosing dates starts from what is on screen, so nothing jumps.
    if (p === "pick" && period !== "pick") setPicked({ from: days.from ?? items[items.length - 1]?.day ?? today, to: days.to ?? today });
    setCalendar(null); setPeriod(p);
  }
  const showAll = () => { setQuery(""); setKind("all"); setPeriod("all"); setCalendar(null); };

  async function share() {
    const when = period === "pick" ? [days.from, days.to].map((d) => (d ? shortDay(d) : "…")).join(" – ") : t(locale, PERIOD_LABEL[period]);
    await Share.share({ message: [
      `${account!.name} · ${t(locale, "nav.history")} · ${when}`, historyToText(locale, found),
      kind !== "payment" ? `${t(locale, "hist.onlyAdded")}: ${formatTotals(totals.added, locale)}` : "", kind !== "charge" ? `${t(locale, "hist.onlyPaid")}: ${formatTotals(totals.paid, locale)}` : "",
    ].filter(Boolean).join("\n") }).catch(() => null);
  }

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
      <Segments options={HISTORY_KINDS.map((k) => ({ value: k, label: t(locale, KIND_LABEL[k]) }))} value={kind} onChange={setKind} />
      <Chips scroll options={HISTORY_PERIODS.map((p) => ({ value: p, label: t(locale, PERIOD_LABEL[p]) }))} value={period} onChange={pickPeriod} />
      {period === "pick" && (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["from", "to"] as const).map((which) => (
            <Pressable key={which} onPress={() => setCalendar(calendar === which ? null : which)} accessibilityRole="button" accessibilityState={{ expanded: calendar === which }}
              style={[ui.input, { flex: 1, justifyContent: "center", paddingVertical: 6 }, calendar === which && { borderColor: c.primary, borderWidth: 2 }]}>
              <Text style={{ fontSize: 13, lineHeight: 18, color: c.muted, textAlign: "left" }}>{t(locale, which === "from" ? "hist.from" : "hist.to")}</Text>
              <Text style={ui.label}>{picked[which] ? shortDay(picked[which]) : "…"}</Text>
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
    </View>
  );

  return (
    <SafeAreaView style={ui.screen} edges={["top"]}>
      <View style={{ padding: 16, paddingBottom: 10, gap: 10 }}>
        <TabHead title={t(locale, "nav.history")}>
          <Pressable style={[ui.iconBtn, (!whole || found.length === 0) && { opacity: 0.5 }]} disabled={!whole || found.length === 0} onPress={share} accessibilityRole="button" accessibilityLabel={t(locale, "hist.share")}><IconShare color={c.ink} size={20} /></Pressable>
        </TabHead>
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
          renderSectionHeader={({ section }) => <DayHead day={section.day} entries={section.data} first={section.day === first} whole={whole || section.day !== last} />}
          renderItem={({ item, index, section }) => <Entry x={item} by={item.created_by ? people[item.created_by] : undefined} last={section.day === last && index === section.data.length - 1} />}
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
const DayHead = memo(function DayHead({ day, entries, first, whole }: { day: string; entries: HistoryItem[]; first: boolean; whole: boolean }) {
  const { c, locale } = useApp();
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

const Entry = memo(function Entry({ x, by, last }: { x: HistoryItem; by?: string; last: boolean }) {
  const { c, locale } = useApp();
  const time = historyTime(locale, x);
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/debt/${x.debt_id}`)}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 68, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: pressed ? c.surface2 : c.surface, borderWidth: 1, borderBottomWidth: last ? 1 : 0, borderColor: c.line,
        borderBottomLeftRadius: last ? 20 : 0, borderBottomRightRadius: last ? 20 : 0 })}>
      <Avatar name={x.name} photo={x.photo} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, lineHeight: 23, fontWeight: "600", color: c.ink, textAlign: "left" }} numberOfLines={1}>{x.name}</Text>
        <Text style={{ fontSize: 14, lineHeight: 20, color: c.muted, textAlign: "left" }} numberOfLines={2}>
          {x.undone ? <><Text style={{ fontWeight: "600", color: c.ink }}>{t(locale, "tx.undone")}</Text> · </> : null}{historyFacts(locale, x, by).map(isolate).join(" · ")}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={[{ fontSize: 16, lineHeight: 23, fontWeight: "600", color: x.undone ? c.muted : x.kind === "payment" ? c.paid : c.debt }, x.undone && { textDecorationLine: "line-through" }]}>{signedAmount(locale, x)}</Text>
        {time ? <Text style={{ fontSize: 14, lineHeight: 20, color: c.muted }}>{time}</Text> : null}
      </View>
    </Pressable>
  );
});
