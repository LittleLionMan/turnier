import { estimateTeams } from "./tournament";

export type BuilderPlayer = {
  id: number;
  positions: string[];
  activeFrom: number | null;
  activeTo: number | null;
};

export type BuiltTeams = {
  teams: number[][];
  missingGoalkeepers: number;
};

const GOALKEEPER = "Torwart";
const ERA_SPAN = 5;

function seededRandom(seed: number): () => number {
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

export function eraOf(player: Pick<BuilderPlayer, "activeFrom" | "activeTo">): number | null {
  if (player.activeFrom === null) return null;
  const end = player.activeTo ?? new Date().getFullYear();
  return Math.floor((player.activeFrom + end) / 2 / ERA_SPAN);
}

function fieldPositions(player: BuilderPlayer): string[] {
  const positions = player.positions.filter((position) => position !== GOALKEEPER);
  return positions.length > 0 ? positions : player.positions;
}

export function buildTeams(players: BuilderPlayer[], minTeamSize: number, seed: number): BuiltTeams {
  const random = seededRandom(seed);
  const goalkeepers = players.filter((player) => player.positions.includes(GOALKEEPER));
  const estimate = estimateTeams(players.length, goalkeepers.length, minTeamSize);
  const teamCount = estimate.teams;
  if (teamCount === 0) return { teams: [], missingGoalkeepers: 0 };

  const capacity = Array.from({ length: teamCount }, () => estimate.smallSize);
  let extraSlots = estimate.largeTeams;
  const teams: BuilderPlayer[][] = Array.from({ length: teamCount }, () => []);
  const placed = new Set<number>();

  const keeperOrder = shuffle(goalkeepers, random).sort(
    (a, b) => Number(a.positions.length > 1) - Number(b.positions.length > 1),
  );
  for (const [index, keeper] of keeperOrder.slice(0, teamCount).entries()) {
    teams[index].push(keeper);
    placed.add(keeper.id);
  }

  const pureSpareKeepers = keeperOrder.slice(teamCount).filter((keeper) => keeper.positions.length === 1);
  for (const keeper of pureSpareKeepers) {
    if (extraSlots === 0) break;
    const target = teams
      .map((members, index) => ({ index, keepers: members.filter((member) => member.positions.includes(GOALKEEPER)).length }))
      .filter((entry) => capacity[entry.index] === estimate.smallSize)
      .sort((a, b) => a.keepers - b.keepers)[0];
    if (!target) break;
    teams[target.index].push(keeper);
    capacity[target.index] += 1;
    extraSlots -= 1;
    placed.add(keeper.id);
  }

  const remaining = players.filter((player) => !placed.has(player.id));
  const positionDemand = new Map<string, number>();
  for (const player of remaining) {
    for (const position of fieldPositions(player)) {
      positionDemand.set(position, (positionDemand.get(position) ?? 0) + 1 / fieldPositions(player).length);
    }
  }
  const scarcity = (player: BuilderPlayer) =>
    Math.min(...fieldPositions(player).map((position) => positionDemand.get(position) ?? 0));
  const order = shuffle(remaining, random).sort((a, b) => scarcity(a) - scarcity(b));

  for (const player of order) {
    const positions = fieldPositions(player);
    const era = eraOf(player);
    let open = teams.map((_, index) => index).filter((index) => teams[index].length < capacity[index]);
    if (open.length === 0 && extraSlots > 0) {
      open = teams.map((_, index) => index).filter((index) => capacity[index] === estimate.smallSize);
    }
    const scored = open.map((index) => {
      const members = teams[index];
      const positionLoad = positions.reduce(
        (sum, position) =>
          sum + members.filter((member) => fieldPositions(member).includes(position)).length / positions.length,
        0,
      );
      const sameEra = era === null ? 0 : members.filter((member) => eraOf(member) === era).length;
      return { index, cost: positionLoad * 2 + sameEra + members.length * 0.5 + random() * 0.1 };
    });
    const best = scored.sort((a, b) => a.cost - b.cost)[0];
    if (!best) continue;
    if (teams[best.index].length >= capacity[best.index]) {
      capacity[best.index] += 1;
      extraSlots -= 1;
    }
    teams[best.index].push(player);
  }

  return {
    teams: teams.map((members) => members.map((member) => member.id)),
    missingGoalkeepers: Math.max(0, teamCount - goalkeepers.length),
  };
}
