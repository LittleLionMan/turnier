"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { team } from "@/db/schema";
import { castVote, nameTaken, sendCaptainMail } from "@/lib/captain";
import { loadTournamentView, tournamentAccess } from "@/lib/tournament-view";
import { errorState, readForm, type FormState } from "@/lib/validation";


function refresh(): void {
  revalidatePath("/turnier", "layout");
  revalidatePath("/admin", "layout");
}

export async function voteCaptainAction(candidateId: number | null): Promise<void> {
  const access = await tournamentAccess();
  if (!access.allowed || access.eventRow.tournamentPublishedAt === null) return;
  const view = await loadTournamentView(access);
  if (!view.me) return;
  const result = await castVote(access.eventRow.id, view.me.id, candidateId);
  if (result === "gewaehlt" && candidateId !== null) {
    after(async () => {
      try {
        await sendCaptainMail(candidateId);
      } catch (error) {
        console.error("Kapitänsmail konnte nicht gesendet werden", error);
      }
    });
  }
  refresh();
}

const teamNameSchema = z.object({
  name: z.string().trim().min(2, "Bitte mindestens 2 Zeichen.").max(30, "Bitte höchstens 30 Zeichen."),
});

export async function renameTeamAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const access = await tournamentAccess();
  const values = readForm(formData);
  const parsed = teamNameSchema.safeParse(values);
  if (!parsed.success) return errorState(parsed.error, values);

  const view = await loadTournamentView(access);
  const myTeam = view.myTeam;
  if (!access.allowed || !myTeam || !view.me || myTeam.captainId !== view.me.id) {
    return { status: "error", message: "Den Teamnamen kann nur euer Kapitän ändern.", values };
  }
  if (await nameTaken(myTeam.id, access.eventRow.id, parsed.data.name)) {
    return {
      status: "error",
      message: "Bitte prüfe die markierten Felder.",
      fieldErrors: { name: ["Diesen Namen hat schon ein anderes Team."] },
      values,
    };
  }

  await db
    .update(team)
    .set({ name: parsed.data.name })
    .where(and(eq(team.id, myTeam.id), eq(team.captainId, view.me.id)));
  refresh();
  return { status: "success", message: `Euer Team heißt jetzt „${parsed.data.name}“.`, values: { name: parsed.data.name } };
}
