import { describe, expect, it } from 'vitest';
import { SCREEN_VIEW } from '../src/game/config';
import { hearVolume, nextScreen, sameScreen, screenGap, screenOf, screenOrigin } from '../src/game/screens';

describe('画面のマス目', () => {
  it('どの画面にいるか（左上から 360×640 ずつ）', () => {
    expect(screenOf({ x: 359, y: 639 })).toEqual({ col: 0, row: 0 });
    expect(screenOf({ x: 360, y: 640 })).toEqual({ col: 1, row: 1 });
    expect(screenOf({ x: -5, y: -5 })).toEqual({ col: 0, row: 0 });
  });

  it('同じ画面か・何画面はなれているか（斜め隣も1）', () => {
    expect(sameScreen({ x: 10, y: 10 }, { x: 350, y: 630 })).toBe(true);
    expect(sameScreen({ x: 10, y: 10 }, { x: 370, y: 10 })).toBe(false);
    expect(screenGap({ x: 10, y: 10 }, { x: 370, y: 650 })).toBe(1);
    expect(screenGap({ x: 10, y: 10 }, { x: 730, y: 10 })).toBe(2);
  });

  it('境目を少しこえただけでは切りかえない（行ったり来たりでガタつかない）', () => {
    const cur = { col: 0, row: 0 };
    expect(nextScreen(cur, { x: 365, y: 300 }, 12)).toEqual(cur);
    expect(nextScreen(cur, { x: 373, y: 300 }, 12)).toEqual({ col: 1, row: 0 });
    expect(nextScreen(null, { x: 365, y: 300 }, 12)).toEqual({ col: 1, row: 0 });
    // 斜めにこえたとき：縦だけ十分に入っていれば縦だけ切りかえる
    expect(nextScreen(cur, { x: 365, y: 660 }, 12)).toEqual({ col: 0, row: 1 });
  });

  it('画面の左上：地図の外を映さない（幅が360の倍数でない地図も）', () => {
    expect(screenOrigin({ col: 5, row: 0 }, { width: 1880, height: 2680 })).toEqual({ x: 1520, y: 0 });
    expect(screenOrigin({ col: 1, row: 1 }, { width: 720, height: 1280 })).toEqual({ x: 360, y: 640 });
    expect(screenOrigin({ col: 1, row: 1 }, { width: 720, height: 1240 })).toEqual({ x: 360, y: 600 });
  });

  it('音の大きさ：同じ画面はふつう、隣は小さく、それより遠いと聞こえない', () => {
    expect(hearVolume({ x: 10, y: 10 }, { x: 350, y: 630 })).toBe(1);
    expect(hearVolume({ x: 10, y: 10 }, { x: 370, y: 650 })).toBe(SCREEN_VIEW.neighborVolume);
    expect(hearVolume({ x: 10, y: 10 }, { x: 730, y: 10 })).toBe(0);
  });
});
