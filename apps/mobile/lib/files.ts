import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { localIsoDate } from "@dyonee/core";

/** Hands a table to Excel, a chat, mail or a folder: the phone asks which. The file sits in the app's private cache. */
export async function shareCsv(csv: string, name: string) {
  const file = new File(Paths.cache, `dyonee-${name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "list"}-${localIsoDate()}.csv`);
  try {
    file.write(csv);
    await Sharing.shareAsync(file.uri, { mimeType: "text/csv", UTI: "public.comma-separated-values-text" });
  } finally {
    // The other app may still be reading it for a moment.
    setTimeout(() => { try { if (file.exists) file.delete(); } catch { /* the phone clears its cache by itself */ } }, 60_000);
  }
}
