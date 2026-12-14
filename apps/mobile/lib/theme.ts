import { StyleSheet } from "react-native";

export type ThemeChoice = "light" | "dark";

export const LIGHT = {
  bg: "#F4F5FA", surface: "#FFFFFF", surface2: "#F8F8FD", line: "#E6E8F2", lineStrong: "#C9CBE0",
  ink: "#12142B", muted: "#5B6178", primary: "#4338CA", primaryInk: "#FFFFFF", primarySoft: "#E6E7FD",
  hero: "#12142B", heroInk: "#FFFFFF", heroMuted: "#C7CAE0",
  overdue: "#9A3412", overdueBg: "#FDE2CF", paid: "#0F766E", paidBg: "#CDEFE7", soon: "#4338CA", soonBg: "#DCDDFB",
  bar2: "#9FB0F9", amber: "#D97706", debt: "#DC2626",
};
export const DARK: typeof LIGHT = {
  bg: "#0C0D1A", surface: "#161829", surface2: "#1D2035", line: "#272A42", lineStrong: "#3A3E5C",
  ink: "#ECEEFB", muted: "#A3A8C3", primary: "#8B93FF", primaryInk: "#0C0D1A", primarySoft: "#262A52",
  hero: "#23264A", heroInk: "#FFFFFF", heroMuted: "#C7CAE0",
  overdue: "#FDBA8C", overdueBg: "#3D2216", paid: "#5EEAD4", paidBg: "#12332F", soon: "#A5B4FC", soonBg: "#262A52",
  bar2: "#4B55B8", amber: "#FBBF24", debt: "#F87171",
};
export type Colors = typeof LIGHT;

// textAlign "left" becomes "right" automatically when the app runs right-to-left.
export function makeUi(c: Colors) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    content: { padding: 20, gap: 14, paddingBottom: 120 },
    row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
    h1: { fontSize: 26, fontWeight: "700", color: c.ink, textAlign: "left" },
    h2: { fontSize: 18, fontWeight: "600", color: c.ink, textAlign: "left" },
    text: { fontSize: 15, color: c.ink, textAlign: "left" },
    muted: { fontSize: 13, color: c.muted, textAlign: "left" },
    card: { backgroundColor: c.surface, borderRadius: 20, padding: 16, gap: 12, borderWidth: 1, borderColor: c.line },
    hero: { backgroundColor: c.hero, borderRadius: 24, padding: 20, gap: 12 },
    label: { fontSize: 14, fontWeight: "600", color: c.ink, textAlign: "left" },
    input: { minHeight: 50, borderWidth: 1.5, borderColor: c.lineStrong, borderRadius: 14, paddingHorizontal: 14, fontSize: 16, backgroundColor: c.surface, color: c.ink, textAlign: "left" },
    btn: { minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, flexDirection: "row", gap: 8 },
    error: { color: c.overdue, backgroundColor: c.overdueBg, padding: 12, borderRadius: 12, textAlign: "left", overflow: "hidden" },
    chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1.5, borderColor: c.lineStrong, backgroundColor: c.surface, justifyContent: "center" },
    chipOn: { backgroundColor: c.ink, borderColor: c.ink },
    chipText: { fontSize: 14, color: c.ink },
    chipTextOn: { color: c.bg, fontWeight: "600" },
    iconBtn: { width: 44, height: 44, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" },
  });
}
export type Ui = ReturnType<typeof makeUi>;
