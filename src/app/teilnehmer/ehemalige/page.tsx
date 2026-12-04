import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentEvent } from "@/lib/event";
import { knownNames, listProspects, prospectCounts } from "@/lib/prospects";
import { getSessionUser, isAdminEmail } from "@/lib/session";
import { ProspectList } from "../ProspectList";
import { ProspectSuggestForm } from "../ProspectSuggestForm";
import styles from "../page.module.css";

export const metadata: Metadata = { title: "Noch erreichen" };
export const dynamic = "force-dynamic";

function recruitedSentence(recruited: number): string {
  return recruited === 1
    ? "Eine Person hat sich schon über diese Liste angemeldet."
    : `${recruited} Leute haben sich schon über diese Liste angemeldet.`;
}

export default async function ProspectsPage() {
  const [eventRow, sessionUser] = await Promise.all([getCurrentEvent(), getSessionUser()]);

  if (!sessionUser) {
    return (
      <section className={styles.abschnitt} aria-labelledby="ehemalige">
        <h2 id="ehemalige">An wen müssen wir unbedingt noch denken?</h2>
        <p className="lead">
          Wir sammeln gemeinsam, welche Ehemaligen wir noch nicht erreicht haben. Die Liste siehst du, sobald du{" "}
          <Link href="/login">eingeloggt</Link> bist. Noch nicht dabei? <Link href="/anmelden">Hier anmelden.</Link>
        </p>
      </section>
    );
  }

  const viewer = { id: sessionUser.id, isAdmin: isAdminEmail(sessionUser.email) };
  const prospects = await listProspects(eventRow.id, viewer);
  const [names, counts] = await Promise.all([knownNames(eventRow.id, prospects, viewer), prospectCounts(eventRow.id)]);

  return (
    <section className={styles.abschnitt} aria-labelledby="ehemalige">
      <h2 id="ehemalige">An wen müssen wir unbedingt noch denken?</h2>
      <p className="lead">
        Von vielen Ehemaligen haben wir keine Kontaktdaten mehr. Schlag vor, wer fehlt, und sag Bescheid, wenn du
        jemanden von der Liste erreicht hast. So schreibt niemand doppelt und niemand wird vergessen.
      </p>
      {counts.recruited > 0 && <p className={styles.erfolg}>{recruitedSentence(counts.recruited)}</p>}
      <ProspectList entries={prospects} />
      <h3 className={styles.unterTitel}>Jemand fehlt?</h3>
      <ProspectSuggestForm knownNames={names} isAdmin={viewer.isAdmin} />
    </section>
  );
}
