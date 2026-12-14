import type { Metadata } from "next";
import { getCurrentEvent, getHelperRoles } from "@/lib/event";
import { listPhotos } from "@/lib/photos";
import { listRegistrations } from "@/lib/registrations";
import { requireAdmin } from "@/lib/session";
import { setHelperRoleActiveAction } from "../actions";
import { AddHelperRoleForm, EditHelperRoleForm, EventSettingsForm } from "../AdminForms";
import styles from "../page.module.css";

export const metadata: Metadata = { title: "Einstellungen – Admin" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const [entries, helperRoles, photos] = await Promise.all([
    listRegistrations(eventRow.id),
    getHelperRoles(eventRow.id, false),
    listPhotos(),
  ]);

  return (
    <>
      <section className={`${styles.abschnitt} ${styles.schmal}`} aria-labelledby="event-titel">
        <h2 id="event-titel">Veranstaltung</h2>
        <EventSettingsForm
          initialValues={{
            name: eventRow.name,
            eventDate: eventRow.eventDate ?? "",
            startTime: eventRow.startTime ?? "",
            location: eventRow.location ?? "",
            fee: (eventRow.feeCents / 100).toFixed(2).replace(".", ","),
            paypalMeUrl: eventRow.paypalMeUrl ?? "",
            whatsappGroupUrl: eventRow.whatsappGroupUrl ?? "",
            paymentEnabled: eventRow.paymentEnabled ? "on" : "",
            genderEnabled: eventRow.genderEnabled ? "on" : "",
          }}
        />
      </section>

      <section className={`${styles.abschnitt} ${styles.schmal}`} aria-labelledby="rollen-titel">
        <h2 id="rollen-titel">Helferrollen</h2>
        <p className="leise">
          Ausgeblendete Rollen erscheinen nicht mehr im Formular. Bisherige Zusagen bleiben erhalten. Eine Höchstzahl gilt
          nur für neue Zusagen: Wer schon eingetragen ist, bleibt es auch, wenn ihr die Zahl verkleinert.
        </p>
        <ul className={styles.rollen}>
          {helperRoles.map((role) => {
            const taken = entries.filter((entry) => entry.helperRoleIds.includes(role.id)).length;
            return (
              <li key={role.id}>
                <div className={styles.rolleKopf}>
                  <span>
                    <strong>{role.label}</strong>
                    <span className="leise">
                      {" "}
                      – {role.maxCount === null ? `${taken} dabei` : `${taken} von ${role.maxCount} belegt`}
                      {role.exemptsFromFee && ", ohne Teilnahmebeitrag"}
                      {!role.active && ", ausgeblendet"}
                    </span>
                  </span>
                  <form action={setHelperRoleActiveAction.bind(null, role.id, !role.active)}>
                    <button type="submit" className="knopf knopf-zweit knopf-klein">
                      {role.active ? "Ausblenden" : "Einblenden"}
                    </button>
                  </form>
                </div>
                <details className={styles.rolleBearbeiten}>
                  <summary>Bearbeiten</summary>
                  <EditHelperRoleForm
                    roleId={role.id}
                    initialValues={{
                      label: role.label,
                      description: role.description ?? "",
                      maxCount: role.maxCount?.toString() ?? "",
                      exemptsFromFee: role.exemptsFromFee ? "on" : "",
                    }}
                  />
                </details>
              </li>
            );
          })}
        </ul>
        <h3>Neue Rolle</h3>
        <AddHelperRoleForm />
      </section>

      <section className={`${styles.abschnitt} ${styles.schmal}`} aria-labelledby="fotos-titel">
        <h2 id="fotos-titel">Siegerfotos</h2>
        <p>
          {photos.length === 0
            ? "Noch keine Fotos. Die Galerie auf der Startseite bleibt ausgeblendet, bis welche da sind."
            : `${photos.length} ${photos.length === 1 ? "Foto" : "Fotos"} in der Galerie auf der Startseite.`}
        </p>
        <p className="leise">
          Neue Fotos legt ihr im Ordner <code>fotos/</code> auf dem Server ab (JPG, PNG, WebP oder AVIF). Der Dateiname
          wird zur Bildunterschrift, zum Beispiel <code>2019_Stadtmeister_Herren.jpg</code>. Mit einer Nummer davor wie{" "}
          <code>01_…</code> legt ihr die Reihenfolge fest, die Nummer wird nicht angezeigt.
        </p>
      </section>
    </>
  );
}
