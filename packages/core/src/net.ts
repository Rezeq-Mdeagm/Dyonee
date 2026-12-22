/** No answer came back: no internet, or the connection dropped. Each browser and React Native words it differently. */
export function isOffline(message: string): boolean {
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|network connection was lost|internet connection|request timed out/i.test(message);
}

/**
 * The error of a money save. When the answer got lost we can't know whether it was saved, so it says that,
 * and that trying again is safe (see onceKey).
 */
export function asSaveError(e: unknown): Error {
  const m = e instanceof Error ? e.message : String(e);
  return m === "common.offline" || isOffline(m) ? new Error("common.offlineSave") : e instanceof Error ? e : new Error(m);
}
