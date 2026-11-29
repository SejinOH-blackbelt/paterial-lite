// 画面のマス目（画面表示 Phaser には依存しない）。
// 地図を左上から画面1枚（SCREEN 360×640）ずつに区切る。見える・聞こえるの判定と、カメラの止まる場所に使う。
import { SCREEN, SCREEN_VIEW } from './config';
import type { Point } from './movement';

export interface ScreenCell {
  col: number;
  row: number;
}

/** その場所がどの画面か */
export function screenOf(p: Point): ScreenCell {
  return { col: Math.max(0, Math.floor(p.x / SCREEN.width)), row: Math.max(0, Math.floor(p.y / SCREEN.height)) };
}

/** 2つの場所が同じ画面か */
export function sameScreen(a: Point, b: Point): boolean {
  return screenGap(a, b) === 0;
}

/** 何画面はなれているか（上下左右も斜めも、隣なら 1） */
export function screenGap(a: Point, b: Point): number {
  const ca = screenOf(a);
  const cb = screenOf(b);
  return Math.max(Math.abs(ca.col - cb.col), Math.abs(ca.row - cb.row));
}

/**
 * 次に映す画面。今の画面の外へ margin 以上入ったときだけ切りかえる（縦と横は別々に見る）。
 * current が null なら、その場所の画面
 */
export function nextScreen(current: ScreenCell | null, p: Point, margin: number): ScreenCell {
  const at = screenOf(p);
  if (!current) return at;
  const pick = (cur: number, now: number, v: number, size: number): number => {
    if (now === cur) return cur;
    const left = cur * size;
    const right = left + size;
    const into = v < left ? left - v : v - right;
    return into >= margin ? now : cur;
  };
  return { col: pick(current.col, at.col, p.x, SCREEN.width), row: pick(current.row, at.row, p.y, SCREEN.height) };
}

/** その画面を映すときのカメラの左上（地図の外は映さない） */
export function screenOrigin(cell: ScreenCell, world: { width: number; height: number }): Point {
  const clamp = (v: number, max: number) => Math.min(Math.max(0, v), Math.max(0, max));
  return {
    x: clamp(cell.col * SCREEN.width, world.width - SCREEN.width),
    y: clamp(cell.row * SCREEN.height, world.height - SCREEN.height),
  };
}

/** 音の大きさ：同じ画面なら 1、隣の画面なら小さく、それより遠いと 0 */
export function hearVolume(listener: Point, source: Point): number {
  const gap = screenGap(listener, source);
  return gap === 0 ? 1 : gap === 1 ? SCREEN_VIEW.neighborVolume : 0;
}
