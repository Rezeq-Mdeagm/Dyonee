import { Text } from "./Text";
import { localIsoDate, REMIND_OPTIONS, t, type Locale } from "@dyonee/core";
import { useApp } from "../lib/app";
import { Chips } from "./Chips";
import { DayPicker } from "./DayPicker";
import { Field } from "./Field";

/**
 * When the debt is due. "once": a single date (or none). "repeat": every month on a day.
 * remind is "" for no reminder, otherwise the number of days before the due date.
 */
export interface Schedule { kind: "none" | "once" | "repeat"; due: string; repeat: string; remind: string }
export const NO_SCHEDULE: Schedule = { kind: "none", due: "", repeat: "", remind: "" };

export const toSchedule = (d: { due_date: string | null; repeat_day: number | null; remind_days: number | null }): Schedule => ({
  kind: d.repeat_day ? "repeat" : d.due_date ? "once" : "none",
  due: d.due_date ?? "",
  repeat: d.repeat_day ? String(d.repeat_day) : "",
  remind: d.remind_days == null ? "" : String(d.remind_days),
});

export function fromSchedule(s: Schedule) {
  const day = Math.round(Number(s.repeat));
  return {
    dueDate: s.kind === "once" ? s.due || null : null,
    repeatDay: s.kind === "repeat" && day >= 1 && day <= 31 ? day : null,
    remindDays: s.kind === "none" || s.remind === "" ? null : Number(s.remind),
  };
}

export function remindLabel(locale: Locale, days: number) {
  return days === 0 ? t(locale, "debt.remindSameDay") : t(locale, "debt.remindBefore", { count: days });
}

const isoIn = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return localIsoDate(d); };

/** One-time or monthly, the matching date boxes, and the reminder. For the add and edit screens. */
export function ScheduleFields({ value, onChange }: { value: Schedule; onChange: (s: Schedule) => void }) {
  const { locale, ui } = useApp();
  // A debt that gets its first due date also gets a reminder on that day; "No reminder" is one tap away.
  const set = (patch: Partial<Schedule>) => onChange({ ...value, ...(value.kind === "none" && patch.kind !== "none" && value.remind === "" ? { remind: "0" } : null), ...patch });
  return (
    <>
      <Text style={ui.label}>{t(locale, "debt.dueDate")}</Text>
      <Chips options={[{ value: "none", label: t(locale, "debt.noDue") }, { value: "once", label: t(locale, "debt.oneTime") }, { value: "repeat", label: t(locale, "debt.repeating") }]}
        value={value.kind} onChange={(k) => set(k === "repeat" ? { kind: k, repeat: value.repeat || String(new Date().getDate()) } : k === "once" ? { kind: k, due: value.due || isoIn(7) } : { kind: k, due: "" })} />
      {value.kind === "none" ? null : value.kind === "once" ? (
        <>
          <Chips options={[7, 14, 30].map((n) => ({ value: isoIn(n), label: t(locale, "home.days", { count: n }) }))} value={value.due} onChange={(v) => set({ due: v })} />
          <DayPicker value={value.due} onChange={(v) => set({ due: v })} />
        </>
      ) : (
        <Field label={`${t(locale, "debt.repeatDay")} (1-31)`} value={value.repeat} keyboardType="number-pad" maxLength={2}
          onChangeText={(v) => set({ repeat: v.replace(/\D/g, "") })} hint={t(locale, "debt.repeatHint")} />
      )}
      {value.kind !== "none" && <>
        <Text style={ui.label}>{t(locale, "debt.remind")}</Text>
        <Chips scroll options={[{ value: "", label: t(locale, "debt.remindNone") }, ...REMIND_OPTIONS.map((d) => ({ value: String(d), label: remindLabel(locale, d) }))]}
          value={value.remind} onChange={(v) => set({ remind: v })} />
      </>}
    </>
  );
}
