import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { errorText, myInvites, respondInvite, t, type MyInvite } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { Button } from "./Button";

/** Invites waiting for me: Accept to start working in that account, or Decline. */
export function InvitesCard() {
  const { locale, ui, c, reloadAccounts, setAccountId, session } = useApp();
  const [invites, setInvites] = useState<MyInvite[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (supabase && session) myInvites(supabase).then(setInvites).catch(() => null); }, [session]);
  if (!invites.length || !supabase) return null;
  const db = supabase;

  async function answer(inv: MyInvite, accept: boolean) {
    setBusy(inv.id); setError(null);
    try {
      const id = await respondInvite(db, inv.id, accept);
      setInvites((l) => l.filter((x) => x.id !== inv.id));
      if (accept && id) { await reloadAccounts(); setAccountId(id); }
    } catch (e) { setError(errorText(locale, e)); }
    finally { setBusy(null); }
  }

  return (
    <View style={{ gap: 10 }}>
      {invites.map((inv) => (
        <View key={inv.id} style={[ui.card, { borderWidth: 1.5, borderColor: c.primary, backgroundColor: c.primarySoft }]}>
          <Text style={ui.h2}>✉️ {inv.invited_by ? t(locale, "inv.title", { who: inv.invited_by, account: inv.account_name }) : t(locale, "inv.titleNoName", { account: inv.account_name })}</Text>
          <Text style={ui.muted}>{t(locale, "inv.role", { role: t(locale, inv.role === "viewer" ? "share.viewerHelp" : "share.staffHelp") })}</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button flex title={t(locale, "inv.accept")} onPress={() => answer(inv, true)} busy={busy === inv.id} />
            <Button flex ghost title={t(locale, "inv.decline")} onPress={() => answer(inv, false)} disabled={busy === inv.id} />
          </View>
        </View>
      ))}
      {error && <Text style={ui.error}>{error}</Text>}
    </View>
  );
}
