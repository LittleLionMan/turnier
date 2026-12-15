import type { Division, PhaseKey, TournamentFormat } from "@/db/schema";

export const DIVISION_LABELS: Record<Division, string> = {
  gemischt: "Turnier",
  herren: "Herrenturnier",
  damen: "Damenturnier",
};

export const TEAM_NAME_PREFIX: Record<Division, string> = {
  gemischt: "Team",
  herren: "Herren",
  damen: "Damen",
};

export const FORMAT_OPTIONS: { value: TournamentFormat; label: string; hint: string }[] = [
  { value: "jeder_gegen_jeden", label: "Jeder gegen jeden", hint: "Alle Teams spielen einmal gegeneinander." },
  { value: "gruppen_ko", label: "Gruppen + K.‑o.", hint: "Gruppenphase, danach K.-o.-Runde über Kreuz." },
  { value: "ko", label: "Nur K.‑o.", hint: "Wer verliert, scheidet aus. Geht die Teamzahl nicht auf, gibt es Freilose." },
];

export const PHASE_LABELS: Record<PhaseKey, string> = {
  gruppe: "Gruppenspiele",
  achtelfinale: "Achtelfinale",
  viertelfinale: "Viertelfinale",
  halbfinale: "Halbfinale",
  platz3: "Spiel um Platz 3",
  finale: "Finale",
};

const KO_ROUNDS: { teams: number; phase: PhaseKey }[] = [
  { teams: 16, phase: "achtelfinale" },
  { teams: 8, phase: "viertelfinale" },
  { teams: 4, phase: "halbfinale" },
  { teams: 2, phase: "finale" },
];

export const KO_SIZES = KO_ROUNDS.map((round) => round.teams);

export function activeDivisions(genderEnabled: boolean): Division[] {
  return genderEnabled ? ["herren", "damen"] : ["gemischt"];
}

export type TeamEstimate = {
  players: number;
  goalkeepers: number;
  teams: number;
  limitedBy: "groesse" | "torhueter";
  smallSize: number;
  largeTeams: number;
};

export function estimateTeams(players: number, goalkeepers: number, minTeamSize: number): TeamEstimate {
  const bySize = Math.floor(players / minTeamSize);
  const limitedBy = goalkeepers > 0 && goalkeepers < bySize ? "torhueter" : "groesse";
  const teams = limitedBy === "torhueter" ? goalkeepers : bySize;
  return {
    players,
    goalkeepers,
    teams,
    limitedBy,
    smallSize: teams > 0 ? Math.floor(players / teams) : 0,
    largeTeams: teams > 0 ? players % teams : 0,
  };
}

export function koTeamCount(format: TournamentFormat, teams: number, groupCount: number, advancePerGroup: number): number {
  if (format === "jeder_gegen_jeden") return 0;
  if (format === "gruppen_ko") return groupCount * advancePerGroup;
  return teams;
}

export function bracketSize(koTeams: number): number {
  return [...KO_SIZES].reverse().find((size) => size >= koTeams) ?? KO_SIZES[0];
}

export function phasesFor(format: TournamentFormat, koTeams: number, thirdPlaceMatch: boolean): PhaseKey[] {
  const phases: PhaseKey[] = format === "ko" ? [] : ["gruppe"];
  if (format === "jeder_gegen_jeden") return phases;
  const bracket = bracketSize(koTeams);
  for (const round of KO_ROUNDS.filter((entry) => entry.teams <= bracket)) {
    if (round.phase === "finale" && thirdPlaceMatch && bracket >= 4) phases.push("platz3");
    phases.push(round.phase);
  }
  return phases;
}
