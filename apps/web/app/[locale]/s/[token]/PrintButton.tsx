"use client";

import { IconDownload } from "../../../components/Icons";

/** The print window is also where phones and computers offer "Save as PDF". */
export function PrintButton({ label }: { label: string }) {
  return <button type="button" className="btn btn-soft btn-block no-print" onClick={() => window.print()}><IconDownload size={18} /> {label}</button>;
}
