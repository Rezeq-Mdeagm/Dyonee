"use client";

import { useEffect } from "react";
import { Trouble } from "../components/Trouble";

/** Something on the page crashed. Without this the whole screen goes white. */
export default function Broken({ error }: { error: Error }) {
  useEffect(() => { console.error("Dyonee:", error); }, [error]);
  // A full reload also helps when a new version came out while the page was open and its old files are gone.
  return <Trouble title="page.broken" body="page.brokenBody" onRetry={() => window.location.reload()} />;
}
