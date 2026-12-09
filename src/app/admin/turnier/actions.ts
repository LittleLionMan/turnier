"use server";

import { and, asc, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { PHASE_KEYS, programItem, registration, team, tournament, tournamentFormatEnum, type PhaseTimes } from "@/db/schema";
import { getCurrentEvent } from "@/lib/event";
import { publicationChecklist, sendTeamMails, setPublished } from "@/lib/publication";
import { listRegistrations } from "@/lib/registrations";
import { matchKey } from "@/lib/schedule";
import { dependencyKeys, generateSchedule, listMatches, redistributeDuties, retimeSchedule, scheduleTournamentIds, syncScheduleTiming, type ScheduleSync } from "@/lib/schedule-store";
import { requireAdmin } from "@/lib/session";
import { buildTeams } from "@/lib/team-builder";
import { moveMember, replaceTeams } from "@/lib/teams";
import { KO_SIZES } from "@/lib/tournament";
import { divisionOf } from "@/lib/tournament-setup";
import { errorState, readForm, type FormState } from "@/lib/validation";

function refresh(): void {
  revalidatePath("/admin", "layout");
  revalidatePath("/turnier", "layout");
}

const SYNC_MESSAGES: Record<ScheduleSync, string> = {
  kein_plan: "Gespeichert.",
  angepasst: "Gespeichert. Der Spielplan wurde an die neuen Zeiten angepasst.",
  laeuft_schon:
    "Gespeichert. Weil schon Spiele laufen oder beendet sind, bleibt der Zeitplan unverändert. Verschiebe ihn bei Bedarf im Kampfgericht unter „Verzug“.",
};

function wholeNumber(label: string, min: number, maxValue: number) {
  return z
    .string()
    .trim()
    .transform((value) => Number(value))
    .pipe(
      z
        .number({ error: `${label}: Bitte eine Zahl angeben.` })
        .int(`${label}: Bitte eine ganze Zahl angeben.`)
        .min(min, `${label}: mindestens ${min}.`)
        .max(maxValue, `${label}: höchstens ${maxValue}.`),
    );
}

const programItemSchema = z.object({
  startTime: z
    .string()
    .trim()
    .regex(/^(\d{2}:\d{2})?$/, "Bitte eine Uhrzeit wie 11:30.")
    .transform((value) => value || null),
  title: z.string().trim().min(1, "Bitte gib einen Titel an.").max(80, "Bitte höchstens 80 Zeichen."),
  description: z
    .string()
    .trim()
    .max(300, "Bitte höchstens 300 Zeichen.")
    .optional()
    .transform((value) => value || null),
});

const tournamentItemSchema = programItemSchema.extend({
  fieldCount: wholeNumber("Spielfelder", 1, 6),
  gapMinutes: wholeNumber("Pause zwischen den Spielen", 0, 60),
  refereesPerMatch: wholeNumber("Schiedsrichter pro Spiel", 1, 2),
});

async function orderedItems(eventId: number) {
  return db
    .select()
    .from(programItem)
    .where(eq(programItem.eventId, eventId))
    .orderBy(asc(programItem.position), asc(programItem.id));
}

export async function addProgramItemAction(_previous: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const values = readForm(formData);
  const parsed = programItemSchema.safeParse(values);
  if (!parsed.success) return errorState(parsed.error, values);

  const eventRow = await getCurrentEvent();
  const items = await orderedItems(eventRow.id);
  await db.insert(programItem).values({ eventId: eventRow.id, position: items.length, ...parsed.data });
  refresh();
  return { status: "success", message: `„${parsed.data.title}“ steht jetzt im Ablauf.` };
}

export async function updateProgramItemAction(
  itemId: number,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const values = readForm(formData);
  const eventRow = await getCurrentEvent();
  const [item] = await db
    .select()
    .from(programItem)
    .where(and(eq(programItem.id, itemId), eq(programItem.eventId, eventRow.id)));
  if (!item) return { status: "error", message: "Diesen Programmpunkt gibt es nicht mehr." };

  if (item.kind !== "turnier") {
    const parsed = programItemSchema.safeParse(values);
    if (!parsed.success) return errorState(parsed.error, values);
    await db.update(programItem).set(parsed.data).where(eq(programItem.id, item.id));
    refresh();
    return { status: "success", message: "Gespeichert.", values };
  }

  const parsed = tournamentItemSchema.safeParse(values);
  if (!parsed.success) return errorState(parsed.error, values);
  await db.update(programItem).set(parsed.data).where(eq(programItem.id, item.id));

  const timingChanged =
    parsed.data.startTime !== item.startTime ||
    parsed.data.fieldCount !== item.fieldCount ||
    parsed.data.gapMinutes !== item.gapMinutes;
  let message = "Gespeichert.";
  if (timingChanged) {
    message = SYNC_MESSAGES[await syncScheduleTiming(eventRow)];
  } else if (parsed.data.refereesPerMatch !== item.refereesPerMatch) {
    const started = (await listMatches(await scheduleTournamentIds(eventRow))).some((row) => row.status !== "geplant");
    await redistributeDuties(eventRow, started);
    message = started
      ? "Gespeichert. Schiris werden nur für Spiele neu eingeteilt, die noch keine haben."
      : "Gespeichert. Schiris und Zeitnahme wurden neu verteilt.";
  }
  refresh();
  return { status: "success", message, values };
}

export async function moveProgramItemAction(itemId: number, direction: "hoch" | "runter"): Promise<void> {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const items = await orderedItems(eventRow.id);
  const index = items.findIndex((item) => item.id === itemId);
  const target = direction === "hoch" ? index - 1 : index + 1;
  if (index === -1 || target < 0 || target >= items.length) return;

  const reordered = [...items];
  [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
  await db.transaction(async (tx) => {
    for (const [position, item] of reordered.entries()) {
      await tx.update(programItem).set({ position }).where(eq(programItem.id, item.id));
    }
  });
  refresh();
}

export async function deleteProgramItemAction(itemId: number): Promise<void> {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  await db
    .delete(programItem)
    .where(and(eq(programItem.id, itemId), eq(programItem.eventId, eventRow.id), ne(programItem.kind, "turnier")));
  refresh();
}

const phaseTimeSchema = z.object({
  halves: z.enum(["1", "2"], { error: "Bitte 1 oder 2 Halbzeiten wählen." }).transform((value) => (value === "2" ? 2 : 1) as 1 | 2),
  halfMinutes: wholeNumber("Spielzeit", 1, 60),
  halftimeMinutes: wholeNumber("Halbzeitpause", 0, 30),
});

const tournamentSchema = z
  .object({
    format: z.enum(tournamentFormatEnum.enumValues, { error: "Bitte wähle einen Modus." }),
    minTeamSize: wholeNumber("Mindestgröße", 2, 30),
    groupCount: wholeNumber("Gruppen", 1, 8),
    advancePerGroup: wholeNumber("Weiter pro Gruppe", 1, 4),
    thirdPlaceMatch: z
      .string()
      .optional()
      .transform((value) => value === "on"),
  })
  .superRefine((data, ctx) => {
    if (data.format === "gruppen_ko" && !KO_SIZES.includes(data.groupCount * data.advancePerGroup)) {
      ctx.addIssue({
        code: "custom",
        path: ["advancePerGroup"],
        message: "Gruppen × Weiterkommende muss 2, 4, 8 oder 16 ergeben, damit die K.-o.-Runde aufgeht.",
      });
    }
  });

export async function updateTournamentAction(
  tournamentId: number,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin();
  const values = readForm(formData);
  const parsed = tournamentSchema.safeParse(values);
  if (!parsed.success) return errorState(parsed.error, values);

  const eventRow = await getCurrentEvent();
  const [current] = await db
    .select()
    .from(tournament)
    .where(and(eq(tournament.id, tournamentId), eq(tournament.eventId, eventRow.id)));
  if (!current) return { status: "error", message: "Dieses Turnier gibt es nicht mehr." };

  const structureChanged =
    parsed.data.format !== current.format ||
    parsed.data.groupCount !== current.groupCount ||
    parsed.data.advancePerGroup !== current.advancePerGroup ||
    parsed.data.thirdPlaceMatch !== current.thirdPlaceMatch;
  if (structureChanged && eventRow.tournamentPublishedAt !== null) {
    return {
      status: "error",
      message:
        "Modus, Gruppen und Spiel um Platz 3 lassen sich nach der Freigabe nicht mehr ändern, weil der Spielplan dann neu erstellt werden müsste. Nimm die Freigabe zurück, wenn es trotzdem nötig ist.",
      values,
    };
  }

  const phaseTimes: PhaseTimes = { ...current.phaseTimes };
  const fieldErrors: Record<string, string[]> = {};
  for (const key of PHASE_KEYS) {
    if (typeof values[`${key}_halves`] !== "string") continue;
    const phase = phaseTimeSchema.safeParse({
      halves: values[`${key}_halves`],
      halfMinutes: values[`${key}_halfMinutes`],
      halftimeMinutes: values[`${key}_halftimeMinutes`],
    });
    if (phase.success) {
      phaseTimes[key] = phase.data;
    } else {
      for (const issue of phase.error.issues) {
        fieldErrors[`${key}_${String(issue.path[0])}`] = [issue.message];
      }
    }
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { status: "error", message: "Bitte prüfe die markierten Felder.", fieldErrors, values };
  }

  await db
    .update(tournament)
    .set({ ...parsed.data, phaseTimes })
    .where(and(eq(tournament.id, tournamentId), eq(tournament.eventId, eventRow.id)));
  const hasSchedule = (await listMatches([tournamentId])).length > 0;
  let message = "Gespeichert.";
  if (structureChanged && hasSchedule) {
    message = "Gespeichert. Der Spielplan passt nicht mehr zu Modus oder Gruppen. Erstelle ihn unter „Spielplan“ neu.";
  } else if (
    PHASE_KEYS.some(
      (key) =>
        phaseTimes[key].halves !== current.phaseTimes[key].halves ||
        phaseTimes[key].halfMinutes !== current.phaseTimes[key].halfMinutes ||
        phaseTimes[key].halftimeMinutes !== current.phaseTimes[key].halftimeMinutes,
    )
  ) {
    message = SYNC_MESSAGES[await syncScheduleTiming(eventRow)];
  }
  refresh();
  return { status: "success", message, values };
}

async function tournamentForEvent(tournamentId: number, eventId: number) {
  const [row] = await db
    .select()
    .from(tournament)
    .where(and(eq(tournament.id, tournamentId), eq(tournament.eventId, eventId)));
  return row ?? null;
}

export async function generateTeamsAction(tournamentId: number): Promise<void> {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  if (eventRow.tournamentPublishedAt !== null) return;
  const target = await tournamentForEvent(tournamentId, eventRow.id);
  if (!target) return;
  const entries = await listRegistrations(eventRow.id);
  const pool = entries.filter(
    (entry) => entry.playsTournament && divisionOf(entry, eventRow.genderEnabled) === target.division,
  );
  const built = buildTeams(pool, target.minTeamSize, Date.now());
  await replaceTeams(target.id, built.teams);
  refresh();
}

export async function moveTeamMemberAction(tournamentId: number, registrationId: number, formData: FormData): Promise<void> {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const target = await tournamentForEvent(tournamentId, eventRow.id);
  if (!target) return;
  const choice = formData.get("target");
  const teamId = typeof choice === "string" && choice !== "" ? Number(choice) : null;
  if (teamId !== null) {
    const [owner] = await db
      .select({ id: team.id })
      .from(team)
      .where(and(eq(team.id, teamId), eq(team.tournamentId, target.id)));
    if (!owner) return;
  }
  await moveMember(registrationId, teamId);
  refresh();
}

export async function assignDivisionAction(registrationId: number, formData: FormData): Promise<void> {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const choice = formData.get("target");
  const division = choice === "herren" || choice === "damen" ? choice : null;
  const [updated] = await db
    .update(registration)
    .set({ assignedDivision: division })
    .where(and(eq(registration.id, registrationId), eq(registration.eventId, eventRow.id), eq(registration.gender, "divers")))
    .returning({ id: registration.id });
  if (updated) await moveMember(updated.id, null);
  refresh();
}

export async function generateScheduleAction(): Promise<void> {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  if (eventRow.tournamentPublishedAt !== null) return;
  await generateSchedule(eventRow, Date.now());
  refresh();
}

export async function redistributeDutiesAction(): Promise<void> {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  await redistributeDuties(eventRow);
  refresh();
}

export async function moveMatchAction(matchId: number, direction: "hoch" | "runter"): Promise<void> {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const rows = [...(await listMatches(await scheduleTournamentIds(eventRow)))].sort((a, b) => a.sequence - b.sequence);
  const index = rows.findIndex((row) => row.id === matchId);
  const target = direction === "hoch" ? index - 1 : index + 1;
  if (index === -1 || target < 0 || target >= rows.length) return;

  const [first, second] = index < target ? [rows[index], rows[target]] : [rows[target], rows[index]];
  if (dependencyKeys(second, rows).includes(matchKey(first.tournamentId, first.code))) return;

  [rows[index], rows[target]] = [rows[target], rows[index]];
  await retimeSchedule(eventRow, rows);
  refresh();
}

export async function publishTournamentAction(): Promise<void> {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  if (eventRow.tournamentPublishedAt !== null) return;
  const checklist = await publicationChecklist(eventRow);
  if (!checklist.every((item) => item.done)) return;
  await setPublished(eventRow, true);
  after(() => sendTeamMails(eventRow));
  refresh();
  revalidatePath("/turnier", "layout");
}

export async function unpublishTournamentAction(): Promise<void> {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  await setPublished(eventRow, false);
  refresh();
  revalidatePath("/turnier", "layout");
}
