import { avatarTone, formatMoney, t, type Locale } from "@dyonee/core";

/** Example names for the pictures of the app, in each language. */
export const SAMPLE_NAMES: Record<Locale, [string, string, string]> = {
  ar: ["يوسف", "نور", "خالد"],
  he: ["יוסי", "נועה", "דניאל"],
  en: ["Yousef", "Noa", "Khaled"],
  ru: ["Андрей", "Мария", "Олег"],
};

/** A small picture of the app: what is owed, and three customers. For looks only. */
export function AppMock({ locale }: { locale: Locale }) {
  const m = (v: number) => formatMoney(v, "ILS", locale);
  const rows = [
    [124000, "overdue", t(locale, "home.overdueDays", { count: 6 })],
    [68000, "soon", t(locale, "home.dueTomorrow")],
    [41500, "ok", t(locale, "status.ok")],
  ] as const;
  return (
    <div className="mock" aria-hidden="true">
      <div className="money solo">
        <div className="money-label">{t(locale, "home.customersOweYou")}</div>
        <div className="money-value num">{m(1842000)}</div>
        <div className="money-bar"><span className="late" style={{ flexGrow: 28 }} /><span className="fine" style={{ flexGrow: 72 }} /></div>
        <div className="money-note">{t(locale, "dash.collectedThisMonth")}: <b className="num good">{m(931000)}</b></div>
      </div>
      <div className="list">
        {SAMPLE_NAMES[locale].map((n, i) => (
          <div className="row-btn" key={n}>
            <span className={`avatar tone-${avatarTone(n)}`}>{n.slice(0, 1)}</span>
            <span className="row-main"><span className="row-name">{n}</span><span className="row-sub"><span className={`state ${rows[i]![1]}`}>{rows[i]![2]}</span></span></span>
            <span className="row-amount num">{m(rows[i]![0])}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
