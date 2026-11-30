// どこでもスティック（Nov 29 使い手の決定）：ボタン以外の場所を触ると、そこがスティックの真ん中になる。
// そのまま指をすべらせた方向へパテが進む（大きくすべらせるほど速い）。指を離すと止まり、スティックの絵は消える。
// パソコンでは矢印キーと WASD でも動かせる（2つ押せば斜め。8方向）。
import Phaser from 'phaser';
import { COLORS, STICK } from '../game/config';
import { pinToScreen, screenPoint } from './ui';

export class Stick {
  private readonly base: Phaser.GameObjects.Graphics;
  private readonly knob: Phaser.GameObjects.Graphics;
  /** スティックを使えるか（会議・ミニゲームのあいだは使えない） */
  private enabled = true;
  /** スティックをつかんでいる指（なければ null） */
  private pointer: number | null = null;
  /** 触りはじめた場所（スティックの真ん中。画面の座標） */
  private center = { x: 0, y: 0 };
  /** つまみの位置（真ん中からのずれ。-1〜1） */
  private touch = { x: 0, y: 0 };
  private keys: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key[]> | null = null;

  constructor(scene: Phaser.Scene) {
    this.base = pinToScreen(scene.add.graphics().setDepth(9300).setVisible(false));
    this.knob = pinToScreen(scene.add.graphics().setDepth(9301).setVisible(false));
    const b = this.base;
    b.fillStyle(COLORS.ink, 0.25).fillCircle(0, 0, STICK.radius + 14);
    b.lineStyle(3, COLORS.uiPaper, 0.45).strokeCircle(0, 0, STICK.radius + 6);
    // 8方向の目印
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      b.fillStyle(COLORS.uiPaper, i % 2 === 0 ? 0.7 : 0.4).fillCircle(Math.cos(a) * (STICK.radius + 6), Math.sin(a) * (STICK.radius + 6), i % 2 === 0 ? 3.5 : 2.5);
    }
    this.knob.fillStyle(COLORS.ink, 0.8).fillCircle(0, 2, 27);
    this.knob.fillStyle(COLORS.uiPaper, 0.85).fillCircle(0, 0, 24);
    this.knob.lineStyle(2, COLORS.uiPaperEdge, 0.85).strokeCircle(0, 0, 16);
    const kb = scene.input.keyboard;
    if (kb) {
      const K = Phaser.Input.Keyboard.KeyCodes;
      const add = (...codes: number[]) => codes.map((c) => kb.addKey(c, false));
      this.keys = { up: add(K.UP, K.W), down: add(K.DOWN, K.S), left: add(K.LEFT, K.A), right: add(K.RIGHT, K.D) };
    }
  }

  /** 指が置かれた。使えるときは、触った場所を真ん中にしてつかむ（true を返す） */
  down(p: Phaser.Input.Pointer): boolean {
    if (this.pointer !== null || !this.enabled) return false;
    this.pointer = p.id;
    this.center = screenPoint(p);
    this.touch = { x: 0, y: 0 };
    this.base.setPosition(this.center.x, this.center.y).setVisible(true);
    this.knob.setPosition(this.center.x, this.center.y).setVisible(true);
    return true;
  }

  /** 指をすべらせた */
  move(p: Phaser.Input.Pointer): void {
    if (p.id !== this.pointer) return;
    const q = screenPoint(p);
    let dx = (q.x - this.center.x) / STICK.radius;
    let dy = (q.y - this.center.y) / STICK.radius;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    this.touch = { x: dx, y: dy };
  }

  /** 指が離れた */
  up(p: Phaser.Input.Pointer): void {
    if (p.id !== this.pointer) return;
    this.reset();
  }

  /** つかんでいた記録を消す（会議の画面に切りかわって、指を離したことが届かないときのため） */
  reset(): void {
    this.pointer = null;
    this.touch = { x: 0, y: 0 };
    this.base.setVisible(false);
    this.knob.setVisible(false);
  }

  /** いまの操作：進む方向（長さ 0〜1。0 なら止まる） */
  state(): { x: number; y: number } {
    let { x, y } = this.touch;
    if (this.keys && this.pointer === null) {
      const on = (d: 'up' | 'down' | 'left' | 'right') => (this.keys![d].some((k) => k.isDown) ? 1 : 0);
      x = on('right') - on('left');
      y = on('down') - on('up');
      const len = Math.hypot(x, y);
      if (len > 0) return { x: x / len, y: y / len };
    }
    if (Math.hypot(x, y) < STICK.deadZone) return { x: 0, y: 0 };
    return { x, y };
  }

  /** 使えるか（会議・ミニゲームのあいだは使えない） */
  get isVisible(): boolean {
    return this.enabled;
  }

  setVisible(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    if (!on) this.reset(); // 使えなくなったら、つかんでいた指も離したことにする
  }

  /** 毎コマ呼ぶ：つまみを指の位置へ動かす */
  update(): void {
    if (this.pointer === null) return;
    this.knob.setPosition(this.center.x + this.touch.x * STICK.radius, this.center.y + this.touch.y * STICK.radius);
  }
}
