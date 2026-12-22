"use client";

import { dayBefore, localIsoDate, t, type Locale } from "@dyonee/core";

/** The day something happened. Today unless changed, so writing it down right away needs no extra tap. */
export function WhenField({ locale, value, onChange }: { locale: Locale; value: string; onChange: (day: string) => void }) {
  const today = localIsoDate();
  const yesterday = dayBefore(today);
  const other = value !== today && value !== yesterday;
  const chip = (on: boolean, label: string, day: string) => <button type="button" className="chip-btn" aria-pressed={on} onClick={() => onChange(day)}>{label}</button>;
  return (
    <div className="field" role="group" aria-label={t(locale, "tx.date")}>
      {t(locale, "tx.date")}
      <div className="chips">
        {chip(value === today, t(locale, "tx.today"), today)}
        {chip(value === yesterday, t(locale, "tx.yesterday"), yesterday)}
        {chip(other, t(locale, "tx.otherDay"), dayBefore(yesterday))}
      </div>
      {other && <input type="date" required max={today} min="2000-01-01" aria-label={t(locale, "tx.otherDay")} value={value} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}
