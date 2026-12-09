import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentEvent } from "@/lib/event";
import { publicationChecklist } from "@/lib/publication";
import { requireAdmin } from "@/lib/session";
import { publishTournamentAction, unpublishTournamentAction } from "../actions";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Freigabe – Admin" };
export const dynamic = "force-dynamic";

const dateFormat = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Berlin",
});

export default async function PublicationPage() {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const checklist = await publicationChecklist(eventRow);
  const ready = checklist.every((item) => item.done);
  const publishedAt = eventRow.tournamentPublishedAt;

  return (
    <section className={styles.abschnitt} aria-labelledby="freigabe-titel">
      <h2 id="freigabe-titel">Freigabe</h2>

      {publishedAt ? (
        <div className={styles.status}>
          <p>
            <span className="marke marke-gruen">Freigegeben</span> seit {dateFormat.format(publishedAt)} Uhr. Alle
            Angemeldeten sehen die <Link href="/turnier">Turnierseite</Link>, die Spieler haben ihre Teammail bekommen.
          </p>
          <p className="leise">
            Teams neu würfeln und den Spielplan neu erstellen geht jetzt nicht mehr. Spieler verschieben und einzelne
            Spiele verschieben geht weiterhin.
          </p>
          <details className={styles.zurueck}>
            <summary>Freigabe zurücknehmen</summary>
            <form action={unpublishTournamentAction}>
              <p>
                Die Turnierseite ist dann wieder nur für Admins sichtbar. Bei einer neuen Freigabe gehen die Teammails
                erneut raus.
              </p>
              <button type="submit" className="knopf knopf-gefahr knopf-klein">
                Ja, zurücknehmen
              </button>
            </form>
          </details>
        </div>
      ) : (
        <>
          <p className="leise">
            Bis zur Freigabe sehen nur Admins die <Link href="/turnier">Turnierseite</Link>. Mit der Freigabe sehen alle
            Angemeldeten Teams, Spielplan und Tabelle, und jeder Spieler bekommt eine Mail mit seinem Team und der
            Aufforderung zur Kapitänswahl.
          </p>
          <ul className={styles.liste}>
            {checklist.map((item) => (
              <li key={item.label} className={item.done ? styles.erledigt : styles.offen}>
                <span aria-hidden="true">{item.done ? "✓" : "✗"}</span>
                <span>
                  {item.label}
                  {item.detail && <span className="leise"> {item.detail}</span>}
                </span>
              </li>
            ))}
          </ul>
          <form action={publishTournamentAction}>
            <button type="submit" className="knopf" disabled={!ready}>
              Turnier freigeben und Mails senden
            </button>
          </form>
          {!ready && <p className="feld-hilfe">Freigeben geht, sobald alle Punkte erledigt sind.</p>}
        </>
      )}
    </section>
  );
}
