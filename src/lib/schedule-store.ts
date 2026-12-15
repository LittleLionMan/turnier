import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { match, matchReferee, team, teamMember, type EventRow, type MatchRow, type TeamSource } from "@/db/schema";
import { getHelperRoles } from "./event";
import { listRegistrations } from "./registrations";
import {
  assignDuties,
  assignTimes,
  interleave,
  matchKey,
  parseClock,
  phaseDuration,
  planTournament,
  seededRandom,
  refereesPerMatchFor,
  type PlannedMatch,
} from "./schedule";
import { listTeams } from "./teams";
import { ensureTournamentSetup } from "./tournament-setup";

export const DEFAULT_START_MINUTE = 12 * 60;
const REFEREE_ROLE = /schiedsrichter|schiri/i;

function teamOf(source: TeamSource): number | null {
  return source.kind === "team" ? source.teamId : null;
}

export async function refereePool(eventId: number): Promise<{ registrationId: number; teamId: number | null }[] | null> {
  const roles = (await getHelperRoles(eventId, false)).filter((role) => REFEREE_ROLE.test(role.label));
  if (roles.length === 0) return null;
  const roleIds = new Set(roles.map((role) => role.id));
  const entries = (await listRegistrations(eventId)).filter((entry) => entry.helperRoleIds.some((id) => roleIds.has(id)));
  if (entries.length === 0) return [];
  const memberships = await db
    .select()
    .from(teamMember)
    .where(
      inArray(
        teamMember.registrationId,
        entries.map((entry) => entry.id),
      ),
    );
  return entries.map((entry) => ({
    registrationId: entry.id,
    teamId: memberships.find((membership) => membership.registrationId === entry.id)?.teamId ?? null,
  }));
}

export async function scheduleTournamentIds(eventRow: EventRow): Promise<number[]> {
  const { tournaments } = await ensureTournamentSetup(eventRow);
  return tournaments.map((entry) => entry.id);
}

export async function listMatches(tournamentIds: number[]): Promise<MatchRow[]> {
  if (tournamentIds.length === 0) return [];
  return db
    .select()
    .from(match)
    .where(inArray(match.tournamentId, tournamentIds))
    .orderBy(asc(match.startMinute), asc(match.field), asc(match.sequence));
}

export async function listMatchReferees(matchIds: number[]): Promise<{ matchId: number; registrationId: number }[]> {
  if (matchIds.length === 0) return [];
  return db.select().from(matchReferee).where(inArray(matchReferee.matchId, matchIds));
}

export async function generateSchedule(eventRow: EventRow, seed: number): Promise<void> {
  const { tournaments, programItems } = await ensureTournamentSetup(eventRow);
  const block = programItems.find((item) => item.kind === "turnier");
  if (!block) return;
  const random = seededRandom(seed);

  const plans = await Promise.all(
    tournaments.map(async (entry) => {
      const teams = await listTeams(entry.id);
      return { tournament: entry, plan: planTournament(entry, teams.map((teamEntry) => teamEntry.id), random) };
    }),
  );
  const ordered = interleave(plans.map((entry) => entry.plan.matches));
  const scheduled = assignTimes(ordered, {
    startMinute: parseClock(block.startTime) ?? DEFAULT_START_MINUTE,
    fieldCount: block.fieldCount,
    gapMinutes: block.gapMinutes,
    lookahead: 6,
  });

  await db.transaction(async (tx) => {
    await tx.delete(match).where(
      inArray(
        match.tournamentId,
        tournaments.map((entry) => entry.id),
      ),
    );
    for (const { tournament: entry, plan } of plans) {
      await tx.update(team).set({ groupIndex: null }).where(eq(team.tournamentId, entry.id));
      for (const [groupIndex, members] of plan.groups.entries()) {
        if (entry.format === "gruppen_ko" && members.length > 0) {
          await tx.update(team).set({ groupIndex }).where(inArray(team.id, members));
        }
      }
    }
    if (scheduled.length > 0) {
      await tx.insert(match).values(
        scheduled.map((entry) => ({
          tournamentId: entry.tournamentId,
          code: entry.code,
          phase: entry.phase,
          groupIndex: entry.groupIndex,
          sequence: entry.sequence,
          field: entry.field,
          startMinute: entry.startMinute,
          durationMinutes: entry.durationMinutes,
          homeSource: entry.home,
          awaySource: entry.away,
          homeTeamId: teamOf(entry.home),
          awayTeamId: teamOf(entry.away),
        })),
      );
    }
  });

  await redistributeDuties(eventRow);
}

export function dependencyKeys(row: MatchRow, all: MatchRow[]): string[] {
  const sameTournament = all.filter((other) => other.tournamentId === row.tournamentId);
  return [row.homeSource, row.awaySource].flatMap((source) => {
    if (source.kind === "winner" || source.kind === "loser") return [matchKey(row.tournamentId, source.code)];
    if (source.kind === "group") {
      return sameTournament.filter((other) => other.phase === "gruppe").map((other) => matchKey(other.tournamentId, other.code));
    }
    return [];
  });
}

function toPlanned(row: MatchRow, all: MatchRow[]): PlannedMatch {
  return {
    key: matchKey(row.tournamentId, row.code),
    tournamentId: row.tournamentId,
    code: row.code,
    phase: row.phase,
    groupIndex: row.groupIndex,
    home: row.homeTeamId !== null ? { kind: "team", teamId: row.homeTeamId } : row.homeSource,
    away: row.awayTeamId !== null ? { kind: "team", teamId: row.awayTeamId } : row.awaySource,
    durationMinutes: row.durationMinutes,
    dependsOn: [...new Set(dependencyKeys(row, all))],
  };
}

export async function retimeSchedule(eventRow: EventRow, order: MatchRow[]): Promise<void> {
  const { programItems } = await ensureTournamentSetup(eventRow);
  const block = programItems.find((item) => item.kind === "turnier");
  if (!block) return;
  const scheduled = assignTimes(
    order.map((row) => toPlanned(row, order)),
    {
      startMinute: parseClock(block.startTime) ?? DEFAULT_START_MINUTE,
      fieldCount: block.fieldCount,
      gapMinutes: block.gapMinutes,
      lookahead: 1,
    },
  );
  await db.transaction(async (tx) => {
    for (const entry of scheduled) {
      const row = order.find((candidate) => matchKey(candidate.tournamentId, candidate.code) === entry.key);
      if (!row) continue;
      await tx
        .update(match)
        .set({ sequence: entry.sequence, field: entry.field, startMinute: entry.startMinute })
        .where(eq(match.id, row.id));
    }
  });
  await redistributeDuties(eventRow);
}

export type ScheduleSync = "kein_plan" | "angepasst" | "laeuft_schon";

export async function syncScheduleTiming(eventRow: EventRow): Promise<ScheduleSync> {
  const { tournaments } = await ensureTournamentSetup(eventRow);
  const rows = await listMatches(tournaments.map((entry) => entry.id));
  if (rows.length === 0) return "kein_plan";
  if (rows.some((row) => row.status !== "geplant")) return "laeuft_schon";

  const phaseTimes = new Map(tournaments.map((entry) => [entry.id, entry.phaseTimes]));
  const order = rows
    .map((row) => {
      const times = phaseTimes.get(row.tournamentId);
      return times ? { ...row, durationMinutes: phaseDuration(times, row.phase) } : row;
    })
    .sort((a, b) => a.sequence - b.sequence);
  const changed = order.filter(
    (row) => row.durationMinutes !== rows.find((original) => original.id === row.id)?.durationMinutes,
  );
  if (changed.length > 0) {
    await db.transaction(async (tx) => {
      for (const row of changed) {
        await tx.update(match).set({ durationMinutes: row.durationMinutes }).where(eq(match.id, row.id));
      }
    });
  }
  await retimeSchedule(eventRow, order);
  return "angepasst";
}

export async function redistributeDuties(eventRow: EventRow, onlyMissing = false): Promise<void> {
  const tournamentIds = await scheduleTournamentIds(eventRow);
  const [rows, { programItems }, referees, teams] = await Promise.all([
    listMatches(tournamentIds),
    ensureTournamentSetup(eventRow),
    refereePool(eventRow.id),
    Promise.all(tournamentIds.map((id) => listTeams(id))),
  ]);
  const block = programItems.find((item) => item.kind === "turnier");
  if (!block || rows.length === 0) return;
  const assigned = onlyMissing ? await listMatchReferees(rows.map((row) => row.id)) : [];
  const targets = onlyMissing
    ? rows.filter(
        (row) =>
          row.status === "geplant" &&
          row.timekeeperTeamId === null &&
          !assigned.some((entry) => entry.matchId === row.id),
      )
    : rows;
  if (targets.length === 0) return;
  const targetIds = new Set(targets.map((row) => row.id));
  const fixed = new Map(
    rows
      .filter((row) => !targetIds.has(row.id))
      .map((row) => [
        String(row.id),
        {
          referees: assigned.filter((entry) => entry.matchId === row.id).map((entry) => entry.registrationId),
          timekeeper: row.timekeeperTeamId,
        },
      ]),
  );

  const duties = assignDuties(
    rows.map((row) => ({
      key: String(row.id),
      startMinute: row.startMinute,
      endMinute: row.startMinute + row.durationMinutes,
      homeTeamId: row.homeTeamId,
      awayTeamId: row.awayTeamId,
    })),
    teams.flat().map((entry) => entry.id),
    referees ?? [],
    refereesPerMatchFor(block.refereesPerMatch, rows.length, referees?.length ?? 0),
    block.gapMinutes,
    fixed,
  );

  await db.transaction(async (tx) => {
    await tx.delete(matchReferee).where(
      inArray(
        matchReferee.matchId,
        targets.map((row) => row.id),
      ),
    );
    const refereeRows = targets.flatMap((row) =>
      (duties.referees.get(String(row.id)) ?? []).map((registrationId) => ({ matchId: row.id, registrationId })),
    );
    if (refereeRows.length > 0) await tx.insert(matchReferee).values(refereeRows);
    for (const row of targets) {
      await tx
        .update(match)
        .set({ timekeeperTeamId: duties.timekeepers.get(String(row.id)) ?? null })
        .where(eq(match.id, row.id));
    }
  });
}
