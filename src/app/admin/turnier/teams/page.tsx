import type { Metadata } from "next";
import { fullName, getCurrentEvent } from "@/lib/event";
import { listRegistrations, type RegistrationDetails } from "@/lib/registrations";
import { requireAdmin } from "@/lib/session";
import { listTeams } from "@/lib/teams";
import { DIVISION_LABELS, estimateTeams } from "@/lib/tournament";
import { diversePlayers, divisionOf, ensureTournamentSetup } from "@/lib/tournament-setup";
import { assignDivisionAction, generateTeamsAction, moveTeamMemberAction } from "../actions";
import { AutoSubmitSelect } from "./AutoSubmitSelect";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Teams – Admin" };
export const dynamic = "force-dynamic";

const GOALKEEPER = "Torwart";

function activeYears(entry: RegistrationDetails): string | null {
  if (entry.activeFrom === null) return null;
  return `${entry.activeFrom}–${entry.activeTo ?? "heute"}`;
}

function sizeRange(sizes: number[]): string {
  const min = Math.min(...sizes);
  const max = Math.max(...sizes);
  return min === max ? `je ${min} Spieler` : `${min} bis ${max} Spieler`;
}

type MemberRowProps = {
  entry: RegistrationDetails;
  captain?: boolean;
  tournamentId: number;
  currentTeamId: number | null;
  teamOptions: { value: string; label: string }[];
  warning?: string;
};

function MemberRow({ entry, captain = false, tournamentId, currentTeamId, teamOptions, warning }: MemberRowProps) {
  const years = activeYears(entry);
  return (
    <li className={warning ? styles.warnung : undefined}>
      <div className={styles.spieler}>
        <span className={styles.name}>
          {entry.positions.includes(GOALKEEPER) && <span className={styles.tw}>TW</span>}
          {fullName(entry.firstName, entry.nickname)}
          {captain && <span className={styles.tw}>K</span>}
        </span>
        <span className={styles.details}>
          {entry.positions.join(", ")}
          {years && <span className={styles.jahre}> {years}</span>}
        </span>
        {warning && <span className={styles.warnText}>{warning}</span>}
      </div>
      <AutoSubmitSelect
        action={moveTeamMemberAction.bind(null, tournamentId, entry.id)}
        label={`Team für ${entry.firstName}`}
        value={currentTeamId === null ? "" : String(currentTeamId)}
        options={teamOptions}
        className={styles.wechsel}
      />
    </li>
  );
}

export default async function TeamsAdminPage() {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const [{ tournaments }, entries] = await Promise.all([ensureTournamentSetup(eventRow), listRegistrations(eventRow.id)]);
  const diverse = eventRow.genderEnabled ? diversePlayers(entries) : [];
  const teamsByTournament = await Promise.all(tournaments.map((entry) => listTeams(entry.id)));
  const byId = new Map(entries.map((entry) => [entry.id, entry]));

  return (
    <>
      {diverse.length > 0 && (
        <section className={styles.abschnitt} aria-labelledby="divers-titel">
          <h2 id="divers-titel">Zuordnung „divers“</h2>
          <p className="leise">In welchem Turnier spielt diese Person mit? Eine Änderung nimmt sie aus ihrem bisherigen Team.</p>
          <ul className={styles.liste}>
            {diverse.map((entry) => (
              <li key={entry.id}>
                <span className={styles.name}>{fullName(entry.firstName, entry.nickname)}</span>
                <AutoSubmitSelect
                  action={assignDivisionAction.bind(null, entry.id)}
                  label={`Turnier für ${entry.firstName}`}
                  value={entry.assignedDivision ?? ""}
                  options={[
                    { value: "", label: "Noch offen" },
                    { value: "herren", label: DIVISION_LABELS.herren },
                    { value: "damen", label: DIVISION_LABELS.damen },
                  ]}
                  className={styles.wechsel}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {tournaments.map((entry, index) => {
        const teams = teamsByTournament[index];
        const pool = entries.filter(
          (player) => player.playsTournament && divisionOf(player, eventRow.genderEnabled) === entry.division,
        );
        const poolIds = new Set(pool.map((player) => player.id));
        const assigned = new Set(teams.flatMap((teamEntry) => teamEntry.memberIds));
        const unassigned = pool.filter((player) => !assigned.has(player.id));
        const estimate = estimateTeams(
          pool.length,
          pool.filter((player) => player.positions.includes(GOALKEEPER)).length,
          entry.minTeamSize,
        );
        const teamOptions = [
          ...teams.map((teamEntry) => ({ value: String(teamEntry.id), label: teamEntry.name })),
          { value: "", label: "Nicht eingeteilt" },
        ];
        const heading = tournaments.length > 1 ? `Teams ${DIVISION_LABELS[entry.division]}` : "Teams";

        return (
          <section key={entry.id} className={styles.abschnitt} aria-labelledby={`teams-${entry.id}`}>
            <div className={styles.kopf}>
              <h2 id={`teams-${entry.id}`}>{heading}</h2>
              {teams.length > 0 && (
                <span className="leise">
                  {teams.length === 1 ? "1 Team" : `${teams.length} Teams`}, {sizeRange(teams.map((teamEntry) => teamEntry.memberIds.length))}
                </span>
              )}
            </div>

            {teams.length === 0 ? (
              <div className={styles.start}>
                <p>
                  {estimate.teams > 0
                    ? `${pool.length} Spieler, ${estimate.goalkeepers} Torhüter. Bei Mindestgröße ${entry.minTeamSize} ${estimate.teams === 1 ? "entsteht 1 Team" : `entstehen ${estimate.teams} Teams`}.`
                    : `${pool.length} Spieler reichen noch nicht für ein Team mit mindestens ${entry.minTeamSize}.`}
                </p>
                {estimate.teams > 0 && (
                  <form action={generateTeamsAction.bind(null, entry.id)}>
                    <button type="submit" className="knopf">
                      Teams einteilen
                    </button>
                  </form>
                )}
              </div>
            ) : eventRow.tournamentPublishedAt !== null ? (
              <p className="leise">Das Turnier ist freigegeben. Neu würfeln geht nicht mehr, Spieler verschieben schon.</p>
            ) : (
              <details className={styles.wuerfeln}>
                <summary>Neu würfeln</summary>
                <form action={generateTeamsAction.bind(null, entry.id)}>
                  <p>Alle Teams werden neu gebildet. Eure Änderungen per Hand gehen dabei verloren.</p>
                  <button type="submit" className="knopf knopf-gefahr knopf-klein">
                    Ja, neu würfeln
                  </button>
                </form>
              </details>
            )}

            {unassigned.length > 0 && teams.length > 0 && (
              <div className={styles.offen}>
                <h3>Nicht eingeteilt ({unassigned.length})</h3>
                <p className="leise">Später angemeldet oder per Hand herausgenommen.</p>
                <ul className={styles.mitglieder}>
                  {unassigned.map((player) => (
                    <MemberRow
                      key={player.id}
                      entry={player}
                      tournamentId={entry.id}
                      currentTeamId={null}
                      teamOptions={teamOptions}
                    />
                  ))}
                </ul>
              </div>
            )}

            {teams.length > 0 && (
              <div className={styles.raster}>
                {teams.map((teamEntry) => {
                  const members = teamEntry.memberIds
                    .map((id) => byId.get(id))
                    .filter((member): member is RegistrationDetails => member !== undefined)
                    .sort((a, b) => Number(b.positions.includes(GOALKEEPER)) - Number(a.positions.includes(GOALKEEPER)));
                  const keepers = members.filter((member) => member.positions.includes(GOALKEEPER)).length;
                  return (
                    <article key={teamEntry.id} className={styles.team} aria-labelledby={`team-${teamEntry.id}`}>
                      <header>
                        <h3 id={`team-${teamEntry.id}`}>{teamEntry.name}</h3>
                        <span className={styles.anzahl}>{members.length} Spieler</span>
                      </header>
                      {keepers === 0 && <p className={styles.fehlt}>Kein Torhüter</p>}
                      <ul className={styles.mitglieder}>
                        {members.map((member) => (
                          <MemberRow
                            key={member.id}
                            entry={member}
                            captain={member.id === teamEntry.captainId}
                            tournamentId={entry.id}
                            currentTeamId={teamEntry.id}
                            teamOptions={teamOptions}
                            warning={poolIds.has(member.id) ? undefined : "Passt nicht mehr zu diesem Turnier"}
                          />
                        ))}
                      </ul>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}
