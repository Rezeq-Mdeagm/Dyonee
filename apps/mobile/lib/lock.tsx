import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, View } from "react-native";
import { Text } from "../components/Text";
import * as SecureStore from "expo-secure-store";
import * as LocalAuthentication from "expo-local-authentication";
import { t } from "@dyonee/core";
import { useApp } from "./app";
import { IconLock } from "../components/Icons";
import { Button } from "../components/Button";

const KEY = "app_lock";
// Coming back within this time (e.g. after picking a photo) doesn't ask again.
const GRACE_MS = 60_000;

interface LockState { enabled: boolean; setEnabled: (on: boolean) => Promise<"ok" | "none" | "cancel"> }
const Ctx = createContext<LockState>({ enabled: false, setEnabled: async () => "cancel" as const });
export const useLock = () => useContext(Ctx);

async function unlock(prompt: string) {
  const res = await LocalAuthentication.authenticateAsync({ promptMessage: prompt, disableDeviceFallback: false });
  return res.success;
}

/** Asks for fingerprint, face or the phone PIN when Dyonee opens, if the person turned it on in Settings. */
export function LockGate({ children }: { children: ReactNode }) {
  const { c, ui, locale } = useApp();
  const [enabled, setEnabledState] = useState(false);
  const [locked, setLocked] = useState<boolean | null>(null);
  const awaySince = useRef<number | null>(null);
  const asking = useRef(false);

  const tryUnlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try { if (await unlock(t(locale, "lock.unlock"))) setLocked(false); } finally { asking.current = false; }
  }, [locale]);

  useEffect(() => {
    SecureStore.getItemAsync(KEY).then((v) => {
      const on = v === "1";
      setEnabledState(on);
      setLocked(on);
      if (on) tryUnlock();
    }).catch(() => setLocked(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (!enabled) return;
      if (s === "background") awaySince.current = Date.now();
      if (s === "active" && awaySince.current && !asking.current && Date.now() - awaySince.current > GRACE_MS) {
        awaySince.current = null;
        setLocked(true);
        tryUnlock();
      }
    });
    return () => sub.remove();
  }, [enabled, tryUnlock]);

  const setEnabled = useCallback(async (on: boolean): Promise<"ok" | "none" | "cancel"> => {
    if (on) {
      const level = await LocalAuthentication.getEnrolledLevelAsync();
      if (level === LocalAuthentication.SecurityLevel.NONE) return "none";
      asking.current = true;
      const ok = await unlock(t(locale, "lock.toggle")).finally(() => { asking.current = false; });
      if (!ok) return "cancel";
    }
    await SecureStore.setItemAsync(KEY, on ? "1" : "0");
    setEnabledState(on);
    return "ok";
  }, [locale]);

  return (
    <Ctx.Provider value={{ enabled, setEnabled }}>
      {children}
      {locked !== false && (
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg, alignItems: "center", justifyContent: "center", padding: 32, gap: 16 }}>
          {locked && (
            <>
              <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center" }}>
                <IconLock color={c.primary} size={38} />
              </View>
              <Text style={[ui.h2, { textAlign: "center" }]}>{t(locale, "lock.locked")}</Text>
              <Button title={t(locale, "lock.unlock")} onPress={tryUnlock} />
            </>
          )}
        </View>
      )}
    </Ctx.Provider>
  );
}
