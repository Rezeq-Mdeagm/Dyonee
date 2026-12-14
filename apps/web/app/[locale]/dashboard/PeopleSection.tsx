"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accountPeople, cancelInvite, emailHasAccount, errorText, inviteMember, myKnownPeople, removeMember, setMemberRole, t, type AccountRow, type Locale, type Person } from "@dyonee/core";
import { ConfirmDialog } from "./ConfirmDialog";

type Role = "staff" | "viewer";

/** Who can open this account, and (for the owner) adding, changing and removing people. */
export function PeopleSection({ db, locale, account, toast, onLeft }: {
  db: SupabaseClient; locale: Locale; account: AccountRow; toast: (m: string) => void; onLeft: () => Promise<void>;
}) {
  const owner = account.role === "owner";
  const [people, setPeople] = useState<Person[] | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("staff");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invited, setInvited] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Person | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [known, setKnown] = useState<string[]>([]);
  const [exists, setExists] = useState<boolean | null>(null);

  // People from my other accounts, offered while typing.
  useEffect(() => { if (owner) myKnownPeople(db).then(setKnown).catch(() => null); }, [db, owner]);

  // Once a full email is typed, say whether it has a Dyonee account (exact match only, to keep other people's emails private).
  useEffect(() => {
    setExists(null);
    const clean = email.trim().toLowerCase();
    if (!owner || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(clean)) return;
    const timer = setTimeout(() => { emailHasAccount(db, account.id, clean).then(setExists).catch(() => null); }, 450);
    return () => clearTimeout(timer);
  }, [db, account.id, email, owner]);

  const load = useCallback(async () => {
    try { setPeople(await accountPeople(db, account.id)); } catch (e) { setError(errorText(locale, e)); }
  }, [db, account.id, locale]);
  useEffect(() => { setPeople(null); setInvited(null); load(); }, [load]);

  async function invite(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setInvited(null);
    try {
      const clean = email.trim().toLowerCase();
      const res = await inviteMember(db, account.id, clean, role);
      if (res === "updated") toast(t(locale, "share.updated", { email: clean }));
      else if (res === "invited") toast(t(locale, "share.sentExisting", { email: clean }));
      else setInvited(clean);
      setEmail("");
      await load();
    } catch (err) { setError(errorText(locale, err)); }
    finally { setBusy(false); }
  }

  const roleName = (r: string) => t(locale, r === "owner" ? "share.owner" : r === "viewer" ? "share.viewer" : "share.staff");
  const url = typeof window !== "undefined" ? `${window.location.origin}/${locale}/dashboard` : "";
  const message = (to: string) => t(locale, "share.message", { account: account.name, email: to, url });

  return (
    <section className="card">
      <h2 style={{ fontSize: 18, marginBottom: 6 }}>{t(locale, "share.title")}</h2>
      <p className="muted" style={{ marginTop: 0 }}>{owner ? t(locale, "share.help") : t(locale, "share.onlyOwner")}</p>

      {!people ? <p className="muted">{t(locale, "common.loading")}</p> : (
        <ul className="people">
          {people.map((p) => (
            <li key={p.user_id ?? p.invite_id}>
              <span className="avatar" aria-hidden="true" style={{ width: 34, height: 34, fontSize: 14 }}>{p.email.charAt(0).toUpperCase()}</span>
              <span className="who">
                <span dir="ltr">{p.email}</span>{p.is_me && <span className="muted"> ({t(locale, "share.you")})</span>}
                <br /><span className="muted" style={{ fontSize: 13 }}>{p.invite_id ? `⏳ ${t(locale, "share.waiting")} · ${roleName(p.role)}` : roleName(p.role)}</span>
              </span>
              {owner && p.role !== "owner" && !p.invite_id && (
                <select aria-label={t(locale, "share.role")} value={p.role} onChange={async (e) => {
                  try { await setMemberRole(db, account.id, p.user_id!, e.target.value as Role); toast(t(locale, "toast.saved")); await load(); }
                  catch (err) { setError(errorText(locale, err)); }
                }}>
                  <option value="staff">{t(locale, "share.staff")}</option>
                  <option value="viewer">{t(locale, "share.viewer")}</option>
                </select>
              )}
              {owner && p.invite_id && (
                <a className="btn btn-sm btn-soft" href={`https://wa.me/?text=${encodeURIComponent(message(p.email))}`} target="_blank" rel="noreferrer">{t(locale, "share.tellThem")}</a>
              )}
              {owner && p.role !== "owner" && (
                <button className="btn btn-sm btn-ghost" style={{ color: "var(--overdue)" }} onClick={() => setRemoving(p)}>
                  {p.invite_id ? t(locale, "share.cancelInvite") : t(locale, "share.remove")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {invited && (
        <div className="notice ok" role="status" style={{ flexDirection: "column" }}>
          <span>✓ {t(locale, "share.invited", { email: invited })}</span>
          <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <a className="btn btn-sm btn-primary" href={`https://wa.me/?text=${encodeURIComponent(message(invited))}`} target="_blank" rel="noreferrer">{t(locale, "share.tellThem")} (WhatsApp)</a>
            <button type="button" className="btn btn-sm btn-ghost" onClick={async () => { await navigator.clipboard.writeText(message(invited)); toast("✓"); }}>{t(locale, "hist.copyShort")}</button>
          </span>
        </div>
      )}

      {owner && (
        <form onSubmit={invite}>
          <label className="field">{t(locale, "share.email")}
            <input type="email" required dir="ltr" list="known-people" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@gmail.com" autoComplete="off" />
            <datalist id="known-people">{known.filter((k) => !people?.some((p) => p.email === k)).map((k) => <option key={k} value={k} />)}</datalist>
            {exists === true && <span className="hint" style={{ color: "var(--paid)" }}>{t(locale, "share.hasAccount")}</span>}
            {exists === false && <span className="hint" style={{ color: "var(--soon)" }}>ⓘ {t(locale, "share.noAccount")}</span>}
          </label>
          <div className="role-pick" role="group" aria-label={t(locale, "share.role")}>
            {(["staff", "viewer"] as Role[]).map((r) => (
              <button type="button" key={r} aria-pressed={role === r} onClick={() => setRole(r)}>
                <b>{r === "staff" ? "✏️ " : "👁 "}{t(locale, r === "staff" ? "share.staff" : "share.viewer")}</b>
                <span>{t(locale, r === "staff" ? "share.staffHelp" : "share.viewerHelp")}</span>
              </button>
            ))}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn btn-primary" disabled={busy}>{t(locale, "share.invite")}</button>
        </form>
      )}
      {!owner && (
        <>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn btn-ghost" style={{ color: "var(--overdue)" }} onClick={() => setLeaving(true)}>{t(locale, "share.leave")}</button>
        </>
      )}

      {removing && (
        <ConfirmDialog locale={locale}
          title={removing.invite_id ? t(locale, "share.cancelInvite") : t(locale, "share.removeQ", { email: removing.email })}
          body={t(locale, "share.removeBody")} confirmLabel={removing.invite_id ? t(locale, "share.cancelInvite") : t(locale, "share.remove")}
          cancelLabel={t(locale, "debt.cancel")} onCancel={() => setRemoving(null)}
          onConfirm={async () => {
            if (removing.invite_id) await cancelInvite(db, removing.invite_id);
            else await removeMember(db, account.id, removing.user_id!);
            setRemoving(null); toast(t(locale, "toast.saved")); await load();
          }} />
      )}
      {leaving && (
        <ConfirmDialog locale={locale} title={t(locale, "share.leaveQ", { name: account.name })} body={t(locale, "share.leaveBody")}
          confirmLabel={t(locale, "share.leave")} cancelLabel={t(locale, "debt.cancel")} onCancel={() => setLeaving(false)}
          onConfirm={async () => {
            const { data } = await db.auth.getUser();
            await removeMember(db, account.id, data.user!.id);
            if (localStorage.getItem("dyonee-account") === account.id) localStorage.removeItem("dyonee-account");
            setLeaving(false); await onLeft();
          }} />
      )}
    </section>
  );
}
