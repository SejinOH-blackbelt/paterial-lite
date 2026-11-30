import { describe, expect, it } from 'vitest';
import { HUD_BUTTONS, SCREEN } from '../src/game/config';
import { CLASSIC_MAP, type GameMap } from '../src/game/maps';
import type { Point } from '../src/game/movement';
import { screenOf } from '../src/game/screens';

/** 画面の上の帯（ゲージ・残り時間・儀式・やめる・支持度）が重なる高さ。足元がこれより下にあれば見える */
const TOP_BAND = 130;
/** 画面の境目から、これだけはなれていれば見やすい */
const EDGE = 24;
/** 施設は絵が大きい（幅 約76・高さ 約90）ので、境目と上の帯から、もっとはなす */
const FACILITY_EDGE = 40;
const FACILITY_TOP = 170;

/** 大事な物（スイッチの候補・採取場・施設・名物・依代の祠・宝物庫・出口・土の祠・祭壇） */
function importantPoints(map: GameMap): { what: string; p: Point }[] {
  return [
    ...map.spotSites.map((p) => ({ what: `スイッチ候補(${p.zone})`, p })),
    ...map.resourcePoints.map((p) => ({ what: `採取場 ${p.id}`, p })),
    ...map.facilities.map((p) => ({ what: `施設 ${p.id}`, p })),
    ...map.landmarks.map((p) => ({ what: `名物 ${p.id}`, p })),
    { what: '依代の祠', p: map.yorishiro },
    ...map.vaultSites.map((p) => ({ what: `宝物庫 ${p.id}`, p })),
    ...map.exitSites.map((p) => ({ what: `出口 ${p.id}`, p })),
    ...map.shrineSites.map((p) => ({ what: `土の祠 ${p.id}`, p })),
    ...map.altars.map((p) => ({ what: `祭壇(${p.zone})`, p })),
  ];
}

/** その画面の中での場所 */
function local(p: Point): Point {
  const c = screenOf(p);
  return { x: p.x - c.col * SCREEN.width, y: p.y - c.row * SCREEN.height };
}

describe('いつもの採取場：画面の切りかえ', () => {
  const map = CLASSIC_MAP;

  it('地図はちょうど横2×縦2の画面', () => {
    expect(map.world.width).toBe(SCREEN.width * 2);
    expect(map.world.height).toBe(SCREEN.height * 2);
  });

  it('大事な物は、ボタンの裏・上の帯・画面の境目のそばにない', () => {
    const bad: string[] = [];
    for (const { what, p } of importantPoints(map)) {
      const q = local(p);
      const c = screenOf(p);
      if (p.x < 0 || p.y < 0 || p.x >= map.world.width || p.y >= map.world.height) bad.push(`${what} (${p.x},${p.y}) が地図の外`);
      const big = what.startsWith('施設');
      const edge = big ? FACILITY_EDGE : EDGE;
      for (const [name, b] of Object.entries(HUD_BUTTONS)) {
        if (Math.hypot(q.x - b.x, q.y - b.y) < b.r + 20) bad.push(`${what} (${p.x},${p.y}) がボタン ${name} の裏`);
      }
      if (q.y < (big ? FACILITY_TOP : TOP_BAND)) bad.push(`${what} (${p.x},${p.y}) が上の帯の裏`);
      // 地図の外側のふちは隣の画面がないので気にしない。内側の境目だけ
      if (c.col > 0 && q.x < edge) bad.push(`${what} (${p.x},${p.y}) が左の境目のそば`);
      if ((c.col + 1) * SCREEN.width < map.world.width && q.x > SCREEN.width - edge) bad.push(`${what} (${p.x},${p.y}) が右の境目のそば`);
      if ((c.row + 1) * SCREEN.height < map.world.height && q.y > SCREEN.height - edge) bad.push(`${what} (${p.x},${p.y}) が下の境目のそば`);
    }
    expect(bad).toEqual([]);
  });
});
