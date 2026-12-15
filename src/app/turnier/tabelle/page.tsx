import type { Metadata } from "next";
import { groupLetter } from "@/lib/schedule";
import { standings } from "@/lib/standings";
import { DIVISION_LABELS, PHASE_LABELS } from "@/lib/tournament";
import { loadTournamentView, tournamentAccess } from "@/lib/tournament-view";
import { MatchList } from "../MatchList";
import styles from "../turnier.module.css";

export const metadata: Metadata = { title: "Tabelle" };
export const dynamic = "force-dynamic";

export default async function StandingsPage() {
  const access = await tournamentAccess();
  if (!access.allowed) return null;
  const view = await loadTournamentView(access);
  const myTeamId = view.myTeam?.id ?? null;

  return (
    <>
      {view.tournaments.map(({ row, teams }) => {
        const matches = view.matches.filter((entry) => entry.tournamentId === row.id);
        const groupMatches = matches.filter((entry) => entry.phase === "gruppe");
        const koMatches = matches.filter((entry) => entry.phase !== "gruppe");
        const groups =
          row.format === "gruppen_ko"
            ? [...new Set(teams.map((entry) => entry.groupIndex))].filter((group): group is number => group !== null).sort()
            : row.format === "jeder_gegen_jeden"
              ? [null]
              : [];
        const prefix = view.tournaments.length > 1 ? `${DIVISION_LABELS[row.division]}: ` : "";
        if (matches.length === 0) return null;

        return (
          <section key={row.id} className={styles.abschnitt} aria-label={DIVISION_LABELS[row.division]}>
            {groups.length > 0 && (
              <div className={styles.gruppenphase}>
                {groups.map((group) => {
                  const members = teams.filter((entry) => group === null || entry.groupIndex === group);
                  const table = standings(
                    members.map((entry) => entry.id),
                    groupMatches.filter((entry) => group === null || entry.groupIndex === group),
                  );
                  return (
                    <div key={group ?? "alle"} className={styles.tabelleBlock}>
                      <h2>{prefix}{group === null ? "Tabelle" : `Gruppe ${groupLetter(group)}`}</h2>
                      <div className={styles.scroller}>
                        <table className={`tabelle ${styles.tabelle}`}>
                          <thead>
                            <tr>
                              <th scope="col">Platz</th>
                              <th scope="col">Team</th>
                              <th scope="col" title="Spiele">Sp</th>
                              <th scope="col" title="Siege">S</th>
                              <th scope="col" title="Unentschieden">U</th>
                              <th scope="col" title="Niederlagen">N</th>
                              <th scope="col">Tore</th>
                              <th scope="col" title="Tordifferenz">Diff</th>
                              <th scope="col" title="Punkte">Pkt</th>
                            </tr>
                          </thead>
                          <tbody>
                            {table.map((entry, index) => (
                              <tr key={entry.teamId} className={entry.teamId === myTeamId ? styles.meins : undefined}>
                                <td>{index + 1}.</td>
                                <th scope="row">{view.teamNames.get(entry.teamId)}</th>
                                <td>{entry.played}</td>
                                <td>{entry.won}</td>
                                <td>{entry.drawn}</td>
                                <td>{entry.lost}</td>
                                <td>
                                  {entry.goalsFor}:{entry.goalsAgainst}
                                </td>
                                <td>{entry.goalsFor - entry.goalsAgainst > 0 ? "+" : ""}{entry.goalsFor - entry.goalsAgainst}</td>
                                <td className={styles.punkte}>{entry.points}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
                <p className="feld-hilfe">
                  2 Punkte für einen Sieg, 1 für ein Unentschieden. Bei Gleichstand entscheiden der direkte Vergleich, dann
                  die Tordifferenz, dann die geschossenen Tore.
                </p>
              </div>
            )}

            {koMatches.length > 0 && (
              <div className={styles.tabelleBlock}>
                <h2>{prefix}K.‑o.-Runde</h2>
                {[...new Set(koMatches.map((entry) => entry.phase))].map((phase) => (
                  <div key={phase} className={styles.koRunde}>
                    <h3>{PHASE_LABELS[phase]}</h3>
                    <MatchList
                      view={view}
                      matches={koMatches.filter((entry) => entry.phase === phase)}
                      showDuties={false}
                    />
                  </div>
                ))}
                <p className="feld-hilfe">
                  Unentschieden werden per 7‑m-Werfen entschieden. Die Paarungen stehen fest, sobald die Runde davor
                  gespielt ist.
                </p>
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}
