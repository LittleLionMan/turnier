import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { programItem, tournament, type Division, type EventRow, type ProgramItemRow, type TournamentRow } from "@/db/schema";
import type { RegistrationDetails } from "./registrations";
import { activeDivisions } from "./tournament";

export type TournamentSetup = {
  programItems: ProgramItemRow[];
  tournaments: TournamentRow[];
};

export async function ensureTournamentSetup(eventRow: EventRow): Promise<TournamentSetup> {
  const divisions = activeDivisions(eventRow.genderEnabled);
  await db
    .insert(tournament)
    .values(divisions.map((division) => ({ eventId: eventRow.id, division })))
    .onConflictDoNothing();

  const existingItems = await db.select().from(programItem).where(eq(programItem.eventId, eventRow.id));
  if (!existingItems.some((item) => item.kind === "turnier")) {
    await db.insert(programItem).values({
      eventId: eventRow.id,
      position: existingItems.length,
      startTime: eventRow.startTime,
      title: "Turnier",
      kind: "turnier",
    });
  }

  const [programItems, allTournaments] = await Promise.all([
    db.select().from(programItem).where(eq(programItem.eventId, eventRow.id)).orderBy(asc(programItem.position), asc(programItem.id)),
    db.select().from(tournament).where(eq(tournament.eventId, eventRow.id)),
  ]);
  return {
    programItems,
    tournaments: divisions.flatMap((division) => allTournaments.filter((entry) => entry.division === division)),
  };
}

export type PlayerPool = {
  players: number;
  goalkeepers: number;
};

export function divisionOf(entry: RegistrationDetails, genderEnabled: boolean): Division | null {
  if (!genderEnabled) return "gemischt";
  if (entry.gender === "maennlich") return "herren";
  if (entry.gender === "weiblich") return "damen";
  if (entry.gender === "divers") return entry.assignedDivision === "gemischt" ? null : entry.assignedDivision;
  return null;
}

function inDivision(entry: RegistrationDetails, division: Division): boolean {
  return divisionOf(entry, division !== "gemischt") === division;
}

export function playerPool(entries: RegistrationDetails[], division: Division): PlayerPool {
  const players = entries.filter((entry) => entry.playsTournament && inDivision(entry, division));
  return {
    players: players.length,
    goalkeepers: players.filter((entry) => entry.positions.includes("Torwart")).length,
  };
}

export function playersWithoutGender(entries: RegistrationDetails[]): number {
  return entries.filter((entry) => entry.playsTournament && entry.gender === null).length;
}

export function diversePlayers(entries: RegistrationDetails[]): RegistrationDetails[] {
  return entries.filter((entry) => entry.playsTournament && entry.gender === "divers");
}
