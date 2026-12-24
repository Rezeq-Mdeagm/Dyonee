import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { Text } from "../components/Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { DUE_SOON_OPTIONS, currenciesIn, daysOverdue, dueWithin, formatMoney, formatTotals, monthlySeries, summarize, sumByCurrency, t } from "@dyonee/core";
import { useApp } from "../lib/app";
import { useAccountData } from "../lib/data";
import { Gate } from "../components/Gate";
import { TabBar } from "../components/TabBar";
import { DebtItem } from "../components/DebtItem";
import { Button } from "../components/Button";
import { Segments } from "../components/Segments";
import { ListSkeleton } from "../components/Skeleton";
import { IconBolt, IconCheck, IconDown, IconGlobe, IconMoon, IconSun } from "../components/Icons";
import { LanguagePicker } from "../components/LanguagePicker";
import { InvitesCard } from "../components/InvitesCard";

export default function Index() {
  return <Gate><Home /></Gate>;
}

function greeting(locale: Parameters<typeof t>[0]) {
  const h = new Date().getHours();
  return t(locale, h < 12 ? "home.greetMorning" : h < 17 ? "home.greetAfternoon" : "home.greeting");
}

function Home() {
  const { account, accounts, setAccountId, locale, ui, c, canEdit, dark, setThemeChoice } = useApp();
  const { debts, txs, error, reload } = useAccountData();
  const [refreshing, setRefreshing] = useState(false);
  const acc = account!;
  const shop = acc.kind === "shop";
  const all = debts ?? [];
  const sum = summarize(all);
  const open = all.filter((d) => d.status === "open");
  // Different currencies are never added together: one amount per currency.
  const owed = sumByCurrency(open, (d) => d.balance);
  const overdue = sumByCurrency(open.filter((d) => daysOverdue({ dueDate: d.due_date, status: "open" }) > 0), (d) => d.balance);
  // The bar compares late money with the rest, so it only makes sense inside one currency.
  const open1 = owed.filter((p) => p.amount !== 0);
  const latePct = open1.length === 1 && open1[0]!.amount > 0
    ? Math.min(100, Math.round(((overdue.find((p) => p.currency === open1[0]!.currency)?.amount ?? 0) / open1[0]!.amount) * 100)) : null;
  const collected = currenciesIn([...all, ...txs]).map((cur) => ({ currency: cur, amount: monthlySeries(txs.filter((x) => x.currency === cur), 1)[0]!.collected }));
  const [days, setDays] = useState<number>(3);
  const pickDays = (v: number) => setDays(v); // always starts at 3 days
  const attention = dueWithin(open, days).slice(0, 8);
  const recent = all.filter((d) => !attention.includes(d)).slice(0, 5);
  const [showLang, setShowLang] = useState(false);
  const [showAccounts, setShowAccounts] = useState(false);
  const owedLines = owed.filter((p) => p.amount !== 0);

  return (
    <SafeAreaView style={ui.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={ui.content}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={c.primary} onRefresh={async () => { setRefreshing(true); await reload(); setRefreshing(false); }} />}>
        {/* The account name is the title; tapping it switches accounts. */}
        <View style={ui.row}>
          <Pressable onPress={() => setShowAccounts((v) => !v)} accessibilityRole="button" accessibilityLabel={`${t(locale, "acct.switch")} · ${acc.name}`} accessibilityState={{ expanded: showAccounts }}
            style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, opacity: pressed ? 0.6 : 1 })}>
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: c.primary, fontWeight: "700", fontSize: 17 }}>{acc.name.trim().charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flexShrink: 1 }}>
              <Text style={ui.muted}>{greeting(locale)}</Text>
              <Text style={{ fontSize: 19, lineHeight: 27, fontWeight: "600", color: c.ink, textAlign: "left" }} numberOfLines={1}>{acc.name}</Text>
            </View>
            <View style={{ transform: [{ rotate: showAccounts ? "180deg" : "0deg" }] }}><IconDown color={c.muted} size={20} /></View>
          </Pressable>
          <Pressable onPress={() => setThemeChoice(dark ? "light" : "dark")} accessibilityRole="button" accessibilityLabel={`${t(locale, "settings.theme")}: ${t(locale, dark ? "theme.dark" : "theme.light")}`} style={ui.iconBtn}>
            {dark ? <IconMoon color={c.ink} /> : <IconSun color={c.ink} />}
          </Pressable>
          <Pressable onPress={() => setShowLang((v) => !v)} accessibilityRole="button" accessibilityLabel={t(locale, "settings.language")} style={ui.iconBtn}><IconGlobe color={c.ink} /></Pressable>
        </View>
        {showLang && <View style={ui.card}><LanguagePicker /></View>}
        {showAccounts && (
          <View style={[ui.card, { gap: 4 }]}>
            {(accounts ?? []).map((a) => (
              <Pressable key={a.id} accessibilityRole="button" accessibilityState={{ selected: a.id === acc.id }}
                onPress={() => { setAccountId(a.id); setShowAccounts(false); }}
                style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 12, backgroundColor: a.id === acc.id ? c.primarySoft : "transparent" }}>
                <View style={{ flex: 1 }}>
                  <Text style={ui.label}>{a.name}</Text>
                  <Text style={ui.muted}>{t(locale, a.kind === "shop" ? "mode.shop" : "mode.personal")}{a.role !== "owner" ? ` · ${t(locale, a.role === "viewer" ? "share.viewOnlyBadge" : "share.staff")}` : ""}</Text>
                </View>
                {a.id === acc.id && <IconCheck color={c.primary} size={20} />}
              </Pressable>
            ))}
            <Pressable onPress={() => { setShowAccounts(false); router.push("/new-account"); }} style={{ padding: 10 }}>
              <Text style={{ color: c.primary, fontWeight: "600" }}>+ {t(locale, "settings.addAccount")}</Text>
            </Pressable>
          </View>
        )}

        <View style={{ backgroundColor: c.hero, borderRadius: 24, overflow: "hidden" }}>
          <View style={{ padding: 20 }}>
            <Text style={{ color: c.heroMuted, fontSize: 15, textAlign: "left" }}>{t(locale, shop ? "home.customersOweYou" : "home.youOwe")}</Text>
            {(owedLines.length ? owedLines : [{ currency: owed[0]?.currency ?? ("ILS" as const), amount: 0 }]).map((p, i) => (
              <Text key={p.currency} style={{ color: c.heroDebt, fontSize: i ? 24 : 40, lineHeight: i ? 32 : 50, fontWeight: "700", textAlign: "left" }} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(p.amount, p.currency, locale)}</Text>
            ))}
            {latePct !== null && (
              <View style={{ flexDirection: "row", gap: 3, height: 8, borderRadius: 4, overflow: "hidden", marginTop: 12 }} accessibilityLabel={`${t(locale, "home.overdue")} ${latePct}%`}>
                {latePct > 0 && <View style={{ flex: latePct, backgroundColor: c.heroDebt }} />}
                {latePct < 100 && <View style={{ flex: 100 - latePct, backgroundColor: c.heroRest }} />}
              </View>
            )}
            <Text style={{ color: c.heroMuted, fontSize: 14, textAlign: "left", marginTop: 8 }}>{t(locale, "list.count", { count: sum.open })}</Text>
          </View>
          <View style={{ flexDirection: "row", backgroundColor: c.hero2 }}>
            <Stat label={t(locale, "home.overdue")} value={formatTotals(overdue, locale)} color={c.heroDebt} note={t(locale, "list.count", { count: sum.overdueCount })} onPress={() => router.replace("/debts")} />
            <View style={{ width: 1, backgroundColor: c.heroLine }} />
            <Stat label={t(locale, shop ? "dash.collectedThisMonth" : "ins.paid")} value={formatTotals(collected, locale)} color={c.heroPaid} />
          </View>
        </View>

        <InvitesCard />
        {!canEdit && <Text style={[ui.error, { color: c.primary, backgroundColor: c.primarySoft, fontWeight: "600" }]}>{t(locale, "share.viewOnlyNote")}</Text>}
        {canEdit && debts && debts.length > 0 && (
          <Button kind="soft" title={t(locale, "quick.open")} icon={<IconBolt color={c.primary} size={20} />} onPress={() => router.push("/quick")} />
        )}

        {error && (
          <View style={{ gap: 10 }}>
            <Text style={ui.error}>{debts && error === t(locale, "common.offline") ? t(locale, "common.oldCopy") : error}</Text>
            <Button ghost title={t(locale, "common.retry")} onPress={reload} />
          </View>
        )}
        {!debts ? error ? null : <ListSkeleton /> : debts.length === 0 ? (
          <View style={[ui.card, { alignItems: "center", paddingVertical: 32 }]}>
            <Text style={[ui.h2, { textAlign: "center" }]}>{t(locale, "debt.empty")}</Text>
            <Text style={[ui.muted, { textAlign: "center" }]}>{t(locale, shop ? "onb.shopDesc" : "onb.personalDesc")}</Text>
            {canEdit && <Button title={`+ ${t(locale, shop ? "action.addCustomer" : "action.addDebt")}`} onPress={() => router.push("/add")} />}
          </View>
        ) : (
          <>
            <Text style={ui.h2}>{t(locale, "home.dueSoon")}</Text>
            <Segments options={DUE_SOON_OPTIONS.map((n) => ({ value: n as number, label: t(locale, "home.days", { count: n }) }))} value={days} onChange={pickDays} />
            <Text style={ui.muted}>{t(locale, "home.dueSoonHelp", { count: days })}</Text>
            {attention.length === 0 ? <Text style={ui.muted}>{t(locale, "ins.allGood")}</Text> : <View style={ui.sheet}>{attention.map((d, i) => <DebtItem key={d.id} d={d} first={i === 0} last={i === attention.length - 1} />)}</View>}
            <View style={ui.row}>
              <Text style={ui.h2}>{t(locale, "sort.recent")}</Text>
              <Pressable onPress={() => router.replace("/debts")} hitSlop={10}><Text style={{ color: c.primary, fontWeight: "600" }}>{t(locale, "home.seeAll")}</Text></Pressable>
            </View>
            {recent.length > 0 && <View style={ui.sheet}>{recent.map((d, i) => <DebtItem key={d.id} d={d} first={i === 0} last={i === recent.length - 1} />)}</View>}
          </>
        )}
      </ScrollView>
      <TabBar />
    </SafeAreaView>
  );
}

function Stat({ label, value, color, note, onPress }: { label: string; value: string; color: string; note?: string; onPress?: () => void }) {
  const { c } = useApp();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined} style={({ pressed }) => ({ flex: 1, paddingVertical: 14, paddingHorizontal: 18, opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ fontSize: 14, color: c.heroMuted, textAlign: "left" }}>{label}</Text>
      <Text style={{ fontSize: 18, fontWeight: "600", color, marginTop: 2, textAlign: "left" }} numberOfLines={2}>{value}</Text>
      {note ? <Text style={{ fontSize: 13, color: c.heroMuted, textAlign: "left", marginTop: 2 }}>{note}</Text> : null}
    </Pressable>
  );
}
