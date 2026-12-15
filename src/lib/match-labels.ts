import type { MatchRow, PhaseKey, TeamSource } from "@/db/schema";
import { groupLetter } from "./schedule";
import { PHASE_LABELS } from "./tournament";

function codeNumber(code: string): string {
  return code.replace(/^\D+/, "");
}

export function matchTitle(row: Pick<MatchRow, "phase" | "code" | "groupIndex">, roundRobin: boolean): string {
  if (row.phase === "gruppe") return roundRobin || row.groupIndex === null ? "Spiel" : `Gruppe ${groupLetter(row.groupIndex)}`;
  if (row.phase === "finale" || row.phase === "platz3") return PHASE_LABELS[row.phase];
  return `${PHASE_LABELS[row.phase]} ${codeNumber(row.code)}`;
}

function codeTitle(code: string): string {
  const prefixes: Record<string, PhaseKey> = { AF: "achtelfinale", VF: "viertelfinale", HF: "halbfinale" };
  const prefix = code.replace(/\d+$/, "");
  const phase = prefixes[prefix];
  if (phase) return `${PHASE_LABELS[phase]} ${codeNumber(code)}`;
  return code === "F" ? PHASE_LABELS.finale : code;
}

export function sourceLabel(source: TeamSource, teamNames: Map<number, string>): string {
  switch (source.kind) {
    case "team":
      return teamNames.get(source.teamId) ?? "Unbekanntes Team";
    case "group":
      return `${source.place}. Gruppe ${groupLetter(source.group)}`;
    case "winner":
      return `Sieger ${codeTitle(source.code)}`;
    case "loser":
      return `Verlierer ${codeTitle(source.code)}`;
  }
}

export function distinctPersonLabels(
  ids: Iterable<number>,
  nameOf: (id: number) => string | undefined,
  teamOf: (id: number) => string | undefined,
): Map<number, string> {
  const unique = [...new Set(ids)];
  const names = new Map(unique.map((id) => [id, nameOf(id) ?? "?"]));
  const counts = new Map<string, number>();
  for (const name of names.values()) counts.set(name, (counts.get(name) ?? 0) + 1);
  return new Map(
    unique.map((id) => {
      const name = names.get(id) ?? "?";
      const team = teamOf(id);
      return [id, (counts.get(name) ?? 0) > 1 && team ? `${name} (${team})` : name];
    }),
  );
}
