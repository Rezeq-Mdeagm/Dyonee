import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LOCALES, LOCALE_LABELS, appName, formatMoney, t, type Locale } from "@dyonee/core";
import { useLocale } from "../lib/localeContext";

type Mode = "shop" | "personal";

// Sample data until the database is connected.
const SAMPLE = {
  shop: {
    total: 1842000,
    overdue: 486000,
    open: 37,
    items: [
      { id: "1", name: "Yousef Haddad", amount: 124000, overdueDays: 6 },
      { id: "2", name: "Noa Levi", amount: 68000, overdueDays: 0 },
      { id: "3", name: "Khaled Mansour", amount: 41500, overdueDays: 0 },
    ],
  },
  personal: {
    total: 325000,
    overdue: 50000,
    open: 5,
    items: [
      { id: "4", name: "City Auto Garage", amount: 120000, overdueDays: 0 },
      { id: "5", name: "Sami", amount: 50000, overdueDays: 2 },
      { id: "6", name: "Corner Market", amount: 43000, overdueDays: 0 },
    ],
  },
} as const;

export default function Home() {
  const { locale, setLocale } = useLocale();
  const [mode, setMode] = useState<Mode>("shop");
  const data = SAMPLE[mode];
  const money = (v: number) => formatMoney(v, "ILS", locale);

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.row}>
          <Text style={s.brand}>{appName(locale)}</Text>
          <View style={s.langs}>
            {LOCALES.map((l: Locale) => (
              <Pressable key={l} onPress={() => setLocale(l)} accessibilityRole="button" style={[s.lang, l === locale && s.langOn]}>
                <Text style={[s.langText, l === locale && s.langTextOn]}>{LOCALE_LABELS[l]}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={s.segment} accessibilityRole="tablist">
          {(["shop", "personal"] as const).map((m) => (
            <Pressable key={m} onPress={() => setMode(m)} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} style={[s.segBtn, mode === m && s.segOn]}>
              <Text style={[s.segText, mode === m && s.segTextOn]}>{t(locale, m === "shop" ? "mode.shop" : "mode.personal")}</Text>
            </Pressable>
          ))}
        </View>

        <View style={s.hero}>
          <Text style={s.heroLabel}>{t(locale, mode === "shop" ? "home.customersOweYou" : "home.youOwe")}</Text>
          <Text style={s.heroValue}>{money(data.total)}</Text>
          <View style={s.row}>
            <View style={s.heroStat}>
              <Text style={s.heroLabel}>{t(locale, "home.openDebts")}</Text>
              <Text style={s.heroStatValue}>{data.open}</Text>
            </View>
            <View style={s.heroStat}>
              <Text style={[s.heroLabel, { color: "#FDBA8C" }]}>{t(locale, "home.overdue")}</Text>
              <Text style={s.heroStatValue}>{money(data.overdue)}</Text>
            </View>
          </View>
        </View>

        <View style={s.row}>
          <Text style={s.h2}>{t(locale, "home.dueSoon")}</Text>
          <Text style={s.link}>{t(locale, "home.seeAll")}</Text>
        </View>

        {data.items.map((item) => (
          <Pressable key={item.id} style={s.item} accessibilityRole="button">
            <View style={s.avatar}><Text style={s.avatarText}>{item.name.slice(0, 1)}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={s.itemName}>{item.name}</Text>
              {item.overdueDays > 0 && (
                <Text style={s.overdue}>{t(locale, "home.overdueDays", { count: item.overdueDays })}</Text>
              )}
            </View>
            <Text style={s.amount}>{money(item.amount)}</Text>
          </Pressable>
        ))}

        <Pressable style={s.primaryBtn} accessibilityRole="button">
          <Text style={s.primaryBtnText}>+ {t(locale, "action.addDebt")}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

// React Native flips row direction and start/end automatically when RTL is on.
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F4F5FA" },
  content: { padding: 20, gap: 16 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  brand: { fontSize: 22, fontWeight: "700", color: "#12142B" },
  langs: { flexDirection: "row", gap: 4, flexWrap: "wrap" },
  lang: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 999, backgroundColor: "#FFFFFF" },
  langOn: { backgroundColor: "#12142B" },
  langText: { fontSize: 12, color: "#12142B" },
  langTextOn: { color: "#FFFFFF" },
  segment: { flexDirection: "row", backgroundColor: "#E6E8F2", borderRadius: 14, padding: 4, gap: 4 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  segOn: { backgroundColor: "#FFFFFF" },
  segText: { fontSize: 14, color: "#5B6178", fontWeight: "500" },
  segTextOn: { color: "#12142B", fontWeight: "600" },
  hero: { backgroundColor: "#12142B", borderRadius: 24, padding: 20, gap: 14 },
  heroLabel: { fontSize: 13, color: "#C7CAE0", textAlign: "left" },
  heroValue: { fontSize: 40, fontWeight: "700", color: "#FFFFFF", textAlign: "left" },
  heroStat: { flex: 1, backgroundColor: "rgba(255,255,255,0.08)", borderRadius: 14, padding: 12 },
  heroStatValue: { fontSize: 16, fontWeight: "600", color: "#FFFFFF", marginTop: 2, textAlign: "left" },
  h2: { fontSize: 18, fontWeight: "600", color: "#12142B" },
  link: { fontSize: 13, fontWeight: "600", color: "#4338CA" },
  item: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#FFFFFF", borderRadius: 16, padding: 14, minHeight: 64 },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#DCDDFB", alignItems: "center", justifyContent: "center" },
  avatarText: { fontWeight: "700", color: "#12142B" },
  itemName: { fontSize: 15, fontWeight: "600", color: "#12142B", textAlign: "left" },
  overdue: { fontSize: 12, fontWeight: "600", color: "#9A3412", textAlign: "left" },
  amount: { fontSize: 15, fontWeight: "700", color: "#12142B" },
  primaryBtn: { backgroundColor: "#4338CA", borderRadius: 16, minHeight: 52, alignItems: "center", justifyContent: "center" },
  primaryBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
});
