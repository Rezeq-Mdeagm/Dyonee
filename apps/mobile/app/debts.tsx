import { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Share, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { filterDebts, formatMoney, formatTotals, sumByCurrency, t, type DebtFilter, type DebtSort } from "@dyonee/core";
import { useApp } from "../lib/app";
import { useAccountData } from "../lib/data";
import { Gate } from "../components/Gate";
import { TabBar } from "../components/TabBar";
import { DebtItem } from "../components/DebtItem";
import { Chips } from "../components/Chips";
import { IconSearch, IconShare } from "../components/Icons";

const FILTERS: DebtFilter[] = ["all", "open", "overdue", "soon", "paid"];
const SORTS: DebtSort[] = ["due", "amount", "name", "recent"];

export default function Debts() {
  return <Gate><DebtsList /></Gate>;
}

function DebtsList() {
  const { locale, account, ui, c } = useApp();
  const { debts } = useAccountData();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DebtFilter>("all");
  const [sort, setSort] = useState<DebtSort>("due");
  // Everyone is shown by default: open ones first, settled ones after (dimmed).
  const rows = useMemo(() => [...filterDebts(debts ?? [], query, filter, sort)].sort((a, b) => Number(a.status === "paid") - Number(b.status === "paid")), [debts, query, filter, sort]);
  // One total per currency; different currencies are never added together.
  const total = formatTotals(sumByCurrency(rows.filter((d) => d.status === "open"), (d) => d.balance), locale);

  async function shareList() {
    const text = rows.map((d) => `${d.contact?.name ?? ""}: ${formatMoney(d.balance, d.currency, locale)}${d.due_date ? ` (${d.due_date})` : ""}`).join("\n");
    await Share.share({ message: `${account!.name}\n${text}\n= ${total}` });
  }

  return (
    <SafeAreaView style={ui.screen} edges={["top"]}>
      <View style={{ padding: 20, paddingBottom: 8, gap: 12 }}>
        <View style={ui.row}>
          <Text style={ui.h1}>{t(locale, account!.kind === "shop" ? "nav.customers" : "nav.debts")}</Text>
          <Pressable style={ui.iconBtn} onPress={shareList} accessibilityRole="button" accessibilityLabel={t(locale, "debt.share")}><IconShare color={c.ink} size={20} /></Pressable>
        </View>
        <View style={[ui.input, { flexDirection: "row", alignItems: "center", gap: 8 }]}>
          <IconSearch color={c.muted} size={18} />
          <TextInput value={query} onChangeText={setQuery} placeholder={t(locale, "list.search")} placeholderTextColor={c.muted}
            style={{ flex: 1, color: c.ink, fontSize: 16, textAlign: "left", minHeight: 46 }} accessibilityLabel={t(locale, "list.search")} returnKeyType="search" />
        </View>
        <Chips scroll options={FILTERS.map((f) => ({ value: f, label: t(locale, `filter.${f}`) }))} value={filter} onChange={setFilter} />
        <Chips scroll options={SORTS.map((s) => ({ value: s, label: `↕ ${t(locale, `sort.${s}`)}` }))} value={sort} onChange={setSort} />
        <Text style={ui.muted}>{t(locale, "list.count", { count: rows.length })} · {total}</Text>
      </View>
      {!debts ? <ActivityIndicator color={c.primary} /> : (
        <FlatList data={rows} keyExtractor={(d) => d.id} renderItem={({ item }) => <DebtItem d={item} />}
          contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: 120 }}
          ListEmptyComponent={<Text style={[ui.muted, { textAlign: "center", marginTop: 32 }]}>{debts.length ? t(locale, "list.noResults") : t(locale, "debt.empty")}</Text>} />
      )}
      <TabBar />
    </SafeAreaView>
  );
}
