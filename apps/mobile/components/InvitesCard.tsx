import { useEffect, useState } from "react";
import { View } from "react-native";
import { Text } from "./Text";
import { errorText, myInvites, respondInvite, t, type MyInvite } from "@dyonee/core";
import { Field } from "./Field";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { Button } from "./Button";

/** Invites waiting for me: Accept to start working in that account, or Decline. */
export function InvitesCard() {
  const { locale, ui, c, reloadAccounts, setAccountId, session, toast } = useApp();
  const userId = session?.user.id;
  const [invites, setInvites] = useState<MyInvite[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Each invite has its own code.
  const [codes, setCodes] = useState<Record<string, string>>({});
  const codeOf = (inv: MyInvite) => codes[inv.id] ?? "";
  useEffect(() => { if (supabase && userId) myInvites(supabase).then(setInvites).catch(() => null); }, [userId]);
  if (!invites.length || !supabase) return null;
  const db = supabase;

  async function answer(inv: MyInvite, accept: boolean) {
    setBusy(inv.id); setError(null);
    try {
      const id = await respondInvite(db, inv.id, accept, inv.needs_code ? codeOf(inv) : undefined);
      setInvites((l) => l.filter((x) => x.id !== inv.id));
      toast(t(locale, accept ? "inv.joined" : "inv.declined", { account: inv.account_name }));
      if (accept && id) { await reloadAccounts(); setAccountId(id); }
    } catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(null); }
  }

  return (
    <View style={{ gap: 10 }}>
      {invites.map((inv) => (
        <View key={inv.id} style={[ui.card, { backgroundColor: c.primarySoft }]}>
          <Text style={ui.h2}>{inv.invited_by ? t(locale, "inv.title", { who: inv.invited_by, account: inv.account_name }) : t(locale, "inv.titleNoName", { account: inv.account_name })}</Text>
          <Text style={ui.muted}>{t(locale, "inv.role", { role: t(locale, inv.role === "viewer" ? "share.viewerHelp" : "share.staffHelp") })}</Text>
          {inv.needs_code && <Field label={t(locale, "inv.code")} hint={t(locale, "inv.codeHelp")} value={codeOf(inv)} onChangeText={(v) => setCodes((all) => ({ ...all, [inv.id]: v.toUpperCase() }))} autoCapitalize="characters" autoCorrect={false} maxLength={12} placeholder="ABCD-2345" />}
          {/* Turning an invite down also needs the code, so a stranger can't do that either. */}
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button flex title={t(locale, "inv.accept")} onPress={() => answer(inv, true)} busy={busy === inv.id} disabled={inv.needs_code && !codeOf(inv).trim()} />
            <Button flex ghost title={t(locale, "inv.decline")} onPress={() => answer(inv, false)} disabled={busy === inv.id || (inv.needs_code && !codeOf(inv).trim())} />
          </View>
        </View>
      ))}
      {error && <Text style={ui.error}>{error}</Text>}
    </View>
  );
}
