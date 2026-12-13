import * as Linking from "expo-linking";

/**
 * Where sign-in links and Google send people back to.
 * Installed app: dyonee://auth-callback. In Expo Go: exp://<your-ip>:8081/--/auth-callback.
 * Both must be allowed in Supabase → Authentication → URL Configuration → Redirect URLs.
 */
export const authRedirectUrl = () => Linking.createURL("auth-callback");
