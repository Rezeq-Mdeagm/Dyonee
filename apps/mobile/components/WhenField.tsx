import { dayBefore, localIsoDate, t } from "@dyonee/core";
import { useApp } from "../lib/app";
import { Chips } from "./Chips";
import { DayPicker } from "./DayPicker";
import { Text } from "./Text";

/** The day something happened. Today unless changed, so writing it down right away needs no extra tap. */
export function WhenField({ value, onChange }: { value: string; onChange: (day: string) => void }) {
  const { locale, ui } = useApp();
  const today = localIsoDate();
  const yesterday = dayBefore(today);
  const other = value !== today && value !== yesterday;
  return (
    <>
      <Text style={ui.label}>{t(locale, "tx.date")}</Text>
      <Chips options={[{ value: today, label: t(locale, "tx.today") }, { value: yesterday, label: t(locale, "tx.yesterday") }, { value: other ? value : dayBefore(yesterday), label: t(locale, "tx.otherDay") }]}
        value={value} onChange={onChange} />
      {other && <DayPicker value={value} onChange={onChange} max={today} />}
    </>
  );
}
