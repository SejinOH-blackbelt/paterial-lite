// 視界と聞こえる範囲（画面表示 Phaser には依存しない）。
// 画面切りかえ式の地図：同じ画面にいれば、遠くても向きに関係なく見える。隣の画面は見えない。
// 音は隣の画面まで（小さく）聞こえる。
import type { Harvester } from './harvest';
import type { Point } from './movement';
import { sameScreen, screenGap } from './screens';

/** h から p が見えるか（同じ画面か） */
export function canSee(h: Harvester, p: Point): boolean {
  return sameScreen(h.walker.pos, p);
}

/** h に p の音が聞こえるか（隣の画面まで） */
export function canHear(h: Harvester, p: Point): boolean {
  return screenGap(h.walker.pos, p) <= 1;
}

/** p と同じ画面にいて、p のほうが見えているパテ（except は除く。置物は見ていない） */
export function watchersOf(all: readonly Harvester[], p: Point, except: readonly Harvester[]): Harvester[] {
  return all.filter((o) => !except.includes(o) && !o.frozen && canSee(o, p));
}
