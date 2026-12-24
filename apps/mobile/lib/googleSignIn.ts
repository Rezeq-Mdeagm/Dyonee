import Constants from "expo-constants";
import * as WebBrowser from "expo-web-browser";
import { completeLoginFromUrl, signInWithGoogle, signInWithGoogleToken } from "@dyonee/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { googleAccount } from "../modules/google-account";
import { authRedirectUrl } from "./authLink";

/**
 * Signs in with a Google account that is already on the phone. Falls back to the browser where the phone can't do that:
 * no Google services, or an app whose signing key isn't registered in Google Cloud yet (README, Google sign-in).
 */
export async function googleSignIn(db: SupabaseClient): Promise<void> {
  const webClientId = Constants.expoConfig?.extra?.googleWebClientId;
  if (googleAccount && typeof webClientId === "string") {
    let picked;
    try {
      picked = await googleAccount.pickAsync(webClientId);
    } catch (e) {
      console.warn("Google account picker unavailable, using the browser:", e);
      return browserSignIn(db);
    }
    if (picked) await signInWithGoogleToken(db, picked.idToken, picked.nonce);
    return;
  }
  return browserSignIn(db);
}

async function browserSignIn(db: SupabaseClient): Promise<void> {
  const redirect = authRedirectUrl();
  const url = await signInWithGoogle(db, redirect, true);
  if (!url) return;
  const res = await WebBrowser.openAuthSessionAsync(url, redirect);
  if (res.type === "success") await completeLoginFromUrl(db, res.url);
}
