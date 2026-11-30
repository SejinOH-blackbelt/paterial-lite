// 雷のスイッチを入れた瞬間に出る、地図全体の縮小図（Nov 29 使い手の決定）。
// その瞬間の全員の位置が点で分かる（動きは追わない）。点はみんな同じ見た目で、スパイかどうかは分からない。
// 置物は灰色の丸（会議の地図と同じ）、自分だけ金色。触っても下へ通す（スティックの操作をじゃましない）。
import Phaser from 'phaser';
import { COLORS, SCREEN } from '../game/config';
import { gameMap } from '../game/maps';
import type { Point } from '../game/movement';
import { MeetingMap } from './MeetingMap';
import { label, pinToScreen } from './ui';

export interface ScanDot extends Point {
  kind: 'me' | 'pate';
}

/** 縮小図を出して、seconds 秒で消す。statues：置物の場所。shrineAt：土の祠の場所 */
export function showThunderScan(scene: Phaser.Scene, dots: readonly ScanDot[], statues: Point[], shrineAt: Point | undefined, seconds: number): void {
  const { world } = gameMap();
  const top = 120;
  // 横は 320、縦は 420 におさまる大きさ
  const width = Math.min(320, (420 * world.width) / world.height);
  const left = (SCREEN.width - width) / 2;
  const map = new MeetingMap(scene, left, top, width, false, statues, shrineAt);
  const s = map.scale;
  // 画面の区切り（どの画面にだれがいるか分かるように）
  const grid = scene.add.graphics();
  grid.lineStyle(1, COLORS.uiCream, 0.55);
  for (let x = SCREEN.width; x < world.width; x += SCREEN.width) grid.lineBetween(x * s, 0, x * s, world.height * s);
  for (let y = SCREEN.height; y < world.height; y += SCREEN.height) grid.lineBetween(0, y * s, world.width * s, y * s);
  map.container.add(grid);
  for (const d of dots) {
    const me = d.kind === 'me';
    map.container.add(scene.add.circle(d.x * s, d.y * s, me ? 6 : 5, me ? COLORS.uiHoney : 0xfff8e8).setStrokeStyle(2, COLORS.ink));
  }
  const title = label(scene, SCREEN.width / 2, top - 18, '雷のひかり：いま みんなは ここ！', 15);
  const all = pinToScreen(scene.add.container(0, 0, [map.container, title]).setDepth(9600).setAlpha(0));
  scene.tweens.add({ targets: all, alpha: 1, duration: 150 });
  scene.tweens.add({ targets: all, alpha: 0, delay: Math.max(0, seconds * 1000 - 300), duration: 300, onComplete: () => all.destroy() });
}
