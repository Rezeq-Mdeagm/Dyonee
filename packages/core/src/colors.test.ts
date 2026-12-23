// The colors of the website and the phone app: the same list in both, and everything readable in light and dark.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const css = read("apps/web/app/globals.css"), theme = read("apps/mobile/lib/theme.ts");
type Mode = "light" | "dark";

/** The website's list for one mode. The dark one only says what is different. */
function web(mode: Mode): Record<string, string> {
  const block = (start: string) => css.slice(css.indexOf(start), css.indexOf("\n}", css.indexOf(start)));
  const vars = (text: string) => Object.fromEntries([...text.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6}|rgba\([^)]+\))/gi)].map((m) => [m[1]!, m[2]!.toUpperCase()]));
  return { ...vars(block(":root {")), ...(mode === "dark" ? vars(block(':root[data-theme="dark"] {')) : {}) };
}
function phone(mode: Mode): Record<string, string> {
  const start = theme.indexOf(mode === "light" ? "export const LIGHT" : "export const DARK"), text = theme.slice(start, theme.indexOf("\n};", start));
  const out = Object.fromEntries([...text.matchAll(/(\w+): "([^"]+)"/g)].map((m) => [m[1]!.replace(/([a-z])([A-Z0-9])/g, "$1-$2").toLowerCase(), m[2]!.toUpperCase()]));
  [...text.match(/age: \[([^\]]+)\]/)![1]!.matchAll(/"([^"]+)"/g)].forEach((m, i) => { out[`age-${i}`] = m[1]!.toUpperCase(); });
  return out;
}

function light(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
/** WCAG contrast: 1 is the same color, 21 is black on white. */
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };

test("the phone app has the website's colors", () => {
  for (const mode of ["light", "dark"] as const) {
    const w = web(mode), p = phone(mode);
    for (const [name, color] of Object.entries(p)) assert.equal(color.replace(/ /g, ""), w[name]?.replace(/ /g, ""), `${mode} ${name}`);
  }
  for (const [i, m] of [...theme.matchAll(/(light|dark): \[(\[".+\])\],/g)].flatMap((m) => [...m[2]!.matchAll(/\["(#\w+)", "(#\w+)"\]/g)].map((t, i) => [i, { mode: m[1]!, bg: t[1]!, letter: t[2]! }] as const))) {
    const rule = css.match(new RegExp(`${m.mode === "dark" ? '\\[data-theme="dark"\\] ' : "(?<!\\] )"}\\.tone-${i} \\{ background: (#\\w+); color: (#\\w+);`));
    assert.deepEqual([rule?.[1]?.toUpperCase(), rule?.[2]?.toUpperCase()], [m.bg, m.letter], `${m.mode} avatar ${i}`);
    assert.ok(contrast(m.bg, m.letter) >= 7, `${m.mode} avatar ${i}: ${contrast(m.bg, m.letter).toFixed(2)}`);
  }
});

test("everything can be read, in light and in dark", () => {
  // [text or shape, what it is on, the least contrast]. 7 is WCAG's strictest level for text, 3 its level for edges.
  const pairs: [string, string, number][] = [
    ...["bg", "surface", "surface-2"].flatMap((on): [string, string, number][] => [["ink", on, 12], ["muted", on, 7]]),
    ["placeholder", "surface", 4.5], ["muted", "seg-bg", 5.5], ["ink", "seg-on", 7], ["ink", "seg-bg", 7],
    ["primary", "surface", 7], ["primary", "bg", 7], ["primary", "primary-soft", 6.5], ["action-ink", "action", 5.4], ["action", "surface", 3],
    ["debt", "surface", 7], ["debt", "surface-2", 6.5], ["paid", "surface-2", 6.5], ["overdue", "surface", 7], ["overdue", "overdue-bg", 6], ["soon", "surface", 7], ["soon", "soon-bg", 6], ["paid", "surface", 7], ["paid", "paid-bg", 6],
    ["hero-muted", "hero", 7], ["hero-muted", "hero-2", 7], ["hero-debt", "hero", 7], ["hero-debt", "hero-2", 6.5], ["hero-paid", "hero", 7], ["hero-paid", "hero-2", 7],
    ["line-strong", "surface", 3], ["line-strong", "bg", 3], ["line", "surface", 1.35], ["surface", "bg", 1.12],
    ...["age-0", "age-1", "age-2", "age-3"].map((a): [string, string, number] => [a, "surface", 3]),
  ];
  for (const mode of ["light", "dark"] as const) {
    const c = web(mode);
    for (const [a, b, least] of pairs) assert.ok(contrast(c[a]!, c[b]!) >= least, `${mode}: ${a} on ${b} is ${contrast(c[a]!, c[b]!).toFixed(2)}, needs ${least}`);
  }
});
