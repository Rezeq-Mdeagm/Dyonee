import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LOCALES, appName, formatMoney, isLocale, t } from "@dyonee/core";
import { SiteHeader } from "../components/SiteHeader";
import type { Locale } from "@dyonee/core";
import { IconBell, IconChart, IconGlobe, IconList, IconCheck } from "../components/Icons";

// Example names for the illustration, in each language.
const SAMPLE_NAMES: Record<Locale, [string, string, string]> = {
  ar: ["يوسف", "نور", "خالد"],
  he: ["יוסי", "נועה", "דניאל"],
  en: ["Yousef", "Noa", "Khaled"],
  ru: ["Андрей", "Мария", "Олег"],
};

/** Tells search engines that the four home pages are one page in four languages. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { alternates: { canonical: `/${locale}`, languages: Object.fromEntries(LOCALES.map((l) => [l, `/${l}`])) } };
}

export default async function Landing({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const m = (v: number) => formatMoney(v, "ILS", locale);
  const features = [
    { icon: <IconList />, title: "landing.f1Title", body: "landing.f1Body" },
    { icon: <IconBell />, title: "landing.f2Title", body: "landing.f2Body" },
    { icon: <IconChart />, title: "landing.f3Title", body: "landing.f3Body" },
    { icon: <IconGlobe />, title: "landing.f4Title", body: "landing.f4Body" },
  ] as const;

  return (
    <div className="shell">
      <SiteHeader locale={locale} />
      <main>
        <section className="hero-grid">
          <div>
            <h1>{t(locale, "web.heroTitle")}</h1>
            <p className="lead">{t(locale, "web.heroBody")}</p>
            <div className="cta-row">
              <Link className="btn btn-primary" href={`/${locale}/auth?mode=signup`}>{t(locale, "auth.signUp")}</Link>
              <Link className="btn btn-ghost" href={`/${locale}/auth`}>{t(locale, "auth.signIn")}</Link>
            </div>
            <p className="muted" style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 6 }}><IconCheck size={16} /> {t(locale, "landing.free")}</p>
          </div>

          {/* Illustration of the app, built in HTML so it follows the language and theme. */}
          <div className="mock" aria-hidden="true">
            <div className="card hero" style={{ borderRadius: 22 }}>
              <div className="kpi-label">{t(locale, "home.customersOweYou")}</div>
              <div className="kpi-value num">{m(1842000)}</div>
              <div className="chips" style={{ marginTop: 10 }}>
                <span className="chip ok">{t(locale, "dash.collectedThisMonth")}: {m(931000)}</span>
              </div>
            </div>
            {SAMPLE_NAMES[locale].map((n, idx) => {
              const [a, st, label] = [
                [124000, "overdue", t(locale, "home.overdueDays", { count: 6 })],
                [68000, "soon", t(locale, "home.dueTomorrow")],
                [41500, "ok", t(locale, "status.ok")],
              ][idx]!;
              return (
              <div className="mock-row" key={n}>
                <span className="avatar">{n.slice(0, 1)}</span>
                <span style={{ flex: 1 }}><b>{n}</b><br /><span className={`chip ${st}`}>{label}</span></span>
                <b className="num">{m(Number(a))}</b>
              </div>
              );
            })}
          </div>
        </section>

        <section className="features">
          {features.map((f) => (
            <div className="card feature" key={f.title}>
              <div className="ficon">{f.icon}</div>
              <h3>{t(locale, f.title)}</h3>
              <p className="muted" style={{ margin: 0 }}>{t(locale, f.body)}</p>
            </div>
          ))}
        </section>

        <section className="split">
          <div className="card">
            <span className="chip soon">{t(locale, "landing.forShops")}</span>
            <h2 style={{ marginTop: 12 }}>{t(locale, "mode.shop")}</h2>
            <p className="muted">{t(locale, "onb.shopDesc")}</p>
          </div>
          <div className="card">
            <span className="chip ok">{t(locale, "landing.forPeople")}</span>
            <h2 style={{ marginTop: 12 }}>{t(locale, "mode.personal")}</h2>
            <p className="muted">{t(locale, "onb.personalDesc")}</p>
          </div>
        </section>
      </main>
      <footer className="footer">
        <span>© 2026 {appName(locale)}</span>
        <span>{t(locale, "brand.tagline")}</span>
      </footer>
    </div>
  );
}
