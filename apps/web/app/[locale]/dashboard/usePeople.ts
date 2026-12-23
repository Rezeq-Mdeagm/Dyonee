"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accountPeople, t, type Locale } from "@dyonee/core";

/** Who recorded an entry, by user id. Empty when one person works in the account alone: then there is nothing to tell apart. */
export function usePeople(db: SupabaseClient, accountId: string, locale: Locale): Record<string, string> {
  const [people, setPeople] = useState<Record<string, string>>({});
  useEffect(() => {
    accountPeople(db, accountId).then((list) => {
      const members = list.filter((p) => p.user_id);
      setPeople(members.length > 1 ? Object.fromEntries(members.map((p) => [p.user_id!, p.is_me ? t(locale, "act.you") : p.email])) : {});
    }, () => null); // nice to know, never in the way
  }, [db, accountId, locale]);
  return people;
}
