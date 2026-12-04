import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentEvent } from "@/lib/event";
import { prospectCounts, prospectNamesAndHints } from "@/lib/prospects";
import { requireAdmin } from "@/lib/session";
import { ProspectImport } from "../ProspectImport";
import styles from "../page.module.css";

export const metadata: Metadata = { title: "Ehemalige – Admin" };
export const dynamic = "force-dynamic";

export default async function AdminProspectsPage() {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const [counts, existing] = await Promise.all([prospectCounts(eventRow.id), prospectNamesAndHints(eventRow.id)]);

  return (
    <>
      <section className={styles.abschnitt} aria-labelledby="liste-titel">
        <h2 id="liste-titel">Stand der Liste</h2>
        <dl className={styles.zahlen}>
          <div>
            <dt>Warten auf Freigabe</dt>
            <dd>{counts.pending}</dd>
          </div>
          <div>
            <dt>Noch nicht informiert</dt>
            <dd>{counts.open}</dd>
          </div>
          <div>
            <dt>Informiert</dt>
            <dd>{counts.informed}</dd>
          </div>
          <div>
            <dt>Über die Liste gewonnen</dt>
            <dd>{counts.recruited}</dd>
          </div>
        </dl>
        <p>
          Freigeben, bearbeiten und entfernen könnt ihr direkt auf der Liste.{" "}
          <Link href="/teilnehmer/ehemalige">Zur Liste</Link>
        </p>
      </section>

      <section className={styles.abschnitt} aria-labelledby="import-titel">
        <h2 id="import-titel">Liste importieren</h2>
        <ProspectImport existing={existing} />
      </section>
    </>
  );
}
