import { Text } from "react-native";
import { REMIND_OPTIONS, t, type Locale } from "@dyonee/core";
import { useApp } from "../lib/app";
import { Chips } from "./Chips";
import { Field } from "./Field";

/** "" means off. Otherwise the repeat day (1-31) or the number of days before the due date. */
export interface Schedule { repeatOn: boolean; repeat: string; remind: string }
export const NO_SCHEDULE: Schedule = { repeatOn: false, repeat: "", remind: "" };

export const toSchedule = (repeatDay: number | null, remindDays: number | null): Schedule => ({
  repeatOn: repeatDay != null,
  repeat: repeatDay == null ? "" : String(repeatDay),
  remind: remindDays == null ? "" : String(remindDays),
});
export function fromSchedule(s: Schedule) {
  const day = Math.round(Number(s.repeat));
  return {
    repeatDay: s.repeatOn && day >= 1 && day <= 31 ? day : null,
    remindDays: s.remind === "" ? null : Number(s.remind),
  };
}

export function remindLabel(locale: Locale, days: number) {
  return days === 0 ? t(locale, "debt.remindSameDay") : t(locale, "debt.remindBefore", { days });
}

/** Monthly repeat day and the reminder, for the add and edit screens. */
export function ScheduleFields({ value, onChange }: { value: Schedule; onChange: (s: Schedule) => void }) {
  const { locale, ui } = useApp();
  const today = String(new Date().getDate());
  return (
    <>
      <Text style={ui.label}>{t(locale, "debt.repeat")}</Text>
      <Chips options={[{ value: "off", label: t(locale, "debt.repeatNone") }, { value: "on", label: t(locale, "debt.repeat") }]}
        value={value.repeatOn ? "on" : "off"} onChange={(v) => onChange({ ...value, repeatOn: v === "on", repeat: value.repeat || today })} />
      {value.repeatOn && (
        <Field label={`${t(locale, "debt.repeatDay")} (1-31)`} value={value.repeat} keyboardType="number-pad" maxLength={2}
          onChangeText={(v) => onChange({ ...value, repeat: v.replace(/\D/g, "") })} hint={t(locale, "debt.repeatHint")} />
      )}
      <Text style={ui.label}>{t(locale, "debt.remind")}</Text>
      <Chips scroll options={[{ value: "", label: t(locale, "debt.remindNone") }, ...REMIND_OPTIONS.map((d) => ({ value: String(d), label: remindLabel(locale, d) }))]}
        value={value.remind} onChange={(v) => onChange({ ...value, remind: v })} />
    </>
  );
}
