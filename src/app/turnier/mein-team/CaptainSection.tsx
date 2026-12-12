import { displayName } from "@/lib/event";
import { requiredVotes, teamVotes } from "@/lib/captain";
import type { RegistrationDetails } from "@/lib/registrations";
import { isAdminEmail } from "@/lib/session";
import type { TeamWithMembers } from "@/lib/teams";
import { voteCaptainAction } from "../actions";
import { RenameForm } from "./RenameForm";
import styles from "../turnier.module.css";

type CaptainSectionProps = {
  team: TeamWithMembers;
  members: RegistrationDetails[];
  me: RegistrationDetails;
  votingOpen: boolean;
};

export async function CaptainSection({ team, members, me, votingOpen }: CaptainSectionProps) {
  const captain = members.find((member) => member.id === team.captainId);

  if (captain) {
    return (
      <section className={styles.abschnitt} aria-labelledby="kapitaen-titel">
        <h2 id="kapitaen-titel">Kapitän</h2>
        <p className={styles.kapitaen}>
          <span className="marke marke-gelb">Kapitän</span> {displayName(captain.firstName, captain.nickname)}
          {captain.id === me.id && " (du)"}
        </p>
        {captain.id === me.id && (
          <>
            <p>
              Als Kapitän legst du den Namen eures Teams fest und organisierst, wer aus eurem Team bei den Spielen unter
              „Eure Dienste“ die Zeit nimmt.
            </p>
            <RenameForm currentName={team.name} />
          </>
        )}
      </section>
    );
  }

  const memberIds = new Set(members.map((member) => member.id));
  const votes = (await teamVotes(team.id)).filter(
    (vote) => memberIds.has(vote.voterId) && memberIds.has(vote.candidateId),
  );
  const needed = requiredVotes(members.length);
  const myVote = votes.find((vote) => vote.voterId === me.id)?.candidateId ?? null;

  return (
    <section className={styles.abschnitt} aria-labelledby="kapitaen-titel">
      <h2 id="kapitaen-titel">Kapitän wählen</h2>
      <p>
        Der Kapitän legt euren Teamnamen fest und organisiert, wer aus eurem Team bei anderen Spielen die Zeit nimmt.
        Kapitän ist, wer zuerst <strong>{needed} von {members.length} Stimmen</strong> hat, also mindestens die Hälfte.
        Bis dahin kannst du deine Stimme ändern, danach steht der Kapitän endgültig fest. Das Orga-Team ist nicht wählbar.
      </p>
      {!votingOpen && <p className="hinweis">Abstimmen geht erst, wenn das Turnier freigegeben ist.</p>}
      <ul className={styles.wahl}>
        {members.map((member) => {
          const count = votes.filter((vote) => vote.candidateId === member.id).length;
          const organizer = isAdminEmail(member.email);
          const chosen = myVote === member.id;
          return (
            <li key={member.id} className={chosen ? styles.gewaehlt : undefined}>
              <div className={styles.kandidat}>
                <span className={styles.name}>
                  {displayName(member.firstName, member.nickname)}
                  {member.id === me.id && <span className="leise"> (du)</span>}
                </span>
                {organizer ? (
                  <span className="leise">Orga-Team, nicht wählbar</span>
                ) : (
                  <span className={styles.stimmen} aria-label={`${count} von ${needed} nötigen Stimmen`}>
                    <span className={styles.balken}>
                      <span style={{ width: `${Math.min(100, (count / needed) * 100)}%` }} />
                    </span>
                    {count} {count === 1 ? "Stimme" : "Stimmen"}
                  </span>
                )}
              </div>
              {!organizer && votingOpen && (
                <form action={voteCaptainAction.bind(null, chosen ? null : member.id)}>
                  <button type="submit" className={chosen ? "knopf knopf-zweit knopf-klein" : "knopf knopf-klein"}>
                    {chosen ? "Stimme zurückziehen" : myVote === null ? "Wählen" : "Stattdessen wählen"}
                  </button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
