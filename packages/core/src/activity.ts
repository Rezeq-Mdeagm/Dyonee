import type { ActivityRow } from "./api.ts";
import { methodLabelKey } from "./api.ts";
import { t } from "./i18n/index.ts";
import { dateFormat } from "./money.ts";
import type { Locale } from "./types.ts";

/** What happened, in a few words: "Payment", "Customer deleted". */
export function activityTitle(locale: Locale, a: ActivityRow): string {
  if (a.action === "charge" || a.action === "payment") return t(locale, a.action === "charge" ? "debt.charge" : "debt.payment");
  if (a.action === "undo") return t(locale, a.details.undoOf === "payment" ? "tx.undoPayment" : "tx.undoCharge");
  return t(locale, `act.${a.action}`);
}

/** The small print of that line: how it was paid, for which day, what was edited, which access was given. */
export function activityFacts(locale: Locale, a: ActivityRow): string[] {
  const { details: d } = a;
  const day = (iso: string) => dateFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso.length === 10 ? iso + "T12:00:00" : iso));
  const method = methodLabelKey(d.method ?? null);
  return [
    a.action === "payment" && method ? t(locale, method) : "",
    d.on ? t(locale, "act.for", { date: day(d.on) }) : "",
    d.note ?? "",
    a.action === "edited" ? (d.fields ?? []).map((f) => (f === "due" && d.newDue ? `${t(locale, "act.f.due")}: ${day(d.newDue)}` : t(locale, `act.f.${f}`))).join(", ") : "",
    d.role ? t(locale, d.role === "owner" ? "share.owner" : d.role === "viewer" ? "share.viewer" : "share.staff") : "",
  ].filter(Boolean);
}
