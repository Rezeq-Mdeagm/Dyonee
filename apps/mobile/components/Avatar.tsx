import { useEffect, useState } from "react";
import { Image, Text, View, type ViewStyle } from "react-native";
import { photoUrls } from "@dyonee/core";
import { supabase } from "../lib/supabase";

// Rows ask for their photo at the same moment; gather them into one request.
let pending: { path: string; done: (url: string | null) => void }[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
function requestPhoto(path: string): Promise<string | null> {
  return new Promise((done) => {
    pending.push({ path, done });
    if (timer) return;
    timer = setTimeout(async () => {
      const batch = pending; pending = []; timer = null;
      const urls = supabase ? await photoUrls(supabase, batch.map((b) => b.path)).catch(() => ({} as Record<string, string>)) : {};
      for (const b of batch) b.done(urls[b.path] ?? null);
    }, 0);
  });
}

/** A round picture of the customer, or their first letter. */
export function Avatar({ name, photo, size = 42, bg, color, style }: { name: string; photo?: string | null; size?: number; bg: string; color: string; style?: ViewStyle }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (!photo) { setUrl(null); return; }
    requestPhoto(photo).then((u) => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [photo]);
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: "center", justifyContent: "center", overflow: "hidden" }, style]}>
      {url
        ? <Image source={{ uri: url }} style={{ width: size, height: size }} accessibilityIgnoresInvertColors />
        : <Text style={{ fontWeight: "700", color, fontSize: Math.round(size * 0.38) }}>{name.trim().slice(0, 1).toUpperCase() || "?"}</Text>}
    </View>
  );
}
