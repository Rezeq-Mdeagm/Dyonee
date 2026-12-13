"use client";

import { useCallback, useEffect, useState } from "react";

export type ThemeChoice = "light" | "dark";
const KEY = "dyonee-theme";

/** Before the person picks, start from the phone or computer setting. After that, their pick sticks. */
function current(): ThemeChoice {
  const saved = localStorage.getItem(KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Applies the theme to <html data-theme>. */
export function applyTheme(choice: ThemeChoice) {
  document.documentElement.dataset.theme = choice;
}

export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>("light");

  useEffect(() => { setChoice(current()); }, []);

  const set = useCallback((c: ThemeChoice) => {
    localStorage.setItem(KEY, c);
    setChoice(c);
    applyTheme(c);
  }, []);

  return { choice, set };
}

/** Runs before the page paints, so there is no white flash in dark mode. */
export const themeBootScript = `(function(){try{var c=localStorage.getItem("${KEY}");var d=c==="dark"||(c!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}})()`;
