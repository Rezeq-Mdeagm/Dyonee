import { StyleSheet } from "react-native";

export type ThemeChoice = "light" | "dark";

// The same colors as the website, with the same names; apps/web/app/globals.css says what each one is for.
// npm test checks that the two lists are the same and that everything can be read.
export const LIGHT = {
  bg: "#EDEFF4", surface: "#FFFFFF", surface2: "#F4F6FA", line: "#D5D9E3", lineStrong: "#7E8598",
  ink: "#13151D", muted: "#474D5E", placeholder: "#646B7E",
  primary: "#3A2FBF", primarySoft: "#DDDCFB", action: "#4338CA", actionInk: "#FFFFFF", segBg: "#DFE3EC", segOn: "#FFFFFF",
  hero: "#1F1A5E", hero2: "#2C2580", heroMuted: "#D6D3F6", heroLine: "rgba(255,255,255,.22)", heroRest: "#9A94F0", heroDebt: "#FFB3A8", heroPaid: "#7CF0D6",
  debt: "#AB1318", overdue: "#AB1318", overdueBg: "#FCE4E1", soon: "#7A4B00", soonBg: "#FBE8C0", paid: "#075F49", paidBg: "#C8EEDE",
  age: ["#B97700", "#E0604A", "#C02520", "#6F0F0F"],
};
export const DARK: typeof LIGHT = {
  bg: "#0F1216", surface: "#1B1F27", surface2: "#262B35", line: "#3A414E", lineStrong: "#7D8799",
  ink: "#F3F5F9", muted: "#BFC6D3", placeholder: "#9AA3B5",
  primary: "#C3C8FF", primarySoft: "#353A70", action: "#5B53E7", actionInk: "#FFFFFF", segBg: "#2E3440", segOn: "#495161",
  hero: "#2A2573", hero2: "#332C8B", heroMuted: "#DCD9FA", heroLine: "rgba(255,255,255,.22)", heroRest: "#9A94F0", heroDebt: "#FFB3A8", heroPaid: "#7CF0D6",
  debt: "#FFADA3", overdue: "#FFADA3", overdueBg: "#582522", soon: "#FFD88C", soonBg: "#4D3C12", paid: "#8AEACA", paidBg: "#164C3D",
  age: ["#F2C14E", "#FFAB99", "#FF6F61", "#E23A33"],
};
/** Avatar colors [background, letter]; each name keeps its own (see avatarTone). */
export const TONES: Record<ThemeChoice, [string, string][]> = {
  light: [["#DCDAFB", "#2F2699"], ["#C9EBE2", "#07503F"], ["#FBE3B2", "#684000"], ["#F9D6DF", "#821D3B"], ["#CFE3FA", "#154478"], ["#E6DECE", "#523F1B"]],
  dark: [["#413C8C", "#E8E6FF"], ["#1C584D", "#CDF7EC"], ["#644A10", "#FFEBBD"], ["#6B2D46", "#FFD9E3"], ["#244C77", "#D9E9FF"], ["#54472C", "#F5E8CB"]],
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
    muted: { fontSize: 14, lineHeight: 20, color: c.muted, textAlign: "left" },
    card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: 20, padding: 16, gap: 12 },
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
