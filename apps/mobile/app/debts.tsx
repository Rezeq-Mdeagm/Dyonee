import { useDeferredValue, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, Share, View } from "react-native";
import { Button } from "../components/Button";
import { Text, TextInput } from "../components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { balanceText, filterDebts, formatTotals, sumByCurrency, t, type DebtFilter, type DebtSort } from "@dyonee/core";
import { useApp } from "../lib/app";
import { useAccountData } from "../lib/data";
import { Gate } from "../components/Gate";
import { TabBar } from "../components/TabBar";
import { TabHead } from "../components/TabHead";
import { DebtItem } from "../components/DebtItem";
import { Chips } from "../components/Chips";
import { ListSkeleton } from "../components/Skeleton";
import { IconDown, IconSearch, IconShare } from "../components/Icons";

const FILTERS: DebtFilter[] = ["all", "open", "overdue", "soon", "paid"];
const SORTS: DebtSort[] = ["due", "amount", "name", "recent"];

export default function Debts() {
  return <Gate><DebtsList /></Gate>;
}

function DebtsList() {
  const { locale, account, ui, c } = useApp();
  const { debts, error, reload } = useAccountData();
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DebtFilter>("all");
  const [sort, setSort] = useState<DebtSort>("due");
  const search = useDeferredValue(query); // typing stays smooth in long lists
  // Everyone is shown by default: open ones first, settled ones after (dimmed).
  const rows = useMemo(() => [...filterDebts(debts ?? [], search, filter, sort)].sort((a, b) => Number(a.status === "paid") - Number(b.status === "paid")), [debts, search, filter, sort]);
  // One total per currency; different currencies are never added together.
  const total = formatTotals(sumByCurrency(rows.filter((d) => d.status === "open"), (d) => d.balance), locale);

  async function shareList() {
    const text = rows.map((d) => `${d.contact?.name ?? ""}: ${balanceText(locale, d.balance, d.currency)}${d.due_date ? ` (${d.due_date})` : ""}`).join("\n");
    await Share.share({ message: `${account!.name}\n${text}\n= ${total}` }).catch(() => null);
  }

  return (
    <SafeAreaView style={ui.screen} edges={["top"]}>
      <View style={{ padding: 16, paddingBottom: 10, gap: 10 }}>
        <TabHead title={t(locale, account!.kind === "shop" ? "nav.customers" : "nav.debts")}>
          <Pressable style={ui.iconBtn} onPress={shareList} accessibilityRole="button" accessibilityLabel={t(locale, "debt.share")}><IconShare color={c.ink} size={20} /></Pressable>
        </TabHead>
        <View style={[ui.input, { flexDirection: "row", alignItems: "center", gap: 8 }]}>
          <IconSearch color={c.muted} size={18} />
          <TextInput value={query} onChangeText={setQuery} placeholder={t(locale, "list.search")} placeholderTextColor={c.placeholder}
            style={{ flex: 1, color: c.ink, fontSize: 16, textAlign: "left", minHeight: 46 }} accessibilityLabel={t(locale, "list.search")} returnKeyType="search" />
        </View>
        <Chips scroll options={FILTERS.map((f) => ({ value: f, label: t(locale, `filter.${f}`) }))} value={filter} onChange={setFilter} />
        <View style={ui.row}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "600", color: c.ink, textAlign: "left" }}>{total}</Text>
            <Text style={ui.muted}>{t(locale, "list.count", { count: rows.length })}</Text>
          </View>
          {/* Tap to go through the ways of sorting. */}
          <Pressable onPress={() => setSort(SORTS[(SORTS.indexOf(sort) + 1) % SORTS.length]!)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${t(locale, "list.sort")}: ${t(locale, `sort.${sort}`)}`}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 36 }}>
            <Text style={{ fontSize: 14, color: c.primary, fontWeight: "600" }}>{t(locale, "list.sort")}: {t(locale, `sort.${sort}`)}</Text>
            <IconDown color={c.primary} size={16} />
          </Pressable>
        </View>
      </View>
      {!debts ? <View style={{ paddingHorizontal: 16, gap: 10 }}>{error ? <><Text style={ui.error}>{error}</Text><Button ghost title={t(locale, "common.retry")} onPress={reload} /></> : <ListSkeleton />}</View> : (
        <FlatList data={rows} keyExtractor={(d) => d.id} renderItem={({ item, index }) => <DebtItem d={item} first={index === 0} last={index === rows.length - 1} />}
          initialNumToRender={12} maxToRenderPerBatch={12} windowSize={9} removeClippedSubviews keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 124 }}
          refreshControl={<RefreshControl refreshing={refreshing} tintColor={c.primary} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} />}
          ListEmptyComponent={<Text style={[ui.muted, { textAlign: "center", marginTop: 32 }]}>{debts.length ? t(locale, "list.noResults") : t(locale, "debt.empty")}</Text>} />
      )}
      <TabBar />
    </SafeAreaView>
  );
}
