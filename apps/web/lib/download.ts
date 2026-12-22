import { localIsoDate } from "@dyonee/core";

/** Save a text as a file on this device. */
export function downloadCsv(csv: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  Object.assign(document.createElement("a"), { href: url, download: fileName }).click();
  // Not right away: Safari starts reading the file a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** "dyonee-yousef-2026-12-22.csv": letters and digits of any language, no spaces. */
export const csvName = (name: string) => `dyonee-${name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "list"}-${localIsoDate()}.csv`;
