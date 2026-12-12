import type { Metadata } from "next";
import Link from "next/link";
import { CaptainSection } from "./CaptainSection";
import { displayName } from "@/lib/event";
import { groupLetter } from "@/lib/schedule";
import { loadTournamentView, tournamentAccess } from "@/lib/tournament-view";
import { MatchList } from "../MatchList";
import styles from "../turnier.module.css";

export const metadata: Metadata = { title: "Mein Team" };
export const dynamic = "force-dynamic";

export default async function MyTeamPage() {
  const access = await tournamentAccess();
  if (!access.allowed) return null;
  const view = await loadTournamentView(access);
  const myTeam = view.myTeam;

  if (!myTeam || !view.me) {
    return (
      <p className="lead">
        Du bist keinem Team zugeordnet. Wenn du mitspielen wolltest, melde dich beim Orga-Team. Den{" "}
        <Link href="/turnier">Spielplan</Link> kannst du trotzdem verfolgen.
      </p>
    );
  }

  const me = view.me;
  const members = myTeam.memberIds
    .map((id) => view.people.get(id))
    .filter((member) => member !== undefined)
    .sort((a, b) => Number(b.positions.includes("Torwart")) - Number(a.positions.includes("Torwart")));
  const ownMatches = view.matches.filter((row) => row.homeTeamId === myTeam.id || row.awayTeamId === myTeam.id);
  const timekeeping = view.matches.filter((row) => row.timekeeperTeamId === myTeam.id);
  const refereeing = view.matches.filter((row) =>
    view.referees.some((entry) => entry.matchId === row.id && entry.registrationId === me.id),
  );

  return (
    <>
      <section className={styles.abschnitt} aria-labelledby="team-titel">
        <div className={styles.teamKopf}>
          <h2 id="team-titel">{myTeam.name}</h2>
          {myTeam.groupIndex !== null && <span className="marke">Gruppe {groupLetter(myTeam.groupIndex)}</span>}
        </div>
        <ul className={styles.kader}>
          {members.map((member) => (
            <li key={member.id} className={member.id === me.id ? styles.ich : undefined}>
              <span className={styles.name}>
                {displayName(member.firstName, member.nickname)}
                {member.id === me.id && <span className="leise"> (du)</span>}
                {member.id === myTeam.captainId && <span className="marke marke-gelb">Kapitän</span>}
              </span>
              <span className="leise">{member.positions.join(", ")}</span>
            </li>
          ))}
        </ul>
      </section>

      <CaptainSection
        team={myTeam}
        members={members}
        me={me}
        votingOpen={access.eventRow.tournamentPublishedAt !== null}
      />

      <section className={styles.abschnitt} aria-labelledby="eigene-spiele">
        <h2 id="eigene-spiele">Eure Spiele</h2>
        <MatchList view={view} matches={ownMatches} showDuties={false} highlightOwn={false} />
        <p className="feld-hilfe">K.‑o.-Spiele erscheinen hier, sobald feststeht, dass ihr dabei seid.</p>
      </section>

      <section className={styles.abschnitt} aria-labelledby="dienste-titel">
        <h2 id="dienste-titel">Eure Dienste</h2>
        <h3>Zeitnahme durch {myTeam.name}</h3>
        {timekeeping.length > 0 ? (
          <MatchList view={view} matches={timekeeping} showDuties={false} />
        ) : (
          <p className="leise">Bisher keine Zeitnahme eingeteilt.</p>
        )}
        {refereeing.length > 0 && (
          <>
            <h3>Du pfeifst</h3>
            <MatchList view={view} matches={refereeing} showDuties={false} />
          </>
        )}
      </section>
    </>
  );
}
