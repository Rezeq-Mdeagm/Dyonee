import { requireOptionalNativeModule } from "expo";

type GoogleAccount = { pickAsync(webClientId: string): Promise<{ idToken: string; nonce: string } | null> };

/** Android's Google account picker. Null on iPhone and in Expo Go, where Google sign-in goes through the browser. */
export const googleAccount = requireOptionalNativeModule<GoogleAccount>("GoogleAccount");
