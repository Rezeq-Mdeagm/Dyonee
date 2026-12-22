import { test } from "node:test";
import assert from "node:assert/strict";
import { parseImport } from "./import.ts";

const brief = (text: string, existing?: Parameters<typeof parseImport>[1]) =>
  parseImport(text, existing).map((r) => [r.name, r.phone, r.amount, r.problem]);

test("cells pasted from Excel, in any column order, without headings", () => {
  assert.deepEqual(brief("Sami\t0501234567\t120.5\n0527654321\tNoa Levi\t₪1,200"), [
    ["Sami", "0501234567", 12050, null],
    ["Noa Levi", "0527654321", 120000, null],
  ]);
});

test("Arabic headings and Arabic digits", () => {
  assert.deepEqual(brief("المبلغ;الاسم;الهاتف\n٣٥٠ شيكل;يوسف;٠٥٠١٢٣٤٥٦٧"), [["يوسف", "0501234567", 35000, null]]);
});

test("a CSV with quoted cells, a BOM and Windows line ends", () => {
  assert.deepEqual(brief('\uFEFFName,Phone,Amount\r\n"Ali, the baker",050-123-4567,"1,250.00"\r\n'), [["Ali, the baker", "050-123-4567", 125000, null]]);
});

test("a list of names only adds customers with nothing owed", () => {
  assert.deepEqual(brief("Sami\n\nNoa"), [["Sami", "", 0, null], ["Noa", "", 0, null]]);
});

test("puts back the 0 that Excel drops from a phone number", () => {
  assert.deepEqual(brief("Sami\t501234567\t80"), [["Sami", "0501234567", 8000, null]]);
});

test("marks rows that can't be added", () => {
  assert.deepEqual(brief("Name,Phone,Amount\n,0501111111,5\nSami,,abc\nRami,,-50"), [
    ["", "0501111111", 500, "noName"],
    ["Sami", "", 0, "badAmount"],
    ["Rami", "", 0, "badAmount"],
  ]);
});

test("existing customers and repeats are duplicates, by name or phone", () => {
  assert.deepEqual(brief("noa\t\t5\nSami\t+972501234567\t5\nRami\t\t5\nRami\t\t9", [{ name: "Noa", phone: null }, { name: "S.", phone: "050-123-4567" }]).map((r) => r[3]),
    ["duplicate", "duplicate", null, "duplicate"]);
});

test("empty text gives no rows", () => {
  assert.deepEqual(parseImport("  \n "), []);
});

test("a customer who is already there is recognized in another spelling", () => {
  assert.deepEqual(parseImport("احمد علي\t100", [{ name: "أحمد علي", phone: null }]).map((r) => r.problem), ["duplicate"]);
});
