import type { PhaseKey, PhaseTimes, TeamSource, TournamentFormat } from "@/db/schema";
import { bracketSize } from "./tournament";

export type PlannedMatch = {
  key: string;
  tournamentId: number;
  code: string;
  phase: PhaseKey;
  groupIndex: number | null;
  home: TeamSource;
  away: TeamSource;
  durationMinutes: number;
  dependsOn: string[];
};

export type TournamentPlan = {
  matches: PlannedMatch[];
  groups: number[][];
};

export type TournamentInput = {
  id: number;
  format: TournamentFormat;
  groupCount: number;
  advancePerGroup: number;
  thirdPlaceMatch: boolean;
  phaseTimes: PhaseTimes;
};

export type ScheduledMatch = PlannedMatch & {
  sequence: number;
  field: number;
  startMinute: number;
};

const KO_PHASE_BY_SIZE: Record<number, PhaseKey> = {
  16: "achtelfinale",
  8: "viertelfinale",
  4: "halbfinale",
  2: "finale",
};

const KO_CODE: Record<PhaseKey, string> = {
  gruppe: "G",
  achtelfinale: "AF",
  viertelfinale: "VF",
  halbfinale: "HF",
  platz3: "P3",
  finale: "F",
};

export function groupLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

export function matchKey(tournamentId: number, code: string): string {
  return `${tournamentId}:${code}`;
}

export function phaseDuration(phaseTimes: PhaseTimes, phase: PhaseKey): number {
  const time = phaseTimes[phase];
  return time.halves * time.halfMinutes + (time.halves - 1) * time.halftimeMinutes;
}

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function roundRobinRounds(teamIds: number[]): [number, number][][] {
  const slots: (number | null)[] = teamIds.length % 2 === 0 ? [...teamIds] : [...teamIds, null];
  const rounds: [number, number][][] = [];
  for (let round = 0; round < slots.length - 1; round += 1) {
    const pairs: [number, number][] = [];
    for (let index = 0; index < slots.length / 2; index += 1) {
      const home = slots[index];
      const away = slots[slots.length - 1 - index];
      if (home !== null && away !== null) pairs.push(round % 2 === 0 ? [home, away] : [away, home]);
    }
    rounds.push(pairs);
    slots.splice(1, 0, slots.pop() ?? null);
  }
  return rounds;
}

function knockout(
  tournament: TournamentInput,
  entrants: TeamSource[],
  groupDependencies: string[],
): PlannedMatch[] {
  const matches: PlannedMatch[] = [];
  const size = bracketSize(entrants.length);
  let current: TeamSource[] = [];
  let currentDeps: string[][] = [];
  const firstPhase = KO_PHASE_BY_SIZE[size];
  let number = 0;

  for (let index = 0; index < size / 2; index += 1) {
    const home = entrants[index];
    const away = entrants[size - 1 - index];
    if (home && away) {
      number += 1;
      const code = firstPhase === "finale" ? KO_CODE.finale : `${KO_CODE[firstPhase]}${number}`;
      matches.push({
        key: matchKey(tournament.id, code),
        tournamentId: tournament.id,
        code,
        phase: firstPhase,
        groupIndex: null,
        home,
        away,
        durationMinutes: phaseDuration(tournament.phaseTimes, firstPhase),
        dependsOn: groupDependencies,
      });
      current.push({ kind: "winner", code });
      currentDeps.push([matchKey(tournament.id, code)]);
    } else if (home) {
      current.push(home);
      currentDeps.push(groupDependencies);
    }
  }

  let roundSize = size / 2;
  let previous: { codes: string[] } = { codes: matches.map((entry) => entry.code) };
  while (current.length > 1) {
    const phase = KO_PHASE_BY_SIZE[roundSize];
    const next: TeamSource[] = [];
    const nextDeps: string[][] = [];
    const codes: string[] = [];
    if (phase === "finale" && tournament.thirdPlaceMatch && previous.codes.length === 2) {
      const code = KO_CODE.platz3;
      matches.push({
        key: matchKey(tournament.id, code),
        tournamentId: tournament.id,
        code,
        phase: "platz3",
        groupIndex: null,
        home: { kind: "loser", code: previous.codes[0] },
        away: { kind: "loser", code: previous.codes[1] },
        durationMinutes: phaseDuration(tournament.phaseTimes, "platz3"),
        dependsOn: previous.codes.map((entry) => matchKey(tournament.id, entry)),
      });
    }
    for (let index = 0; index < current.length; index += 2) {
      const code = phase === "finale" ? KO_CODE.finale : `${KO_CODE[phase]}${index / 2 + 1}`;
      matches.push({
        key: matchKey(tournament.id, code),
        tournamentId: tournament.id,
        code,
        phase,
        groupIndex: null,
        home: current[index],
        away: current[index + 1],
        durationMinutes: phaseDuration(tournament.phaseTimes, phase),
        dependsOn: [...currentDeps[index], ...currentDeps[index + 1]],
      });
      next.push({ kind: "winner", code });
      nextDeps.push([matchKey(tournament.id, code)]);
      codes.push(code);
    }
    current = next;
    currentDeps = nextDeps;
    previous = { codes };
    roundSize /= 2;
  }
  return matches;
}

export function planTournament(tournament: TournamentInput, teamIds: number[], random: () => number): TournamentPlan {
  if (teamIds.length < 2) return { matches: [], groups: [] };
  const shuffled = shuffle(teamIds, random);

  if (tournament.format === "ko") {
    return { matches: knockout(tournament, shuffled.map((teamId) => ({ kind: "team", teamId })), []), groups: [] };
  }

  const groupCount = tournament.format === "gruppen_ko" ? Math.min(tournament.groupCount, Math.floor(teamIds.length / 2)) : 1;
  const groups: number[][] = Array.from({ length: groupCount }, () => []);
  shuffled.forEach((teamId, index) => {
    const lap = Math.floor(index / groupCount);
    const position = index % groupCount;
    groups[lap % 2 === 0 ? position : groupCount - 1 - position].push(teamId);
  });

  const groupMatches = groups.map((members, groupIndex) =>
    roundRobinRounds(members).map((pairs, round) =>
      pairs.map(([home, away], pairIndex): PlannedMatch => {
        const code =
          tournament.format === "gruppen_ko"
            ? `G${groupLetter(groupIndex)}${round + 1}.${pairIndex + 1}`
            : `S${round + 1}.${pairIndex + 1}`;
        return {
          key: matchKey(tournament.id, code),
          tournamentId: tournament.id,
          code,
          phase: "gruppe",
          groupIndex: tournament.format === "gruppen_ko" ? groupIndex : null,
          home: { kind: "team", teamId: home },
          away: { kind: "team", teamId: away },
          durationMinutes: phaseDuration(tournament.phaseTimes, "gruppe"),
          dependsOn: [],
        };
      }),
    ),
  );

  const maxRounds = Math.max(...groupMatches.map((rounds) => rounds.length));
  const ordered: PlannedMatch[] = [];
  for (let round = 0; round < maxRounds; round += 1) {
    for (const rounds of groupMatches) ordered.push(...(rounds[round] ?? []));
  }
  if (tournament.format === "jeder_gegen_jeden") return { matches: ordered, groups };

  const advance = Math.min(tournament.advancePerGroup, Math.min(...groups.map((members) => members.length)));
  const entrants: TeamSource[] = [];
  for (let place = 1; place <= advance; place += 1) {
    for (let group = 0; group < groups.length; group += 1) entrants.push({ kind: "group", group, place });
  }
  const groupDependencies = ordered.map((entry) => entry.key);
  return { matches: [...ordered, ...knockout(tournament, entrants, groupDependencies)], groups };
}

function proportionalMerge(lists: PlannedMatch[][]): PlannedMatch[] {
  const filled = lists.filter((list) => list.length > 0);
  const taken = filled.map(() => 0);
  const result: PlannedMatch[] = [];
  const total = filled.reduce((sum, list) => sum + list.length, 0);
  while (result.length < total) {
    let best = -1;
    let bestRatio = Infinity;
    filled.forEach((list, index) => {
      if (taken[index] >= list.length) return;
      const ratio = (taken[index] + 0.5) / list.length;
      if (ratio < bestRatio) {
        bestRatio = ratio;
        best = index;
      }
    });
    result.push(filled[best][taken[best]]);
    taken[best] += 1;
  }
  return result;
}

export function interleave(plans: PlannedMatch[][]): PlannedMatch[] {
  const lists = plans.filter((list) => list.length > 0).sort((a, b) => b.length - a.length);
  if (lists.length <= 1) return lists[0] ?? [];
  const [major, ...minors] = lists;
  const smallOnes = minors.filter((list) => list.length * 3 <= major.length);
  const comparable = minors.filter((list) => list.length * 3 > major.length);

  const split = (list: PlannedMatch[]) => ({
    group: list.filter((entry) => entry.phase === "gruppe"),
    ko: list.filter((entry) => entry.phase !== "gruppe"),
  });
  const parts = [major, ...comparable].map(split);
  const groupPart = proportionalMerge(parts.map((part) => part.group));
  const koPart = proportionalMerge(parts.map((part) => part.ko));
  const block = smallOnes.flat();

  if (koPart.length > 0 && groupPart.length > 0) return [...groupPart, ...block, ...koPart];
  const merged = [...groupPart, ...koPart];
  const middle = Math.ceil(merged.length / 2);
  return [...merged.slice(0, middle), ...block, ...merged.slice(middle)];
}

export type TimingOptions = {
  startMinute: number;
  fieldCount: number;
  gapMinutes: number;
  lookahead: number;
};

function knownTeams(entry: PlannedMatch): number[] {
  return [entry.home, entry.away].flatMap((source) => (source.kind === "team" ? [source.teamId] : []));
}

export function assignTimes(ordered: PlannedMatch[], options: TimingOptions): ScheduledMatch[] {
  const fieldFree = Array.from({ length: options.fieldCount }, () => options.startMinute);
  const teamReady = new Map<number, number>();
  const ends = new Map<string, number>();
  const pending = [...ordered];
  const result: ScheduledMatch[] = [];

  while (pending.length > 0) {
    const head = pending[0];
    const window = pending
      .slice(0, options.lookahead)
      .filter((entry) => entry.tournamentId === head.tournamentId && entry.phase === head.phase)
      .filter((entry) => entry.dependsOn.every((key) => ends.has(key) || !ordered.some((other) => other.key === key)));
    const candidates = window.length > 0 ? window : [pending[0]];

    let chosen: { entry: PlannedMatch; start: number; field: number; rest: number } | null = null;
    for (const entry of candidates) {
      const field = fieldFree.indexOf(Math.min(...fieldFree));
      const dependencyReady = Math.max(
        options.startMinute,
        ...entry.dependsOn.map((key) => (ends.get(key) ?? options.startMinute) + options.gapMinutes),
      );
      const teamsReady = Math.max(options.startMinute, ...knownTeams(entry).map((teamId) => teamReady.get(teamId) ?? 0));
      const start = Math.max(fieldFree[field], dependencyReady, teamsReady);
      const rest = Math.min(...knownTeams(entry).map((teamId) => start - (teamReady.get(teamId) ?? -1000)), 1000);
      if (
        chosen === null ||
        start < chosen.start ||
        (start === chosen.start && rest > chosen.rest + options.gapMinutes)
      ) {
        chosen = { entry, start, field, rest };
      }
    }
    if (!chosen) break;

    const end = chosen.start + chosen.entry.durationMinutes;
    fieldFree[chosen.field] = end + options.gapMinutes;
    for (const teamId of knownTeams(chosen.entry)) teamReady.set(teamId, end + options.gapMinutes);
    ends.set(chosen.entry.key, end);
    result.push({ ...chosen.entry, sequence: result.length, field: chosen.field + 1, startMinute: chosen.start });
    pending.splice(pending.indexOf(chosen.entry), 1);
  }
  return result;
}

export type DutyMatch = {
  key: string;
  startMinute: number;
  endMinute: number;
  homeTeamId: number | null;
  awayTeamId: number | null;
};

export type Referee = {
  registrationId: number;
  teamId: number | null;
};

export type DutyResult = {
  referees: Map<string, number[]>;
  timekeepers: Map<string, number | null>;
};

export type FixedDuty = {
  referees: number[];
  timekeeper: number | null;
};

export const MAX_REFEREE_GAMES = 2;

export function refereesPerMatchFor(maximum: number, matchCount: number, poolSize: number): number {
  if (poolSize === 0) return 0;
  for (let count = maximum; count > 1; count--) {
    if (Math.ceil((matchCount * count) / poolSize) <= MAX_REFEREE_GAMES) return count;
  }
  return 1;
}

export function assignDuties(
  matches: DutyMatch[],
  teamIds: number[],
  referees: Referee[],
  refereesPerMatch: number,
  gapMinutes: number,
  fixed: Map<string, FixedDuty> = new Map(),
): DutyResult {
  const sorted = [...matches].sort((a, b) => a.startMinute - b.startMinute);
  const busy = new Map<string, { start: number; end: number }[]>();
  const block = (id: string, start: number, end: number) => busy.set(id, [...(busy.get(id) ?? []), { start, end }]);
  const overlaps = (id: string, start: number, end: number, buffer: number) =>
    (busy.get(id) ?? []).some((slot) => slot.start < end + buffer && start < slot.end + buffer);

  for (const entry of sorted) {
    for (const teamId of [entry.homeTeamId, entry.awayTeamId]) {
      if (teamId !== null) block(`t${teamId}`, entry.startMinute, entry.endMinute);
    }
  }

  const refereeLoad = new Map<number, number>();
  const timekeeperLoad = new Map<number, number>();
  const refereeResult = new Map<string, number[]>();
  const timekeeperResult = new Map<string, number | null>();
  const adjacency = gapMinutes + 1;

  for (const entry of sorted) {
    const kept = fixed.get(entry.key);
    if (kept) {
      for (const registrationId of kept.referees) {
        refereeLoad.set(registrationId, (refereeLoad.get(registrationId) ?? 0) + 1);
        block(`r${registrationId}`, entry.startMinute, entry.endMinute);
      }
      if (kept.timekeeper !== null) {
        timekeeperLoad.set(kept.timekeeper, (timekeeperLoad.get(kept.timekeeper) ?? 0) + 1);
        block(`k${kept.timekeeper}`, entry.startMinute, entry.endMinute);
      }
      refereeResult.set(entry.key, kept.referees);
      timekeeperResult.set(entry.key, kept.timekeeper);
      continue;
    }
    const known = entry.homeTeamId !== null && entry.awayTeamId !== null;
    if (!known) {
      refereeResult.set(entry.key, []);
      timekeeperResult.set(entry.key, null);
      continue;
    }

    const refereeCandidates = referees
      .filter((referee) => referee.teamId !== entry.homeTeamId && referee.teamId !== entry.awayTeamId)
      .filter((referee) => referee.teamId === null || !overlaps(`t${referee.teamId}`, entry.startMinute, entry.endMinute, 0))
      .filter((referee) => !overlaps(`r${referee.registrationId}`, entry.startMinute, entry.endMinute, 0))
      .map((referee) => ({
        referee,
        score:
          (refereeLoad.get(referee.registrationId) ?? 0) * 10 +
          (referee.teamId !== null && overlaps(`t${referee.teamId}`, entry.startMinute, entry.endMinute, adjacency) ? 5 : 0) +
          (overlaps(`r${referee.registrationId}`, entry.startMinute, entry.endMinute, adjacency) ? 3 : 0),
      }))
      .sort((a, b) => a.score - b.score)
      .slice(0, refereesPerMatch)
      .map((candidate) => candidate.referee);
    for (const referee of refereeCandidates) {
      refereeLoad.set(referee.registrationId, (refereeLoad.get(referee.registrationId) ?? 0) + 1);
      block(`r${referee.registrationId}`, entry.startMinute, entry.endMinute);
    }
    refereeResult.set(
      entry.key,
      refereeCandidates.map((referee) => referee.registrationId),
    );

    const refereeTeams = new Set(refereeCandidates.map((referee) => referee.teamId));
    const timekeeper = teamIds
      .filter((teamId) => teamId !== entry.homeTeamId && teamId !== entry.awayTeamId)
      .filter((teamId) => !overlaps(`t${teamId}`, entry.startMinute, entry.endMinute, 0))
      .filter((teamId) => !overlaps(`k${teamId}`, entry.startMinute, entry.endMinute, 0))
      .map((teamId) => ({
        teamId,
        score:
          (timekeeperLoad.get(teamId) ?? 0) * 10 +
          (overlaps(`t${teamId}`, entry.startMinute, entry.endMinute, adjacency) ? 5 : 0) +
          (refereeTeams.has(teamId) ? 1 : 0),
      }))
      .sort((a, b) => a.score - b.score)[0]?.teamId ?? null;
    if (timekeeper !== null) {
      timekeeperLoad.set(timekeeper, (timekeeperLoad.get(timekeeper) ?? 0) + 1);
      block(`k${timekeeper}`, entry.startMinute, entry.endMinute);
    }
    timekeeperResult.set(entry.key, timekeeper);
  }

  const refereeTeam = new Map(referees.map((referee) => [referee.registrationId, referee.teamId]));
  const notPlaying = (teamId: number | null, entry: DutyMatch) =>
    teamId === null ||
    (teamId !== entry.homeTeamId && teamId !== entry.awayTeamId && !overlaps(`t${teamId}`, entry.startMinute, entry.endMinute, 0));

  rebalance({
    people: referees.map((referee) => referee.registrationId),
    load: refereeLoad,
    prefix: "r",
    holders: (key) => refereeResult.get(key) ?? [],
    replace: (key, from, to) =>
      refereeResult.set(
        key,
        (refereeResult.get(key) ?? []).map((id) => (id === from ? to : id)),
      ),
    available: (id, entry) => notPlaying(refereeTeam.get(id) ?? null, entry),
  });
  rebalance({
    people: teamIds,
    load: timekeeperLoad,
    prefix: "k",
    holders: (key) => {
      const teamId = timekeeperResult.get(key);
      return teamId === null || teamId === undefined ? [] : [teamId];
    },
    replace: (key, _from, to) => timekeeperResult.set(key, to),
    available: (id, entry) => notPlaying(id, entry),
  });

  return { referees: refereeResult, timekeepers: timekeeperResult };

  function rebalance(options: {
    people: number[];
    load: Map<number, number>;
    prefix: string;
    holders: (key: string) => number[];
    replace: (key: string, from: number, to: number) => void;
    available: (id: number, entry: DutyMatch) => boolean;
  }): void {
    const { people, load, prefix, holders, replace, available } = options;
    const loadOf = (id: number) => load.get(id) ?? 0;
    const movable = sorted.filter((entry) => !fixed.has(entry.key));
    let moved = true;
    while (moved) {
      moved = false;
      const ordered = [...people].sort((a, b) => loadOf(a) - loadOf(b));
      search: for (const low of ordered) {
        for (const high of [...ordered].reverse()) {
          if (loadOf(high) - loadOf(low) < 2) break;
          for (const entry of movable) {
            const current = holders(entry.key);
            if (!current.includes(high) || current.includes(low)) continue;
            if (!available(low, entry) || overlaps(`${prefix}${low}`, entry.startMinute, entry.endMinute, 0)) continue;
            replace(entry.key, high, low);
            busy.set(
              `${prefix}${high}`,
              (busy.get(`${prefix}${high}`) ?? []).filter(
                (slot) => slot.start !== entry.startMinute || slot.end !== entry.endMinute,
              ),
            );
            block(`${prefix}${low}`, entry.startMinute, entry.endMinute);
            load.set(high, loadOf(high) - 1);
            load.set(low, loadOf(low) + 1);
            moved = true;
            break search;
          }
        }
      }
    }
  }
}

export function parseClock(value: string | null): number | null {
  if (!value) return null;
  const [hours, minutes] = value.split(":").map(Number);
  return Number.isInteger(hours) && Number.isInteger(minutes) ? hours * 60 + minutes : null;
}

export function formatClock(minute: number): string {
  const hours = Math.floor(minute / 60) % 24;
  return `${hours.toString().padStart(2, "0")}:${(minute % 60).toString().padStart(2, "0")}`;
}
