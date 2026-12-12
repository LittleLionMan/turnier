import type { Metadata } from "next";
import { displayName } from "@/lib/event";
import { groupLetter } from "@/lib/schedule";
import { DIVISION_LABELS } from "@/lib/tournament";
import { loadTournamentView, tournamentAccess } from "@/lib/tournament-view";
import styles from "../turnier.module.css";

export const metadata: Metadata = { title: "Teams" };
export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const access = await tournamentAccess();
  if (!access.allowed) return null;
  const view = await loadTournamentView(access);

  return (
    <>
      {view.tournaments.map(({ row, teams }) => (
        <section key={row.id} className={styles.abschnitt} aria-labelledby={`teams-${row.id}`}>
          <h2 id={`teams-${row.id}`}>{view.tournaments.length > 1 ? DIVISION_LABELS[row.division] : "Alle Teams"}</h2>
          <div className={styles.teamRaster}>
            {teams.map((teamEntry) => {
              const members = teamEntry.memberIds
                .map((id) => view.people.get(id))
                .filter((member) => member !== undefined)
                .sort((a, b) => Number(b.positions.includes("Torwart")) - Number(a.positions.includes("Torwart")));
              return (
                <article
                  key={teamEntry.id}
                  className={teamEntry.id === view.myTeam?.id ? `${styles.team} ${styles.meinTeam}` : styles.team}
                  aria-labelledby={`team-${teamEntry.id}`}
                >
                  <header>
                    <h3 id={`team-${teamEntry.id}`}>{teamEntry.name}</h3>
                    {teamEntry.groupIndex !== null && <span>Gruppe {groupLetter(teamEntry.groupIndex)}</span>}
                  </header>
                  <ul>
                    {members.map((member) => (
                      <li key={member.id}>
                        <span className={styles.name}>
                          {displayName(member.firstName, member.nickname)}
                          {member.id === teamEntry.captainId && <span className="marke marke-gelb">Kapitän</span>}
                        </span>
                        <span className="leise">{member.positions.join(", ")}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
