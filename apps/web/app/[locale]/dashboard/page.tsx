import { notFound } from "next/navigation";
import { daysOverdue, formatMoney, isLocale, t } from "@dyonee/core";
import { TopBar } from "../TopBar";
import { sampleCustomers } from "../../../lib/sample";

export default async function Dashboard({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const money = (v: number) => formatMoney(v, "ILS", locale);
  const total = sampleCustomers.reduce((s, c) => s + c.balance, 0);
  const overdue = sampleCustomers.filter((c) => c.status === "overdue").reduce((s, c) => s + c.balance, 0);

  return (
    <div className="shell">
      <TopBar locale={locale} path="/dashboard" />
      <h1>{t(locale, "dash.overview")}</h1>
      <div className="kpis">
        <div className="card dark"><div className="kpi-label">{t(locale, "dash.totalOutstanding")}</div><div className="kpi-value">{money(total)}</div></div>
        <div className="card"><div className="kpi-label">{t(locale, "home.overdue")}</div><div className="kpi-value" style={{ color: "var(--overdue)" }}>{money(overdue)}</div></div>
        <div className="card"><div className="kpi-label">{t(locale, "dash.collectedThisMonth")}</div><div className="kpi-value" style={{ color: "var(--paid)" }}>{money(931000)}</div></div>
      </div>
      <section className="card">
        <h2>{t(locale, "nav.customers")}</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">{t(locale, "nav.customers")}</th>
                <th scope="col">☎</th>
                <th scope="col" className="num">₪</th>
                <th scope="col">{t(locale, "home.overdue")}</th>
              </tr>
            </thead>
            <tbody>
              {sampleCustomers.map((c) => {
                const late = daysOverdue({ dueDate: c.due, status: "open" });
                return (
                  <tr key={c.phone}>
                    <th scope="row">{c.name}</th>
                    <td dir="ltr" style={{ textAlign: "start" }}>{c.phone}</td>
                    <td className="num">{money(c.balance)}</td>
                    <td>
                      <span className={`chip ${c.status}`}>
                        {late > 0 ? t(locale, "home.overdueDays", { count: late }) : c.due}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
