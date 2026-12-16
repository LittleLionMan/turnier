"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { match, tournament, type MatchRow } from "@/db/schema";
import { canStartMatch, getCurrentEvent } from "@/lib/event";
import { advanceTournament } from "@/lib/progression";
import { redistributeDuties } from "@/lib/schedule-store";
import { requireAdmin } from "@/lib/session";
import { errorState, readForm, type FormState } from "@/lib/validation";

function refresh(): void {
  revalidatePath("/admin", "layout");
  revalidatePath("/turnier", "layout");
}

async function ownMatch(matchId: number) {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const [row] = await db
    .select({ match, phaseTimes: tournament.phaseTimes })
    .from(match)
    .innerJoin(tournament, eq(tournament.id, match.tournamentId))
    .where(and(eq(match.id, matchId), eq(tournament.eventId, eventRow.id)));
  if (!row) return null;
  const halfSeconds = row.phaseTimes[row.match.phase].halfMinutes * 60;
  return { eventRow, row: row.match, halfSeconds, limit: row.match.half * halfSeconds };
}

function clockAt(found: { row: MatchRow; limit: number }, now: Date): number {
  const { clockSeconds, clockRunningSince } = found.row;
  const running = clockRunningSince ? Math.max(0, Math.floor((now.getTime() - clockRunningSince.getTime()) / 1000)) : 0;
  return Math.min(found.limit, clockSeconds + running);
}

export async function startMatchAction(matchId: number): Promise<void> {
  const found = await ownMatch(matchId);
  if (!found || found.row.status !== "geplant" || found.row.homeTeamId === null || found.row.awayTeamId === null) return;
  if (!canStartMatch(found.eventRow, found.row.startMinute)) return;
  const [busy] = await db
    .select({ id: match.id })
    .from(match)
    .innerJoin(tournament, eq(tournament.id, match.tournamentId))
    .where(and(eq(tournament.eventId, found.eventRow.id), eq(match.field, found.row.field), eq(match.status, "laeuft")));
  if (busy) return;
  await db
    .update(match)
    .set({ status: "laeuft", half: 1, clockSeconds: 0, clockRunningSince: new Date(), homeGoals: 0, awayGoals: 0 })
    .where(eq(match.id, matchId));
  refresh();
}

export async function toggleClockAction(matchId: number): Promise<void> {
  const found = await ownMatch(matchId);
  if (!found || found.row.status !== "laeuft") return;
  const now = new Date();
  if (found.row.clockRunningSince) {
    await db
      .update(match)
      .set({ clockSeconds: clockAt(found, now), clockRunningSince: null })
      .where(eq(match.id, matchId));
  } else {
    if (found.row.clockSeconds >= found.limit) return;
    await db.update(match).set({ clockRunningSince: now }).where(eq(match.id, matchId));
  }
  refresh();
}

export async function stopClockAtLimitAction(matchId: number): Promise<void> {
  const found = await ownMatch(matchId);
  if (!found || found.row.status !== "laeuft" || !found.row.clockRunningSince) return;
  if (clockAt(found, new Date()) < found.limit) return;
  await db.update(match).set({ clockSeconds: found.limit, clockRunningSince: null }).where(eq(match.id, matchId));
  refresh();
}

export async function adjustClockAction(matchId: number, deltaSeconds: number): Promise<void> {
  const found = await ownMatch(matchId);
  if (!found || found.row.status !== "laeuft" || !Number.isInteger(deltaSeconds) || Math.abs(deltaSeconds) > 60) return;
  const now = new Date();
  const halfStart = (found.row.half - 1) * found.halfSeconds;
  const next = Math.min(found.limit, Math.max(halfStart, clockAt(found, now) + deltaSeconds));
  await db
    .update(match)
    .set({
      clockSeconds: next,
      clockRunningSince: found.row.clockRunningSince && next < found.limit ? now : null,
    })
    .where(eq(match.id, matchId));
  refresh();
}

export async function nextHalfAction(matchId: number): Promise<void> {
  const found = await ownMatch(matchId);
  if (!found || found.row.status !== "laeuft" || found.row.half !== 1) return;
  await db
    .update(match)
    .set({ half: 2, clockSeconds: found.halfSeconds, clockRunningSince: null })
    .where(eq(match.id, matchId));
  refresh();
}

export async function goalAction(matchId: number, side: "home" | "away", delta: 1 | -1): Promise<void> {
  const found = await ownMatch(matchId);
  if (!found || found.row.status !== "laeuft") return;
  const current = side === "home" ? found.row.homeGoals : found.row.awayGoals;
  const next = Math.max(0, current + delta);
  await db
    .update(match)
    .set(side === "home" ? { homeGoals: next } : { awayGoals: next })
    .where(eq(match.id, matchId));
  refresh();
}

const optionalCount = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? Number(value) : null))
  .pipe(z.number().int("Bitte eine ganze Zahl.").min(0, "Nicht negativ.").max(99).nullable());

const resultSchema = z.object({
  homeGoals: z
    .string()
    .trim()
    .transform((value) => Number(value))
    .pipe(z.number({ error: "Bitte eine Zahl." }).int("Bitte eine ganze Zahl.").min(0, "Nicht negativ.").max(99)),
  awayGoals: z
    .string()
    .trim()
    .transform((value) => Number(value))
    .pipe(z.number({ error: "Bitte eine Zahl." }).int("Bitte eine ganze Zahl.").min(0, "Nicht negativ.").max(99)),
  homeSevenMeters: optionalCount,
  awaySevenMeters: optionalCount,
});

async function saveResult(matchId: number, formData: FormData, finishing: boolean): Promise<FormState> {
  const found = await ownMatch(matchId);
  const values = readForm(formData);
  if (!found) return { status: "error", message: "Dieses Spiel gibt es nicht mehr.", values };
  if (finishing ? found.row.status !== "laeuft" : found.row.status !== "beendet") {
    return { status: "error", message: "Das Spiel hat sich inzwischen geändert. Bitte lade die Seite neu.", values };
  }

  const parsed = resultSchema.safeParse(values);
  if (!parsed.success) return errorState(parsed.error, values);
  const result = parsed.data;
  const knockout = found.row.phase !== "gruppe";
  const draw = result.homeGoals === result.awayGoals;

  if (knockout && draw) {
    if (result.homeSevenMeters === null || result.awaySevenMeters === null) {
      return {
        status: "error",
        message: "Unentschieden in der K.-o.-Runde: Bitte trage das Ergebnis des 7-m-Werfens ein.",
        fieldErrors: { homeSevenMeters: ["Pflicht bei Unentschieden."] },
        values,
      };
    }
    if (result.homeSevenMeters === result.awaySevenMeters) {
      return {
        status: "error",
        message: "Das 7-m-Werfen braucht einen Sieger.",
        fieldErrors: { homeSevenMeters: ["Bitte unterschiedliche Werte."] },
        values,
      };
    }
  }

  await db
    .update(match)
    .set({
      status: "beendet",
      homeGoals: result.homeGoals,
      awayGoals: result.awayGoals,
      homeSevenMeters: knockout && draw ? result.homeSevenMeters : null,
      awaySevenMeters: knockout && draw ? result.awaySevenMeters : null,
      clockSeconds: clockAt(found, new Date()),
      clockRunningSince: null,
    })
    .where(eq(match.id, matchId));
  if (await advanceTournament(found.row.tournamentId)) await redistributeDuties(found.eventRow, true);
  refresh();
  return { status: "success", message: finishing ? "Abgepfiffen." : "Ergebnis korrigiert." };
}

export async function finishMatchAction(matchId: number, _previous: FormState, formData: FormData): Promise<FormState> {
  return saveResult(matchId, formData, true);
}

export async function correctMatchAction(matchId: number, _previous: FormState, formData: FormData): Promise<FormState> {
  return saveResult(matchId, formData, false);
}

const delaySchema = z.object({
  minutes: z
    .string()
    .trim()
    .transform((value) => Number(value))
    .pipe(z.number({ error: "Bitte eine Zahl." }).int("Bitte ganze Minuten.").min(-60).max(120)),
});

export async function shiftScheduleAction(_previous: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = readForm(formData);
  const parsed = delaySchema.safeParse(values);
  if (!parsed.success) return errorState(parsed.error, values);
  const eventRow = await getCurrentEvent();
  const tournaments = await db.select({ id: tournament.id }).from(tournament).where(eq(tournament.eventId, eventRow.id));
  const planned = await db
    .select({ id: match.id, startMinute: match.startMinute })
    .from(match)
    .where(
      and(
        inArray(
          match.tournamentId,
          tournaments.map((entry) => entry.id),
        ),
        eq(match.status, "geplant"),
      ),
    );
  await db.transaction(async (tx) => {
    for (const row of planned) {
      await tx
        .update(match)
        .set({ startMinute: row.startMinute + parsed.data.minutes })
        .where(eq(match.id, row.id));
    }
  });
  refresh();
  const minutes = parsed.data.minutes;
  return {
    status: "success",
    message: `${planned.length} ${planned.length === 1 ? "Spiel" : "Spiele"} um ${Math.abs(minutes)} min ${minutes >= 0 ? "nach hinten" : "nach vorn"} verschoben.`,
  };
}
