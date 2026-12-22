"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * Open panels and questions, the top one last. Each has its own step in the browser history, so the Back button
 * (and Android's back gesture) closes the top one instead of leaving the app.
 */
interface Layer { id: number; box: HTMLElement; close: () => void; locked: () => boolean }
const layers: Layer[] = [];
let lastId = 0;
/** Steps that Overlay itself takes back after a panel was closed another way; they must not close the next panel. */
let ownSteps = 0;
let gone: number[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

const stepId = () => (history.state as { layer?: number } | null)?.layer;

/** Panels closed with a button leave their history step behind. Take those back together, a moment later. */
function dropSteps() {
  timer = null;
  const steps = gone.includes(stepId() ?? -1) ? gone.length : 0;
  gone = [];
  if (steps) { ownSteps++; history.go(-steps); }
}

/** For going to another page while panels close with it, as when signing out: a step back at that moment would cancel the way there. */
export function forgetSteps() {
  if (timer) clearTimeout(timer);
  timer = null;
  gone = [];
}

function onBack() {
  if (ownSteps) { ownSteps--; return; }
  const top = layers[layers.length - 1];
  if (!top || stepId() === top.id) return;
  // Busy saving: stay, and put the step back.
  if (top.locked()) { history.pushState({ layer: top.id }, ""); return; }
  top.close();
}

const FOCUSABLE = "a[href], button:not(:disabled), input:not(:disabled):not([hidden]), select:not(:disabled), textarea:not(:disabled), [tabindex='0']";

function onKey(e: KeyboardEvent) {
  const top = layers[layers.length - 1];
  if (!top) return;
  if (e.key === "Escape") { e.stopPropagation(); if (!top.locked()) top.close(); return; }
  if (e.key !== "Tab") return;
  const items = [...top.box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
  const first = items[0], last = items[items.length - 1];
  if (!first || !last) { e.preventDefault(); return; }
  const at = document.activeElement;
  if (!top.box.contains(at)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
}

/** The dark layer behind a panel ("end": from the side) or a question ("center"). The panel itself goes inside. */
export function Overlay({ children, onClose, place = "center", locked = false, keepOnPress = false, style }: {
  children: ReactNode; onClose: () => void; place?: "center" | "end";
  /** saving: can't be closed right now */
  locked?: boolean;
  /** pressing next to it doesn't close it, for a form with something typed in it */
  keepOnPress?: boolean;
  style?: CSSProperties;
}) {
  const box = useRef<HTMLDivElement>(null);
  const now = useRef({ onClose, locked });
  now.current = { onClose, locked };
  const pressedHere = useRef(false);
  // What was in use before, to go back to. Read while drawing: right after that, a field in the panel takes the focus.
  const opener = useRef(typeof document === "undefined" ? null : document.activeElement);

  useEffect(() => {
    // Already gone when it was in a panel that this one takes the place of; that one just gave the focus back.
    const before = (opener.current?.isConnected ? opener.current : document.activeElement) as HTMLElement | null;
    const layer: Layer = { id: ++lastId, box: box.current!, close: () => now.current.onClose(), locked: () => now.current.locked };
    if (layers.length === 0) {
      window.addEventListener("popstate", onBack);
      document.addEventListener("keydown", onKey, true);
      // The page behind stays where it is. The gap keeps it from jumping where the scroll bar was.
      const gap = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = "hidden";
      if (gap > 0) document.body.style.paddingInlineEnd = `${gap}px`;
    }
    layers.push(layer);
    // A panel that takes the place of one that just closed uses its step too.
    if (gone.includes(stepId() ?? -1)) { gone = gone.filter((x) => x !== stepId()); history.replaceState({ layer: layer.id }, ""); }
    else history.pushState({ layer: layer.id }, "");
    if (!layer.box.contains(document.activeElement)) (layer.box.firstElementChild as HTMLElement | null)?.focus({ preventScroll: true });
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      gone.push(layer.id);
      timer ??= setTimeout(dropSteps, 0);
      if (layers.length === 0) {
        // Not at once: taking back the history steps still has to be recognized as our own.
        setTimeout(() => { if (layers.length === 0) window.removeEventListener("popstate", onBack); }, 300);
        document.removeEventListener("keydown", onKey, true);
        document.body.style.overflow = "";
        document.body.style.paddingInlineEnd = "";
      }
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div ref={box} className={`overlay${place === "center" ? " center" : ""}`} style={style}
      // Only a press that both starts and ends on the dark layer closes it. Selecting text and letting go outside doesn't.
      onPointerDown={(e) => { pressedHere.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (pressedHere.current && e.target === e.currentTarget && !locked && !keepOnPress) onClose(); }}>
      {children}
    </div>
  );
}
