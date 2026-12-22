"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { avatarTone, photoUrls } from "@dyonee/core";
import { supabase } from "../../../lib/supabase";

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

export function usePhotoUrl(path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (!path) { setUrl(null); return; }
    requestPhoto(path).then((u) => { if (live) setUrl(u); });
    return () => { live = false; };
  }, [path]);
  return url;
}

/** A round picture of the customer, or their first letter. */
export function Avatar({ name, photo, size = 40, style }: { name: string; photo?: string | null; size?: number; style?: CSSProperties }) {
  const url = usePhotoUrl(photo);
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [url]);
  // A plain <img>: the picture is already small, and its private link changes every hour, so Next couldn't keep a copy of it.
  /* eslint-disable @next/next/no-img-element */
  return (
    <span className={`avatar tone-${avatarTone(name)}`} aria-hidden="true" style={{ width: size, height: size, fontSize: Math.round(size * 0.42), overflow: "hidden", ...style }}>
      {url && !broken
        ? <img src={url} alt="" width={size} height={size} loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={() => setBroken(true)} />
        : name.trim().slice(0, 1).toUpperCase() || "?"}
    </span>
  );
}

/** Shrink a picked image to a small square JPEG so uploads stay fast. */
export async function squareJpeg(file: File, size = 320): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(size, side);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("image"))), "image/jpeg", 0.85));
}
