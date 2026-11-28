import { ARENA } from './rules';
import type { Pulse, Team } from './rules';
import type { ElementId } from '../game/elements';

const WALK_MS = 330;
const CLOUD_MS = 560;
const RETURN_MS = 230;
const POCO_AT = [30, 128, 240, 331];
export const CLASH_MS = WALK_MS + CLOUD_MS + RETURN_MS;

let audio: AudioContext | undefined;

export function unlockClashAudio(): void {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state !== 'running') void audio.resume().catch(() => {});
}

function playPocos(): void {
  const context = audio;
  if (context?.state !== 'running') return;
  for (const [i, ms] of POCO_AT.entries()) {
    const at = context.currentTime + (WALK_MS + ms) / 1000;
    const sound = context.createOscillator();
    const gain = context.createGain();
    sound.frequency.setValueAtTime(i % 2 ? 410 : 530, at);
    sound.frequency.exponentialRampToValueAtTime(155, at + 0.06);
    gain.gain.setValueAtTime(0.001, at);
    gain.gain.exponentialRampToValueAtTime(0.115, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.09);
    sound.connect(gain).connect(context.destination);
    sound.start(at);
    sound.stop(at + 0.095);
  }
}

interface Actor {
  element: ElementId;
  pate: HTMLElement;
  center: DOMRect;
  lane: number;
}

function front(team: Team, side: string): Actor[] {
  return Array.from({ length: ARENA.columns }, (_, col) => {
    const index = team.findIndex((unit, i) => i % ARENA.columns === col && unit && unit.stamina > 0);
    const unit = team[index];
    const cell = document.getElementById(`${side}-${index}`);
    const pate = cell?.querySelector<HTMLElement>('.pate');
    return unit && pate ? { element: unit.element, pate, center: pate.getBoundingClientRect(), lane: col } : null;
  }).filter((entry): entry is Actor => entry !== null);
}

function walk(actor: Actor, x: number, y: number, offset: number): void {
  const { element, pate, center } = actor;
  const runner = pate.cloneNode(true) as HTMLElement;
  const overlay = document.createElement('span');
  overlay.className = `clash-runner ${element}`;
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.left = `${center.x}px`;
  overlay.style.top = `${center.y}px`;
  const dx = x + offset - center.x - center.width / 2;
  const dy = y - center.y - center.height / 2;
  overlay.style.setProperty('--walk-x', `${dx}px`);
  overlay.style.setProperty('--walk-y', `${dy}px`);
  overlay.style.setProperty('--walk-time', `${WALK_MS}ms`);
  overlay.style.setProperty('--return-time', `${RETURN_MS}ms`);
  overlay.style.setProperty('--return-delay', `${WALK_MS + CLOUD_MS}ms`);
  overlay.append(runner);
  document.body.append(overlay);
  pate.style.visibility = 'hidden';
  window.setTimeout(() => {
    overlay.remove();
    pate.style.visibility = '';
  }, CLASH_MS);
}

const puffs = [[-28, 4], [-13, -14], [10, -10], [26, 5], [-16, 13], [8, 13], [24, -11]];
const sparks = [[-35, -17], [29, -24], [34, 12]];

function cloud(x: number, y: number, boosted: boolean): void {
  const node = document.createElement('span');
  node.className = boosted ? 'clash-cloud boosted' : 'clash-cloud';
  node.setAttribute('aria-hidden', 'true');
  node.style.left = `${x}px`;
  node.style.top = `${y}px`;
  node.style.setProperty('--cloud-delay', `${WALK_MS}ms`);
  node.style.setProperty('--cloud-time', `${CLOUD_MS}ms`);
  for (const [layout, cls] of [[puffs, 'dust'], [sparks, 'spark']] as const) {
    for (const [i, [px, py]] of layout.entries()) {
      const fleck = document.createElement('i');
      fleck.className = cls;
      fleck.style.setProperty('--px', `${px}px`);
      fleck.style.setProperty('--py', `${py}px`);
      fleck.style.setProperty('--puff-delay', `${i * 12}ms`);
      node.append(fleck);
    }
  }
  document.body.append(node);
  window.setTimeout(() => node.remove(), WALK_MS + CLOUD_MS);
}

export function showClash(self: Team, foe: Team, waves: [Pulse[], Pulse[]]): number {
  if (!waves[0].length && !waves[1].length) return RETURN_MS;
  playPocos();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return WALK_MS + CLOUD_MS;
  const ours = front(self, 'self');
  const rivals = front(foe, 'foe');
  for (const [i, oursActor] of ours.entries()) {
    const rival = rivals[i];
    if (!rival) break;
    const x = (oursActor.center.x + rival.center.x) / 2 + oursActor.center.width / 2;
    const y = (oursActor.center.y + rival.center.y + oursActor.center.height) / 2;
    walk(oursActor, x, y, -7);
    walk(rival, x, y, 7);
    const assisted = (n: number, actor: Actor) => waves[n].some((wave) => wave.boosted && wave.from % ARENA.columns === actor.lane);
    const boosted = assisted(0, oursActor) || assisted(1, rival);
    cloud(x, y, boosted);
  }
  return CLASH_MS;
}

/** 新しく置物になったマスから、素焼きの小さなかけらが落ちる。 */
export function showCrumble(before: Team, after: Team, side: string): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const [i, unit] of after.entries()) {
    const previous = before[i];
    if (unit?.stamina !== 0 || !previous || previous.stamina <= 0) continue;
    const cell = document.getElementById(`${side}-${i}`);
    if (!cell) continue;
    const crumbs = document.createElement('span');
    crumbs.className = 'crumble';
    crumbs.setAttribute('aria-hidden', 'true');
    for (let chip = 0; chip < 8; chip++) {
      const speck = document.createElement('i');
      const n = chip - 3.5;
      speck.style.setProperty('--dx', `${n * 8}px`);
      speck.style.setProperty('--fall', `${12 + (chip % 3) * 5}px`);
      speck.style.setProperty('--spin', `${n * 93}deg`);
      speck.style.setProperty('--delay', `${chip * 19}ms`);
      crumbs.append(speck);
    }
    cell.append(crumbs);
    window.setTimeout(() => crumbs.remove(), 570);
  }
}
