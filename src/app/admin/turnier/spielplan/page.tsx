import type { Metadata } from "next";
import { fullName, getCurrentEvent } from "@/lib/event";
import { distinctPersonLabels, matchTitle, sourceLabel } from "@/lib/match-labels";
import { listRegistrations } from "@/lib/registrations";
import { formatClock, groupLetter, MAX_REFEREE_GAMES, matchKey, refereesPerMatchFor } from "@/lib/schedule";
import { dependencyKeys, listMatches, listMatchReferees, refereePool } from "@/lib/schedule-store";
import { requireAdmin } from "@/lib/session";
import { listTeams } from "@/lib/teams";
import { DIVISION_LABELS } from "@/lib/tournament";
import { ensureTournamentSetup } from "@/lib/tournament-setup";
import { generateScheduleAction, moveMatchAction, redistributeDutiesAction } from "../actions";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Spielplan – Admin" };
export const dynamic = "force-dynamic";

export default async function ScheduleAdminPage() {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const { tournaments, programItems } = await ensureTournamentSetup(eventRow);
  const [teamsByTournament, rows, entries, referees] = await Promise.all([
    Promise.all(tournaments.map((entry) => listTeams(entry.id))),
    listMatches(tournaments.map((entry) => entry.id)),
    listRegistrations(eventRow.id),
    refereePool(eventRow.id),
  ]);
  const assignments = await listMatchReferees(rows.map((row) => row.id));

  const block = programItems.find((item) => item.kind === "turnier");
  const nextItem = block ? programItems[programItems.indexOf(block) + 1] : undefined;
  const teamNames = new Map(teamsByTournament.flat().map((entry) => [entry.id, entry.name]));
  const entryById = new Map(entries.map((entry) => [entry.id, entry]));
  const teamOfPerson = new Map(
    teamsByTournament.flat().flatMap((entry) => entry.memberIds.map((memberId) => [memberId, entry.name] as const)),
  );
  const people = distinctPersonLabels(
    assignments.map((entry) => entry.registrationId),
    (id) => {
      const person = entryById.get(id);
      return person ? fullName(person.firstName, person.nickname) : undefined;
    },
    (id) => teamOfPerson.get(id),
  );
  const tournamentById = new Map(tournaments.map((entry) => [entry.id, entry]));
  const ready = tournaments.filter((_, index) => teamsByTournament[index].length >= 2);
  const missing = tournaments.filter((_, index) => teamsByTournament[index].length < 2);
  const bySequence = [...rows].sort((a, b) => a.sequence - b.sequence);
  const end = rows.length > 0 ? Math.max(...rows.map((row) => row.startMinute + row.durationMinutes)) : null;
  const nextStart = nextItem?.startTime ? Number(nextItem.startTime.slice(0, 2)) * 60 + Number(nextItem.startTime.slice(3)) : null;
  const knownMatches = rows.filter((row) => row.homeTeamId !== null && row.awayTeamId !== null);
  const perMatch = block ? refereesPerMatchFor(block.refereesPerMatch, rows.length, referees?.length ?? 0) : 0;
  const refereeGaps = knownMatches.filter(
    (row) => assignments.filter((entry) => entry.matchId === row.id).length < perMatch,
  ).length;
  const timekeeperGaps = knownMatches.filter((row) => row.timekeeperTeamId === null).length;
  const showDivision = tournaments.length > 1;

  return (
    <>
      <section className={styles.abschnitt} aria-labelledby="plan-titel">
        <div className={styles.kopf}>
          <h2 id="plan-titel">Spielplan</h2>
          {end !== null && block && (
            <span className="leise">
              {rows.length} Spiele auf {block.fieldCount} {block.fieldCount === 1 ? "Feld" : "Feldern"}, {formatClock(rows[0].startMinute)} bis ca.{" "}
              {formatClock(end)} Uhr
            </span>
          )}
        </div>

        {missing.length > 0 && (
          <p className="hinweis">
            {missing.map((entry) => DIVISION_LABELS[entry.division]).join(" und ")}:{" "}
            {missing.length === 1 ? "hat" : "haben"} noch keine zwei Teams. Teile zuerst unter „Teams“ ein.
          </p>
        )}

        {ready.length > 0 && rows.length === 0 && (
          <div className={styles.start}>
            <p>
              Der Plan entsteht aus den Regeln, den Teams und dem Turnierpunkt im Ablauf
              {block?.startTime ? ` (Start ${block.startTime} Uhr)` : " (ohne Uhrzeit wird mit 12:00 Uhr gerechnet)"}.
            </p>
            <form action={generateScheduleAction}>
              <button type="submit" className="knopf">
                Spielplan erstellen
              </button>
            </form>
          </div>
        )}

        {rows.length > 0 && (
          <div className={styles.werkzeuge}>
            {eventRow.tournamentPublishedAt === null && (
              <details className={styles.neu}>
                <summary>Neu erstellen</summary>
                <form action={generateScheduleAction}>
                  <p>Gruppen, Reihenfolge und Dienste werden neu ausgelost. Eure Verschiebungen gehen verloren.</p>
                  <button type="submit" className="knopf knopf-gefahr knopf-klein">
                    Ja, neu erstellen
                  </button>
                </form>
              </details>
            )}
            <form action={redistributeDutiesAction}>
              <button type="submit" className="knopf knopf-zweit knopf-klein">
                Dienste neu verteilen
              </button>
            </form>
          </div>
        )}

        {rows.length > 0 && (
          <div className={styles.hinweise}>
            {end !== null && nextStart !== null && end > nextStart && nextItem && (
              <p className="hinweis">
                Das Turnier endet ca. um {formatClock(end)} Uhr, „{nextItem.title}“ ist für {nextItem.startTime} Uhr geplant.
              </p>
            )}
            {referees === null && (
              <p className="hinweis">
                Es gibt keine Helferrolle „Schiedsrichter“. Lege sie unter „Einstellungen“ an, dann verteilt der Plan die
                Spiele auf die Freiwilligen.
              </p>
            )}
            {block && referees !== null && referees.length > 0 && perMatch < block.refereesPerMatch && (
              <p className="hinweis">
                Es pfeift 1 Schiedsrichter pro Spiel. Für {block.refereesPerMatch} müsste bei {referees.length}{" "}
                Freiwilligen jeder mehr als {MAX_REFEREE_GAMES} Spiele übernehmen.
              </p>
            )}
            {referees !== null && refereeGaps > 0 && (
              <p className="hinweis">
                Bei {refereeGaps} {refereeGaps === 1 ? "Spiel" : "Spielen"} fehlen Schiedsrichter. Es haben sich{" "}
                {referees.length} gemeldet.
              </p>
            )}
            {timekeeperGaps > 0 && (
              <p className="hinweis">Bei {timekeeperGaps} Spielen konnte kein Team für die Zeitnahme eingeteilt werden.</p>
            )}
          </div>
        )}

        {tournaments.map((entry, index) => {
          const groups = [...new Set(teamsByTournament[index].map((teamEntry) => teamEntry.groupIndex))]
            .filter((group): group is number => group !== null)
            .sort((a, b) => a - b);
          if (groups.length === 0 || rows.length === 0) return null;
          return (
            <div key={entry.id} className={styles.gruppen}>
              {groups.map((group) => (
                <div key={group}>
                  <h3>
                    {showDivision ? `${DIVISION_LABELS[entry.division]}, ` : ""}Gruppe {groupLetter(group)}
                  </h3>
                  <p>
                    {teamsByTournament[index]
                      .filter((teamEntry) => teamEntry.groupIndex === group)
                      .map((teamEntry) => teamEntry.name)
                      .join(", ")}
                  </p>
                </div>
              ))}
            </div>
          );
        })}

        {rows.length > 0 && (
          <ol className={styles.plan}>
            {rows.map((row) => {
              const tournament = tournamentById.get(row.tournamentId);
              const position = bySequence.findIndex((candidate) => candidate.id === row.id);
              const before = bySequence[position - 1];
              const after = bySequence[position + 1];
              const canMoveUp = before !== undefined && !dependencyKeys(row, bySequence).includes(matchKey(before.tournamentId, before.code));
              const canMoveDown = after !== undefined && !dependencyKeys(after, bySequence).includes(matchKey(row.tournamentId, row.code));
              const refs = assignments.filter((entry) => entry.matchId === row.id).map((entry) => people.get(entry.registrationId) ?? "?");
              const known = row.homeTeamId !== null && row.awayTeamId !== null;
              return (
                <li key={row.id}>
                  <div className={styles.zeit}>
                    <span className={styles.uhr}>{formatClock(row.startMinute)}</span>
                    {block && block.fieldCount > 1 && <span className={styles.feld}>Feld {row.field}</span>}
                  </div>
                  <div className={styles.spiel}>
                    <span className={styles.runde}>
                      {showDivision && tournament && <span className="marke">{DIVISION_LABELS[tournament.division]}</span>}
                      {matchTitle(row, tournament?.format === "jeder_gegen_jeden")}, {row.durationMinutes} min
                    </span>
                    <span className={styles.paarung}>
                      {row.homeTeamId !== null ? (teamNames.get(row.homeTeamId) ?? "?") : sourceLabel(row.homeSource, teamNames)}
                      <span className={styles.gegen}>–</span>
                      {row.awayTeamId !== null ? (teamNames.get(row.awayTeamId) ?? "?") : sourceLabel(row.awaySource, teamNames)}
                    </span>
                    <span className={styles.dienste}>
                      {known ? (
                        <>
                          Schiri: {refs.length > 0 ? refs.join(", ") : "fehlt"}. Zeitnahme:{" "}
                          {row.timekeeperTeamId !== null ? (teamNames.get(row.timekeeperTeamId) ?? "?") : "fehlt"}.
                        </>
                      ) : (
                        "Dienste werden vergeben, sobald die Teams feststehen."
                      )}
                    </span>
                  </div>
                  <div className={styles.verschieben}>
                    <form action={moveMatchAction.bind(null, row.id, "hoch")}>
                      <button type="submit" className="knopf knopf-zweit knopf-klein" disabled={!canMoveUp} aria-label="Früher">
                        ↑
                      </button>
                    </form>
                    <form action={moveMatchAction.bind(null, row.id, "runter")}>
                      <button type="submit" className="knopf knopf-zweit knopf-klein" disabled={!canMoveDown} aria-label="Später">
                        ↓
                      </button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </>
  );
}
