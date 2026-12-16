import type { Metadata } from "next";
import Link from "next/link";
import { FinishGate, MatchClock } from "@/components/MatchClock";
import type { MatchRow, TournamentRow } from "@/db/schema";
import { canStartMatch, getCurrentEvent, MATCH_START_LEAD_MINUTES } from "@/lib/event";
import { matchTitle, sourceLabel } from "@/lib/match-labels";
import { formatClock } from "@/lib/schedule";
import { listMatches } from "@/lib/schedule-store";
import { requireAdmin } from "@/lib/session";
import { listTeams } from "@/lib/teams";
import { DIVISION_LABELS } from "@/lib/tournament";
import { ensureTournamentSetup } from "@/lib/tournament-setup";
import {
  adjustClockAction,
  correctMatchAction,
  finishMatchAction,
  goalAction,
  nextHalfAction,
  startMatchAction,
  toggleClockAction,
  stopClockAtLimitAction,
} from "./actions";
import { DelayForm, ResultForm } from "./Forms";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "Kampfgericht – Admin" };
export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{ feld?: string; spiel?: string }>;
};

function title(row: MatchRow, tournaments: Map<number, TournamentRow>, showDivision: boolean): string {
  const tournament = tournaments.get(row.tournamentId);
  const base = matchTitle(row, tournament?.format === "jeder_gegen_jeden");
  return showDivision && tournament ? `${DIVISION_LABELS[tournament.division]}, ${base}` : base;
}

type MatchConsoleProps = {
  row: MatchRow;
  tournament: TournamentRow | undefined;
  heading: string;
  homeName: string;
  awayName: string;
  serverNow: string;
  closeHref: string;
};

function ClockNudge({ matchId, seconds }: { matchId: number; seconds: number }) {
  const forward = seconds > 0;
  return (
    <form action={adjustClockAction.bind(null, matchId, seconds)}>
      <button
        type="submit"
        className={styles.schubs}
        aria-label={`Uhr ${Math.abs(seconds)} Sekunden ${forward ? "vor" : "zurück"}`}
        title={`${Math.abs(seconds)} Sekunden ${forward ? "vor" : "zurück"}`}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <g transform={forward ? "matrix(-1 0 0 1 24 0)" : undefined}>
            <path d="M12 4a8 8 0 1 1-8 8" />
            <path d="M14.5 1.5 12 4l2.5 2.5" />
          </g>
          <text x="12" y="15.5">
            {Math.abs(seconds)}
          </text>
        </svg>
      </button>
    </form>
  );
}

function MatchConsole({ row, tournament, heading, homeName, awayName, serverNow, closeHref }: MatchConsoleProps) {
  const started = row.status === "laeuft";
  const phase = tournament?.phaseTimes[row.phase];
  const halves = phase?.halves ?? 1;
  const halfMinutes = phase?.halfMinutes ?? row.durationMinutes;
  const atLimit = started && !row.clockRunningSince && row.clockSeconds >= row.half * halfMinutes * 60;
  const clock = {
    clockSeconds: row.clockSeconds,
    runningSince: row.clockRunningSince?.toISOString() ?? null,
    serverNow,
  };
  const sides = [
    { side: "home" as const, name: homeName, goals: row.homeGoals },
    { side: "away" as const, name: awayName, goals: row.awayGoals },
  ];
  const resultForm = (
    <ResultForm
      key={`${row.homeGoals}-${row.awayGoals}`}
      action={finishMatchAction.bind(null, row.id)}
      prefix={`ende-${row.id}-`}
      homeName={homeName}
      awayName={awayName}
      homeGoals={row.homeGoals}
      awayGoals={row.awayGoals}
      homeSevenMeters={null}
      awaySevenMeters={null}
      knockout={row.phase !== "gruppe"}
      submitLabel="Endstand bestätigen"
    />
  );

  return (
    <section className={styles.pult} aria-labelledby="pult-titel">
      <p className={styles.runde} id="pult-titel">
        <span className={started ? styles.live : styles.bereit}>{started ? "Live" : "Bereit"}</span> {heading},{" "}
        {halves === 2 ? `${row.half}. Halbzeit` : `${halfMinutes} min`}
      </p>
      <div className={styles.uhrZeile}>
        {started && <ClockNudge matchId={row.id} seconds={-5} />}
        <MatchClock
          className={styles.uhr}
          {...clock}
          half={row.half}
          halfMinutes={halfMinutes}
          onLimit={started ? stopClockAtLimitAction.bind(null, row.id) : undefined}
        />
        {started && <ClockNudge matchId={row.id} seconds={5} />}
      </div>

      {started ? (
        <div className={styles.uhrKnoepfe}>
          {atLimit ? (
            <p className={styles.pfiff}>{row.half < halves ? "Halbzeit" : "Spielzeit abgelaufen"}</p>
          ) : (
            <form action={toggleClockAction.bind(null, row.id)}>
              <button type="submit" className={row.clockRunningSince ? "knopf knopf-zweit" : "knopf"}>
                {row.clockRunningSince ? "Uhr anhalten" : "Uhr weiterlaufen lassen"}
              </button>
            </form>
          )}
          {halves === 2 && row.half === 1 && (
            <form action={nextHalfAction.bind(null, row.id)}>
              <button type="submit" className="knopf knopf-zweit">
                Zur 2. Halbzeit
              </button>
            </form>
          )}
        </div>
      ) : (
        <div className={styles.uhrKnoepfe}>
          <form action={startMatchAction.bind(null, row.id)}>
            <button type="submit" className={`knopf ${styles.anpfiff}`}>
              Anpfiff
            </button>
          </form>
          <Link href={closeHref} className="knopf knopf-zweit">
            Schließen
          </Link>
        </div>
      )}

      <div className={styles.anzeige}>
        {sides.map((entry) => (
          <div key={entry.side} className={styles.seiteTeam}>
            <span className={styles.teamName}>{entry.name}</span>
            <span className={styles.tore}>{entry.goals}</span>
            {started && (
              <div className={styles.torKnoepfe}>
                <form action={goalAction.bind(null, row.id, entry.side, 1)}>
                  <button type="submit" className={`knopf ${styles.tor}`} aria-label={`Tor für ${entry.name}`}>
                    + Tor
                  </button>
                </form>
                <form action={goalAction.bind(null, row.id, entry.side, -1)}>
                  <button
                    type="submit"
                    className="knopf knopf-zweit knopf-klein"
                    aria-label={`Tor von ${entry.name} zurücknehmen`}
                  >
                    − 1
                  </button>
                </form>
              </div>
            )}
          </div>
        ))}
      </div>

      {started && (
        <FinishGate
          {...clock}
          limitSeconds={halves * halfMinutes * 60}
          lastHalf={row.half >= halves}
          ready={
            <details className={styles.abpfiff}>
              <summary className="knopf knopf-gefahr">Abpfiff</summary>
              {resultForm}
            </details>
          }
          early={
            <details className={styles.vorzeitig}>
              <summary>Spiel vorzeitig beenden</summary>
              {resultForm}
            </details>
          }
        />
      )}
    </section>
  );
}

export default async function CourtPage({ searchParams }: PageProps) {
  await requireAdmin();
  const eventRow = await getCurrentEvent();
  const { tournaments, programItems } = await ensureTournamentSetup(eventRow);
  const block = programItems.find((item) => item.kind === "turnier");
  const fieldCount = block?.fieldCount ?? 1;
  const { feld, spiel } = await searchParams;
  const field = Math.min(fieldCount, Math.max(1, Number(feld) || 1));

  const [rows, teams] = await Promise.all([
    listMatches(tournaments.map((entry) => entry.id)),
    Promise.all(tournaments.map((entry) => listTeams(entry.id))),
  ]);
  const teamNames = new Map(teams.flat().map((entry) => [entry.id, entry.name]));
  const tournamentById = new Map(tournaments.map((entry) => [entry.id, entry]));
  const showDivision = tournaments.length > 1;
  const name = (teamId: number | null, source: MatchRow["homeSource"]) =>
    teamId !== null ? (teamNames.get(teamId) ?? "?") : sourceLabel(source, teamNames);

  const onField = rows.filter((row) => row.field === field);
  const live = onField.find((row) => row.status === "laeuft");
  const upcoming = onField.filter((row) => row.status === "geplant");
  const teamsKnown = (row: MatchRow) => row.homeTeamId !== null && row.awayTeamId !== null;
  const ready = (row: MatchRow) => teamsKnown(row) && canStartMatch(eventRow, row.startMinute);
  const opened = live ? undefined : upcoming.find((row) => String(row.id) === spiel && ready(row));
  const active = live ?? opened;
  const next = active ? undefined : upcoming[0];
  const following = upcoming.filter((row) => row !== active && row !== next).slice(0, 4);
  const fieldHref = `/admin/kampfgericht?feld=${field}`;
  const finished = onField.filter((row) => row.status === "beendet").reverse();
  const serverNow = new Date().toISOString();

  if (rows.length === 0) {
    return (
      <p className="lead">
        Es gibt noch keinen Spielplan. Erstelle ihn unter <Link href="/admin/turnier/spielplan">Turnier → Spielplan</Link>.
      </p>
    );
  }

  return (
    <div className={styles.seite}>
      {fieldCount > 1 && (
        <nav className={styles.felder} aria-label="Spielfeld wählen">
          {Array.from({ length: fieldCount }, (_, index) => index + 1).map((number) => (
            <Link key={number} href={`/admin/kampfgericht?feld=${number}`} aria-current={number === field ? "page" : undefined}>
              Feld {number}
            </Link>
          ))}
        </nav>
      )}

      {active && (
        <MatchConsole
          row={active}
          tournament={tournamentById.get(active.tournamentId)}
          heading={title(active, tournamentById, showDivision)}
          homeName={name(active.homeTeamId, active.homeSource)}
          awayName={name(active.awayTeamId, active.awaySource)}
          serverNow={serverNow}
          closeHref={fieldHref}
        />
      )}

      {next && (
        <section className={styles.naechstes} aria-labelledby="naechstes-titel">
          <h2 id="naechstes-titel">Nächstes Spiel, {formatClock(next.startMinute)} Uhr</h2>
          <p className={styles.runde}>{title(next, tournamentById, showDivision)}, {next.durationMinutes} min</p>
          <p className={styles.paarung}>
            {name(next.homeTeamId, next.homeSource)} <span>–</span> {name(next.awayTeamId, next.awaySource)}
          </p>
          {!teamsKnown(next) ? (
            <p className="hinweis">Die Teams stehen noch nicht fest. Erst müssen die Spiele davor beendet sein.</p>
          ) : ready(next) ? (
            <Link href={`${fieldHref}&spiel=${next.id}`} className={`knopf ${styles.anpfiff}`}>
              Spiel öffnen
            </Link>
          ) : (
            <p className="hinweis">
              Das Spiel lässt sich ab {formatClock(next.startMinute - MATCH_START_LEAD_MINUTES)} Uhr öffnen, eine Stunde
              vor dem geplanten Anpfiff.
            </p>
          )}
        </section>
      )}

      {!active && !next && <p className="lead">Auf diesem Feld sind alle Spiele gespielt.</p>}

      <div className={styles.listen}>
        <section aria-labelledby="danach-titel">
          <h2 id="danach-titel">Danach</h2>
          {following.length === 0 ? (
            <p className="leise">Keine weiteren Spiele.</p>
          ) : (
            <ol className={styles.kurzliste}>
              {following.map((row) => (
                <li key={row.id}>
                  <span className={styles.zeit}>{formatClock(row.startMinute)}</span>
                  <span>
                    {name(row.homeTeamId, row.homeSource)} – {name(row.awayTeamId, row.awaySource)}
                    <span className="leise"> {title(row, tournamentById, showDivision)}</span>
                    {!live && ready(row) && (
                      <>
                        {" "}
                        <Link href={`${fieldHref}&spiel=${row.id}`} className={styles.vorziehen}>
                          Stattdessen öffnen
                        </Link>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-labelledby="beendet-titel">
          <h2 id="beendet-titel">Beendet</h2>
          {finished.length === 0 ? (
            <p className="leise">Noch keine Spiele beendet.</p>
          ) : (
            <ol className={styles.kurzliste}>
              {finished.map((row) => (
                <li key={row.id}>
                  <span className={styles.zeit}>{formatClock(row.startMinute)}</span>
                  <div>
                    <span>
                      {name(row.homeTeamId, row.homeSource)} <strong>{row.homeGoals}:{row.awayGoals}</strong>{" "}
                      {name(row.awayTeamId, row.awaySource)}
                      {row.homeSevenMeters !== null && (
                        <span className="leise"> (7 m {row.homeSevenMeters}:{row.awaySevenMeters})</span>
                      )}
                    </span>
                    <details className={styles.korrektur}>
                      <summary>Korrigieren</summary>
                      <ResultForm
                        action={correctMatchAction.bind(null, row.id)}
                        prefix={`korrektur-${row.id}-`}
                        homeName={name(row.homeTeamId, row.homeSource)}
                        awayName={name(row.awayTeamId, row.awaySource)}
                        homeGoals={row.homeGoals}
                        awayGoals={row.awayGoals}
                        homeSevenMeters={row.homeSevenMeters}
                        awaySevenMeters={row.awaySevenMeters}
                        knockout={row.phase !== "gruppe"}
                        submitLabel="Korrektur speichern"
                      />
                    </details>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <details className={styles.verzugBox}>
        <summary>Verzug: Zeitplan verschieben</summary>
        <DelayForm />
      </details>
    </div>
  );
}
