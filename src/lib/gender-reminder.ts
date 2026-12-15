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
          "beim Ehemaligenturnier wird es nun ein Damen- und ein Herrenturnier. Damit wir dich einem Team zuordnen können, brauchen wir noch dein Geschlecht.",
          "",
          `Du kannst es in deinem Profil nachtragen: ${appUrl("/profil")}`,
          "",
          "Die Angabe erleichtert die spätere Organisation für uns. Bedenke auch, falls du jemanden mit angemeldet hast, die oder der eventuell Interesse hat in dem zweiten Turnier mitzuspielen, diese Person bei dir als Begleitung abzumelden. Sie oder er sollte sich selber anmelden.",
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
