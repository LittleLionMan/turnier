import { eq } from "drizzle-orm";
import { db } from "@/db";
import { event, type EventRow } from "@/db/schema";
import { displayName, isRegistrationOpen } from "./event";
import { appUrl, sendMail } from "./mail";
import { listRegistrations } from "./registrations";
import { formatClock } from "./schedule";
import { listMatches } from "./schedule-store";
import { listTeams } from "./teams";
import { DIVISION_LABELS } from "./tournament";
import { ensureTournamentSetup } from "./tournament-setup";

export type ChecklistItem = {
  label: string;
  done: boolean;
  detail?: string;
};

export async function publicationChecklist(eventRow: EventRow): Promise<ChecklistItem[]> {
  const { tournaments } = await ensureTournamentSetup(eventRow);
  const teams = await Promise.all(tournaments.map((entry) => listTeams(entry.id)));
  const matches = await listMatches(tournaments.map((entry) => entry.id));
  const label = (index: number) => (tournaments.length > 1 ? ` (${DIVISION_LABELS[tournaments[index].division]})` : "");

  return [
    {
      label: "Anmeldeschluss ist vorbei",
      done: !isRegistrationOpen(eventRow),
      detail: eventRow.eventDate ? undefined : "Ohne Datum für das Event gibt es keinen Anmeldeschluss.",
    },
    ...tournaments.map((_, index) => ({
      label: `Teams sind eingeteilt${label(index)}`,
      done: teams[index].length >= 2,
    })),
    ...tournaments.map((entry, index) => ({
      label: `Spielplan steht${label(index)}`,
      done: matches.some((row) => row.tournamentId === entry.id),
    })),
  ];
}

export async function setPublished(eventRow: EventRow, published: boolean): Promise<void> {
  await db
    .update(event)
    .set({ tournamentPublishedAt: published ? new Date() : null })
    .where(eq(event.id, eventRow.id));
}

export async function sendTeamMails(eventRow: EventRow): Promise<void> {
  const { tournaments } = await ensureTournamentSetup(eventRow);
  const [teams, matches, entries] = await Promise.all([
    Promise.all(tournaments.map((entry) => listTeams(entry.id))).then((lists) => lists.flat()),
    listMatches(tournaments.map((entry) => entry.id)),
    listRegistrations(eventRow.id),
  ]);
  const byId = new Map(entries.map((entry) => [entry.id, entry]));

  for (const teamEntry of teams) {
    const members = teamEntry.memberIds
      .map((id) => byId.get(id))
      .filter((member) => member !== undefined);
    const firstMatch = matches
      .filter((row) => row.homeTeamId === teamEntry.id || row.awayTeamId === teamEntry.id)
      .sort((a, b) => a.startMinute - b.startMinute)[0];

    for (const member of members) {
      const teammates = members
        .filter((other) => other.id !== member.id)
        .map((other) => displayName(other.firstName, other.nickname));
      try {
        await sendMail({
          to: member.email,
          subject: `Du spielst in ${teamEntry.name} – Ehemaligenturnier SC Münster 08`,
          text: [
            `Hallo ${member.firstName},`,
            "",
            `die Teams stehen! Du spielst in ${teamEntry.name}${teammates.length > 0 ? ` mit ${teammates.join(", ")}` : ""}.`,
            firstMatch ? `Euer erstes Spiel ist um ${formatClock(firstMatch.startMinute)} Uhr.` : "",
            "",
            "Wählt jetzt euren Kapitän. Er legt euren Teamnamen fest und organisiert, wer aus eurem Team bei anderen Spielen die Zeit nimmt.",
            "",
            "So funktioniert die Wahl:",
            "- Abstimmen kannst du auf eurer Teamseite.",
            "- Kapitän ist, wer zuerst die Stimmen von mindestens der Hälfte eures Teams hat.",
            "- Bis dahin kannst du deine Stimme jederzeit ändern. Danach steht der Kapitän endgültig fest.",
            "- Das Orga-Team ist nicht wählbar, es hat am Turniertag genug zu tun.",
            `Zu deinem Team: ${appUrl("/turnier/mein-team")}`,
            `Spielplan und Tabelle: ${appUrl("/turnier")}`,
            "",
            "Sportliche Grüße",
            "Das Orga-Team",
          ]
            .filter((line, index, lines) => !(line === "" && lines[index - 1] === ""))
            .join("\n"),
        });
      } catch (error) {
        console.error(`Teammail an ${member.email} konnte nicht gesendet werden`, error);
      }
    }
  }
}
