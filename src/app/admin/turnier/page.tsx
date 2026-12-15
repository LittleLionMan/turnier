import type { Metadata } from "next";
import { getCurrentEvent } from "@/lib/event";
import { listRegistrations } from "@/lib/registrations";
import { requireAdmin } from "@/lib/session";
import { DIVISION_LABELS } from "@/lib/tournament";
import { diversePlayers, ensureTournamentSetup, playerPool, playersWithoutGender } from "@/lib/tournament-setup";
import { deleteProgramItemAction, moveProgramItemAction } from "./actions";
import { ProgramItemForm, TournamentRulesForm } from "./TournamentForms";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Turnier – Admin" };
export const dynamic = "force-dynamic";

export default async function TournamentAdminPage() {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const [{ programItems, tournaments }, entries] = await Promise.all([
    ensureTournamentSetup(eventRow),
    listRegistrations(eventRow.id),
  ]);
  const missingGender = eventRow.genderEnabled ? playersWithoutGender(entries) : 0;
  const diverse = eventRow.genderEnabled
    ? diversePlayers(entries).filter((entry) => entry.assignedDivision === null).length
    : 0;

  return (
    <>
      <section className={styles.abschnitt} aria-labelledby="ablauf-titel">
        <h2 id="ablauf-titel">Ablauf am Turniertag</h2>
        <p className="leise">
          Die Programmpunkte erscheinen später auf der Turnierseite. Der Punkt „Turnier“ ist fest, dort laufen alle Spiele.
        </p>
        <ol className={styles.ablauf}>
          {programItems.map((item, index) => (
            <li key={item.id} className={item.kind === "turnier" ? styles.turnierPunkt : undefined}>
              <span className={styles.uhrzeit}>{item.startTime ?? "–"}</span>
              <div className={styles.inhalt}>
                <span className={styles.titel}>{item.title}</span>
                {item.kind === "turnier" && (
                  <span className="leise">
                    {item.fieldCount} {item.fieldCount === 1 ? "Spielfeld" : "Spielfelder"}, {item.gapMinutes} min Pause
                    zwischen den Spielen, bis zu {item.refereesPerMatch} Schiedsrichter pro Spiel
                  </span>
                )}
                {item.description && <p className={styles.beschreibung}>{item.description}</p>}
                <div className={styles.aktionen}>
                  <form action={moveProgramItemAction.bind(null, item.id, "hoch")}>
                    <button type="submit" className="knopf knopf-zweit knopf-klein" disabled={index === 0} aria-label={`${item.title} nach oben`}>
                      ↑
                    </button>
                  </form>
                  <form action={moveProgramItemAction.bind(null, item.id, "runter")}>
                    <button
                      type="submit"
                      className="knopf knopf-zweit knopf-klein"
                      disabled={index === programItems.length - 1}
                      aria-label={`${item.title} nach unten`}
                    >
                      ↓
                    </button>
                  </form>
                  <details className={styles.bearbeiten}>
                    <summary>Bearbeiten</summary>
                    <ProgramItemForm
                      itemId={item.id}
                      isTournament={item.kind === "turnier"}
                      initialValues={{
                        startTime: item.startTime ?? "",
                        title: item.title,
                        description: item.description ?? "",
                        fieldCount: String(item.fieldCount),
                        gapMinutes: String(item.gapMinutes),
                        refereesPerMatch: String(item.refereesPerMatch),
                      }}
                    />
                  </details>
                  {item.kind !== "turnier" && (
                    <details className={styles.entfernen}>
                      <summary>Löschen</summary>
                      <form action={deleteProgramItemAction.bind(null, item.id)}>
                        <button type="submit" className="knopf knopf-gefahr knopf-klein">
                          „{item.title}“ löschen
                        </button>
                      </form>
                    </details>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
        <details className={styles.neu}>
          <summary className="knopf knopf-zweit">Programmpunkt hinzufügen</summary>
          <ProgramItemForm />
        </details>
      </section>

      {(missingGender > 0 || diverse > 0) && (
        <div className={`hinweis ${styles.abschnitt}`}>
          {missingGender > 0 && (
            <p>
              {missingGender === 1
                ? "1 Spieler hat noch kein Geschlecht angegeben und wird erst eingeteilt, wenn er es nachholt."
                : `${missingGender} Spieler haben noch kein Geschlecht angegeben und werden erst eingeteilt, wenn sie es nachholen.`}{" "}
              Beim Freischalten des Geschlechtsfelds wurden sie per Mail darum gebeten.
            </p>
          )}
          {diverse > 0 && (
            <p>
              {diverse === 1 ? "1 Spieler hat „divers“ gewählt" : `${diverse} Spieler haben „divers“ gewählt`} und{" "}
              {diverse === 1 ? "ist" : "sind"} noch keinem Turnier zugeordnet. Das geht unter „Teams“.
            </p>
          )}
        </div>
      )}

      {tournaments.map((entry) => (
        <section key={entry.id} className={styles.abschnitt} aria-labelledby={`regeln-${entry.id}`}>
          <h2 id={`regeln-${entry.id}`}>
            {tournaments.length > 1 ? `Regeln ${DIVISION_LABELS[entry.division]}` : "Turnierregeln"}
          </h2>
          <TournamentRulesForm
            tournamentId={entry.id}
            pool={playerPool(entries, entry.division)}
            initialValues={{
              format: entry.format,
              minTeamSize: String(entry.minTeamSize),
              groupCount: String(entry.groupCount),
              advancePerGroup: String(entry.advancePerGroup),
              thirdPlaceMatch: entry.thirdPlaceMatch ? "on" : "",
              ...Object.fromEntries(
                Object.entries(entry.phaseTimes).flatMap(([phase, time]) => [
                  [`${phase}_halves`, String(time.halves)],
                  [`${phase}_halfMinutes`, String(time.halfMinutes)],
                  [`${phase}_halftimeMinutes`, String(time.halftimeMinutes)],
                ]),
              ),
            }}
          />
        </section>
      ))}
    </>
  );
}
