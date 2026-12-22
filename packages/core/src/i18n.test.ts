import { test } from "node:test";
import assert from "node:assert/strict";
import { catalogs } from "./i18n/catalogs.ts";
import { errorText, pluralForm, t } from "./i18n/index.ts";
import { dueText, stateText } from "./lists.ts";
import { LOCALES } from "./types.ts";

test("Arabic counts days and debts the way Arabic does", () => {
  const late = (n: number) => t("ar", "home.overdueDays", { count: n });
  assert.deepEqual([1, 2, 3, 10, 11, 43, 99, 100, 102, 103, 111].map(late), [
    "متأخر يوماً واحداً", "متأخر يومين", "متأخر 3 أيام", "متأخر 10 أيام", "متأخر 11 يوماً", "متأخر 43 يوماً", "متأخر 99 يوماً", "متأخر 100 يوم", "متأخر 102 يوم", "متأخر 103 أيام", "متأخر 111 يوماً"]);
  assert.deepEqual([1, 2, 5, 18].map((n) => t("ar", "list.count", { count: n })), ["دَين واحد", "دَينان", "5 ديون", "18 دَيناً"]);
  assert.equal(t("ar", "debt.remindBefore", { count: 1 }), "قبل يوم واحد");
  assert.equal(t("ar", "home.days", { count: 14 }), "14 يوماً");
});

test("one and two in the other languages", () => {
  assert.equal(t("en", "home.overdueDays", { count: 1 }), "Overdue 1 day");
  assert.equal(t("en", "ins.dueIn", { count: 1 }), "Due tomorrow");
  assert.equal(t("en", "ins.dueIn", { count: 2 }), "Due in 2 days");
  assert.equal(t("he", "home.days", { count: 2 }), "יומיים");
  assert.equal(t("he", "home.overdueDays", { count: 1 }), "באיחור של יום אחד");
  assert.equal(t("ru", "home.overdueDays", { count: 1 }), "Просрочено на 1 дн.");
  assert.deepEqual([1, 2, 5, 11, 12, 21, 22, 25].map((n) => pluralForm("ru", n)), ["one", "few", "many", "many", "many", "one", "few", "many"]);
});

test("every language has every text, with the same blanks to fill in", () => {
  const blanks = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
  const en = catalogs.en!;
  for (const l of LOCALES) {
    const own = catalogs[l]! as Record<string, string>;
    for (const [key, text] of Object.entries(en)) {
      assert.ok(own[key]?.trim(), `${l} ${key}`);
      // "1 day" may leave the number out
      if (!key.endsWith(".one")) assert.equal(blanks(own[key]!), blanks(text), `${l} ${key}`);
    }
    for (const key of Object.keys(own)) assert.ok(key in en || key.replace(/\.(one|two|few|many|other)$/, "") in en, `${l} has an extra ${key}`);
  }
});

test("errors are shown in the person's language, never the database's", (c) => {
  c.mock.method(console, "error", () => null);
  assert.equal(errorText("ar", new Error("common.nameRequired")), "أدخل الاسم.");
  for (const m of ["TypeError: Failed to fetch", "Network request failed", "Load failed", "NetworkError when attempting to fetch resource."]) assert.equal(errorText("en", new Error(m)), t("en", "common.offline"), m);
  assert.equal(errorText("he", new Error('new row for relation "debts" violates check constraint "x"')), t("he", "common.unexpected"));
});

test("due dates: short in lists, complete on the debt itself", () => {
  const today = new Date(2026, 11, 22, 23, 30);
  assert.equal(dueText("en", "2026-12-22", "short", today), "Due today");
  assert.equal(dueText("en", "2026-12-23", "short", today), "Due tomorrow");
  assert.equal(dueText("en", "2026-12-27", "short", today), "Due in 5 days");
  assert.equal(dueText("en", "2027-01-19", "short", today), "Due Jan 19");
  assert.equal(dueText("en", "2026-12-27", "full", today), "Due Dec 27 · 5 days left");
  const d = (more: object) => ({ balance: 100, status: "open", due_date: "2026-12-01", ...more });
  assert.equal(stateText("en", d({}), "short", today).label, "Overdue 21 days");
  assert.deepEqual(stateText("en", d({ balance: 0 }), "short", today), { st: "ok", label: "Owes nothing" });
  assert.equal(stateText("en", d({ balance: -5, status: "paid" }), "short", today).label, "Has credit");
});
