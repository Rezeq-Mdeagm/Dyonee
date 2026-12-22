import { toMinor } from "./money.ts";
import type { Minor } from "./types.ts";

/** Bring customers over from a notebook, Excel, Google Sheets or another app. */

export type ImportProblem = "noName" | "badAmount" | "duplicate";

export interface ImportRow {
  /** line in the pasted text, starting at 1 */
  line: number;
  name: string;
  phone: string;
  /** 0 when no amount was given: the customer is added with nothing owed */
  amount: Minor;
  problem: ImportProblem | null;
}

export const MAX_IMPORT_ROWS = 500;

const HEADERS = {
  name: ["name", "customer", "customer name", "full name", "الاسم", "اسم", "الزبون", "اسم الزبون", "العميل", "اسم العميل", "שם", "לקוח", "שם לקוח", "שם הלקוח", "имя", "клиент", "имя клиента"],
  phone: ["phone", "phone number", "mobile", "tel", "telephone", "الهاتف", "هاتف", "رقم الهاتف", "الجوال", "جوال", "رقم الجوال", "טלפון", "נייד", "מספר טלפון", "телефон", "номер", "номер телефона"],
  amount: ["amount", "balance", "debt", "total", "owes", "المبلغ", "مبلغ", "الرصيد", "الدين", "دين", "סכום", "יתרה", "חוב", "сумма", "долг", "баланс"],
};
type Column = keyof typeof HEADERS;

/** Splits pasted cells (tabs) or a CSV file (comma or semicolon), including "quoted, cells". */
function splitTable(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = clean.split("\n").find((l) => l.trim()) ?? "";
  const sep = clean.includes("\t") ? "\t" : first.includes(";") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (clean[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  row.push(cell);
  rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

const latinDigits = (s: string) => s
  .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
  .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06f0));

function looksLikePhone(cell: string): boolean {
  const s = latinDigits(cell);
  if (!/^\+?[\d\s()./-]+$/.test(s) || /^\d+\.\d{1,2}$/.test(s)) return false;
  const digits = s.replace(/\D/g, "").length;
  return digits >= 9 || (digits >= 7 && /^[+0]/.test(s));
}

/** Excel drops the first 0 of a phone number, so 501234567 becomes 0501234567 again. */
function cleanPhone(cell: string): string {
  const s = latinDigits(cell).trim();
  return /^5\d{8}$/.test(s.replace(/[\s-]/g, "")) ? `0${s}` : s;
}

/** "₪1,200", "1200 ILS" or "350 شيكل" without the currency, ready for toMinor. */
const bareAmount = (cell: string) => cell.replace(/^[^\d\u0660-\u0669\u06F0-\u06F9-]+|[^\d\u0660-\u0669\u06F0-\u06F9]+$/g, "");

function readHeader(cells: string[]): Partial<Record<Column, number>> | null {
  const found: Partial<Record<Column, number>> = {};
  cells.forEach((c, i) => {
    const word = c.toLowerCase().replace(/[:*]/g, "").trim();
    for (const col of Object.keys(HEADERS) as Column[]) {
      if (found[col] === undefined && HEADERS[col].includes(word)) { found[col] = i; break; }
    }
  });
  return found.name === undefined ? null : found;
}

const sameName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const samePhone = (s: string) => s.replace(/\D/g, "").slice(-9);

/**
 * Reads name, phone and amount from pasted text or a CSV file. A heading row decides the columns;
 * without one, the first cell with letters is the name, and the phone and amount are told apart by their digits.
 * People who are already customers, or are in the list twice, are marked as duplicates.
 */
export function parseImport(text: string, existing: { name: string; phone: string | null }[] = []): ImportRow[] {
  const table = splitTable(text);
  const names = new Set(existing.map((e) => sameName(e.name)));
  const phones = new Set(existing.map((e) => samePhone(e.phone ?? "")).filter((p) => p.length >= 7));
  const firstLine = table.findIndex((r) => r.some(Boolean));
  const header = firstLine >= 0 ? readHeader(table[firstLine]!) : null;
  const out: ImportRow[] = [];

  table.forEach((cells, i) => {
    if (!cells.some(Boolean) || (header && i === firstLine)) return;
    let name = "";
    let phone = "";
    let amountText = "";
    if (header) {
      name = cells[header.name!] ?? "";
      phone = header.phone === undefined ? "" : cells[header.phone] ?? "";
      amountText = header.amount === undefined ? "" : cells[header.amount] ?? "";
    } else {
      const nameAt = cells.findIndex((c) => /\p{L}/u.test(c));
      name = cells[nameAt] ?? "";
      const rest = cells.filter((c, j) => j !== nameAt && c);
      const phoneAt = rest.findIndex(looksLikePhone);
      phone = rest[phoneAt] ?? "";
      amountText = rest.find((c, j) => j !== phoneAt && /[\d\u0660-\u0669\u06F0-\u06F9]/.test(c)) ?? "";
    }
    phone = cleanPhone(phone);
    const amount = amountText ? toMinor(bareAmount(amountText)) : 0;
    const p = samePhone(phone);
    const duplicate = names.has(sameName(name)) || (p.length >= 7 && phones.has(p));
    const problem: ImportProblem | null = !name.trim() ? "noName" : amount === null ? "badAmount" : duplicate ? "duplicate" : null;
    out.push({ line: i + 1, name: name.trim(), phone, amount: amount ?? 0, problem });
    if (!problem) {
      names.add(sameName(name));
      if (p.length >= 7) phones.add(p);
    }
  });
  return out;
}
