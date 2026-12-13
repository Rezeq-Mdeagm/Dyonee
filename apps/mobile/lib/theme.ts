import { StyleSheet } from "react-native";

export const C = {
  ink: "#12142B", muted: "#5B6178", ground: "#F4F5FA", surface: "#FFFFFF", line: "#E6E8F2",
  primary: "#4338CA", overdue: "#9A3412", overdueBg: "#FDE2CF", paid: "#0F766E", paidBg: "#CDEFE7", soonBg: "#DCDDFB",
};

// textAlign "left" becomes "right" automatically when the app runs right-to-left.
export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.ground },
  content: { padding: 20, gap: 16 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  h1: { fontSize: 24, fontWeight: "700", color: C.ink, textAlign: "left" },
  h2: { fontSize: 18, fontWeight: "600", color: C.ink, textAlign: "left" },
  muted: { fontSize: 13, color: C.muted, textAlign: "left" },
  card: { backgroundColor: C.surface, borderRadius: 20, padding: 18, gap: 12 },
  label: { fontSize: 14, fontWeight: "600", color: C.ink, textAlign: "left" },
  input: { minHeight: 48, borderWidth: 1, borderColor: "#D5D7E6", borderRadius: 12, paddingHorizontal: 12, fontSize: 16, backgroundColor: C.surface, color: C.ink, textAlign: "left" },
  btn: { minHeight: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  btnPrimary: { backgroundColor: C.primary },
  btnPrimaryText: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
  btnGhost: { backgroundColor: C.surface, borderWidth: 1.5, borderColor: "#C9CBE0" },
  btnGhostText: { color: C.ink, fontSize: 15, fontWeight: "600" },
  error: { color: C.overdue, backgroundColor: C.overdueBg, padding: 10, borderRadius: 12, textAlign: "left" },
});
