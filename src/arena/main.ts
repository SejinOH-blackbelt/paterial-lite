import './style.css';
import { ELEMENT_NAMES, ELEMENTS, ELEMENT_KE, ELEMENT_SHENG } from '../game/config';
import type { ElementId } from '../game/elements';
import { inviteUrl, RelayClient, roomFromUrl } from '../net/relay';
import { ARENA, cells, costOf, cpuFormation, cpuMove, MODELS, resolveRound, ROLES, sample, staminaOf, startTeam, validFormation, verdict } from './rules';
import type { Formation, Move, Pulse, Team, UnitSpec, Verdict } from './rules';

const PROTOCOL = 'pate-arena-1';
const ANIMATION_MS = 640;
const app = document.querySelector<HTMLElement>('#app')!;
const relay = new RelayClient();
const rowNames = ['前列', '中列', '後列'];
type Mode = 'lobby' | 'build' | 'play' | 'over';
let mode: Mode = 'lobby';
let status = '';
let connecting = false;
let opponent = 0;
let formation = sample();
let chosen = 0;
let pick: UnitSpec = { role: 'guard', element: 'fire', model: 'basic' };
let locked = false;
let teams: [Team, Team];
let setup: [Formation | null, Formation | null] = [null, null];
let moves: [Move | null, Move | null] = [null, null];
let localMove: Move | null = null;
let round = 1;
let result: Verdict = 'draw';
let animating = false;
let solo = false;
let lastExchange = '';
const mine = () => solo || relay.isHost ? 0 : 1;
const rival = () => 1 - mine();
const send = (message: object) => relay.send(opponent, { arena: PROTOCOL, ...message });

function rosterCell(unit: Formation[number] | Team[number], i: number, editable: boolean, side: string): string {
  const model = unit && MODELS[unit.model];
  const stamina = unit && 'stamina' in unit ? Number(unit.stamina) : null;
  const rested = stamina === 0;
  const content = unit && model ? `
    <span class="pate" aria-hidden="true"><i></i><b></b></span>
    <span class="unit-name">${ELEMENT_NAMES[unit.element]}・${ROLES[unit.role].name}</span>
    <small>${rested ? '休憩中' : stamina === null ? model.name : `体力 ${stamina}`}</small>` : '<span class="empty" aria-hidden="true">＋</span>';
  const cls = `cell ${unit?.element ?? 'empty-cell'} ${rested ? 'rested' : ''} ${editable && i === chosen ? 'chosen' : ''}`;
  const title = `${rowNames[Math.floor(i / ARENA.columns)]}${(i % ARENA.columns) + 1} ${unit ? ELEMENT_NAMES[unit.element] + 'の' + ROLES[unit.role].name : '空き'}`;
  return editable ? `<button class="${cls}" data-cell="${i}" aria-label="${title}" aria-pressed="${i === chosen}" ${locked ? 'disabled' : ''}>${content}</button>` :
    `<div class="${cls}" id="${side}-${i}" aria-label="${title}">${content}</div>`;
}

function board(data: Formation | Team, side: string, editable = false, facing = false): string {
  const rows = [0, 1, 2];
  if (facing) rows.reverse();
  return `<div class="board">${rows.map((row) => `<div class="row"><span class="row-label">${rowNames[row]}</span>${data.slice(row * ARENA.columns, (row + 1) * ARENA.columns).map((u, i) =>
    rosterCell(u, row * ARENA.columns + i, editable, side)).join('')}</div>`).join('')}</div>`;
}

function options(values: [string, string][], selected: string): string {
  return values.map(([id, name]) => `<option value="${id}" ${selected === id ? 'selected' : ''}>${name}</option>`).join('');
}

function lobby(): string {
  if (relay.room) return `<section class="sheet lobby"><h2>合言葉 <strong>${relay.room}</strong></h2>
    <button data-action="copy">招待リンクをコピー</button>
    <input class="invite" aria-label="招待リンク" readonly value="${inviteUrl(relay.room).replaceAll('&', '&amp;').replaceAll('"', '&quot;')}">
    ${relay.isHost ? `<button class="primary" data-action="start" ${opponent && !connecting ? '' : 'disabled'}>編成へ</button>` : ''}
    <p>2人で対戦します。</p></section>`;
  return `<section class="sheet lobby"><button class="primary" data-action="cpu" ${connecting ? 'disabled' : ''}>CPUと対戦</button>
    <h2>友達と対戦</h2>
    <button data-action="create" ${connecting ? 'disabled' : ''}>ルームを作る</button>
    <form id="join"><input id="code" aria-label="合言葉" placeholder="合言葉" maxlength="4" autocomplete="off" required>
    <button ${connecting ? 'disabled' : ''}>入る</button></form>
  </section>`;
}

function builder(): string {
  return `<section class="sheet"><div class="bar"><h2>自分の隊列</h2><span>${costOf(formation)} / ${ARENA.budget} コスト · ${formation.filter(Boolean).length} / ${ARENA.limit} 体</span></div>
    ${board(formation, 'me', true)}
    <div class="editor">
      <label>役割<select id="role" ${locked ? 'disabled' : ''}>${options(Object.entries(ROLES).map(([id, r]) => [id, r.name]), pick.role)}</select></label>
      <label>体<select id="element" ${locked ? 'disabled' : ''}>${options(ELEMENTS.map((e) => [e, ELEMENT_NAMES[e]]), pick.element)}</select></label>
      <label>型<select id="model" ${locked ? 'disabled' : ''}>${options(Object.entries(MODELS).map(([id, m]) => [id, `${m.name}（${m.cost}）`]), pick.model)}</select></label>
    </div>
    <div class="controls"><button data-action="place" ${locked ? 'disabled' : ''}>選んだマスに置く</button>
    <button data-action="remove" ${locked ? 'disabled' : ''}>外す</button>
    <button data-action="sample" ${locked ? 'disabled' : ''}>お手本に戻す</button></div>
    <button class="primary full" data-action="ready" ${locked || !validFormation(formation) ? 'disabled' : ''}>この隊列で対戦する</button>
  </section>`;
}

function battle(): string {
  const self = teams[mine()];
  const foe = teams[rival()];
  const visibleRound = animating ? round - 1 : round;
  const title = mode === 'over' ? result === 'draw' ? '引き分け' : result === mine() ? 'あなたの勝ち！' : '相手の勝ち！' : `第 ${Math.min(visibleRound, ARENA.rounds)} / ${ARENA.rounds} 巡`;
  const disabled = animating || localMove !== null;
  return `<section class="sheet combat"><div class="bar"><h2>${title}</h2><span>${solo ? 'CPU' : '相手'}の体力 ${staminaOf(foe)}</span></div>
    ${board(foe, 'foe', false, true)}
    <div class="divider" aria-live="polite">${lastExchange || '両者が選ぶと、同時に波を放ちます。'}</div>
    ${board(self, 'self')}
    <div class="bar footer"><span>あなたの体力 ${staminaOf(self)}</span>
      ${mode === 'over' ? '<button class="primary" data-action="home">タイトルへ</button>' : `<div class="controls">
        <button data-action="hold" ${disabled ? 'disabled' : ''}>維持</button>
        <button class="primary" data-action="rotate" ${disabled ? 'disabled' : ''}>隊列を回す</button>
      </div>`}</div>
  </section>`;
}

const cycle = (lookup: Record<ElementId, ElementId>) => ELEMENTS.map((e) => `${ELEMENT_NAMES[e]} → ${ELEMENT_NAMES[lookup[e]]}`).join('　');

function render(): void {
  app.innerHTML = `<header><p>PATERIAL</p><h1>パテ隊列戦</h1></header>
    ${mode === 'lobby' ? lobby() : mode === 'build' ? builder() : battle()}
    <p class="status" role="status"></p>
    ${mode === 'over' ? '' : `<details><summary>あそびかた</summary>
      <p>前衛は前列、中距離は中列から波を放つ。後列の支援は同じ筋にいる味方を相生で強化する。役割が違っても、前列にいると小さな波を放てる。</p>
      <p>隊列を回すと、中列 → 前列、後列 → 中列、前列 → 後列へ移る。体力が尽きたパテは休憩。全員が休憩するか、${ARENA.rounds}巡目の残り体力で決着。</p>
      <p>相克（波が強い組み合わせ）<br>${cycle(ELEMENT_KE)}</p><p>相生（支援が効く組み合わせ）<br>${cycle(ELEMENT_SHENG)}</p>
    </details>`}
    ${opponent || relay.room ? '<button class="leave" data-action="home">ルームから出る</button>' : solo && mode === 'build' ? '<button class="leave" data-action="home">タイトルへ</button>' : ''}`;
  app.querySelector('.status')!.textContent = status;
}

function announce(message: string): void {
  status = message;
  const node = app.querySelector('.status');
  if (node) node.textContent = message;
}

async function connect(code?: string): Promise<void> {
  if (connecting || relay.room) return;
  connecting = true;
  announce('中継につないでいます…');
  try {
    if (relay.status !== 'open') await relay.open();
    if (code) relay.join(code);
    else relay.create();
  } catch {
    connecting = false;
    announce('中継に接続できませんでした。もう一度お試しください。');
  }
}

relay.onJoined = () => {
  connecting = false;
  status = relay.isHost ? '合言葉か招待リンクを友達に共有してください。' : 'ルームを作った人が始めるのを待っています。';
  render();
};
relay.onMembers = (members) => {
  if (mode !== 'lobby') {
    if (!members.some((m) => m.id === opponent)) disconnect();
    return;
  }
  if (relay.isHost) {
    opponent = members.find((m) => m.id !== relay.you)?.id ?? 0;
    status = opponent ? '相手が入りました。' : '友達の参加を待っています。';
    render();
  }
};
relay.onStarted = () => {
  if (!relay.isHost || !opponent || mode !== 'lobby') return;
  relay.send('all', { arena: PROTOCOL, kind: 'start', guest: opponent });
  enterBuilder();
};
relay.onError = (code) => {
  connecting = false;
  app.querySelector<HTMLButtonElement>('[data-action="start"]')?.removeAttribute('disabled');
  announce(code === 'started' ? 'このルームは対戦を始めています。' : code === 'no-room' ? 'その合言葉のルームはありません。' : 'ルームを準備できませんでした。');
};
relay.onClosed = disconnect;

function disconnect(): void {
  if (mode === 'over') return;
  app.querySelectorAll('button, select').forEach((node) => {
    if (node instanceof HTMLButtonElement || node instanceof HTMLSelectElement) node.disabled = !node.matches('[data-action="home"]');
  });
  announce('相手との接続が切れました。ルームから出て作り直せます。');
}

function enterBuilder(): void {
  if (mode !== 'lobby') return;
  mode = 'build';
  status = 'マスを選び、役割と体を組み合わせて配置します。';
  render();
}

function begin(a: Formation, b: Formation): void {
  teams = [startTeam(a), startTeam(b)];
  mode = 'play';
  status = '';
  render();
}

function tryBegin(): void {
  const [a, b] = setup;
  if (!relay.isHost || !a || !b || mode !== 'build') return;
  send({ kind: 'begin', teams: [a, b] });
  begin(a, b);
}

function isMove(value: unknown): value is Move {
  return value === 'hold' || value === 'rotate';
}

function tryResolve(): void {
  const [a, b] = moves;
  if (!relay.isHost || animating || !a || !b) return;
  const picked: [Move, Move] = [a, b];
  send({ kind: 'exchange', round, moves: picked });
  exchange(picked);
}

function showWaves(waves: Pulse[], from: string, to: string): void {
  for (const [i, wave] of waves.entries()) {
    const origin = document.getElementById(`${from}-${wave.from}`)?.getBoundingClientRect();
    const target = document.getElementById(`${to}-${wave.to}`)?.getBoundingClientRect();
    if (!origin || !target) continue;
    const dot = document.createElement('span');
    dot.className = `wave ${wave.element}${wave.boosted ? ' boosted' : ''}`;
    dot.style.left = `${origin.x + origin.width / 2}px`;
    dot.style.top = `${origin.y + origin.height / 2}px`;
    dot.setAttribute('aria-hidden', 'true');
    document.body.append(dot);
    const animation = dot.animate([
      { opacity: 0, transform: 'translate(-50%, -50%) scale(.5)' },
      { opacity: 1, offset: 0.24 },
      { opacity: 0, transform: `translate(${target.x + target.width / 2 - origin.x - origin.width / 2}px, ${target.y + target.height / 2 - origin.y - origin.height / 2}px) scale(1.5)` },
    ], { duration: 400, delay: i * 23, easing: 'ease-out' });
    void animation.finished.then(() => dot.remove(), () => dot.remove());
  }
}

function exchange(picked: [Move, Move]): void {
  const outcome = resolveRound(teams, picked);
  const winner = verdict(outcome.next, round);
  round++;
  moves = [null, null];
  const jp = (move: Move) => move === 'hold' ? '維持' : '交代';
  lastExchange = `あなた ${jp(picked[mine()])} ／ 相手 ${jp(picked[rival()])}`;
  teams = outcome.arranged;
  animating = true;
  status = '';
  render();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    showWaves(outcome.waves[mine()], 'self', 'foe');
    showWaves(outcome.waves[rival()], 'foe', 'self');
  }
  window.setTimeout(() => {
    teams = outcome.next;
    localMove = null;
    animating = false;
    if (winner !== null) {
      result = winner;
      mode = 'over';
    }
    render();
    if (!solo && (relay.status !== 'open' || !relay.members.some((m) => m.id === opponent))) disconnect();
  }, ANIMATION_MS);
}

type Message = { arena?: string; kind?: string; guest?: number; formation?: unknown; teams?: unknown; moves?: unknown; round?: number; move?: unknown };
relay.listen((from, data) => {
  const msg = data as Message;
  if (msg?.arena !== PROTOCOL) return;
  if (msg.kind === 'start' && from === relay.host && !relay.isHost && mode === 'lobby') {
    if (msg.guest !== relay.you) {
      relay.close();
      announce('このルームには対戦する2人がそろいました。');
      return;
    }
    opponent = from;
    enterBuilder();
    return;
  }
  if (from !== opponent) return;
  if (mode === 'build' && relay.isHost && msg.kind === 'formation' && !setup[1] && validFormation(msg.formation)) {
    setup[1] = msg.formation;
    tryBegin();
  }
  if (mode === 'build' && !relay.isHost && locked && msg.kind === 'begin' && Array.isArray(msg.teams) &&
      validFormation(msg.teams[0]) && validFormation(msg.teams[1])) begin(msg.teams[0], msg.teams[1]);
  if (mode !== 'play' || msg.round !== round) return;
  if (relay.isHost && msg.kind === 'move' && !moves[1] && isMove(msg.move)) {
    moves[1] = msg.move;
    tryResolve();
  }
  if (!relay.isHost && !animating && msg.kind === 'exchange' && Array.isArray(msg.moves) && isMove(msg.moves[0]) && msg.moves[1] === localMove && isMove(localMove)) {
    exchange([msg.moves[0], localMove]);
  }
});

app.addEventListener('submit', (event) => {
  event.preventDefault();
  const code = app.querySelector<HTMLInputElement>('#code')?.value.trim().toUpperCase();
  if (code && /^[A-Z0-9]{4}$/.test(code)) void connect(code);
  else announce('4文字の合言葉を入れてください。');
});

app.addEventListener('change', (event) => {
  const id = (event.target as HTMLElement).id;
  if (id !== 'role' && id !== 'element' && id !== 'model') return;
  pick = { ...pick, [id]: (event.target as HTMLSelectElement).value };
});

app.addEventListener('click', (event) => {
  const hit = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!hit || hit.disabled) return;
  const action = hit.dataset.action;
  if (action === 'home') location.href = location.pathname + (new URLSearchParams(location.search).has('relay') ? `?relay=${encodeURIComponent(new URLSearchParams(location.search).get('relay')!)}` : '');
  if (action === 'cpu' && !connecting && !relay.room) {
    solo = true;
    enterBuilder();
  }
  if (action === 'create') void connect();
  if (action === 'start') {
    connecting = true;
    hit.disabled = true;
    relay.start();
  }
  if (action === 'copy' && relay.room) {
    const field = app.querySelector<HTMLInputElement>('.invite')!;
    field.select();
    void navigator.clipboard?.writeText(field.value).then(() => announce('招待リンクをコピーしました。'), () => announce('表示中の招待リンクをコピーしてください。'));
  }
  if (mode === 'build' && !locked) {
    if (hit.dataset.cell !== undefined) {
      chosen = Number(hit.dataset.cell);
      const unit = formation[chosen];
      if (unit) pick = { ...unit };
      render();
    }
    if (action === 'sample') { formation = sample(); render(); }
    if (action === 'remove') { formation[chosen] = null; render(); }
    if (action === 'place') {
      const next = [...formation];
      next[chosen] = { ...pick };
      if (!validFormation(next)) announce(`コスト${ARENA.budget}、${ARENA.limit}体までです。`);
      else { formation = next; status = ''; render(); }
    }
    if (action === 'ready' && formation.length === cells && validFormation(formation)) {
      locked = true;
      setup[mine()] = [...formation];
      status = '相手の編成を待っています。';
      render();
      if (solo) begin(formation, cpuFormation());
      else if (relay.isHost) tryBegin();
      else send({ kind: 'formation', formation });
    }
  }
  if (mode === 'play' && !animating && !localMove && isMove(action)) {
    localMove = action;
    status = '相手の選択を待っています。';
    render();
    if (solo) exchange([action, cpuMove(teams)]);
    else if (relay.isHost) { moves[0] = action; tryResolve(); }
    else send({ kind: 'move', round, move: action });
  }
});

render();
const room = roomFromUrl();
if (room && /^[A-Z0-9]{4}$/.test(room)) void connect(room);
