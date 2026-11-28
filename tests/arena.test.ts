import { describe, expect, it } from 'vitest';
import { ARENA, cells, costOf, cpuFormation, cpuMove, resolveRound, sample, startTeam, validFormation, verdict } from '../src/arena/rules';
import type { Formation, UnitSpec } from '../src/arena/rules';

function formation(units: Record<number, UnitSpec>): Formation {
  return Array.from({ length: cells }, (_, i) => units[i] ?? null);
}

const fire: UnitSpec = { role: 'guard', element: 'fire', model: 'basic' };
const water: UnitSpec = { ...fire, element: 'water' };

describe('パテ隊列戦', () => {
  it('CPUも予算18以内で組み、前に出すと有利なときは隊列を回す', () => {
    const cpu = cpuFormation();
    expect(validFormation(cpu)).toBe(true);
    expect(cpu.filter(Boolean)).toHaveLength(6);
    expect(cpuMove([startTeam(formation({ 0: fire })), startTeam(formation({ 4: water }))])).toBe('rotate');
  });

  it('コスト18でふつうのパテ9体と精鋭6体の両方を編成できる', () => {
    const basic = sample();
    const elite: Formation = basic.map((unit, i) => unit && i < 8 ? { ...unit, model: 'elite' } : null);
    expect([basic, elite].map(costOf)).toEqual([18, 18]);
    expect(validFormation(basic)).toBe(true);
    expect(validFormation(elite)).toBe(true);
    expect(validFormation(basic.map((u) => u && { ...u, model: 'elite' }))).toBe(false);
    expect(validFormation(basic.map((u) => u && { ...u, role: 'bad' }))).toBe(false);
  });

  it('ローテーションして中列の水を前に出すと、火に相克の強化が効く', () => {
    const a = startTeam(formation({ 4: water }));
    const b = startTeam(formation({ 0: fire }));
    const exchange = resolveRound([a, b], ['rotate', 'hold']);
    expect(exchange.arranged[0][0]?.element).toBe('water');
    expect(exchange.waves.map((p) => p[0].power)).toEqual([5, 2]);
    expect(exchange.next[1][0]?.stamina).toBe(0);
    expect(exchange.next[0][0]?.stamina).toBe(3);
    expect(a[4]?.stamina).toBe(5);
    expect(verdict(exchange.next, 1)).toBe(0);
  });

  it('相生は同じ筋で支援し、体力を使い切ったパテは波を出さない', () => {
    const a = startTeam(formation({ 0: water, 8: { ...water, role: 'support', element: 'wind' } }));
    const b = startTeam(formation({ 0: water }));
    const wave = resolveRound([a, b], ['hold', 'hold']).waves[0][0];
    expect(wave).toMatchObject({ power: 4, boosted: true });
    a[8]!.stamina = 0;
    expect(resolveRound([a, b], ['hold', 'hold']).waves[0][0]).toMatchObject({ power: 3, boosted: false });
    expect(verdict([a, b], ARENA.rounds)).toBe('draw');
  });

  it('正面が空くと前衛は隣、中距離は同じ筋の後列、射手は斜め後ろを選ぶ', () => {
    const attackers = startTeam(formation({ 1: fire, 5: { ...fire, role: 'ranged' }, 9: { ...fire, role: 'diagonal' } }));
    const withFront = startTeam(formation({ 1: water, 0: water, 9: water, 10: water }));
    const open = startTeam(formation({ 0: water, 9: water, 10: water }));
    expect(resolveRound([attackers, withFront], ['hold', 'hold']).waves[0].map((p) => p.to)).toEqual([1, 1, 1]);
    expect(resolveRound([attackers, open], ['hold', 'hold']).waves[0].map((p) => p.to)).toEqual([0, 9, 10]);
    const wrongRows = startTeam(formation({ 0: { ...fire, role: 'diagonal' }, 4: fire }));
    expect(resolveRound([wrongRows, withFront], ['hold', 'hold']).waves[0]).toEqual([]);
  });

  it('後列の置物がマスをふさぎ、前列の置物と他のパテは空いたマスを回る', () => {
    const attackers = startTeam(formation({ 0: water, 5: { ...water, role: 'ranged', model: 'elite' } }));
    const targets = startTeam(formation({ 0: fire, 4: { ...fire, role: 'ranged' }, 9: { ...fire, role: 'support' } }));
    targets[9]!.stamina = 2;
    const exchange = resolveRound([attackers, targets], ['hold', 'hold']);
    expect(exchange.next[1][0]).toMatchObject({ stamina: 0, blocksCell: false });
    expect(exchange.next[1][9]).toMatchObject({ stamina: 0, blocksCell: true });
    const assembled = resolveRound(exchange.next, ['hold', 'rotate']).arranged[1];
    expect(assembled[9]).toBe(exchange.next[1][9]);
    expect(assembled[8]).toBe(exchange.next[1][0]);
    expect(assembled[0]).toBe(exchange.next[1][4]);
  });
});
