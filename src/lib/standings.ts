import type { MatchRow } from "@/db/schema";

export type StandingRow = {
  teamId: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
};

type Result = Pick<MatchRow, "homeTeamId" | "awayTeamId" | "homeGoals" | "awayGoals" | "status">;

function finished(results: Result[], teamIds: Set<number>): (Result & { homeTeamId: number; awayTeamId: number })[] {
  return results.filter(
    (entry): entry is Result & { homeTeamId: number; awayTeamId: number } =>
      entry.status === "beendet" &&
      entry.homeTeamId !== null &&
      entry.awayTeamId !== null &&
      teamIds.has(entry.homeTeamId) &&
      teamIds.has(entry.awayTeamId),
  );
}

function tally(teamIds: number[], results: Result[]): Map<number, StandingRow> {
  const rows = new Map(
    teamIds.map((teamId) => [
      teamId,
      { teamId, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
    ]),
  );
  for (const entry of finished(results, new Set(teamIds))) {
    const home = rows.get(entry.homeTeamId);
    const away = rows.get(entry.awayTeamId);
    if (!home || !away) continue;
    home.played += 1;
    away.played += 1;
    home.goalsFor += entry.homeGoals;
    home.goalsAgainst += entry.awayGoals;
    away.goalsFor += entry.awayGoals;
    away.goalsAgainst += entry.homeGoals;
    if (entry.homeGoals > entry.awayGoals) {
      home.won += 1;
      away.lost += 1;
      home.points += 2;
    } else if (entry.homeGoals < entry.awayGoals) {
      away.won += 1;
      home.lost += 1;
      away.points += 2;
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
    }
  }
  return rows;
}

function compareOverall(a: StandingRow, b: StandingRow): number {
  return (
    b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) || b.goalsFor - a.goalsFor
  );
}

export function standings(teamIds: number[], results: Result[]): StandingRow[] {
  const overall = tally(teamIds, results);
  const byPoints = new Map<number, StandingRow[]>();
  for (const row of overall.values()) byPoints.set(row.points, [...(byPoints.get(row.points) ?? []), row]);

  return [...byPoints.entries()]
    .sort(([a], [b]) => b - a)
    .flatMap(([, tied]) => {
      if (tied.length === 1) return tied;
      const direct = tally(
        tied.map((row) => row.teamId),
        results,
      );
      return [...tied].sort((a, b) => {
        const directA = direct.get(a.teamId);
        const directB = direct.get(b.teamId);
        if (directA && directB) {
          const byDirect =
            directB.points - directA.points ||
            directB.goalsFor - directB.goalsAgainst - (directA.goalsFor - directA.goalsAgainst);
          if (byDirect !== 0) return byDirect;
        }
        return compareOverall(a, b);
      });
    });
}

export function winnerOf(entry: Pick<MatchRow, "homeTeamId" | "awayTeamId" | "homeGoals" | "awayGoals" | "homeSevenMeters" | "awaySevenMeters" | "status">): number | null {
  if (entry.status !== "beendet" || entry.homeTeamId === null || entry.awayTeamId === null) return null;
  if (entry.homeGoals !== entry.awayGoals) return entry.homeGoals > entry.awayGoals ? entry.homeTeamId : entry.awayTeamId;
  if (entry.homeSevenMeters === null || entry.awaySevenMeters === null || entry.homeSevenMeters === entry.awaySevenMeters) return null;
  return entry.homeSevenMeters > entry.awaySevenMeters ? entry.homeTeamId : entry.awayTeamId;
}
