import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { captainVote, registration, team, teamMember, tournament, user } from "@/db/schema";
import { isAdminEmail } from "./session";
import { appUrl, sendMail } from "./mail";

export function requiredVotes(memberCount: number): number {
  return Math.max(1, Math.ceil(memberCount / 2));
}

export type VoteResult = "ok" | "gewaehlt" | "geschlossen" | "ungueltig";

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
      return "gewaehlt";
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

export async function nameTaken(teamId: number, eventId: number, name: string): Promise<boolean> {
  const others = await db
    .select({ name: team.name })
    .from(team)
    .innerJoin(tournament, eq(tournament.id, team.tournamentId))
    .where(and(eq(tournament.eventId, eventId), ne(team.id, teamId)));
  return others.some((other) => other.name.trim().toLowerCase() === name.trim().toLowerCase());
}

export async function sendCaptainMail(registrationId: number): Promise<void> {
  const [captain] = await db
    .select({ email: user.email, firstName: registration.firstName, teamName: team.name })
    .from(registration)
    .innerJoin(user, eq(user.id, registration.userId))
    .innerJoin(team, eq(team.captainId, registration.id))
    .where(eq(registration.id, registrationId));
  if (!captain) return;

  await sendMail({
    to: captain.email,
    subject: `Du bist Kapitän von ${captain.teamName} – Ehemaligenturnier SC Münster 08`,
    text: [
      `Hallo ${captain.firstName},`,
      "",
      `dein Team hat dich zum Kapitän von ${captain.teamName} gewählt. Glückwunsch!`,
      "",
      "Neben den üblichen Aufgaben hast du zwei organisatorische Privilegien und Pflichten:",
      "- Teamnamen festlegen: Den Namen eures Teams kannst nur du auf eurer Teamseite ändern. Gib hier ruhig jedem Machtkomplex nach und ignoriere den Input deines Teams nach Belieben.",
      "- Zeitnahme organisieren: Euer Team besetzt bei einigen anderen Spielen das Kampfgericht. Sorg bitte dafür, dass von euch immer jemand dieser Aufgabe nachkommt. Welche Spiele das sind, steht auf eurer Teamseite.",
      "",
      `Zu deinem Team: ${appUrl("/turnier/mein-team")}`,
      "",
      "Sportliche Grüße",
      "Das Orga-Team",
    ].join("\n"),
  });
}
