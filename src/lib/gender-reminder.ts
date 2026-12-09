import { appUrl, sendMail } from "./mail";
import { listRegistrations } from "./registrations";

export async function playersWithoutGender(eventId: number): Promise<{ email: string; firstName: string }[]> {
  const entries = await listRegistrations(eventId);
  return entries
    .filter((entry) => entry.playsTournament && entry.gender === null)
    .map((entry) => ({ email: entry.email, firstName: entry.firstName }));
}

export async function sendGenderReminders(recipients: { email: string; firstName: string }[]): Promise<void> {
  for (const recipient of recipients) {
    try {
      await sendMail({
        to: recipient.email,
        subject: "Eine Angabe fehlt noch – Ehemaligenturnier SC Münster 08",
        text: [
          `Hallo ${recipient.firstName},`,
          "",
          "beim Ehemaligenturnier gibt es ein Damen- und ein Herrenturnier. Damit wir dich einem Team zuordnen können, brauchen wir noch dein Geschlecht.",
          "",
          `Du kannst es in deinem Profil nachtragen: ${appUrl("/profil")}`,
          "",
          "Ohne die Angabe können wir dich bei der Teameinteilung nicht berücksichtigen.",
          "",
          "Sportliche Grüße",
          "Das Orga-Team",
        ].join("\n"),
      });
    } catch (error) {
      console.error(`Erinnerung an ${recipient.email} konnte nicht gesendet werden`, error);
    }
  }
}
