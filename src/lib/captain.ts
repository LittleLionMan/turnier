import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { captainVote, registration, team, teamMember, tournament, user } from "@/db/schema";
import { isAdminEmail } from "./session";

export function requiredVotes(memberCount: number): number {
  return Math.max(1, Math.ceil(memberCount / 2));
}

export type VoteResult = "ok" | "geschlossen" | "ungueltig";

export async function castVote(eventId: number, voterId: number, candidateId: number | null): Promise<VoteResult> {
  return db.transaction(async (tx) => {
    const [membership] = await tx
      .select({ teamId: teamMember.teamId })
      .from(teamMember)
      .innerJoin(team, eq(team.id, teamMember.teamId))
      .innerJoin(tournament, eq(tournament.id, team.tournamentId))
      .where(and(eq(teamMember.registrationId, voterId), eq(tournament.eventId, eventId)));
    if (!membership) return "ungueltig";

    const [locked] = await tx
      .select({ captainId: team.captainId })
      .from(team)
      .where(eq(team.id, membership.teamId))
      .for("update");
    if (!locked || locked.captainId !== null) return "geschlossen";

    if (candidateId === null) {
      await tx.delete(captainVote).where(eq(captainVote.voterId, voterId));
      return "ok";
    }

    const members = await tx
      .select({ id: teamMember.registrationId, email: user.email })
      .from(teamMember)
      .innerJoin(registration, eq(registration.id, teamMember.registrationId))
      .innerJoin(user, eq(user.id, registration.userId))
      .where(eq(teamMember.teamId, membership.teamId));
    const candidate = members.find((member) => member.id === candidateId);
    if (!candidate || isAdminEmail(candidate.email)) return "ungueltig";

    await tx
      .insert(captainVote)
      .values({ voterId, candidateId, teamId: membership.teamId })
      .onConflictDoUpdate({ target: captainVote.voterId, set: { candidateId, teamId: membership.teamId } });

    const [tally] = await tx
      .select({ votes: sql<number>`count(*)::int` })
      .from(captainVote)
      .where(
        and(
          eq(captainVote.teamId, membership.teamId),
          eq(captainVote.candidateId, candidateId),
          inArray(
            captainVote.voterId,
            members.map((member) => member.id),
          ),
        ),
      );
    if ((tally?.votes ?? 0) >= requiredVotes(members.length)) {
      await tx
        .update(team)
        .set({ captainId: candidateId, captainElectedAt: new Date() })
        .where(eq(team.id, membership.teamId));
    }
    return "ok";
  });
}

export async function teamVotes(teamId: number): Promise<{ voterId: number; candidateId: number }[]> {
  return db
    .select({ voterId: captainVote.voterId, candidateId: captainVote.candidateId })
    .from(captainVote)
    .where(eq(captainVote.teamId, teamId));
}

export async function nameTaken(teamId: number, tournamentId: number, name: string): Promise<boolean> {
  const others = await db
    .select({ name: team.name })
    .from(team)
    .where(and(eq(team.tournamentId, tournamentId), ne(team.id, teamId)));
  return others.some((other) => other.name.trim().toLowerCase() === name.trim().toLowerCase());
}
