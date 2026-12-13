"use client";

import { t, type Locale } from "@dyonee/core";
import { useTheme, type ThemeChoice } from "../../lib/useTheme";
import { IconMoon, IconSun } from "./Icons";

const ORDER: ThemeChoice[] = ["light", "dark"];

/** One button that switches between light and dark. */
export function ThemeToggle({ locale }: { locale: Locale }) {
  const { choice, set } = useTheme();
  const next: ThemeChoice = choice === "dark" ? "light" : "dark";
  const label = `${t(locale, "settings.theme")}: ${t(locale, `theme.${choice}`)}`;
  return (
    <button className="icon-btn" onClick={() => set(next)} aria-label={label} title={label}>
      {choice === "dark" ? <IconMoon /> : <IconSun />}
    </button>
  );
}

/** Light / dark picker for the settings page. */
export function ThemePicker({ locale }: { locale: Locale }) {
  const { choice, set } = useTheme();
  return (
    <div className="chips" role="group" aria-label={t(locale, "settings.theme")}>
      {ORDER.map((c) => (
        <button key={c} className="chip-btn" aria-pressed={choice === c} onClick={() => set(c)}>
          {t(locale, `theme.${c}`)}
        </button>
      ))}
    </div>
  );
}
