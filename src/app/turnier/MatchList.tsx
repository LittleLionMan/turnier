import type { MatchRow } from "@/db/schema";
import { displayName } from "@/lib/event";
import { distinctPersonLabels, matchTitle, sourceLabel } from "@/lib/match-labels";
import { formatClock } from "@/lib/schedule";
import { DIVISION_LABELS } from "@/lib/tournament";
import type { TournamentView } from "@/lib/tournament-view";
import { MatchClock } from "@/components/MatchClock";
import styles from "./turnier.module.css";

type MatchListProps = {
  view: TournamentView;
  matches: MatchRow[];
  showDuties?: boolean;
  highlightOwn?: boolean;
};

function teamLabel(view: TournamentView, teamId: number | null, fallback: MatchRow["homeSource"]): string {
  return teamId !== null ? (view.teamNames.get(teamId) ?? "?") : sourceLabel(fallback, view.teamNames);
}

export function MatchList({ view, matches, showDuties = true, highlightOwn = true }: MatchListProps) {
  const tournaments = new Map(view.tournaments.map((entry) => [entry.row.id, entry.row]));
  const block = view.programItems.find((item) => item.kind === "turnier");
  const myTeamId = view.myTeam?.id ?? null;
  const serverNow = new Date().toISOString();
  const teamOfPerson = new Map(
    view.tournaments.flatMap((entry) =>
      entry.teams.flatMap((team) => team.memberIds.map((memberId) => [memberId, team.name] as const)),
    ),
  );
  const refereeNames = distinctPersonLabels(
    view.referees.map((entry) => entry.registrationId),
    (id) => {
      const person = view.people.get(id);
      return person ? displayName(person.firstName, person.nickname) : undefined;
    },
    (id) => teamOfPerson.get(id),
  );

  if (matches.length === 0) return <p className="leise">Keine Spiele.</p>;

  return (
    <ol className={styles.spiele}>
      {matches.map((row) => {
        const tournament = tournaments.get(row.tournamentId);
        const mine = highlightOwn && myTeamId !== null && (row.homeTeamId === myTeamId || row.awayTeamId === myTeamId);
        const refs = view.referees
          .filter((entry) => entry.matchId === row.id)
          .map((entry) => refereeNames.get(entry.registrationId) ?? "?");
        const sevenMeters =
          row.homeSevenMeters !== null && row.awaySevenMeters !== null
            ? ` (7 m ${row.homeSevenMeters}:${row.awaySevenMeters})`
            : "";
        return (
          <li key={row.id} className={mine ? styles.meins : undefined} data-status={row.status}>
            <div className={styles.zeit}>
              <span className={styles.uhr}>{formatClock(row.startMinute)}</span>
              {block && block.fieldCount > 1 && <span className={styles.feld}>Feld {row.field}</span>}
            </div>
            <div className={styles.spiel}>
              <span className={styles.runde}>
                {view.tournaments.length > 1 && tournament && <span className="marke">{DIVISION_LABELS[tournament.division]}</span>}
                {row.status === "laeuft" && (
                  <>
                    <span className={styles.live}>Live</span>
                    <MatchClock
                      className={styles.liveUhr}
                      clockSeconds={row.clockSeconds}
                      runningSince={row.clockRunningSince?.toISOString() ?? null}
                      serverNow={serverNow}
                      half={row.half}
                      halfMinutes={tournament?.phaseTimes[row.phase].halfMinutes ?? row.durationMinutes}
                    />
                  </>
                )}
                {matchTitle(row, tournament?.format === "jeder_gegen_jeden")}
              </span>
              <span className={styles.paarung}>
                <span className={row.homeTeamId === myTeamId ? styles.eigenes : undefined}>
                  {teamLabel(view, row.homeTeamId, row.homeSource)}
                </span>
                <span className={styles.stand}>
                  {row.status === "geplant" ? "–" : `${row.homeGoals}:${row.awayGoals}`}
                </span>
                <span className={row.awayTeamId === myTeamId ? styles.eigenes : undefined}>
                  {teamLabel(view, row.awayTeamId, row.awaySource)}
                </span>
              </span>
              {sevenMeters && <span className={styles.dienste}>Nach 7‑m-Werfen{sevenMeters}</span>}
              {showDuties && row.homeTeamId !== null && row.awayTeamId !== null && (
                <span className={styles.dienste}>
                  Schiri: {refs.length > 0 ? refs.join(", ") : "offen"}. Zeitnahme:{" "}
                  {row.timekeeperTeamId !== null ? (view.teamNames.get(row.timekeeperTeamId) ?? "?") : "offen"}.
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
