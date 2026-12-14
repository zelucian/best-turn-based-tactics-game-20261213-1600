// Ember Tide Tactics — the rules engine. Pure functions over a battle state:
// movement (Dijkstra over terrain costs), combat forecasts, combat resolution,
// experience/levels, the enemy AI planner and win/lose checks. No DOM here, so
// the whole campaign can be simulated headlessly under Node for testing.

import { CLASSES, KEEPERS, MAPS, TERRAIN, TRIANGLE, COLS, ROWS } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

// Deterministic RNG (mulberry32) so staged screenshots and tests replay the
// same battle; normal play seeds it from the clock.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nextUid = 1;
export function makeUnit(side, name, cls, x, y, level = 1) {
  const c = CLASSES[cls];
  const bonus = level - 1;
  const maxHp = c.hp + bonus * 3;
  return {
    uid: nextUid++, side, name, cls, x, y, level, xp: 0,
    hp: maxHp, maxHp,
    atk: c.atk + bonus, def: c.def + Math.floor(bonus / 2), mov: c.mov,
    acted: false, movedTiles: 0, alive: true,
  };
}

// Build a fresh battle for a campaign map. keeperLevels maps keeper id ->
// {level, xp} carried over from earlier maps ({} for a new campaign).
export function createBattle(mapIndex, keeperLevels = {}, seed = 1) {
  const map = MAPS[mapIndex];
  const units = [];
  for (const [id, x, y] of map.spawns) {
    const keeper = KEEPERS.find((k) => k.id === id);
    const carried = keeperLevels[id] || { level: 1, xp: 0 };
    const unit = makeUnit('player', keeper.name, keeper.cls, x, y, carried.level);
    unit.keeperId = id;
    unit.xp = carried.xp;
    units.push(unit);
  }
  for (const [cls, name, x, y] of map.foes) units.push(makeUnit('enemy', name, cls, x, y));
  return {
    mapIndex, map, units, turn: 1, phase: 'player', rng: makeRng(seed),
    log: [], result: null, reinforced: false, kills: 0,
  };
}

export const terrainAt = (state, x, y) => TERRAIN[state.map.grid[y][x]];
export const terrainCharAt = (state, x, y) => state.map.grid[y][x];
export const unitAt = (state, x, y) =>
  state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const living = (state, side) => state.units.filter((u) => u.alive && u.side === side);

// Effective weapon range from a tile: bows and tomes reach one tile farther
// from high ground.
export function rangeFrom(state, unit, x, y) {
  const c = CLASSES[unit.cls];
  let [min, max] = c.range;
  if (max > 1 && terrainAt(state, x, y).rangedBonus) max += 1;
  return [min, max];
}

export function canHitFrom(state, unit, x, y, tx, ty) {
  const [min, max] = rangeFrom(state, unit, x, y);
  const d = manhattan(x, y, tx, ty);
  return d >= min && d <= max;
}

// Dijkstra over terrain entry costs. Allies may be passed through but not
// stopped on; enemies block entirely. Returns a Map key -> {x, y, cost, path}
// for every tile the unit can end its move on (including its start tile).
export function reachableTiles(state, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(state, nx, ny).move;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.mov) continue;
      const prev = best.get(key(nx, ny));
      if (prev && prev.cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      best.set(key(nx, ny), node);
      queue.push(node);
    }
  }
  // Cannot end on a tile another living unit occupies.
  for (const [k, node] of [...best]) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// Every tile this unit could attack (or heal) from any reachable tile, plus
// the specific targets reachable from one chosen tile.
export function threatTiles(state, unit, reach) {
  const tiles = new Set();
  for (const node of reach.values()) {
    const [min, max] = rangeFrom(state, unit, node.x, node.y);
    for (let dx = -max; dx <= max; dx++) {
      for (let dy = -max; dy <= max; dy++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < min || d > max) continue;
        const x = node.x + dx, y = node.y + dy;
        if (inBounds(x, y)) tiles.add(key(x, y));
      }
    }
  }
  return tiles;
}

export function targetsFrom(state, unit, x, y) {
  return living(state, unit.side === 'player' ? 'enemy' : 'player')
    .filter((t) => canHitFrom(state, unit, x, y, t.x, t.y));
}

export function healTargetsFrom(state, unit, x, y) {
  if (!CLASSES[unit.cls].healer) return [];
  return living(state, unit.side).filter((t) =>
    t !== unit && t.hp < t.maxHp && manhattan(x, y, t.x, t.y) >= 1 && manhattan(x, y, t.x, t.y) <= 2);
}

// One strike's numbers, with every modifier named so the forecast panel can
// explain itself: weapon triangle, terrain, high ground, charge, bulwark.
export function strikeNumbers(state, attacker, defender, ax, ay, movedTiles = 0) {
  const ac = CLASSES[attacker.cls];
  const dc = CLASSES[defender.cls];
  const notes = [];
  let atk = attacker.atk;
  let hit = ac.hit;
  if (TRIANGLE[ac.weapon] === dc.weapon) { atk += 2; hit += 15; notes.push('weapon advantage +2/+15'); }
  if (TRIANGLE[dc.weapon] === ac.weapon) { atk -= 2; hit -= 15; notes.push('weapon disadvantage -2/-15'); }
  if (attacker.cls === 'lancer' && movedTiles >= 3) { atk += 3; notes.push('Tidecharge +3'); }
  if (ac.range[1] > 1 && terrainAt(state, ax, ay).rangedBonus) { hit += 10; notes.push('high ground +10 hit'); }
  let def = defender.def + terrainAt(state, defender.x, defender.y).def;
  if (terrainAt(state, defender.x, defender.y).def > 0) {
    notes.push(terrainAt(state, defender.x, defender.y).name + ' +' + terrainAt(state, defender.x, defender.y).def + ' DEF');
  }
  if (defender.cls === 'warden') {
    const besideAlly = living(state, defender.side).some((u) =>
      u !== defender && manhattan(u.x, u.y, defender.x, defender.y) === 1);
    if (besideAlly) { def += 2; notes.push('Bulwark +2 DEF'); }
  }
  if (ac.magic) { def = Math.floor(def / 2); notes.push('magic halves DEF'); }
  hit -= terrainAt(state, defender.x, defender.y).avoid;
  if (terrainAt(state, defender.x, defender.y).avoid > 0) {
    notes.push(terrainAt(state, defender.x, defender.y).name + ' +' + terrainAt(state, defender.x, defender.y).avoid + ' avoid');
  }
  return {
    damage: Math.max(1, atk - def),
    hit: Math.max(5, Math.min(100, hit)),
    crit: ac.crit,
    notes,
  };
}

// Full forecast for an attack launched from (ax, ay): the strike, whether it
// kills, and the counterattack if the defender survives and can reach back.
export function forecast(state, attacker, defender, ax, ay, movedTiles = 0) {
  const strike = strikeNumbers(state, attacker, defender, ax, ay, movedTiles);
  const kills = strike.damage >= defender.hp;
  let counter = null;
  if (!kills && canHitFrom(state, defender, defender.x, defender.y, ax, ay)) {
    counter = strikeNumbers(state, defender, attacker, defender.x, defender.y, 0);
  }
  return { strike, kills, counter };
}

function rollStrike(state, attacker, defender, numbers, events, label) {
  const hitRoll = state.rng() * 100;
  if (hitRoll >= numbers.hit) {
    events.push({ type: 'miss', unit: defender, by: attacker, label });
    return { hit: false, killed: false };
  }
  const crit = state.rng() * 100 < numbers.crit;
  const damage = crit ? numbers.damage * 2 : numbers.damage;
  defender.hp = Math.max(0, defender.hp - damage);
  const killed = defender.hp === 0;
  if (killed) defender.alive = false;
  events.push({ type: crit ? 'crit' : 'hit', unit: defender, by: attacker, damage, killed, label });
  return { hit: true, killed };
}

// Resolve an attack (and counter) after the attacker has moved to (ax, ay).
// Returns animation/log events; the caller renders them.
export function resolveCombat(state, attacker, defender, movedTiles = 0) {
  const events = [];
  const first = strikeNumbers(state, attacker, defender, attacker.x, attacker.y, movedTiles);
  const result = rollStrike(state, attacker, defender, first, events, 'attack');
  if (result.killed) {
    if (attacker.side === 'player') state.kills += 1;
    // Emberfall: a Pyre Adept kill splashes adjacent foes of the victim.
    if (attacker.cls === 'pyre') {
      for (const foe of living(state, defender.side)) {
        if (manhattan(foe.x, foe.y, defender.x, defender.y) === 1) {
          foe.hp = Math.max(0, foe.hp - 3);
          if (foe.hp === 0) { foe.alive = false; if (attacker.side === 'player') state.kills += 1; }
          events.push({ type: 'splash', unit: foe, by: attacker, damage: 3, killed: !foe.alive });
        }
      }
    }
  } else if (canHitFrom(state, defender, defender.x, defender.y, attacker.x, attacker.y)) {
    const back = strikeNumbers(state, defender, attacker, defender.x, defender.y, 0);
    rollStrike(state, defender, attacker, back, events, 'counter');
  }
  gainXp(state, attacker, result.killed ? 34 : result.hit ? 14 : 6, events);
  if (defender.alive) gainXp(state, defender, 8, events);
  return events;
}

export function resolveHeal(state, healer, target) {
  const amount = Math.min(CLASSES[healer.cls].healPower + healer.level - 1, target.maxHp - target.hp);
  target.hp += amount;
  const events = [{ type: 'heal', unit: target, by: healer, damage: amount }];
  gainXp(state, healer, 16, events);
  return events;
}

// XP and level-ups: +1 ATK, +3 max HP (and heal 3), +1 DEF every other level.
export function gainXp(state, unit, amount, events = []) {
  if (unit.side !== 'player' || !unit.alive) return events;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level += 1;
    unit.atk += 1;
    unit.maxHp += 3;
    unit.hp = Math.min(unit.maxHp, unit.hp + 3);
    if (unit.level % 2 === 0) unit.def += 1;
    events.push({ type: 'levelup', unit, level: unit.level });
  }
  return events;
}

// Objective check. Returns 'victory', 'defeat' or null.
export function checkEnd(state) {
  if (living(state, 'player').length === 0) return 'defeat';
  const foes = living(state, 'enemy');
  const kind = state.map.objective.kind;
  if (kind === 'rout' && foes.length === 0) return 'victory';
  if (kind === 'boss' && !foes.some((u) => CLASSES[u.cls].boss)) return 'victory';
  if (kind === 'seize') {
    if (foes.length === 0) return 'victory';
    const seized = living(state, 'player').some((u) => terrainCharAt(state, u.x, u.y) === '*');
    if (seized && state.phase === 'seize-check') return 'victory';
  }
  return null;
}

// Star rating for a victory: finish at or under par with everyone standing
// for three stars.
export function starRating(state) {
  const survivors = living(state, 'player').length;
  let stars = 1;
  if (state.turn <= state.map.par + 3) stars += 1;
  if (state.turn <= state.map.par && survivors >= 4) stars += 1;
  return { stars, survivors };
}

// AI planner for one unit (either side — the headless tests drive the player
// side with it too). Picks the reachable tile + target with the best expected
// value: damage dealt, a kill bonus, minus expected counter damage, with a
// small preference for defensive terrain. With no attack available it moves
// toward the nearest foe (or holds a bastion/beacon it already stands on).
export function planAction(state, unit) {
  const reach = reachableTiles(state, unit);
  let best = null;
  for (const node of reach.values()) {
    const moved = node.path.length - 1;
    for (const target of targetsFrom(state, unit, node.x, node.y)) {
      const f = forecast(state, unit, target, node.x, node.y, moved);
      let score = (f.strike.damage * f.strike.hit) / 100;
      if (f.kills) score += 14;
      if (CLASSES[target.cls].boss) score += 4;
      if (f.counter) score -= (f.counter.damage * f.counter.hit) / 100 * 0.8;
      score += terrainAt(state, node.x, node.y).def * 0.4;
      if (!best || score > best.score) best = { node, target, score, moved };
    }
    // Healers patch the most wounded reachable ally instead of a weak attack.
    for (const ally of healTargetsFrom(state, unit, node.x, node.y)) {
      const missing = ally.maxHp - ally.hp;
      const score = Math.min(missing, CLASSES[unit.cls].healPower) * 0.9;
      if (!best || score > best.score) best = { node, healTarget: ally, score, moved };
    }
  }
  if (best) return { path: best.node.path, target: best.target || null, healTarget: best.healTarget || null, moved: best.moved };
  // No attack in reach: advance on the nearest foe, preferring cover.
  const foes = living(state, unit.side === 'player' ? 'enemy' : 'player');
  if (!foes.length) return { path: [{ x: unit.x, y: unit.y }], target: null, healTarget: null, moved: 0 };
  let bestNode = null, bestScore = -Infinity;
  for (const node of reach.values()) {
    const nearest = Math.min(...foes.map((f) => manhattan(node.x, node.y, f.x, f.y)));
    const score = -nearest * 2 + terrainAt(state, node.x, node.y).def;
    if (score > bestScore) { bestScore = score; bestNode = node; }
  }
  return { path: bestNode.path, target: null, healTarget: null, moved: bestNode.path.length - 1 };
}

// Start-of-turn upkeep for a side: bastion/beacon healing, acted flags reset,
// and (player side) the map's reinforcement wave arriving on schedule.
export function beginPhase(state, side) {
  const events = [];
  for (const unit of living(state, side)) {
    unit.acted = false;
    unit.movedTiles = 0;
    const heal = terrainAt(state, unit.x, unit.y).heal || 0;
    if (heal && unit.hp < unit.maxHp) {
      const amount = Math.min(heal, unit.maxHp - unit.hp);
      unit.hp += amount;
      events.push({ type: 'heal', unit, damage: amount, terrain: true });
    }
  }
  if (side === 'player') {
    const wave = state.map.reinforcements;
    if (wave && !state.reinforced && state.turn >= wave.turn) {
      state.reinforced = true;
      for (const [cls, name, x, y] of wave.foes) {
        if (!unitAt(state, x, y)) state.units.push(makeUnit('enemy', name, cls, x, y));
      }
      events.push({ type: 'reinforcements' });
    }
  }
  return events;
}
