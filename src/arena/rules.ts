import { ELEMENT_KE, ELEMENT_SHENG, ELEMENTS } from '../game/config';
import type { ElementId } from '../game/elements';

export const ARENA = { columns: 4, rows: 3, limit: 9, budget: 18, rounds: 12, support: 1, affinity: 1.5 } as const;
export const ROLES = {
  guard: { name: '前衛', mark: '盾', row: 0, pulse: 3 },
  ranged: { name: '中距離', mark: '波', row: 1, pulse: 2 },
  support: { name: '支援', mark: '結', row: 2, pulse: 0 },
} as const;
export const MODELS = {
  basic: { name: 'ふつう', cost: 2, stamina: 5, bonus: 0 },
  elite: { name: '精鋭', cost: 3, stamina: 8, bonus: 1 },
} as const;

export interface UnitSpec { role: keyof typeof ROLES; element: ElementId; model: keyof typeof MODELS }
export interface Unit extends UnitSpec { stamina: number }
export type Formation = (UnitSpec | null)[];
export type Team = (Unit | null)[];
export type Move = 'hold' | 'rotate';
export interface Pulse { from: number; to: number; power: number; element: ElementId; boosted: boolean }
export type Verdict = 0 | 1 | 'draw';
export const cells = ARENA.columns * ARENA.rows;
export const sample = (): Formation => Array.from({ length: cells }, (_, i) => i % 4 === 3 ? null : ({
  role: (['guard', 'ranged', 'support'] as const)[Math.floor(i / 4)],
  element: (['fire', 'water', 'earth', 'thunder', 'wind'] as const)[Math.min(4, Math.floor(i / 4) + i % 4)],
  model: 'basic',
}));

export function costOf(formation: Formation): number {
  return formation.reduce((cost, unit) => cost + (unit ? MODELS[unit.model].cost : 0), 0);
}

export function validFormation(raw: unknown): raw is Formation {
  if (!Array.isArray(raw) || raw.length !== cells) return false;
  const units = raw.filter((unit) => unit !== null);
  return units.length > 0 && units.length <= ARENA.limit && units.every((u) =>
    u && Object.hasOwn(ROLES, u.role) && Object.hasOwn(MODELS, u.model) && ELEMENTS.includes(u.element)
  ) && costOf(raw) <= ARENA.budget;
}

export function startTeam(formation: Formation): Team {
  return formation.map((unit) => unit && { ...unit, stamina: MODELS[unit.model].stamina });
}

const row = (i: number) => Math.floor(i / ARENA.columns);
const lane = (i: number) => i % ARENA.columns;
const active = (u: Unit | null): u is Unit => !!u && u.stamina > 0;

function arrange(team: Team, move: Move): Team {
  return move === 'hold' ? team : team.slice(ARENA.columns).concat(team.slice(0, ARENA.columns));
}

function pulses(team: Team, enemy: Team): Pulse[] {
  const exposed = Array.from({ length: ARENA.columns }, (_, col) => enemy.findIndex((u, i) => lane(i) === col && active(u)));
  return team.flatMap((unit, from): Pulse[] => {
    if (!active(unit)) return [];
    const role = ROLES[unit.role];
    const base = row(from) === role.row ? role.pulse : row(from) === 0 ? 1 : 0;
    if (!base) return [];
    const col = lane(from);
    const to = exposed.filter((i) => i >= 0).sort((a, b) => Math.abs(lane(a) - col) - Math.abs(lane(b) - col))[0];
    if (to === undefined) return [];
    const helper = team[(ARENA.rows - 1) * ARENA.columns + col];
    const boosted = active(helper) && helper.role === 'support' && ELEMENT_SHENG[helper.element] === unit.element;
    const target = enemy[to]!;
    const ratio = ELEMENT_KE[unit.element] === target.element ? ARENA.affinity : ELEMENT_KE[target.element] === unit.element ? 1 / ARENA.affinity : 1;
    const power = Math.max(1, Math.round((base + MODELS[unit.model].bonus + (boosted ? ARENA.support : 0)) * ratio));
    return [{ from, to, power, element: unit.element, boosted }];
  });
}

function receive(team: Team, waves: Pulse[]): Team {
  return team.map((unit, i) => unit && ({
    ...unit,
    stamina: Math.max(0, unit.stamina - waves.filter((p) => p.to === i).reduce((sum, p) => sum + p.power, 0)),
  }));
}

export function resolveRound(teams: [Team, Team], moves: [Move, Move]) {
  const arranged: [Team, Team] = [arrange(teams[0], moves[0]), arrange(teams[1], moves[1])];
  const waves: [Pulse[], Pulse[]] = [pulses(arranged[0], arranged[1]), pulses(arranged[1], arranged[0])];
  const next: [Team, Team] = [receive(arranged[0], waves[1]), receive(arranged[1], waves[0])];
  return { arranged, next, waves };
}

export const staminaOf = (team: Team) => team.reduce((sum, unit) => sum + (unit?.stamina ?? 0), 0);

export function cpuFormation(): Formation {
  return sample().map((unit, i) => unit && [0, 1, 4, 6, 8, 10].includes(i) ? { ...unit, model: 'elite' } : null);
}

/** 人の今の選択を知らずに、維持・交代の両方を想定して次の手を選ぶ。 */
export function cpuMove(teams: [Team, Team]): Move {
  const score = (move: Move) => (['hold', 'rotate'] as const).reduce((total, human) => {
    const { next } = resolveRound(teams, [human, move]);
    return total + staminaOf(next[1]) - staminaOf(next[0]);
  }, 0);
  return score('rotate') > score('hold') ? 'rotate' : 'hold';
}

export function verdict(teams: [Team, Team], round: number): Verdict | null {
  const [a, b] = teams.map(staminaOf);
  if (a > 0 && b > 0 && round < ARENA.rounds) return null;
  return a === b ? 'draw' : a > b ? 0 : 1;
}
