import { useState } from "react";
import { I18nManager, Pressable, View } from "react-native";
import { dateFormat, isRealDate, localIsoDate, t } from "@dyonee/core";
import { useApp } from "../lib/app";
import { IconBack } from "./Icons";
import { Text } from "./Text";

const iso = (y: number, m: number, d: number) => localIsoDate(new Date(y, m, d));

/** One month to pick a day from. Drawn here, so it follows the app's language, direction and colors on every phone. */
export function DayPicker({ value, onChange, max }: { value: string; onChange: (day: string) => void; /** the last day that can be picked */ max?: string }) {
  const { c, locale } = useApp();
  const today = localIsoDate();
  const [shown, setShown] = useState(() => (isRealDate(value) ? value : today).slice(0, 7));
  // Picked somewhere else, like the "30 days" button: turn to that month.
  const [last, setLast] = useState(value);
  if (value !== last) { setLast(value); if (isRealDate(value)) setShown(value.slice(0, 7)); }

  const y = Number(shown.slice(0, 4)), m = Number(shown.slice(5)) - 1;
  const start = locale === "ru" ? 1 : 0; // the week starts on Monday in Russian, on Sunday in the others
  const before = (new Date(y, m, 1).getDay() - start + 7) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((before + days) / 7) * 7 }, (_, i) => (i < before || i >= before + days ? null : i - before + 1));
  const turn = (by: number) => setShown(iso(y, m + by, 1).slice(0, 7));
  const noNext = !!max && iso(y, m + 1, 1) > max;

  const arrow = (by: 1 | -1) => (
    <Pressable onPress={() => turn(by)} disabled={by === 1 && noNext} accessibilityRole="button" hitSlop={4}
      accessibilityLabel={dateFormat(locale, { month: "long", year: "numeric" }).format(new Date(y, m + by, 1))}
      style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: by === 1 && noNext ? 0.25 : pressed ? 0.5 : 1 })}>
      <View style={{ transform: [{ scaleX: (by === -1) === I18nManager.isRTL ? -1 : 1 }] }}><IconBack color={c.ink} size={20} /></View>
    </Pressable>
  );

  return (
    <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 16, padding: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        {arrow(-1)}
        <Text style={{ fontSize: 16, fontWeight: "600", color: c.ink }} accessibilityLiveRegion="polite">{dateFormat(locale, { month: "long", year: "numeric" }).format(new Date(y, m, 1))}</Text>
        {arrow(1)}
      </View>
      <View style={{ flexDirection: "row" }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {/* 1 February 2026 is a Sunday. */}
        {Array.from({ length: 7 }, (_, i) => <Text key={i} style={{ flex: 1, textAlign: "center", fontSize: 12, color: c.muted, paddingVertical: 4 }}>{dateFormat(locale, { weekday: "narrow" }).format(new Date(2026, 1, 1 + start + i))}</Text>)}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, w) => (
        <View key={w} style={{ flexDirection: "row" }}>
          {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
            if (!d) return <View key={i} style={{ flex: 1, height: 42 }} />;
            const day = iso(y, m, d), on = day === value, off = !!max && day > max;
            return (
              <Pressable key={i} onPress={() => onChange(day)} disabled={off} accessibilityRole="button" accessibilityState={{ selected: on, disabled: off }}
                accessibilityLabel={`${dateFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(new Date(y, m, d))}${day === today ? ` · ${t(locale, "tx.today")}` : ""}`}
                style={({ pressed }) => ({ flex: 1, height: 42, alignItems: "center", justifyContent: "center", opacity: off ? 0.3 : pressed ? 0.5 : 1 })}>
                <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.primary : "transparent", borderWidth: day === today && !on ? 1 : 0, borderColor: c.primary }}>
                  <Text style={{ fontSize: 15, fontWeight: on || day === today ? "700" : "400", color: on ? c.primaryInk : c.ink }}>{d}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
