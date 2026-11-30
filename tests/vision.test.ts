import { describe, expect, it } from 'vitest';
import { createHarvester } from '../src/game/harvest';
import { createWalker, faceTo } from '../src/game/movement';
import { canHear, canSee, watchersOf } from '../src/game/vision';

const at = (x: number, y: number) => createHarvester(createWalker({ x, y }));

describe('パテが見える範囲（同じ画面）', () => {
  it('同じ画面なら、遠くてもどの方向でも見える', () => {
    const h = at(40, 40);
    faceTo(h.walker, 'right');
    expect(canSee(h, { x: 340, y: 40 })).toBe(true);
    expect(canSee(h, { x: 40, y: 600 })).toBe(true);
  });

  it('隣の画面のパテは、すぐそばでも見えない', () => {
    const h = at(350, 300);
    expect(canSee(h, { x: 370, y: 300 })).toBe(false);
  });

  it('音は隣の画面まで聞こえる。2つ先は聞こえない', () => {
    const h = at(350, 300);
    expect(canHear(h, { x: 370, y: 300 })).toBe(true);
    expect(canHear(h, { x: 370, y: 700 })).toBe(true);
    expect(canHear(h, { x: 730, y: 300 })).toBe(false);
  });

  it('見ているパテ：同じ画面の、置物でないパテだけ', () => {
    const a = at(20, 20);
    const b = at(340, 600);
    const statue = at(100, 100);
    statue.frozen = true;
    const far = at(400, 20);
    expect(watchersOf([a, b, statue, far], { x: 30, y: 30 }, [a])).toEqual([b]);
  });
});
