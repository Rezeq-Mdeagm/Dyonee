/** Shared data types. They mirror supabase/migrations/0001_init.sql. */

export type AccountKind = "shop" | "personal";
/** owed_to_me: someone owes this account. i_owe: this account owes someone. */
export type DebtDirection = "owed_to_me" | "i_owe";
export type DebtStatus = "open" | "paid" | "cancelled";
export type TransactionKind = "charge" | "payment" | "adjustment";
export type CurrencyCode = "ILS" | "USD" | "EUR" | "GBP" | "JOD";
/** Currencies a debt can be in, ILS first (the default). */
export const CURRENCIES: CurrencyCode[] = ["ILS", "USD", "EUR", "GBP", "JOD"];
export const DEFAULT_CURRENCY: CurrencyCode = "ILS";

/** Money is always an integer number of minor units (agorot for ILS). */
export type Minor = number;

export interface Account {
  id: string;
  kind: AccountKind;
  name: string;
  currency: CurrencyCode;
  locale: Locale;
  createdAt: string;
}

export interface Contact {
  id: string;
  accountId: string;
  name: string;
  phone?: string | null;
  note?: string | null;
}

export interface Debt {
  id: string;
  accountId: string;
  contactId: string;
  direction: DebtDirection;
  title: string;
  currency: CurrencyCode;
  dueDate?: string | null; // ISO date
  status: DebtStatus;
  autoRemind: boolean;
  createdAt: string;
}

export interface Transaction {
  id: string;
  debtId: string;
  kind: TransactionKind;
  /** Positive for charges, positive for payments; the kind says which way it moves the balance. */
  amount: Minor;
  method?: "cash" | "card" | "bank" | "bit" | "paybox" | "other" | null;
  note?: string | null;
  occurredAt: string;
}

export const LOCALES = ["ar", "he", "en", "ru"] as const;
export type Locale = (typeof LOCALES)[number];
