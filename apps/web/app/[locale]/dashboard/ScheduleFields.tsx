"use client";

import { localIsoDate, REMIND_OPTIONS, t, type Locale } from "@dyonee/core";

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

export const fromSchedule = (s: Schedule) => ({
  // A repeating debt gets its next due date from the repeat day (the database works it out).
  dueDate: s.kind === "once" ? s.due || null : null,
  repeatDay: s.kind === "repeat" && s.repeat ? Number(s.repeat) : null,
  remindDays: s.kind === "none" || s.remind === "" ? null : Number(s.remind),
});

export function remindLabel(locale: Locale, days: number) {
  return days === 0 ? t(locale, "debt.remindSameDay") : t(locale, "debt.remindBefore", { count: days });
}

// In the person's own time zone, so +7 late at night is still 7 days from their today.
const isoIn = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return localIsoDate(d); };

/** No due date, one-time or monthly, the matching date boxes, and the reminder. For the add and edit forms. */
export function ScheduleFields({ locale, value, onChange }: { locale: Locale; value: Schedule; onChange: (s: Schedule) => void }) {
  // A debt that gets its first due date also gets a reminder on that day; "No reminder" is one press away.
  const set = (patch: Partial<Schedule>) => onChange({ ...value, ...(value.kind === "none" && patch.kind !== "none" && value.remind === "" ? { remind: "0" } : null), ...patch });
  const in7 = isoIn(7);
  const in30 = isoIn(30);
  return (
    <>
      <div className="field" role="radiogroup" aria-label={t(locale, "debt.dueDate")}>
        {t(locale, "debt.dueDate")}
        <div className="chips">
          <button type="button" role="radio" className="chip-btn" aria-checked={value.kind === "none"} onClick={() => set({ kind: "none", due: "" })}>{t(locale, "debt.noDue")}</button>
          <button type="button" role="radio" className="chip-btn" aria-checked={value.kind === "once"} onClick={() => set({ kind: "once", due: value.due || in7 })}>{t(locale, "debt.oneTime")}</button>
          <button type="button" role="radio" className="chip-btn" aria-checked={value.kind === "repeat"}
            onClick={() => set({ kind: "repeat", repeat: value.repeat || String(new Date().getDate()) })}>{t(locale, "debt.repeating")}</button>
        </div>
      </div>

      {value.kind === "none" ? null : value.kind === "once" ? (
        <div className="field">
          <input type="date" aria-label={t(locale, "debt.dueDate")} value={value.due} onChange={(e) => set({ due: e.target.value })} />
          <div className="chips" style={{ marginTop: 8 }}>
            <button type="button" className="chip-btn" aria-pressed={value.due === in7} onClick={() => set({ due: in7 })}>{t(locale, "home.days", { count: 7 })}</button>
            <button type="button" className="chip-btn" aria-pressed={value.due === in30} onClick={() => set({ due: in30 })}>{t(locale, "home.days", { count: 30 })}</button>
          </div>
        </div>
      ) : (
        <label className="field">{t(locale, "debt.repeatDay")}
          <select value={value.repeat} onChange={(e) => set({ repeat: e.target.value })}>
            {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <span className="hint">{t(locale, "debt.repeatHint")}</span>
        </label>
      )}

      {value.kind !== "none" && <div className="field" role="group" aria-label={t(locale, "debt.remind")} style={{ marginBottom: 0 }}>
        {t(locale, "debt.remind")}
        <div className="chips">
          <button type="button" className="chip-btn" aria-pressed={value.remind === ""} onClick={() => set({ remind: "" })}>{t(locale, "debt.remindNone")}</button>
          {REMIND_OPTIONS.map((d) => (
            <button type="button" key={d} className="chip-btn" aria-pressed={value.remind === String(d)} onClick={() => set({ remind: String(d) })}>{remindLabel(locale, d)}</button>
          ))}
        </div>
      </div>}
    </>
  );
}
