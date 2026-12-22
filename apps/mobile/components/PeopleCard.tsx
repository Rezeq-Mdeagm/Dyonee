import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, Pressable, Share, View } from "react-native";
import { Text } from "./Text";
import { accountPeople, cancelInvite, emailHasAccount, errorText, inviteMember, inviteUrl, myKnownPeople, removeMember, setMemberRole, showCode, t, type Person } from "@dyonee/core";
import { supabase } from "../lib/supabase";
import { useApp } from "../lib/app";
import { Button } from "./Button";
import { Field } from "./Field";

type Role = "staff" | "viewer";
const SITE = "https://dyonee.vercel.app";

/** Who can open this account; the owner adds people as "Can edit" or "View only". */
export function PeopleCard() {
  const { locale, ui, c, account, session, reloadAccounts } = useApp();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("staff");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  /** the invite that was just made: its link still has to be sent */
  const [invited, setInvited] = useState<{ email: string; known: boolean } | null>(null);
  const owner = account?.role === "owner";
  const [known, setKnown] = useState<string[]>([]);
  const [exists, setExists] = useState<boolean | null>(null);
  useEffect(() => { if (owner && supabase) myKnownPeople(supabase).then(setKnown).catch(() => null); }, [owner]);
  // Once a full email is typed, say whether it has a Dyonee account (exact match only).
  useEffect(() => {
    setExists(null);
    const clean = email.trim().toLowerCase();
    if (!owner || !supabase || !account || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(clean)) return;
    const db = supabase; const id = account.id;
    const timer = setTimeout(() => { emailHasAccount(db, id, clean).then(setExists).catch(() => null); }, 450);
    return () => clearTimeout(timer);
  }, [email, owner, account]);

  const load = useCallback(async () => {
    if (!supabase || !account) return;
    try { setPeople(await accountPeople(supabase, account.id)); } catch (e) { setMsg({ ok: false, text: errorText(locale, e) }); }
  }, [account, locale]);
  useEffect(() => { setPeople(null); setInvited(null); setMsg(null); load(); }, [load]);
  if (!supabase || !account) return null;
  const db = supabase;
  const acc = account;

  const roleName = (r: string) => t(locale, r === "owner" ? "share.owner" : r === "viewer" ? "share.viewer" : "share.staff");
  /** The code in the link proves it came from the owner, so it has to be the one of this invite. */
  const message = (to: string) => {
    const code = people?.find((p) => p.email === to && p.invite_id)?.code;
    return t(locale, "share.message", { account: acc.name, email: to, url: inviteUrl(SITE, locale, code) }) + (code ? `\n${t(locale, "share.codeIs", { code: showCode(code) })}` : "");
  };

  async function invite() {
    setBusy(true); setMsg(null); setInvited(null);
    try {
      const clean = email.trim().toLowerCase();
      const res = await inviteMember(db, acc.id, clean, role);
      if (res === "updated") setMsg({ ok: true, text: t(locale, "share.updated", { email: clean }) });
      setEmail("");
      await load();
      if (res !== "updated") setInvited({ email: clean, known: res === "invited" });
    } catch (e) { setMsg({ ok: false, text: errorText(locale, e) }); }
    finally { setBusy(false); }
  }

  function manage(p: Person) {
    const other: Role = p.role === "viewer" ? "staff" : "viewer";
    Alert.alert(p.email, roleName(p.role), [
      ...(p.invite_id ? [{ text: t(locale, "share.tellThem"), onPress: () => { Share.share({ message: message(p.email) }).catch(() => null); } }]
        : [{ text: roleName(other), onPress: async () => { try { await setMemberRole(db, acc.id, p.user_id!, other); await load(); } catch (e) { setMsg({ ok: false, text: errorText(locale, e) }); } } }]),
      { text: p.invite_id ? t(locale, "share.cancelInvite") : t(locale, "share.remove"), style: "destructive", onPress: async () => {
        try { if (p.invite_id) await cancelInvite(db, p.invite_id); else await removeMember(db, acc.id, p.user_id!); await load(); }
        catch (e) { setMsg({ ok: false, text: errorText(locale, e) }); }
      } },
      { text: t(locale, "debt.cancel"), style: "cancel" },
    ]);
  }

  function leave() {
    Alert.alert(t(locale, "share.leaveQ", { name: acc.name }), t(locale, "share.leaveBody"), [
      { text: t(locale, "debt.cancel"), style: "cancel" },
      { text: t(locale, "share.leave"), style: "destructive", onPress: async () => {
        try { await removeMember(db, acc.id, session!.user.id); await reloadAccounts(); } catch (e) { setMsg({ ok: false, text: errorText(locale, e) }); }
      } },
    ]);
  }

  return (
    <View style={ui.card}>
      <Text style={ui.h2}>{t(locale, "share.title")}</Text>
      <Text style={ui.muted}>{owner ? t(locale, "share.help") : t(locale, "share.onlyOwner")}</Text>
      {(people ?? []).map((p) => (
        <Pressable key={p.user_id ?? p.invite_id} disabled={!owner || p.role === "owner"} onPress={() => manage(p)} accessibilityRole="button"
          style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 14, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.line }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: c.primary, fontWeight: "700" }}>{p.email.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={ui.label} numberOfLines={1}>{p.email}{p.is_me ? ` (${t(locale, "share.you")})` : ""}</Text>
            <Text style={ui.muted}>{p.invite_id ? `${t(locale, "share.waiting")} · ` : ""}{roleName(p.role)}{p.code ? ` · ${showCode(p.code)}` : ""}</Text>
          </View>
          {owner && p.role !== "owner" && <Text style={{ color: c.primary, fontSize: 18 }}>⋯</Text>}
        </Pressable>
      ))}
      {invited && (
        <View style={{ gap: 8, padding: 12, borderRadius: 14, backgroundColor: c.paidBg }}>
          <Text style={{ color: c.paid, fontWeight: "600", textAlign: "left" }}>✓ {t(locale, invited.known ? "share.sentExisting" : "share.invited", { email: invited.email })}</Text>
          <Button title={`${t(locale, "share.tellThem")} (WhatsApp)`} onPress={() => { Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message(invited.email))}`).catch((e) => setMsg({ ok: false, text: errorText(locale, e) })); }} />
        </View>
      )}
      {msg && <Text style={[ui.error, msg.ok ? { color: c.paid, backgroundColor: c.paidBg } : null]}>{msg.text}</Text>}
      {owner ? (
        <>
          <Field label={t(locale, "share.email")} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="name@gmail.com" />
          {(() => {
            const q = email.trim().toLowerCase();
            const hits = known.filter((k) => k !== q && (!q || k.includes(q)) && !(people ?? []).some((p) => p.email === k)).slice(0, 4);
            return hits.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {hits.map((k) => (
                  <Pressable key={k} onPress={() => setEmail(k)} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: c.primarySoft }}>
                    <Text style={{ color: c.primary, fontSize: 14 }}>{k}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null;
          })()}
          {exists === true && <Text style={{ color: c.paid, fontSize: 14, textAlign: "left" }}>{t(locale, "share.hasAccount")}</Text>}
          {exists === false && <Text style={{ color: c.soon, fontSize: 14, textAlign: "left" }}>ⓘ {t(locale, "share.noAccount")}</Text>}
          <Text style={ui.label}>{t(locale, "share.role")}</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["staff", "viewer"] as Role[]).map((r) => (
              <Pressable key={r} onPress={() => setRole(r)} accessibilityRole="radio" accessibilityState={{ checked: role === r }}
                style={{ flex: 1, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: role === r ? c.primary : c.lineStrong, backgroundColor: role === r ? c.primarySoft : c.surface }}>
                <Text style={ui.label}>{t(locale, r === "staff" ? "share.staff" : "share.viewer")}</Text>
                <Text style={[ui.muted, { fontSize: 13, lineHeight: 18 }]}>{t(locale, r === "staff" ? "share.staffHelp" : "share.viewerHelp")}</Text>
              </Pressable>
            ))}
          </View>
          <Button title={t(locale, "share.invite")} onPress={invite} busy={busy} disabled={!email.includes("@")} />
        </>
      ) : <Button ghost title={t(locale, "share.leave")} onPress={leave} />}
    </View>
  );
}
