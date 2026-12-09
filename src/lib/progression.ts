import { eq } from "drizzle-orm";
import { db } from "@/db";
import { match, type MatchRow, type TeamSource } from "@/db/schema";
import { standings, winnerOf } from "./standings";
import { listTeams } from "./teams";

function resolveSource(
  source: TeamSource,
  matches: MatchRow[],
  groupMembers: (group: number) => number[],
): number | null {
  switch (source.kind) {
    case "team":
      return source.teamId;
    case "group": {
      const games = matches.filter((entry) => entry.phase === "gruppe" && entry.groupIndex === source.group);
      if (games.length === 0 || games.some((entry) => entry.status !== "beendet")) return null;
      return standings(groupMembers(source.group), games)[source.place - 1]?.teamId ?? null;
    }
    case "winner":
    case "loser": {
      const previous = matches.find((entry) => entry.code === source.code);
      if (!previous) return null;
      const winner = winnerOf(previous);
      if (winner === null) return null;
      if (source.kind === "winner") return winner;
      return winner === previous.homeTeamId ? previous.awayTeamId : previous.homeTeamId;
    }
  }
}

export async function advanceTournament(tournamentId: number): Promise<boolean> {
  const [matches, teams] = await Promise.all([
    db.select().from(match).where(eq(match.tournamentId, tournamentId)),
    listTeams(tournamentId),
  ]);
  const groupMembers = (group: number) =>
    teams.filter((entry) => entry.groupIndex === group).map((entry) => entry.id);

  let changed = false;
  let pass = true;
  while (pass) {
    pass = false;
    for (const row of matches) {
      if (row.phase === "gruppe" || row.status !== "geplant") continue;
      const home = resolveSource(row.homeSource, matches, groupMembers);
      const away = resolveSource(row.awaySource, matches, groupMembers);
      if (home === row.homeTeamId && away === row.awayTeamId) continue;
      await db.update(match).set({ homeTeamId: home, awayTeamId: away }).where(eq(match.id, row.id));
      row.homeTeamId = home;
      row.awayTeamId = away;
      changed = true;
      pass = true;
    }
  }
  return changed;
}
