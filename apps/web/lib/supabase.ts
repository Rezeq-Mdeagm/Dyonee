import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const REMEMBER = "dyonee-remember";

/**
 * "Remember me": when on, the sign-in is kept in localStorage (stays after the browser closes,
 * shared by all tabs). When off, it is kept in sessionStorage, so it ends with the tab.
 */
const storage = {
  getItem: (k: string) => (typeof window === "undefined" ? null : localStorage.getItem(k) ?? sessionStorage.getItem(k)),
  setItem: (k: string, v: string) => {
    if (typeof window === "undefined") return;
    if (localStorage.getItem(REMEMBER) === "1") { localStorage.setItem(k, v); sessionStorage.removeItem(k); }
    else { sessionStorage.setItem(k, v); localStorage.removeItem(k); }
  },
  removeItem: (k: string) => {
    if (typeof window === "undefined") return;
    localStorage.removeItem(k); sessionStorage.removeItem(k);
  },
};

export function setRememberMe(on: boolean) {
  localStorage.setItem(REMEMBER, on ? "1" : "0");
}
/** What was picked last time. Until then: on when Dyonee was added to the home screen, where closing it would sign you out each time. */
export function getRememberMe(): boolean {
  const saved = localStorage.getItem(REMEMBER);
  return saved ? saved === "1" : window.matchMedia("(display-mode: standalone)").matches;
}

/** Null until the Supabase project keys are set in .env.local. */
export const supabase = url && anonKey ? createClient(url, anonKey, { auth: { storage, persistSession: true } }) : null;

const SITE = "https://dyonee.vercel.app";
/**
 * Where sign-in emails and Google send people back to. Vercel's per-deployment addresses
 * (dyonee-xxxx.vercel.app) are behind a Vercel login, so always return to the public site.
 */
export function siteOrigin(): string {
  const host = window.location.hostname;
  return host.endsWith(".vercel.app") && host !== "dyonee.vercel.app" ? SITE : window.location.origin;
}
