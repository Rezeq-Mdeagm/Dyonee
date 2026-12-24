import { test } from "node:test";
import assert from "node:assert/strict";
import { foldText, latinDigits, latinNumbers, matchesSearch, newId, onceKey, sameName } from "./text.ts";
import { filterDebts, findContacts, knownContacts, phoneCell } from "./lists.ts";
import { reminderLinks, reminderOrPick, remindedText, toInternational } from "./reminders.ts";

const row = (name: string, phone: string | null = null, title = "") => ({ name, balance: 100, due_date: null, status: "open", title, created_at: "", contact: { name, phone } });
const find = (rows: ReturnType<typeof row>[], q: string) => filterDebts(rows, q, "all", "due").map((r) => r.name);

test("search forgives the way names are typed", () => {
  const rows = [row("أحمد منصور"), row("فاطمة عودة"), row("محمد أبو علي"), row("مُصطفى"), row("Zoë Cohen"), row("Семён"), row("יוסי כהן")];
  assert.deepEqual(find(rows, "احمد"), ["أحمد منصور"]);
  assert.deepEqual(find(rows, "فاطمه عوده"), ["فاطمة عودة"]);
  assert.deepEqual(find(rows, "علي ابو"), ["محمد أبو علي"]);
  assert.deepEqual(find(rows, "مصطفي"), ["مُصطفى"]);
  assert.deepEqual(find(rows, "zoe"), ["Zoë Cohen"]);
  assert.deepEqual(find(rows, "семен"), ["Семён"]);
  assert.deepEqual(find(rows, "כהן"), ["יוסי כהן"]);
  assert.deepEqual(find(rows, "nobody"), []);
});

test("search finds phone numbers in any digits and form, and notes", () => {
  const rows = [row("A", "0501234567"), row("B", "052-7654321", "2 bags of flour")];
  for (const q of ["050123", "٠٥٠١٢٣", "050-123", "+972 50 123", "00972501234567"]) assert.deepEqual(find(rows, q), ["A"], q);
  assert.deepEqual(find(rows, "flour"), ["B"]);
  assert.deepEqual(find(rows, "05"), [], "two digits are too few to mean a phone number");
});

test("the same name in another spelling is the same name", () => {
  assert.ok(sameName("أحمد  علي", " احمد علي"));
  assert.ok(sameName("DANA", "dana"));
  assert.ok(!sameName("Dana", "Dan"));
  assert.equal(foldText("  "), "");
  assert.ok(matchesSearch("anything", ""));
});

test("phone numbers become WhatsApp links however they were typed", () => {
  for (const typed of ["050-123-4567", "٠٥٠١٢٣٤٥٦٧", "501234567", "+972 (0)50-123-4567", "+972501234567", "00972 50 123 4567", "972501234567", "+972 050 1234567"])
    assert.equal(toInternational(typed), "972501234567", typed);
  assert.equal(toInternational("+1 (212) 555-0199"), "12125550199");
  assert.equal(toInternational("+970 59 912 3456"), "970599123456");
  for (const bad of ["", "abc", "123", "1".repeat(20)]) assert.equal(toInternational(bad), null, bad);
  for (const wrong of ["0542123456789", "050123456", "+97250123456", "021234567890"]) assert.equal(toInternational(wrong), null, wrong);
  assert.equal(toInternational("02-123-4567"), "97221234567");
  assert.equal(toInternational("0599123456"), "972599123456");
  assert.equal(reminderLinks(null, "hi"), null);
  assert.deepEqual(reminderOrPick("", "a&b"), { whatsapp: "https://wa.me/?text=a%26b", sms: "sms:?&body=a%26b", known: false });
  assert.deepEqual(reminderOrPick("0501234567", "hi"), { ...reminderLinks("0501234567", "hi"), known: true });
  assert.equal(reminderLinks("0501234567", "a&b")?.whatsapp, "https://wa.me/972501234567?text=a%26b");
});

test("phone numbers survive Excel", () => {
  assert.equal(phoneCell("0501234567"), "050 1234567");
  assert.equal(phoneCell("+972501234567"), "00972 501234567");
  assert.equal(phoneCell("050-123"), "050-123");
  assert.equal(phoneCell(null), "");
});

test("one save keeps its key until the form changes or it is done", () => {
  const once = onceKey();
  const first = once.for("debt", 100, "cash");
  assert.match(first, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(once.for("debt", 100, "cash"), first);
  const changed = once.for("debt", 120, "cash");
  assert.notEqual(changed, first);
  once.done();
  assert.notEqual(once.for("debt", 120, "cash"), changed);
});

test("ids are made without crypto too, as on React Native", () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, "crypto")!;
  Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });
  try { assert.match(newId(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/); } finally { Object.defineProperty(globalThis, "crypto", real); }
  assert.equal(latinDigits("٣۴5"), "345");
  assert.equal(latinNumbers("١٬٢٣٤٫٥"), "1,234.5");
});

test("typing a known name offers the customer; two people can share one", () => {
  const debt = (contact_id: string, name: string, phone: string | null, created_at: string) => ({ contact_id, created_at, contact: { name, phone } });
  const known = knownContacts([debt("a", "أحمد علي", "0501111111", "2026-01-01"), debt("b", "احمد علي", "0502222222", "2026-02-01"), debt("a", "أحمد علي", "0501111111", "2026-03-01"), debt("c", "محمد أحمد", null, "2026-01-05")]);
  assert.deepEqual(known.map((c) => c.id), ["a", "b", "c"], "each customer once, the latest first");
  assert.deepEqual(findContacts(known, "احمد علي").same.map((c) => c.phone), ["0501111111", "0502222222"]);
  assert.deepEqual(findContacts(known, "احمد").similar.map((c) => c.id), ["a", "b", "c"]);
  assert.deepEqual(findContacts(known, "  "), { same: [], similar: [] });
});

test("when a customer was last reminded, in words", () => {
  const now = new Date(2026, 11, 22, 10);
  const ago = (days: number) => new Date(2026, 11, 22 - days, 9).toISOString();
  assert.equal(remindedText("en", ago(0), now), "Reminded today");
  assert.equal(remindedText("en", ago(1), now), "Reminded yesterday");
  assert.equal(remindedText("ar", ago(2), now), "تم تذكيره قبل يومين");
  assert.equal(remindedText("en", ago(15), now), null, "too long ago to matter");
  assert.equal(remindedText("en", undefined, now), null);
});
