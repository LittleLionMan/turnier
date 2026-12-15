import { asc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { captainVote, match, team, teamMember, tournament, type TeamRow } from "@/db/schema";
import { TEAM_NAME_PREFIX } from "./tournament";

export type TeamWithMembers = TeamRow & { memberIds: number[] };

export async function listTeams(tournamentId: number): Promise<TeamWithMembers[]> {
  const teams = await db.select().from(team).where(eq(team.tournamentId, tournamentId)).orderBy(asc(team.number));
  if (teams.length === 0) return [];
  const members = await db
    .select()
    .from(teamMember)
    .where(
      inArray(
        teamMember.teamId,
        teams.map((entry) => entry.id),
      ),
    );
  return teams.map((entry) => ({
    ...entry,
    memberIds: members.filter((member) => member.teamId === entry.id).map((member) => member.registrationId),
  }));
}

export async function replaceTeams(tournamentId: number, teams: number[][]): Promise<void> {
  const memberIds = teams.flat();
  await db.transaction(async (tx) => {
    const [owner] = await tx
      .select({ division: tournament.division })
      .from(tournament)
      .where(eq(tournament.id, tournamentId));
    const prefix = TEAM_NAME_PREFIX[owner?.division ?? "gemischt"];
    await tx.delete(match).where(eq(match.tournamentId, tournamentId));
    await tx.delete(team).where(eq(team.tournamentId, tournamentId));
    if (memberIds.length > 0) await tx.delete(teamMember).where(inArray(teamMember.registrationId, memberIds));
    for (const [index, members] of teams.entries()) {
      const [created] = await tx
        .insert(team)
        .values({ tournamentId, number: index + 1, name: `${prefix} ${index + 1}` })
        .returning({ id: team.id });
      if (members.length > 0) {
        await tx.insert(teamMember).values(members.map((registrationId) => ({ registrationId, teamId: created.id })));
      }
    }
  });
}

export async function releaseCaptaincy(registrationId: number): Promise<void> {
  await db
    .update(team)
    .set({ captainId: null, captainElectedAt: null })
    .where(eq(team.captainId, registrationId));
  await db
    .delete(captainVote)
    .where(or(eq(captainVote.voterId, registrationId), eq(captainVote.candidateId, registrationId)));
}

export async function moveMember(registrationId: number, teamId: number | null): Promise<void> {
  const [current] = await db.select().from(teamMember).where(eq(teamMember.registrationId, registrationId));
  if (current?.teamId === teamId) return;
  await releaseCaptaincy(registrationId);
  if (teamId === null) {
    await db.delete(teamMember).where(eq(teamMember.registrationId, registrationId));
    return;
  }
  await db
    .insert(teamMember)
    .values({ registrationId, teamId })
    .onConflictDoUpdate({ target: teamMember.registrationId, set: { teamId } });
}
