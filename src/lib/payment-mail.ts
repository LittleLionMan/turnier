import type { EventRow } from "@/db/schema";
import { FEE_PENDING_NOTE, formatFee, isPaymentActive, paymentCode, paypalLink, } from "./event";
import { exemptionSentence } from "./helper-roles";
import { appUrl, sendMail } from "./mail";
import { amountDue, type RegistrationDetails } from "./registrations";

export function paymentMailLines(eventRow: EventRow, entry: RegistrationDetails): string[] {
  if (entry.paymentState === "befreit") {
    return [exemptionSentence(entry.exemptingRoleLabels)];
  }
  if (!isPaymentActive(eventRow) || !eventRow.paypalMeUrl) return [FEE_PENDING_NOTE];

  const amount = amountDue(eventRow.feeCents, entry);
  const lines = [
    `Betrag: ${formatFee(amount.totalCents)}`,
    `Dein Verwendungszweck: ${paymentCode(entry.id)}`,
  ];
  if (entry.guestAdults > 0) {
    const guests = entry.guestAdults === 1 ? "eine erwachsene Begleitung" : `${entry.guestAdults} erwachsene Begleitpersonen`;
    lines.push(
      entry.selfExempt
        ? `${exemptionSentence(entry.exemptingRoleLabels)} Der Betrag gilt für ${guests}.`
        : `Der Betrag enthält deinen Beitrag und den für ${guests}.`,
    );
  }
  lines.push(
    `Mit PayPal bezahlen: ${paypalLink(eventRow.paypalMeUrl, amount.totalCents)}`,
    `Gib bei PayPal bitte ${paymentCode(entry.id)} als Nachricht an, damit wir die Zahlung zuordnen können. Verbindlich dabei bist du, sobald dein Beitrag eingegangen ist.`,
  );
  return lines;
}

export async function sendPaymentOpenedMails(eventRow: EventRow, recipients: RegistrationDetails[]): Promise<void> {
  for (const entry of recipients) {
    try {
      await sendMail({
        to: entry.email,
        subject: "Jetzt bezahlen – Ehemaligenturnier SC Münster 08",
        text: [
          `Hallo ${entry.firstName},`,
          "",
          "ab sofort kannst du deinen Beitrag für das Ehemaligenturnier bezahlen.",
          "",
          ...paymentMailLines(eventRow, entry),
          "",
          `Zu deinem Profil: ${appUrl("/profil")}`,
          "",
          "Sportliche Grüße",
          "Das Orga-Team",
        ].join("\n"),
      });
    } catch (error) {
      console.error(`Zahlungsmail an ${entry.email} konnte nicht gesendet werden`, error);
    }
  }
}
