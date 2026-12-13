"use client";

import { t, type Locale } from "@dyonee/core";
import { useTheme, type ThemeChoice } from "../../lib/useTheme";
import { IconAuto, IconMoon, IconSun } from "./Icons";

const ORDER: ThemeChoice[] = ["light", "dark", "system"];

/** One button that cycles light → dark → automatic. */
export function ThemeToggle({ locale }: { locale: Locale }) {
  const { choice, set } = useTheme();
  const next = ORDER[(ORDER.indexOf(choice) + 1) % ORDER.length]!;
  const label = `${t(locale, "settings.theme")}: ${t(locale, `theme.${choice}`)}`;
  return (
    <button className="icon-btn" onClick={() => set(next)} aria-label={label} title={label}>
      {choice === "light" ? <IconSun /> : choice === "dark" ? <IconMoon /> : <IconAuto />}
    </button>
  );
}

/** Three-way picker for the settings page. */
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
