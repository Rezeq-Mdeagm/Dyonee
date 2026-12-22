/**
 * The code from an invite link (…/dashboard?invite=K7QM4TXD). It has to survive signing up, which goes to other pages and
 * back, so it waits here until the invite is accepted. Only for this tab.
 */
const KEY = "dyonee-invite";

/** Takes the code out of the address, so it isn't shared or bookmarked by accident. */
export function catchInviteCode() {
  try {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("invite");
    if (!code) return;
    sessionStorage.setItem(KEY, code.replace(/[^A-Za-z0-9]/g, "").slice(0, 16));
    url.searchParams.delete("invite");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  } catch { /* blocked storage: the code can still be typed in */ }
}
export function savedInviteCode(): string {
  try { return sessionStorage.getItem(KEY) ?? ""; } catch { return ""; }
}
export function forgetInviteCode() {
  try { sessionStorage.removeItem(KEY); } catch { /* nothing saved */ }
}
