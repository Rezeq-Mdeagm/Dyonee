import { notFound } from "next/navigation";
import { isLocale } from "@dyonee/core";
import { SiteHeader } from "../../components/SiteHeader";
import { PRIVACY, PRIVACY_EMAIL } from "./text";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return isLocale(locale) ? { title: PRIVACY[locale].title } : {};
}

/** Google sign-in and the app stores link here, so the address has to stay /<language>/privacy. */
export default async function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const text = PRIVACY[locale];
  return (
    <div className="shell">
      <SiteHeader locale={locale} />
      <main className="legal">
        <h1>{text.title}</h1>
        <p className="muted">{text.updated}</p>
        <p>{text.intro}</p>
        {text.sections.map((s) => (
          <section key={s.title}>
            <h2>{s.title}</h2>
            {s.body.map((p) => <p key={p}>{p}</p>)}
          </section>
        ))}
        <p><a href={`mailto:${PRIVACY_EMAIL}`} dir="ltr">{PRIVACY_EMAIL}</a></p>
      </main>
    </div>
  );
}
