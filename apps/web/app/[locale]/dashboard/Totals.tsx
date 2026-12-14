"use client";

import type { CSSProperties } from "react";
import { CURRENCIES, DEFAULT_CURRENCY, currencySymbol, formatMoney, type CurrencyAmount, type CurrencyCode } from "@dyonee/core";

/**
 * Money in one or more currencies. Each currency gets its own line; nothing is converted.
 * Shows ₪0 when there is nothing.
 */
export function Totals({ parts, locale, className, style }: { parts: CurrencyAmount[]; locale: string; className?: string; style?: CSSProperties }) {
  const shown = parts.filter((p) => p.amount !== 0);
  if (shown.length === 0) return <div className={className} style={style}>{formatMoney(0, parts[0]?.currency ?? DEFAULT_CURRENCY, locale)}</div>;
  return (
    <div className={className} style={{ ...style, ...(shown.length > 1 && className?.includes("kpi-value") ? { fontSize: shown.length > 2 ? 20 : 24, lineHeight: 1.25 } : null) }}>
      {shown.map((p) => <div key={p.currency} className="num">{formatMoney(p.amount, p.currency, locale)}</div>)}
    </div>
  );
}

/** Currency chips for a debt: ILS, USD, EUR, GBP, JOD. */
export function CurrencyPicker({ value, onChange, label }: { value: CurrencyCode; onChange: (c: CurrencyCode) => void; label: string }) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="chips" role="radiogroup" aria-label={label} style={{ marginTop: 6 }}>
        {CURRENCIES.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={c === value} aria-pressed={c === value} className="chip-btn" onClick={() => onChange(c)}>
            {c}{currencySymbol(c) !== c ? ` ${currencySymbol(c)}` : ""}
          </button>
        ))}
      </div>
    </div>
  );
}
