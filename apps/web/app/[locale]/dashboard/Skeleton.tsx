import { Logo } from "../../components/Icons";

/** Grey shapes in place of the content while it loads. */
export function ListSkeleton({ hero = false }: { hero?: boolean }) {
  return (
    <div aria-hidden="true">
      {hero && <div className="skel" style={{ height: 196, borderRadius: 24, marginBottom: 20 }} />}
      <div className="skel-list">
        {[62, 44, 70, 52, 58].map((w, i) => (
          <div key={i} className="skel-row">
            <span className="skel" style={{ width: 40, height: 40, borderRadius: "50%" }} />
            <span style={{ flex: 1 }}><span className="skel" style={{ width: `${w}%`, height: 14 }} /><span className="skel" style={{ width: `${w / 2}%`, height: 11, marginTop: 8 }} /></span>
            <span className="skel" style={{ width: 64, height: 16 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The whole app before we know who is signed in. */
export function AppSkeleton({ label, name }: { label: string; name: string }) {
  return (
    <div className="app">
      <p className="sr-only" role="status">{label}</p>
      <aside className="sidebar" aria-hidden="true"><div className="skel" style={{ height: 36, width: 130 }} /><div className="skel" style={{ height: 46 }} /><div className="skel" style={{ height: 200 }} /></aside>
      <main className="main"><div className="logo" style={{ height: 48, marginBottom: 14 }}><Logo />{name}</div><ListSkeleton hero /></main>
    </div>
  );
}
