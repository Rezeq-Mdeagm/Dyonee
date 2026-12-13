"use client";

import { REMIND_OPTIONS, t, type Locale } from "@dyonee/core";

/** "" means off. Otherwise the repeat day (1-31) or the number of days before the due date. */
export interface Schedule { repeat: string; remind: string }

export const toSchedule = (repeatDay: number | null, remindDays: number | null): Schedule => ({
  repeat: repeatDay == null ? "" : String(repeatDay),
  remind: remindDays == null ? "" : String(remindDays),
});
export const fromSchedule = (s: Schedule) => ({
  repeatDay: s.repeat ? Number(s.repeat) : null,
  remindDays: s.remind === "" ? null : Number(s.remind),
});

export function remindLabel(locale: Locale, days: number) {
  return days === 0 ? t(locale, "debt.remindSameDay") : t(locale, "debt.remindBefore", { days });
}

/** Monthly repeat day and the reminder, for the add and edit forms. */
export function ScheduleFields({ locale, value, onChange }: { locale: Locale; value: Schedule; onChange: (s: Schedule) => void }) {
  const today = new Date().getDate();
  return (
    <>
      <div className="field" role="group" aria-label={t(locale, "debt.repeat")}>
        {t(locale, "debt.repeat")}
        <div className="chips">
          <button type="button" className="chip-btn" aria-pressed={!value.repeat} onClick={() => onChange({ ...value, repeat: "" })}>{t(locale, "debt.repeatNone")}</button>
          <button type="button" className="chip-btn" aria-pressed={!!value.repeat} onClick={() => onChange({ ...value, repeat: value.repeat || String(today) })}>{t(locale, "debt.repeat")}</button>
        </div>
      </div>
      {value.repeat && (
        <label className="field">{t(locale, "debt.repeatDay")}
          <select value={value.repeat} onChange={(e) => onChange({ ...value, repeat: e.target.value })}>
            {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <span className="hint">{t(locale, "debt.repeatHint")}</span>
        </label>
      )}
      <div className="field" role="group" aria-label={t(locale, "debt.remind")} style={{ marginBottom: 0 }}>
        {t(locale, "debt.remind")}
        <div className="chips">
          <button type="button" className="chip-btn" aria-pressed={value.remind === ""} onClick={() => onChange({ ...value, remind: "" })}>{t(locale, "debt.remindNone")}</button>
          {REMIND_OPTIONS.map((d) => (
            <button type="button" key={d} className="chip-btn" aria-pressed={value.remind === String(d)} onClick={() => onChange({ ...value, remind: String(d) })}>{remindLabel(locale, d)}</button>
          ))}
        </div>
      </div>
    </>
  );
}
