# 画面切りかえ式の地図（段階1〜3）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** カメラを画面ごとの切りかえ式にし、見える・聞こえる範囲を「画面」単位にし、雷を一瞬スキャンに、操作をどこでもスティック＋半透明ボタンにする。いつもの採取場を 2×2 画面にそろえる。

**Architecture:** 画面のマス目の計算は新しい純粋な関数群 `src/game/screens.ts`（Phaser なし）にまとめ、ルール側（vision.ts など）と表示側（FieldScene）の両方がそれを使う。カメラは「今の画面」をひとつ持ち、変わったら tween でスライドする。

**Tech Stack:** Phaser 3 + TypeScript + Vite、vitest。

**Spec:** `docs/superpowers/specs/2026-11-29-screen-rooms-design.md`

五つ浜の 3×3 への作り直し（設計書の段階4）は、この計画のあとに別の計画で行う。この計画の間、五つ浜は今の大きさのまま（端の画面は、地図の端に合わせてカメラを寄せる）。

## Global Constraints

- 画面1枚 ＝ `SCREEN`（360×640）。マス目は地図の左上 (0,0) から。
- ルール側（src/game）は Phaser に依存しない。調整値は `src/game/config.ts`。
- 音の鳴る時刻は今の音の時計のまま。変えるのは音量だけ。
- `NET.version` 14 → 15。
- 変更のあとは `npm test` と `npm run build` を通す。段階ごとに日本語でコミットし、Codex の点検を受ける。

## Review Focus

1. 画面の境目に立ち止まる・行ったり来たりする → 画面がガタガタ往復しない（境目から `SCREEN_VIEW.switchMargin` 入るまで切りかえない）。Task 1 のテスト `nextScreen` で確かめる。
2. 地図の幅が 360 の倍数でない（五つ浜 1880）→ いちばん右の画面も地図の外を映さない。Task 1 のテスト `screenOrigin` で確かめる。
3. スティックを倒したままボタンを押す（2本指）→ 両方効く。ボタンの上から始めたタッチはスティックにならない。手で確かめる。
4. 採取中に地面のメーターを叩く → スティックにならず叩ける（`over` に入っている物があればスティックを始めない）。手で確かめる。
5. 会議・ミニゲームから戻った直後 → スティックが「つかんだまま」残らない（今の reset を保つ）。手で確かめる。

---

### Task 1: 画面のマス目の計算（screens.ts）

**Files:**
- Create: `src/game/screens.ts`
- Modify: `src/game/config.ts`（`SCREEN_VIEW` を追加）
- Test: `tests/screens.test.ts`

**Interfaces:**
- Produces:
  - `interface ScreenCell { col: number; row: number }`
  - `screenOf(p: Point): ScreenCell`（floor(x/360), floor(y/640)、負は 0）
  - `sameScreen(a: Point, b: Point): boolean`
  - `screenGap(a: Point, b: Point): number`（マスの差のうち大きいほう。隣・斜め隣＝1）
  - `nextScreen(current: ScreenCell | null, p: Point, margin: number): ScreenCell`（current が null なら screenOf。p が current の外へ margin 以上入ったときだけ新しいマス）
  - `screenOrigin(cell: ScreenCell, world: { width: number; height: number }): Point`（左上。地図の外を映さないよう `0..world - SCREEN` に収める）
  - `hearVolume(listener: Point, source: Point): number`（同じ画面 1、隣 `SCREEN_VIEW.neighborVolume`、それより遠い 0）
  - config: `SCREEN_VIEW = { slideSeconds: 0.3, switchMargin: 12, neighborVolume: 0.3, thunderScanSeconds: 3 }`

- [ ] テストを書く：screenOf({x:359,y:639}) → {0,0}、({360,640}) → {1,1}／sameScreen／screenGap 斜め隣＝1・2つ先＝2／nextScreen：境目から 5px 入っても current のまま、13px 入ると次のマス、null なら screenOf／screenOrigin({col:5,row:0},{width:1880,height:2680}) → x=1520／hearVolume 3通り。
- [ ] 失敗を確かめる → 実装 → `npx vitest run tests/screens.test.ts` が通る。

### Task 2: 見える・聞こえるルールを画面単位に（ルール側）

**Files:**
- Modify: `src/game/vision.ts`, `greet.ts`, `heist.ts`, `match.ts`, `spy.ts`, `spyBot.ts`, `missions.ts`, `harvest.ts`, `src/net/sync.ts`, `config.ts`
- Test: `tests/vision.test.ts`（書き直し）, `tests/missions.test.ts`, `tests/sync.test.ts`, `tests/match.test.ts`

**Interfaces:**
- Consumes: Task 1 の `sameScreen`, `screenGap`
- Produces:
  - `canSee(h: Harvester, p: Point): boolean` ＝ 同じ画面（`now` 引数はなくす）
  - `canHear(h: Harvester, p: Point): boolean` ＝ screenGap ≤ 1
  - `watchersOf(all, p, except): Harvester[]` ＝ 置物でなく同じ画面（半径の引数をなくす）
  - `botWantsToReport(m, now)`（visionRadius 引数をなくす。置物は canSee で見つける）
  - `Harvester.thunderScanAt: number`（`lightUntil` の置きかえ。初期値 -Infinity。雷のスイッチを入れた時刻）。通信は `ts`（何秒前か）で写す。
  - 外すもの：`VISION`、`isLit`、`seeAmount`、`SPY.witnessRadius`、`BOT.hearRadius`（表示側の置きかえは Task 3）
- 決まり（設計書 3-2・3-2b）：「ふり」を見る＝canSee のみ／ブブー・コツッを聞く＝canHear／スパイの修理を見る＝今の距離 44 ＋ canSee（残す）／ゴリッ（MISS_SOUND.goriRadius）は今のまま。

- [ ] vision.test を書き直す：同じ画面なら遠く（300px）でも見える／隣の画面は見えない／canHear は隣まで true、2つ先は false／watchersOf は置物を数えない。missions.test の雷：`thunderScanAt === 50`。sync.test：`thunderScanAt` が受けとった時計に直る。match.test：`botWantsToReport(m, now)`。
- [ ] 失敗を確かめる → 実装 → `npm test` 全部通る。
- [ ] `NET.version` を 15 に。

### Task 3: 画面切りかえのカメラ・表示と音（FieldScene）

**Files:**
- Modify: `src/scenes/FieldScene.ts`, `src/game/maps.ts`（`world.cameraBottomPad` をなくす）, `src/game/config.ts`（`WORLD.cameraBottomPad` をなくす）

**Interfaces:**
- Consumes: Task 1 の `nextScreen`, `screenOrigin`, `hearVolume`, `sameScreen`, `SCREEN_VIEW`
- Produces（FieldScene 内）：`private screen: ScreenCell | null`、`private moveCameraToScreen(instant: boolean): void`（`followCamera` の置きかえ。開始時・会議後の集合は instant、毎コマは nextScreen で変わったときだけ slideSeconds の tween）。

- [ ] `followCamera` を置きかえる。カメラが追う位置は `listenerPos()`（土の精もふくむ）。
- [ ] ほかのパテの見え方 `visibility()`：今のカメラの画面（`this.screen`）と同じ画面なら 1、ちがえば 0。
- [ ] 音量 5か所（ほかのスマホの採取音・Bot の採取音・あいさつ2つ・スパイの出来事）を `hearVolume(me, 音の場所)` に。「ぺこり」の文字は同じ画面のときだけ。スパイ本人のスパイの出来事の音量 1 は今のまま。
- [ ] `npm run build` と `npm test` が通る。`npx vite` で `#citizen` を開き、端まで歩くと0.3秒でスライドすること、境目で止まってもガタつかないことを Playwright で確かめる。

### Task 4: 雷の一瞬スキャン（ミニマップ）

**Files:**
- Create: `src/scenes/ThunderScanView.ts`
- Modify: `src/scenes/FieldScene.ts`

**Interfaces:**
- Consumes: `Harvester.thunderScanAt`（Task 2）、`SCREEN_VIEW.thunderScanSeconds`
- Produces: `showThunderScan(scene: Phaser.Scene, map: GameMap, dots: { x: number; y: number; kind: 'me' | 'pate' | 'statue' }[], seconds: number): void`（画面に固定した縮小図。地図の外形・ゾーンの色・画面の区切り線・点。秒数がたったら消える）

- [ ] FieldScene の毎コマ：`this.player.thunderScanAt` が前回見た値より新しければ、その瞬間の全員（旅に出たパテは除く）の位置で `showThunderScan` を呼ぶ。点は全員同じ色、置物は四角、自分だけ別の色。
- [ ] ビルド・テスト。`#citizen` で雷のミッションを終えて縮小図が出ることを確かめる。

### Task 5: どこでもスティック・半透明ボタン

**Files:**
- Modify: `src/scenes/Stick.ts`, `src/scenes/HudButton.ts`, `src/scenes/FieldScene.ts`（pointerdown の順番）, `src/game/config.ts`（`STICK`・`HUD_BUTTONS`）

**Interfaces:**
- Produces: `Stick.down(p)`：使える状態（`setVisible(true)`）なら、触った所を真ん中にしてつかむ。絵は触っている間だけ、その場所に出る。`STICK` から `x`・`y`・`grabRadius` をなくす。
- `HUD_BUTTONS`：右下に harvest {x:296,y:584,r:36}・action {x:212,y:606,r:28}・call {x:310,y:500,r:26}、左下に scan {x:46,y:604,r:26}・prank {x:46,y:536,r:26}。
- HudButton：押せるとき不透明度 0.85、押せないとき 0.4。

- [ ] pointerdown の順番：パネル類 → （置物でなければ）ボタン → 採取中のメーター → `over` が空のときだけ `this.pad.down(p)`。置物（土の精）のときは、パネル以外ならスティック。
- [ ] ビルド・テスト。Playwright で、画面の真ん中を触ってドラッグすると歩く・ボタンは押せる・ボタンの上から始めてもスティックにならないことを確かめる。

**ここで段階1・2のまとめ：Codex の点検 → 直す → コミット。**

### Task 6: いつもの採取場を 2×2 画面に

**Files:**
- Modify: `src/game/config.ts`（`WORLD.height` 1240 → 1280、必要なら物の位置）
- Test: `tests/screenLayout.test.ts`（新規）

**Interfaces:**
- Consumes: `screenOf`, `HUD_BUTTONS`
- Produces: テスト用の関数 `importantPoints(map: GameMap): Point[]`（テストファイル内。スイッチ候補・採取場・施設・名物・依代の祠・宝物庫・出口・土の祠・祭壇）

- [ ] テストを書く（いつもの採取場だけ）：大事な物は、その画面のボタンの裏（各ボタンの円＋半径 + 20）に入らない／画面の境目から 24px 以上はなれている。
- [ ] 失敗した物の位置を直す → テストが通る。ビルド。
- [ ] Codex の点検 → コミット。handoff.md を新しい決まりに合わせて直す。
