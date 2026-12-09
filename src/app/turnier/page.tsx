import type { Metadata } from "next";
import { loadTournamentView, tournamentAccess } from "@/lib/tournament-view";
import { MatchList } from "./MatchList";
import styles from "./turnier.module.css";

export const metadata: Metadata = { title: "Spielplan" };
export const dynamic = "force-dynamic";

export default async function SchedulePage() {
  const access = await tournamentAccess();
  if (!access.allowed) return null;
  const view = await loadTournamentView(access);

  return (
    <>
      <section className={styles.abschnitt} aria-labelledby="ablauf-titel">
        <h2 id="ablauf-titel">Ablauf</h2>
        <ol className={styles.ablauf}>
          {view.programItems.map((item) => (
            <li key={item.id} className={item.kind === "turnier" ? styles.turnierPunkt : undefined}>
              <span className={styles.uhr}>{item.startTime ?? ""}</span>
              <div>
                <span className={styles.titel}>{item.title}</span>
                {item.description && <p>{item.description}</p>}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.abschnitt} aria-labelledby="spiele-titel">
        <h2 id="spiele-titel">Spiele</h2>
        {view.myTeam && <p className="leise">Spiele von {view.myTeam.name} sind markiert.</p>}
        <MatchList view={view} matches={view.matches} />
      </section>
    </>
  );
}
