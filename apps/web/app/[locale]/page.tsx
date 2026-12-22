import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LOCALES, appName, formatMoney, isLocale, t } from "@dyonee/core";
import { SiteHeader } from "../components/SiteHeader";
import { AppMock, SAMPLE_NAMES } from "../components/AppMock";
import { IconCheck } from "../components/Icons";

/** Tells search engines that the four home pages are one page in four languages. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { alternates: { canonical: `/${locale}`, languages: Object.fromEntries(LOCALES.map((l) => [l, `/${l}`])) } };
}

export default async function Landing({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const m = (v: number) => formatMoney(v, "ILS", locale);
  const [first, second] = SAMPLE_NAMES[locale];
  const steps = [["landing.s1Title", "landing.s1Body"], ["landing.s2Title", "landing.s2Body"], ["landing.s3Title", "landing.s3Body"]] as const;

  return (
    <>
      <div className="lp-top">
        <div className="shell">
          <SiteHeader locale={locale} />
          <section className="lp-hero">
            <div>
              <h1>{t(locale, "web.heroTitle")}</h1>
              <p className="lead">{t(locale, "web.heroBody")}</p>
              <div className="cta-row">
                <Link className="btn btn-gold btn-lg" href={`/${locale}/auth?mode=signup`}>{t(locale, "auth.signUp")}</Link>
                <Link className="btn btn-line btn-lg" href={`/${locale}/auth`}>{t(locale, "auth.signIn")}</Link>
              </div>
              <p className="lp-free"><IconCheck size={16} /> {t(locale, "landing.free")}</p>
            </div>
            {/* Drawn in HTML, so it follows the language and the light or dark look. */}
            <AppMock locale={locale} />
          </section>
        </div>
      </div>

      <main className="shell">
        <section className="lp-section">
          <h2>{t(locale, "landing.howTitle")}</h2>
          <ol className="lp-steps">
            {steps.map(([title, body]) => <li key={title}><h3>{t(locale, title)}</h3><p>{t(locale, body)}</p></li>)}
          </ol>
        </section>

        <section className="lp-section lp-bento">
          <article className="lp-tile wide">
            <div><h3>{t(locale, "landing.f2Title")}</h3><p>{t(locale, "landing.f2Body")}</p></div>
            <div className="lp-chat" aria-hidden="true">
              <p>{t(locale, "reminder.message", { name: first, from: t(locale, "landing.sampleShop"), amount: m(124000) })}<span>10:24 ✓✓</span></p>
            </div>
          </article>
          <article className="lp-tile">
            <div><h3>{t(locale, "landing.f3Title")}</h3><p>{t(locale, "landing.f3Body")}</p></div>
            <div className="lp-bars" aria-hidden="true">{[[62, 40], [48, 52], [70, 58], [44, 66], [52, 84]].map(([a, b], i) => <span key={i}><i style={{ height: `${a}%` }} /><i style={{ height: `${b}%` }} /></span>)}</div>
          </article>
          <article className="lp-tile">
            <div><h3>{t(locale, "landing.f1Title")}</h3><p>{t(locale, "landing.f1Body")}</p></div>
            <ul className="lp-ledger" aria-hidden="true">
              <li><span>{t(locale, "debt.charge")}</span><b className="plus num">+{m(38000)}</b></li>
              <li><span>{t(locale, "debt.payment")}</span><b className="minus num">−{m(20000)}</b></li>
              <li><span>{second}</span><b className="num">{m(68000)}</b></li>
            </ul>
          </article>
          <article className="lp-tile wide">
            <div><h3>{t(locale, "landing.f4Title")}</h3><p>{t(locale, "landing.f4Body")}</p></div>
            <p className="lp-langs" aria-hidden="true"><span lang="ar">ديوني</span><span lang="he">חובות</span><span lang="en">Debts</span><span lang="ru">Долги</span></p>
          </article>
        </section>

        <section className="lp-section lp-who">
          <div><h3>{t(locale, "landing.forShops")}</h3><p>{t(locale, "onb.shopDesc")}</p></div>
          <div><h3>{t(locale, "landing.forPeople")}</h3><p>{t(locale, "onb.personalDesc")}</p></div>
        </section>

        <section className="lp-end">
          <div><h2>{t(locale, "landing.ctaTitle")}</h2><p>{t(locale, "landing.ctaBody")}</p></div>
          <Link className="btn btn-gold btn-lg" href={`/${locale}/auth?mode=signup`}>{t(locale, "auth.signUp")}</Link>
        </section>

        <footer className="footer">
          <span>© 2026 {appName(locale)}</span>
          <span>{t(locale, "brand.tagline")}</span>
        </footer>
      </main>
    </>
  );
}
