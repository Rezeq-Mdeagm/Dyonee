import { StyleSheet } from "react-native";

export type ThemeChoice = "light" | "dark";

// The same colors as the website (apps/web/app/globals.css). Indigo and coin gold come from the app icon.
export const LIGHT = {
  bg: "#F4F4F8", surface: "#FFFFFF", surface2: "#F7F7FB", line: "#E8E8F0", lineStrong: "#CDCDDD",
  ink: "#17152E", muted: "#5F5D78", primary: "#4338CA", primaryInk: "#FFFFFF", primarySoft: "#ECEBFC",
  hero: "#1F1A5E", hero2: "#2C2580", heroInk: "#FFFFFF", heroMuted: "#BCB8EA", heroDebt: "#FF9D92", heroPaid: "#5EEAD4",
  overdue: "#B3380F", overdueBg: "#FDEAE0", paid: "#0B7468", paidBg: "#D9F3ED", soon: "#4338CA", soonBg: "#ECEBFC",
  bar2: "#9FB0F9", amber: "#D97706", amberInk: "#B45309", debt: "#CF2424", segOn: "#FFFFFF", segBg: "#E8E8F0",
};
export const DARK: typeof LIGHT = {
  bg: "#0E0D1B", surface: "#181729", surface2: "#201F36", line: "#2A2844", lineStrong: "#434063",
  ink: "#EEEDFB", muted: "#A8A5C6", primary: "#A09BFF", primaryInk: "#14113A", primarySoft: "#2A2756",
  hero: "#272168", hero2: "#342C8A", heroInk: "#FFFFFF", heroMuted: "#C3BFF0", heroDebt: "#FF9D92", heroPaid: "#5EEAD4",
  overdue: "#FDB48C", overdueBg: "#3E2317", paid: "#5EEAD4", paidBg: "#12332F", soon: "#B1ADFF", soonBg: "#2A2756",
  bar2: "#4B55B8", amber: "#FBBF24", amberInk: "#FBBF24", debt: "#FF8A80", segOn: "#434063", segBg: "#201F36",
};
/** Avatar colors [background, letter]; each name keeps its own (see avatarTone). */
export const TONES: Record<ThemeChoice, [string, string][]> = {
  light: [["#E4E3FB", "#3B31B3"], ["#D8EFE9", "#0A5F55"], ["#FDEAC5", "#7A4D00"], ["#FBE0E6", "#96284A"], ["#DBEAFB", "#1D4F86"], ["#ECE6DA", "#5E4C26"]],
  dark: [["#312D66", "#C4C0FF"], ["#163D38", "#8BE3D3"], ["#46340F", "#F9D58A"], ["#4A2232", "#F8B4C6"], ["#1B3654", "#A9CFF7"], ["#3B3426", "#DCCDA5"]],
};
export type Colors = typeof LIGHT;

// textAlign "left" becomes "right" automatically when the app runs right-to-left.
export function makeUi(c: Colors) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    content: { padding: 16, gap: 14, paddingBottom: 124 },
    row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
    h1: { fontSize: 26, fontWeight: "700", color: c.ink, textAlign: "left" },
    h2: { fontSize: 18, fontWeight: "600", color: c.ink, textAlign: "left" },
    text: { fontSize: 15, color: c.ink, textAlign: "left" },
    muted: { fontSize: 13, color: c.muted, textAlign: "left" },
    card: { backgroundColor: c.surface, borderRadius: 20, padding: 16, gap: 12 },
    sheet: { backgroundColor: c.surface, borderRadius: 20, overflow: "hidden" },
    hero: { backgroundColor: c.hero, borderRadius: 24, padding: 20, gap: 8 },
    label: { fontSize: 14, fontWeight: "600", color: c.ink, textAlign: "left" },
    input: { minHeight: 50, borderWidth: 1, borderColor: c.lineStrong, borderRadius: 13, paddingHorizontal: 14, fontSize: 16, backgroundColor: c.surface, color: c.ink, textAlign: "left" },
    btn: { minHeight: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, flexDirection: "row", gap: 8 },
    error: { color: c.overdue, backgroundColor: c.overdueBg, padding: 12, borderRadius: 12, textAlign: "left", overflow: "hidden" },
    chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: c.lineStrong, backgroundColor: c.surface, justifyContent: "center" },
    chipOn: { backgroundColor: c.ink, borderColor: c.ink },
    chipText: { fontSize: 14, color: c.ink },
    chipTextOn: { color: c.bg, fontWeight: "600" },
    iconBtn: { width: 44, height: 44, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.lineStrong, alignItems: "center", justifyContent: "center" },
  });
}
export type Ui = ReturnType<typeof makeUi>;
