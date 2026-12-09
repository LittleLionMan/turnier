import type { EventRow, MatchRow, ProgramItemRow, TournamentRow } from "@/db/schema";
import { getCurrentEvent } from "./event";
import { listRegistrations, type RegistrationDetails } from "./registrations";
import { listMatches, listMatchReferees } from "./schedule-store";
import { requireUser, isAdminEmail } from "./session";
import { listTeams, type TeamWithMembers } from "./teams";
import { ensureTournamentSetup } from "./tournament-setup";

export type TournamentAccess = {
  eventRow: EventRow;
  userId: string;
  admin: boolean;
  allowed: boolean;
};

export function isTournamentPublished(eventRow: EventRow): boolean {
  return eventRow.tournamentPublishedAt !== null;
}

export async function tournamentAccess(): Promise<TournamentAccess> {
  const sessionUser = await requireUser();
  const eventRow = await getCurrentEvent();
  const admin = isAdminEmail(sessionUser.email);
  return { eventRow, userId: sessionUser.id, admin, allowed: admin || isTournamentPublished(eventRow) };
}

export type TournamentView = {
  programItems: ProgramItemRow[];
  tournaments: { row: TournamentRow; teams: TeamWithMembers[] }[];
  matches: MatchRow[];
  referees: { matchId: number; registrationId: number }[];
  people: Map<number, RegistrationDetails>;
  teamNames: Map<number, string>;
  me: RegistrationDetails | null;
  myTeam: TeamWithMembers | null;
};

export async function loadTournamentView(access: TournamentAccess): Promise<TournamentView> {
  const { programItems, tournaments } = await ensureTournamentSetup(access.eventRow);
  const [teams, matches, entries] = await Promise.all([
    Promise.all(tournaments.map((entry) => listTeams(entry.id))),
    listMatches(tournaments.map((entry) => entry.id)),
    listRegistrations(access.eventRow.id),
  ]);
  const referees = await listMatchReferees(matches.map((entry) => entry.id));
  const me = entries.find((entry) => entry.userId === access.userId) ?? null;
  const allTeams = teams.flat();
  return {
    programItems,
    tournaments: tournaments.map((row, index) => ({ row, teams: teams[index] })),
    matches,
    referees,
    people: new Map(entries.map((entry) => [entry.id, entry])),
    teamNames: new Map(allTeams.map((entry) => [entry.id, entry.name])),
    me,
    myTeam: me ? (allTeams.find((entry) => entry.memberIds.includes(me.id)) ?? null) : null,
  };
}
