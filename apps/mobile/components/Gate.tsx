import type { ReactNode } from "react";
import { ActivityIndicator } from "react-native";
import { Text } from "./Text";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { SignIn } from "./SignIn";
import { Onboarding } from "./Onboarding";

/** Shows sign-in or account setup until the person has both, then the screen. */
export function Gate({ children }: { children: ReactNode }) {
  const { session, accounts, account, locale, error, ui, c } = useApp();
  const center = (node: ReactNode) => <SafeAreaView style={[ui.screen, { alignItems: "center", justifyContent: "center", padding: 24 }]}>{node}</SafeAreaView>;
  if (!supabase) return center(<Text style={ui.muted}>{t(locale, "setup.missing")}</Text>);
  if (error) return center(<Text style={ui.error}>{t(locale, "common.error", { message: error })}</Text>);
  // With a saved copy the screen opens at once; the sign-in check finishes behind it.
  if (session === undefined && !account) return center(<ActivityIndicator color={c.primary} />);
  if (session === null) return <SignIn />;
  if (!accounts) return center(<ActivityIndicator color={c.primary} />);
  if (!account) return <Onboarding />;
  return <>{children}</>;
}
