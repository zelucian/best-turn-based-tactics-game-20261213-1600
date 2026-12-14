# Ember Tide Tactics — 3-map campaign, 10 unit classes, terrain tactics, combat forecasts, enemy AI
[![Bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![Rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/zelucian/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![Reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/zelucian/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
Entry for the make.fun bounty: https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

A complete, original turn-based tactics game that plays offline in a desktop browser from its own
static files — no build step, no network request. The fog fleet is snuffing the lighthouse chain
isle by isle; you command the five keepers of the last lighthouse across a three-map campaign.

## How to play

Open `game/index.html` through any static server (or run `node serve.ts` and visit the printed
address). Pick a map card to start.

- **Select & move:** click a keeper (gold ring). Blue tiles are everywhere they can move this turn
  (Dijkstra over terrain costs); red tiles are where they can strike. A dotted path previews the
  route under your cursor. Click a blue tile to move.
- **Attack with a forecast:** after moving, foes in range get a red reticle. Hover or click one to
  see the exact forecast — damage, hit %, crit %, whether it is lethal, and the counterattack —
  with every modifier named (weapon triangle, pinewood cover, high ground, charge). Confirm with
  the Attack button or Enter; Esc backs out, and Esc after a move undoes the move entirely.
- **Heal / wait:** Nia the Tidecaller can mend an ally instead of attacking. Wait ends a keeper's
  turn; the roster panel always shows who is ready, who is done, and everyone's HP.
- **End turn (E):** the fog fleet takes its phase — each corsair picks a tile and target by expected
  damage, kill value and counter risk, moves with animation, and strikes.
- **Win / lose:** rout the fleet (map I), fell Captain Vex Morrow (map II), or end a turn standing
  on the Beacon (map III — reinforcements land on turn 4). Lose all five keepers and the light goes
  out. Victories earn 1–3 stars from turns vs par and keepers standing.
- **Keys:** arrows/WASD move the cursor, Enter/Space confirms, Esc cancels/undoes, E ends the turn,
  H help, R restarts the map, M mutes. Hovering any tile explains its terrain.

## Counted features

- **3 campaign maps** (14×10 grid each) with different objectives — rout, boss kill, seize-the-
  beacon — plus a turn-4 reinforcement wave and star ratings against par.
- **10 unit classes:** 5 keepers (Warden, Lancer, Gale Archer range 2–3, Tidecaller healer, Pyre
  Adept) and 5 fog-fleet foes (Raider, Brute, Slinger, Hexer, boss Fog Captain), each with distinct
  HP/ATK/DEF/MOV/range/hit/crit and a named ability (Tidecharge, Mending Tide, Emberfall splash,
  Bulwark, Longshot).
- **8 terrain types with real rules:** meadow, road (+5 avoid), pinewood (cost 2, +2 DEF, +15
  avoid), bluff (cost 2, +1 DEF, bows/tomes +1 range and +10 hit), bastion (+3 DEF, heals 4/turn),
  the Beacon (seize tile), plank bridges, impassable tidewater and black rock.
- **Full tactics loop:** movement BFS with terrain costs, attack-range overlay that never hides the
  board, weapon triangle (blade > pole > axe > blade), hit/crit rolls, counterattacks, magic that
  halves DEF, undo-move, XP and level-ups carried between maps.
- **Enemy AI** that scores every reachable tile/target pair (expected damage, kill bonus, counter
  risk, cover) and advances through terrain when nothing is in reach.
- **Presentation:** vector-drawn terrain and per-class unit silhouettes with HP bars and numbers,
  turn-order roster, objective banner, battle log explaining every miss, floating damage numbers,
  move/attack animation, and a WebAudio synth (steps, swings, crits, heals, level-ups, victory)
  with mute. Deterministic `?shot=1..4` staging renders the four entry screenshots.

## Layout

- `main.ts` — hand-in program (Node 22): copies `game/` + `screenshots/` to `/output`
  (`MAKEFUN_OUTPUT_DIR` outside the grader) and writes `dossier.json` via `vendor/makefun-game.ts`.
- `game/index.html` + `game/src/` — `data.js` (terrain, classes, maps), `engine.js` (pure rules:
  movement, forecasts, combat, AI), `render.js` (canvas), `audio.js` (WebAudio synth), `main.js`
  (input, phases, panels, screenshot staging).
- `screenshots/` — 4 real renders of the game (cover battle, archer range overlay, combat
  forecast, beacon victory). `serve.ts` + `shots.json` reproduce them.
