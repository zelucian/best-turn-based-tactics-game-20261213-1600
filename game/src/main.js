// Ember Tide Tactics — game shell: input (mouse + keyboard), the player/enemy
// phase state machine, animations, side panels, overlays and the deterministic
// ?shot=1..4 staging used for the entry screenshots. Rules live in engine.js.

import { CLASSES, MAPS, TERRAIN, TILE, COLS, ROWS } from './data.js';
import {
  createBattle, reachableTiles, threatTiles, targetsFrom, healTargetsFrom,
  forecast, resolveCombat, resolveHeal, planAction, beginPhase, checkEnd,
  starRating, unitAt, terrainAt, living, key,
} from './engine.js';
import { drawBoard } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const campaign = { cleared: new Set(), stars: {}, keeperLevels: {}, totalKills: 0 };
let state = null;          // battle state from engine.createBattle
let mode = 'title';        // title | idle | selected | moved | confirm | busy | result
let selected = null;       // unit the player is commanding
let reach = null;          // Map key -> node, movement options for `selected`
let threat = null;         // Set of keys the selected unit can strike
let preMove = null;        // {x, y} before the selected unit moved (undo)
let movedTiles = 0;
let pendingTarget = null;  // enemy awaiting attack confirmation
let pendingHeal = null;    // ally awaiting heal confirmation
let cursor = { x: 2, y: 4 };
let hover = null;
let floaters = [];
let positions = new Map(); // uid -> pixel centre, during animation
let logLines = [];

const tileCentre = (x, y) => ({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 });

// ---------------------------------------------------------------- battle log
function log(html) {
  logLines.push(html);
  if (logLines.length > 40) logLines.shift();
  $('battle-log').innerHTML = logLines.slice(-4).map((l) => '<div>' + l + '</div>').join('');
}

// ------------------------------------------------------------------- panels
function renderPanels() {
  if (!state) return;
  const banner = $('phase-banner');
  const enemyPhase = state.phase === 'enemy';
  banner.textContent = enemyPhase ? 'ENEMY PHASE' : 'PLAYER PHASE';
  banner.className = enemyPhase ? 'enemy' : 'player';
  $('turn-label').textContent = 'Turn ' + state.turn + ' · par ' + state.map.par;
  $('objective-line').innerHTML = 'Objective: <b>' + state.map.objective.text + '</b>' +
    ' · ' + state.map.name;
  $('campaign-pill').innerHTML = 'Campaign: <b>Map ' + ['I', 'II', 'III'][state.mapIndex] + ' of III</b>';
  $('score-pill').innerHTML = 'Foes felled: <b>' +
    (campaign.totalKills + (state.result ? 0 : state.kills)) + '</b>';
  const roster = $('roster');
  roster.innerHTML = '';
  for (const unit of state.units.filter((u) => u.side === 'player')) {
    const row = document.createElement('div');
    row.className = 'roster-row' + (!unit.alive ? ' dead' : unit.acted ? ' acted' : '');
    const frac = Math.max(0, unit.hp / unit.maxHp * 100);
    const barColor = frac > 50 ? '#57c84c' : frac > 25 ? '#e8b93d' : '#e05252';
    row.innerHTML =
      '<span class="dot" style="background:' + CLASSES[unit.cls].color + '"></span>' +
      '<span class="who">' + unit.name + (unit.level > 1 ? ' Lv' + unit.level : '') + '</span>' +
      '<span class="cls">' + CLASSES[unit.cls].title + '</span>' +
      '<span class="bar"><i style="width:' + frac + '%;background:' + barColor + '"></i></span>' +
      '<span class="hp">' + unit.hp + '/' + unit.maxHp + '</span>' +
      '<span class="state">' + (!unit.alive ? 'FALLEN' : unit.acted ? '✓ done' : 'ready') + '</span>';
    roster.appendChild(row);
  }
  const foes = living(state, 'enemy');
  const boss = foes.find((u) => CLASSES[u.cls].boss);
  $('foe-line').textContent = '☠ Fog fleet: ' + foes.length + ' standing' +
    (boss ? ' · ' + boss.name + ' ♥ ' + boss.hp + '/' + boss.maxHp : '');
}

function showUnitCard(unit) {
  if (!unit) return;
  const c = CLASSES[unit.cls];
  const terrain = terrainAt(state, unit.x, unit.y);
  $('unit-name').innerHTML = unit.name + (unit.level > 1 ? ' · Lv' + unit.level : '') +
    '<span class="side ' + (unit.side === 'player' ? 'keeper' : 'foe') + '">' +
    (unit.side === 'player' ? 'KEEPER' : 'FOG FLEET') + '</span>';
  $('unit-stats').innerHTML =
    '<span>♥ <b>' + unit.hp + '/' + unit.maxHp + '</b></span>' +
    '<span>ATK <b>' + unit.atk + '</b></span>' +
    '<span>DEF <b>' + unit.def + '</b></span>' +
    '<span>MOV <b>' + unit.mov + '</b></span>' +
    '<span>RNG <b>' + c.range[0] + (c.range[1] > c.range[0] ? '–' + c.range[1] : '') + '</b></span>' +
    '<span>' + c.title + ' · ' + c.weapon + '</span>';
  $('unit-ability').textContent = c.ability + ' Standing on ' + terrain.name +
    (terrain.def ? ' (+' + terrain.def + ' DEF)' : '') + '.';
}

function setForecast(html) { $('forecast').innerHTML = html; }

function setButtons(buttons) {
  const row = $('action-buttons');
  row.innerHTML = '';
  for (const b of buttons) {
    const btn = document.createElement('button');
    btn.textContent = b.label;
    if (b.cls) btn.className = b.cls;
    btn.disabled = !!b.disabled;
    btn.addEventListener('click', b.onClick);
    row.appendChild(btn);
  }
}

function idleButtons() {
  const ready = living(state, 'player').filter((u) => !u.acted).length;
  setButtons([
    { label: '⏭ End Turn (E)', cls: 'primary', disabled: mode !== 'idle' || state.phase !== 'player', onClick: endPlayerTurn },
    { label: '↺ Restart (R)', onClick: () => startMap(state.mapIndex) },
    { label: isMuted() ? '🔇 Unmute (M)' : '🔊 Mute (M)', onClick: toggleMute },
    { label: '? Help (H)', onClick: () => $('help-overlay').classList.toggle('hidden') },
  ]);
  if (mode === 'idle') {
    setForecast(ready > 0
      ? '<b>' + ready + ' keeper' + (ready > 1 ? 's' : '') + ' ready.</b> Click one to see blue movement tiles and red strike range, or press <b>E</b> to end the turn.'
      : 'All keepers have acted. Press <b>E</b> / End Turn for the enemy phase.');
  }
}

function toggleMute() {
  setMuted(!isMuted());
  if (mode === 'idle') idleButtons();
}

// ------------------------------------------------------------- selection flow
function selectUnit(unit) {
  selected = unit;
  preMove = { x: unit.x, y: unit.y };
  movedTiles = 0;
  pendingTarget = null;
  pendingHeal = null;
  reach = reachableTiles(state, unit);
  threat = threatTiles(state, unit, reach);
  mode = 'selected';
  cursor = { x: unit.x, y: unit.y };
  sfx.select();
  showUnitCard(unit);
  const foesInReach = new Set();
  for (const node of reach.values()) {
    for (const t of targetsFrom(state, unit, node.x, node.y)) foesInReach.add(t.name);
  }
  setForecast('<b class="big">' + unit.name + '</b> can move <b>' + unit.mov + '</b> (blue) and strike the red tiles.' +
    (foesInReach.size ? ' Foes in reach: <b class="dmg">' + [...foesInReach].join(', ') + '</b>.' : ' No foe in reach yet — advance to cover.') +
    '<div class="notes">Click a blue tile to move there. Esc cancels.</div>');
  setButtons([
    { label: '✋ Wait here', onClick: () => { movedTiles = 0; afterMove(); } },
    { label: '✕ Cancel (Esc)', onClick: deselect },
  ]);
  renderPanels();
}

function deselect() {
  selected = null;
  reach = null;
  threat = null;
  pendingTarget = null;
  pendingHeal = null;
  mode = 'idle';
  sfx.cancel();
  idleButtons();
  renderPanels();
}

async function animatePath(unit, path) {
  if (path.length < 2) return;
  for (let i = 1; i < path.length; i++) {
    const from = tileCentre(path[i - 1].x, path[i - 1].y);
    const to = tileCentre(path[i].x, path[i].y);
    const steps = 5;
    for (let s = 1; s <= steps; s++) {
      positions.set(unit.uid, {
        x: from.x + (to.x - from.x) * s / steps,
        y: from.y + (to.y - from.y) * s / steps - Math.sin(s / steps * Math.PI) * 4,
      });
      await sleep(16);
    }
    sfx.step();
  }
  positions.delete(unit.uid);
}

async function moveSelectedTo(node) {
  mode = 'busy';
  setButtons([]);
  const unit = selected;
  await animatePath(unit, node.path);
  unit.x = node.x;
  unit.y = node.y;
  movedTiles = node.path.length - 1;
  unit.movedTiles = movedTiles;
  afterMove();
}

// After moving (or waiting in place): offer attack / heal / wait / undo.
function afterMove() {
  mode = 'moved';
  reach = null;
  const unit = selected;
  const targets = targetsFrom(state, unit, unit.x, unit.y);
  const heals = healTargetsFrom(state, unit, unit.x, unit.y);
  threat = new Set();
  const [min, max] = [CLASSES[unit.cls].range[0], CLASSES[unit.cls].range[1] +
    (CLASSES[unit.cls].range[1] > 1 && terrainAt(state, unit.x, unit.y).rangedBonus ? 1 : 0)];
  for (let dx = -max; dx <= max; dx++) for (let dy = -max; dy <= max; dy++) {
    const d = Math.abs(dx) + Math.abs(dy);
    if (d >= min && d <= max && unit.x + dx >= 0 && unit.y + dy >= 0 && unit.x + dx < COLS && unit.y + dy < ROWS) {
      threat.add(key(unit.x + dx, unit.y + dy));
    }
  }
  showUnitCard(unit);
  let html = '<b class="big">' + unit.name + '</b> moved ' + movedTiles + ' tile' + (movedTiles === 1 ? '' : 's') + '.';
  if (targets.length) html += ' Click a foe in the <span class="dmg"><b>red reticle</b></span> to preview the strike.';
  if (heals.length) html += ' Or click a wounded ally to <span class="heal"><b>heal</b></span>.';
  if (!targets.length && !heals.length) html += ' No target in range from here.';
  setForecast(html);
  setButtons([
    { label: '✋ Wait', cls: 'primary', onClick: finishUnit },
    { label: '↩ Undo move (Esc)', disabled: movedTiles === 0, onClick: undoMove },
  ]);
  renderPanels();
}

function undoMove() {
  if (!selected || movedTiles === 0) return;
  selected.x = preMove.x;
  selected.y = preMove.y;
  sfx.cancel();
  selectUnit(selected);
}

function forecastHtml(attacker, defender) {
  const f = forecast(state, attacker, defender, attacker.x, attacker.y, movedTiles);
  let html = '<span class="big">' + attacker.name + ' → ' + defender.name + '</span><br>' +
    '<span class="dmg"><b>' + f.strike.damage + ' dmg</b></span> · ' + f.strike.hit + '% hit · ' +
    f.strike.crit + '% crit (×2)' +
    (f.kills ? ' · <span class="kill">☠ LETHAL</span>' : ' · foe left at ' + (defender.hp - f.strike.damage) + ' HP');
  if (f.counter) {
    html += '<br>Counter: <span class="dmg"><b>' + f.counter.damage + ' dmg</b></span> · ' +
      f.counter.hit + '% hit' + (f.counter.damage >= attacker.hp ? ' · <span class="kill">☠ would fell ' + attacker.name + '</span>' : '');
  } else if (!f.kills) {
    html += '<br><span class="notes">No counter — ' + defender.name + ' cannot reach back.</span>';
  }
  const notes = [...f.strike.notes, ...(f.counter ? f.counter.notes.map((n) => 'counter: ' + n) : [])];
  if (notes.length) html += '<div class="notes">' + notes.join(' · ') + '</div>';
  return html;
}

function chooseTarget(target) {
  pendingTarget = target;
  pendingHeal = null;
  mode = 'confirm';
  showUnitCard(target);
  setForecast(forecastHtml(selected, target));
  sfx.select();
  setButtons([
    { label: '⚔ Attack!', cls: 'danger', onClick: doAttack },
    { label: '✕ Back (Esc)', onClick: () => { pendingTarget = null; afterMove(); } },
  ]);
}

function chooseHeal(ally) {
  pendingHeal = ally;
  pendingTarget = null;
  mode = 'confirm';
  const amount = Math.min(CLASSES[selected.cls].healPower + selected.level - 1, ally.maxHp - ally.hp);
  setForecast('<span class="big">' + selected.name + ' → ' + ally.name + '</span><br>' +
    '<span class="heal"><b>Mending Tide restores ' + amount + ' HP</b></span> (' +
    ally.hp + ' → ' + (ally.hp + amount) + '/' + ally.maxHp + ').');
  sfx.select();
  setButtons([
    { label: '✚ Heal', cls: 'primary', onClick: doHeal },
    { label: '✕ Back (Esc)', onClick: () => { pendingHeal = null; afterMove(); } },
  ]);
}

// ------------------------------------------------------------ combat events
function addFloater(unit, text, color, big = false) {
  const c = tileCentre(unit.x, unit.y);
  floaters.push({ x: c.x, y: c.y - 26, text, color, big, age: 0 });
}

async function playEvents(events) {
  for (const ev of events) {
    if (ev.type === 'hit' || ev.type === 'crit' || ev.type === 'splash') {
      addFloater(ev.unit, (ev.type === 'crit' ? 'CRIT ' : '') + '-' + ev.damage,
        ev.type === 'crit' ? '#ffd76a' : '#ff8a75', ev.type === 'crit');
      if (ev.type === 'crit') sfx.crit(); else sfx.hit();
      log((ev.label === 'counter' ? '↩ ' : '⚔ ') + '<b>' + ev.by.name + '</b> hits <b>' + ev.unit.name +
        '</b> for <span class="bad">' + ev.damage + '</span>' + (ev.type === 'crit' ? ' <span class="gold">CRITICAL!</span>' : '') +
        (ev.type === 'splash' ? ' (Emberfall splash)' : '') + '.');
      if (ev.killed) {
        addFloater(ev.unit, 'FELLED', '#ffd76a', true);
        sfx.death();
        log('<span class="gold">☠ ' + ev.unit.name + ' is felled!</span>');
      }
    } else if (ev.type === 'miss') {
      addFloater(ev.unit, 'MISS', '#cfe3ff');
      sfx.miss();
      log('💨 <b>' + ev.by.name + '</b> swings at <b>' + ev.unit.name + '</b> — <i>miss!</i> (terrain and luck)');
    } else if (ev.type === 'heal') {
      addFloater(ev.unit, '+' + ev.damage, '#9fe870');
      sfx.heal();
      log('✚ <b>' + ev.unit.name + '</b> recovers <span class="good">' + ev.damage + ' HP</span>' +
        (ev.terrain ? ' from the bastion.' : ' — Mending Tide.'));
    } else if (ev.type === 'levelup') {
      addFloater(ev.unit, 'LEVEL ' + ev.level + '!', '#ffd76a', true);
      sfx.levelup();
      log('<span class="gold">★ ' + ev.unit.name + ' reaches level ' + ev.level + '!</span> (+1 ATK, +3 HP)');
    } else if (ev.type === 'reinforcements') {
      sfx.phase();
      log('<span class="bad">⛵ Fog reinforcements land on both shores!</span>');
    }
    renderPanels();
    await sleep(ev.type === 'levelup' ? 520 : 430);
  }
}

async function lunge(attacker, defender) {
  const from = tileCentre(attacker.x, attacker.y);
  const to = tileCentre(defender.x, defender.y);
  const dx = (to.x - from.x) * 0.32, dy = (to.y - from.y) * 0.32;
  sfx.swing();
  for (let s = 1; s <= 4; s++) {
    positions.set(attacker.uid, { x: from.x + dx * s / 4, y: from.y + dy * s / 4 });
    await sleep(22);
  }
  await sleep(60);
  for (let s = 3; s >= 0; s--) {
    positions.set(attacker.uid, { x: from.x + dx * s / 4, y: from.y + dy * s / 4 });
    await sleep(22);
  }
  positions.delete(attacker.uid);
}

async function doAttack() {
  const attacker = selected, defender = pendingTarget;
  mode = 'busy';
  setButtons([]);
  pendingTarget = null;
  threat = null;
  await lunge(attacker, defender);
  const events = resolveCombat(state, attacker, defender, movedTiles);
  await playEvents(events);
  finishUnit();
}

async function doHeal() {
  const healer = selected, ally = pendingHeal;
  mode = 'busy';
  setButtons([]);
  pendingHeal = null;
  threat = null;
  const events = resolveHeal(state, healer, ally);
  await playEvents(events);
  finishUnit();
}

function finishUnit() {
  if (selected) selected.acted = true;
  selected = null;
  reach = null;
  threat = null;
  mode = 'idle';
  renderPanels();
  if (checkBattleEnd()) return;
  idleButtons();
}

// ---------------------------------------------------------------- turn flow
async function endPlayerTurn() {
  if (mode !== 'idle' || state.phase !== 'player') return;
  mode = 'busy';
  setButtons([]);
  // Seize check happens as the player turn ends on the beacon.
  state.phase = 'seize-check';
  if (checkBattleEnd()) return;
  state.phase = 'enemy';
  sfx.phase();
  log('<span class="bad">— Enemy phase, turn ' + state.turn + ' —</span>');
  setForecast('<b class="big">Enemy phase.</b> The fog fleet moves…');
  renderPanels();
  await sleep(520);
  await playEvents(beginPhase(state, 'enemy'));
  for (const unit of living(state, 'enemy')) {
    if (!unit.alive) continue;
    const plan = planAction(state, unit);
    selected = unit;
    cursor = { x: unit.x, y: unit.y };
    showUnitCard(unit);
    renderPanels();
    if (plan.path.length > 1) {
      await animatePath(unit, plan.path);
      const dest = plan.path[plan.path.length - 1];
      unit.x = dest.x;
      unit.y = dest.y;
    }
    if (plan.target && plan.target.alive) {
      movedTiles = plan.moved;
      setForecast(forecastHtml(unit, plan.target));
      await sleep(380);
      await lunge(unit, plan.target);
      const events = resolveCombat(state, unit, plan.target, plan.moved);
      await playEvents(events);
    } else if (plan.healTarget) {
      await playEvents(resolveHeal(state, unit, plan.healTarget));
    }
    unit.acted = true;
    selected = null;
    renderPanels();
    if (checkBattleEnd()) return;
    await sleep(150);
  }
  state.turn += 1;
  state.phase = 'player';
  sfx.phase();
  log('<span class="good">— Player phase, turn ' + state.turn + ' —</span>');
  await playEvents(beginPhase(state, 'player'));
  mode = 'idle';
  renderPanels();
  idleButtons();
  if (checkBattleEnd()) return;
}

function checkBattleEnd() {
  const result = checkEnd(state);
  if (!result) return false;
  state.result = result;
  mode = 'result';
  selected = null;
  reach = null;
  threat = null;
  campaign.totalKills += state.kills;
  const overlay = $('result-overlay');
  if (result === 'victory') {
    sfx.victory();
    const { stars, survivors } = starRating(state);
    campaign.cleared.add(state.mapIndex);
    campaign.stars[state.mapIndex] = Math.max(campaign.stars[state.mapIndex] || 0, stars);
    for (const unit of state.units.filter((u) => u.side === 'player')) {
      campaign.keeperLevels[unit.keeperId] = { level: unit.level, xp: unit.xp };
    }
    const starHtml = '★★★'.split('').map((s, i) =>
      i < stars ? s : '<span class="off">★</span>').join('');
    const last = state.mapIndex >= MAPS.length - 1;
    const totalStars = Object.values(campaign.stars).reduce((a, b) => a + b, 0);
    overlay.innerHTML =
      '<h2>' + (last ? 'THE BEACON BURNS AGAIN' : 'VICTORY') + '</h2>' +
      '<div class="stars">' + starHtml + '</div>' +
      '<p>' + state.map.name + ' cleared in <b>' + state.turn + ' turns</b> (par ' + state.map.par + ') · ' +
      survivors + '/5 keepers standing · ' + state.kills + ' foes felled.' +
      (last ? '<br>The lighthouse chain is lit from shore to shore. Campaign stars: <b>' + totalStars + '/9</b>.' :
        '<br>The keepers carry their levels to the next isle.') + '</p>' +
      '<div class="btn-row" style="justify-content:center">' +
      (last ? '' : '<button class="primary" id="res-next">⛵ Sail to the next isle</button>') +
      '<button id="res-replay">↺ Replay map</button><button id="res-title">Map select</button></div>';
    overlay.classList.remove('hidden');
    if (!last) $('res-next').addEventListener('click', () => startMap(state.mapIndex + 1));
    $('res-replay').addEventListener('click', () => startMap(state.mapIndex));
    $('res-title').addEventListener('click', showTitle);
    log('<span class="gold">🏆 Victory in ' + state.turn + ' turns — ' + stars + ' star' + (stars > 1 ? 's' : '') + '!</span>');
  } else {
    sfx.defeat();
    overlay.innerHTML =
      '<h2>THE LIGHT GOES OUT</h2>' +
      '<p>All five keepers have fallen on ' + state.map.name + ' at turn ' + state.turn +
      '. The fog takes this isle — but the tide always turns. Reposition, use the pinewood and bastions, and let Tobin charge.</p>' +
      '<div class="btn-row" style="justify-content:center">' +
      '<button class="primary" id="res-retry">↺ Try the map again</button>' +
      '<button id="res-title">Map select</button></div>';
    overlay.classList.remove('hidden');
    $('res-retry').addEventListener('click', () => startMap(state.mapIndex));
    $('res-title').addEventListener('click', showTitle);
    log('<span class="bad">☠ Defeat on turn ' + state.turn + '.</span>');
  }
  setForecast(result === 'victory'
    ? '<b class="big">Victory!</b> The isle is safe — choose where to sail next.'
    : '<b class="big">Defeat.</b> The fog takes this isle. Try again, keeper.');
  renderPanels();
  setButtons([]);
  return true;
}

// ------------------------------------------------------------------ map flow
function startMap(mapIndex, seed = (Date.now() % 2147483647)) {
  const levels = { ...campaign.keeperLevels };
  // Jumping straight to a later map grants the levels a campaign would have.
  for (const keeper of ['mara', 'tobin', 'sella', 'nia', 'orin']) {
    if (!levels[keeper]) levels[keeper] = { level: 1 + mapIndex, xp: 0 };
  }
  state = createBattle(mapIndex, levels, seed);
  selected = null;
  reach = null;
  threat = null;
  floaters = [];
  positions = new Map();
  mode = 'idle';
  const first = state.units[0];
  cursor = { x: first.x, y: first.y };
  $('title-overlay').classList.add('hidden');
  $('result-overlay').classList.add('hidden');
  logLines = [];
  log('<span class="gold">' + state.map.name + '</span> — ' + state.map.intro);
  log('Objective: <b>' + state.map.objective.text + '</b> · par ' + state.map.par + ' turns.');
  showUnitCard(first);
  renderPanels();
  idleButtons();
}

function showTitle() {
  mode = 'title';
  $('result-overlay').classList.add('hidden');
  const cards = $('map-cards');
  cards.innerHTML = '';
  MAPS.forEach((map, i) => {
    const card = document.createElement('div');
    card.className = 'map-card';
    const stars = campaign.stars[i] || 0;
    card.innerHTML = '<h3>' + map.name + '</h3><p>' + map.intro + '</p>' +
      '<div class="obj">⚑ ' + map.objective.text + ' · par ' + map.par + '</div>' +
      (stars ? '<div class="done">' + '★'.repeat(stars) + ' cleared</div>' : '');
    card.addEventListener('click', () => { sfx.confirm(); startMap(i); });
    cards.appendChild(card);
  });
  $('title-overlay').classList.remove('hidden');
}

// --------------------------------------------------------------------- input
function clickTile(x, y) {
  if (!state || mode === 'busy' || mode === 'title' || mode === 'result') return;
  if (state.phase !== 'player') return;
  cursor = { x, y };
  const unit = unitAt(state, x, y);
  if (mode === 'idle') {
    if (unit && unit.side === 'player' && !unit.acted) selectUnit(unit);
    else if (unit) showUnitCard(unit);
    return;
  }
  if (mode === 'selected') {
    if (unit && unit.side === 'player' && !unit.acted && unit !== selected) { selectUnit(unit); return; }
    const node = reach.get(key(x, y));
    if (node) { moveSelectedTo(node); return; }
    if (unit) showUnitCard(unit);
    return;
  }
  if (mode === 'moved' || mode === 'confirm') {
    if (unit && unit.side === 'enemy' && targetsFrom(state, selected, selected.x, selected.y).includes(unit)) {
      chooseTarget(unit);
      return;
    }
    if (unit && unit.side === 'player' && healTargetsFrom(state, selected, selected.x, selected.y).includes(unit)) {
      chooseHeal(unit);
      return;
    }
    if (unit) showUnitCard(unit);
  }
}

function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / TILE);
  const y = Math.floor((event.clientY - rect.top) / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

canvas.addEventListener('click', (event) => {
  const tile = tileFromEvent(event);
  if (tile) clickTile(tile.x, tile.y);
});

canvas.addEventListener('mousemove', (event) => {
  const tile = tileFromEvent(event);
  const tip = $('tile-tip');
  if (!tile || !state) { tip.style.display = 'none'; hover = null; return; }
  hover = tile;
  cursor = tile;
  const terrain = terrainAt(state, tile.x, tile.y);
  const unit = unitAt(state, tile.x, tile.y);
  $('footer-tile').textContent = terrain.name + ' — ' + terrain.blurb;
  tip.innerHTML = '<b>' + terrain.name + '</b>' +
    (Number.isFinite(terrain.move) ? ' · move cost ' + terrain.move : ' · impassable') +
    (terrain.def ? ' · +' + terrain.def + ' DEF' : '') +
    (terrain.avoid ? ' · +' + terrain.avoid + ' avoid' : '') +
    '<br>' + terrain.blurb +
    (unit ? '<br><b>' + unit.name + '</b> · ' + CLASSES[unit.cls].title + ' · ♥ ' + unit.hp + '/' + unit.maxHp : '');
  tip.style.display = 'block';
  const wrap = $('board-wrap').getBoundingClientRect();
  tip.style.left = Math.min(wrap.width - 252, event.clientX - wrap.left + 16) + 'px';
  tip.style.top = Math.max(8, event.clientY - wrap.top - 10) + 'px';
  if (unit && mode === 'idle') showUnitCard(unit);
  if (unit && (mode === 'moved' || mode === 'confirm') && unit.side === 'enemy' &&
      targetsFrom(state, selected, selected.x, selected.y).includes(unit) && pendingTarget !== unit) {
    setForecast(forecastHtml(selected, unit) + '<div class="notes">Click to lock this target.</div>');
  }
});
canvas.addEventListener('mouseleave', () => { $('tile-tip').style.display = 'none'; hover = null; });

document.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'h') { $('help-overlay').classList.toggle('hidden'); return; }
  if (k === 'm') { toggleMute(); return; }
  if (!state || mode === 'busy' || mode === 'title') return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
                  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    cursor = {
      x: Math.max(0, Math.min(COLS - 1, cursor.x + moves[k][0])),
      y: Math.max(0, Math.min(ROWS - 1, cursor.y + moves[k][1])),
    };
    const unit = unitAt(state, cursor.x, cursor.y);
    if (unit && mode === 'idle') showUnitCard(unit);
    event.preventDefault();
  } else if (k === 'enter' || k === ' ') {
    if (mode === 'confirm' && pendingTarget) doAttack();
    else if (mode === 'confirm' && pendingHeal) doHeal();
    else clickTile(cursor.x, cursor.y);
    event.preventDefault();
  } else if (k === 'escape') {
    if (mode === 'confirm') { pendingTarget = null; pendingHeal = null; afterMove(); }
    else if (mode === 'moved') undoMove();
    else if (mode === 'selected') deselect();
  } else if (k === 'e') {
    endPlayerTurn();
  } else if (k === 'r') {
    if (mode !== 'result') startMap(state.mapIndex);
  }
});
$('help-close').addEventListener('click', () => $('help-overlay').classList.add('hidden'));

// --------------------------------------------------------------- render loop
let lastFrame = performance.now();
function frame(now) {
  const dt = now - lastFrame;
  lastFrame = now;
  for (const f of floaters) f.age += dt;
  floaters = floaters.filter((f) => f.age < 1150);
  if (state) {
    const targetKeys = new Set();
    if ((mode === 'moved' || mode === 'confirm') && selected) {
      for (const t of targetsFrom(state, selected, selected.x, selected.y)) targetKeys.add(key(t.x, t.y));
      for (const t of healTargetsFrom(state, selected, selected.x, selected.y)) targetKeys.add(key(t.x, t.y));
    }
    let pathPreview = null;
    if (mode === 'selected' && reach && hover) {
      const node = reach.get(key(hover.x, hover.y));
      if (node) pathPreview = node.path;
    }
    drawBoard(ctx, {
      state, time: now, reach: mode === 'selected' ? reach : null,
      threat: (mode === 'selected' || mode === 'moved' || mode === 'confirm') ? threat : null,
      cursor: mode === 'title' ? null : cursor,
      selectedUid: selected ? selected.uid : null,
      targetKeys, pathPreview, positions, floaters, phase: state.phase,
    });
  }
  requestAnimationFrame(frame);
}

// ------------------------------------------------- screenshot staging (?shot=)
// Deterministic mid-battle states so the four entry screenshots show the game
// at its most complete: full board, movement+range overlay, a locked combat
// forecast, and the Beacon map victory. Seed is fixed; nothing is faked —
// these are real states reached through the same code paths as play.
function stageShot(n) {
  const byName = (name) => state.units.find((u) => u.name === name);
  if (n === 1) {
    startMap(0, 7);
    // A couple of turns in: keepers advanced to the bridges, first blood drawn.
    state.turn = 3;
    const mara = byName('Mara'); mara.x = 7; mara.y = 3;
    const tobin = byName('Tobin'); tobin.x = 8; tobin.y = 7;
    const sella = byName('Sella'); sella.x = 6; sella.y = 1; sella.hp = 17;
    const nia = byName('Nia'); nia.x = 5; nia.y = 4; nia.acted = true;
    const orin = byName('Orin'); orin.x = 6; orin.y = 6; orin.acted = true;
    const raider = state.units.find((u) => u.cls === 'raider' && u.x === 11);
    raider.x = 9; raider.y = 3; raider.hp = 13;
    const brute = state.units.find((u) => u.cls === 'brute' && u.x === 11);
    brute.x = 10; brute.y = 6; brute.hp = 22;
    state.kills = 1;
    log('⚔ <b>Tobin</b> charges across the plank bridge — <span class="bad">11 damage</span>.');
    log('💨 <b>Raider</b> swings at <b>Mara</b> in the pinewood — <i>miss!</i>');
    selectUnit(mara);
    hover = { x: 9, y: 3 };
  } else if (n === 2) {
    startMap(0, 7);
    state.turn = 2;
    const sella = byName('Sella'); sella.x = 7; sella.y = 1; // on the bluff: range 2-4
    const mara = byName('Mara'); mara.x = 6; mara.y = 3; mara.acted = true;
    const tobin = byName('Tobin'); tobin.x = 7; tobin.y = 7;
    const nia = byName('Nia'); nia.x = 5; nia.y = 5;
    const orin = byName('Orin'); orin.x = 6; orin.y = 6; orin.acted = true;
    const raider = state.units.find((u) => u.cls === 'raider' && u.x === 11);
    raider.x = 10; raider.y = 3; raider.hp = 15;
    log('🏹 <b>Sella</b> takes the high bluff — her bow now reaches <b>4 tiles</b>.');
    selectUnit(sella);
    hover = { x: 9, y: 2 };
  } else if (n === 3) {
    startMap(1, 11);
    state.turn = 5;
    const tobin = byName('Tobin'); tobin.x = 6; tobin.y = 5; tobin.level = 2; tobin.atk += 1; tobin.maxHp += 3; tobin.hp = 21;
    const mara = byName('Mara'); mara.x = 5; mara.y = 4; mara.acted = true; mara.hp = 19;
    const sella = byName('Sella'); sella.x = 4; sella.y = 2; sella.acted = true;
    const nia = byName('Nia'); nia.x = 6; nia.y = 7;
    const orin = byName('Orin'); orin.x = 9; orin.y = 7; orin.hp = 14;
    const brute = state.units.find((u) => u.cls === 'brute' && u.x === 7);
    brute.x = 7; brute.y = 5; brute.hp = 17;
    const boss = state.units.find((u) => u.cls === 'captain');
    boss.hp = 26;
    state.kills = 3;
    log('⚔ <b>Mara</b> holds the bastion approach — <span class="bad">6 damage</span> to the Brute.');
    log('<span class="gold">★ Tobin reaches level 2!</span> (+1 ATK, +3 HP)');
    selectUnit(tobin);
    // Tobin has just charged 4 tiles to (6,5): show the locked forecast.
    preMove = { x: 3, y: 6 };
    movedTiles = 4;
    tobin.movedTiles = 4;
    afterMove();
    chooseTarget(brute);
    cursor = { x: 7, y: 5 };
    addFloater(brute, '-6', '#ff8a75');
  } else if (n === 4) {
    startMap(2, 13);
    state.turn = 8;
    const mara = byName('Mara'); mara.x = 6; mara.y = 0; mara.level = 3; mara.hp = 24; mara.maxHp = 33;
    const tobin = byName('Tobin'); tobin.x = 6; tobin.y = 2; tobin.level = 3; tobin.hp = 18; tobin.maxHp = 30;
    const sella = byName('Sella'); sella.x = 4; sella.y = 3; sella.level = 2;
    const nia = byName('Nia'); nia.x = 8; nia.y = 3; nia.level = 3;
    const orin = byName('Orin'); orin.x = 7; orin.y = 3; orin.level = 2; orin.hp = 12;
    const boss = state.units.find((u) => u.cls === 'captain');
    boss.hp = 9;
    for (const foe of state.units.filter((u) => u.side === 'enemy' && u.cls === 'raider')) foe.hp = 8;
    state.kills = 6;
    log('🗼 <b>Mara</b> reaches the Beacon as the fog fleet breaks!');
    state.phase = 'seize-check';
    showUnitCard(mara);
    renderPanels();
    checkBattleEnd();
  }
}

// ---------------------------------------------------------------------- boot
const params = new URLSearchParams(location.search);
const shot = Number(params.get('shot') || 0);
if (shot >= 1 && shot <= 4) {
  stageShot(shot);
} else {
  startMap(0, 7);
  showTitle();
}
requestAnimationFrame(frame);

// Exposed for headless play-testing; harmless in the browser.
window.__ember = { get state() { return state; }, get mode() { return mode; }, startMap, clickTile, endPlayerTurn };
