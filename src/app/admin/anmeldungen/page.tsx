import type { Metadata } from "next";
import Link from "next/link";
import { formatFee, fullName, getCurrentEvent, paymentCode } from "@/lib/event";
import { amountDue, listRegistrations, type PaymentState } from "@/lib/registrations";
import { requireAdmin } from "@/lib/session";
import { deleteRegistrationAction, setPaymentStatusAction } from "../actions";
import styles from "../page.module.css";

export const metadata: Metadata = { title: "Anmeldungen – Admin" };
export const dynamic = "force-dynamic";

type Filter = "alle" | PaymentState;

const FILTER_LABELS: Record<Filter, string> = {
  alle: "Alle",
  offen: "Beitrag offen",
  bezahlt: "Bezahlt",
  befreit: "Beitragsfrei",
};

function guestSummary(adults: number, children: number): string {
  const parts = [adults > 0 ? `${adults} Erw.` : null, children > 0 ? `${children} ${children === 1 ? "Kind" : "Kinder"}` : null];
  const text = parts.filter((part) => part !== null).join(", ");
  return text || "–";
}

const dateFormat = new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeZone: "Europe/Berlin" });

type RegistrationsPageProps = {
  searchParams: Promise<{ status?: string }>;
};

export default async function RegistrationsPage({ searchParams }: RegistrationsPageProps) {
  const admin = await requireAdmin();
  const { status } = await searchParams;
  const filter: Filter = status === "offen" || status === "bezahlt" || status === "befreit" ? status : "alle";
  const eventRow = await getCurrentEvent();
  const entries = await listRegistrations(eventRow.id);
  const visible = filter === "alle" ? entries : entries.filter((entry) => entry.paymentState === filter);

  return (
    <section className={styles.abschnitt} aria-labelledby="anmeldungen-titel">
      <div className={styles.kopfzeile}>
        <h2 id="anmeldungen-titel">Alle Anmeldungen</h2>
        <a href="/admin/export" className="knopf knopf-zweit knopf-klein">
          Als CSV herunterladen
        </a>
      </div>
      <nav className={styles.filter} aria-label="Nach Bezahlstatus filtern">
        {(["alle", "offen", "bezahlt", "befreit"] as const).map((option) => (
          <Link
            key={option}
            href={option === "alle" ? "/admin/anmeldungen" : `/admin/anmeldungen?status=${option}`}
            aria-current={filter === option ? "page" : undefined}
          >
            {FILTER_LABELS[option]}
          </Link>
        ))}
      </nav>
      <div className={styles.scroller}>
        <table className={`tabelle ${styles.karten}`}>
          <thead>
            <tr>
              <th scope="col">Code</th>
              <th scope="col">Name</th>
              <th scope="col">E-Mail</th>
              <th scope="col">Aktiv</th>
              <th scope="col">Turnier</th>
              <th scope="col">Hilft als</th>
              <th scope="col">Begleitung</th>
              <th scope="col">Angemeldet</th>
              <th scope="col">Beitrag</th>
              <th scope="col">
                <span className="visually-hidden">Entfernen</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((entry) => (
              <tr key={entry.id}>
                <td data-label="Code" className={styles.code}>{paymentCode(entry.id)}</td>
                <td data-label="Name">
                  {fullName(entry.firstName, entry.nickname)}
                  {!entry.showPublicly && <span className="leise"> (anonym)</span>}
                </td>
                <td data-label="E-Mail">
                  <a href={`mailto:${entry.email}`}>{entry.email}</a>
                </td>
                <td data-label="Aktiv">
                  {entry.activeFrom ?? ""}
                  {entry.activeFrom !== null ? `–${entry.activeTo ?? "heute"}` : ""}
                </td>
                <td data-label="Turnier">{entry.playsTournament ? entry.positions.join(", ") : "–"}</td>
                <td data-label="Hilft als">{entry.helperRoleLabels.join(", ") || "–"}</td>
                <td data-label="Begleitung">{guestSummary(entry.guestAdults, entry.guestChildren)}</td>
                <td data-label="Angemeldet">{dateFormat.format(entry.createdAt)}</td>
                <td data-label="Beitrag">
                  {entry.paymentState === "befreit" ? (
                    <span className="marke marke-gruen" title={entry.exemptingRoleLabels.join(", ")}>
                      Beitragsfrei
                    </span>
                  ) : (
                    <form action={setPaymentStatusAction.bind(null, entry.id, entry.paymentState !== "bezahlt")}>
                      <button
                        type="submit"
                        className={`marke ${entry.paymentState === "bezahlt" ? "marke-gruen" : "marke-offen"} ${styles.statusKnopf}`}
                        title={entry.paymentState === "bezahlt" ? "Wieder auf offen setzen" : "Als bezahlt markieren"}
                      >
                        {entry.paymentState === "bezahlt"
                          ? `Bezahlt (${formatFee(amountDue(eventRow.feeCents, entry).totalCents)})`
                          : `Offen: ${formatFee(amountDue(eventRow.feeCents, entry).totalCents)} – als bezahlt markieren`}
                      </button>
                    </form>
                  )}
                </td>
                <td className={styles.aktion}>
                  {entry.userId !== admin.id && (
                    <details className={styles.loeschen}>
                      <summary>Entfernen</summary>
                      <form action={deleteRegistrationAction.bind(null, entry.userId)}>
                        <p>Anmeldung und Konto von {entry.firstName} endgültig löschen?</p>
                        <button type="submit" className="knopf knopf-gefahr knopf-klein">
                          Endgültig löschen
                        </button>
                      </form>
                    </details>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && <p className="leise">Keine Anmeldungen in dieser Ansicht.</p>}
      </div>
    </section>
  );
}
