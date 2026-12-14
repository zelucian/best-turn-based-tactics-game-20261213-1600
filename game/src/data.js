// Ember Tide Tactics — static game data: terrain, unit classes and the three
// campaign maps. Everything the rules need that is not behaviour lives here so
// engine.js can stay a pure rules module (and be unit-tested under Node).

export const TILE = 60;
export const COLS = 14;
export const ROWS = 10;

// Terrain: move = movement points to enter, def = flat damage reduction for a
// unit standing there, avoid = hit-chance penalty for attackers shooting in.
// move: Infinity means impassable. rangedBonus tiles extend bow/tome range.
export const TERRAIN = {
  '.': { name: 'Meadow', move: 1, def: 0, avoid: 0, blurb: 'Open ground. No bonus.' },
  '=': { name: 'Old Road', move: 1, def: 0, avoid: 5, blurb: 'Firm footing: +5 avoid.' },
  'F': { name: 'Pinewood', move: 2, def: 2, avoid: 15, blurb: 'Cover: +2 DEF, +15 avoid, slow to cross.' },
  'H': { name: 'High Bluff', move: 2, def: 1, avoid: 10, rangedBonus: true, blurb: 'High ground: +1 DEF, +10 avoid, bows/tomes +1 range and +10 hit.' },
  'B': { name: 'Bastion', move: 1, def: 3, avoid: 10, heal: 4, blurb: 'Stone bastion: +3 DEF, +10 avoid, restores 4 HP each turn.' },
  '*': { name: 'The Beacon', move: 1, def: 2, avoid: 10, heal: 4, blurb: 'The great beacon: +2 DEF. End a turn standing here to seize it.' },
  'b': { name: 'Plank Bridge', move: 1, def: 0, avoid: 0, blurb: 'A narrow bridge over the tide. No bonus.' },
  '~': { name: 'Tidewater', move: Infinity, def: 0, avoid: 0, blurb: 'Deep tidal water. Impassable.' },
  '#': { name: 'Black Rock', move: Infinity, def: 0, avoid: 0, blurb: 'Jagged rock. Impassable.' },
};

// Weapon triangle: blade beats pole, pole beats axe, axe beats blade.
// Advantage is +2 damage and +15 hit; disadvantage is the reverse.
export const TRIANGLE = { blade: 'pole', pole: 'axe', axe: 'blade' };

// Unit classes. range is [min, max] in Manhattan tiles. magic halves the
// target's DEF. Every class has one named ability the forecast explains.
export const CLASSES = {
  warden: {
    title: 'Warden', weapon: 'blade', icon: 'sword', hp: 28, atk: 10, def: 5, mov: 5,
    range: [1, 1], hit: 90, crit: 10, color: '#2e7fd9', trim: '#bfe0ff',
    ability: 'Bulwark: +2 DEF while beside an ally.',
  },
  lancer: {
    title: 'Lancer', weapon: 'pole', icon: 'spear', hp: 24, atk: 8, def: 4, mov: 6,
    range: [1, 1], hit: 88, crit: 8, color: '#27a35c', trim: '#c9f2d8',
    ability: 'Tidecharge: +3 damage after moving 3+ tiles.',
  },
  archer: {
    title: 'Gale Archer', weapon: 'bow', icon: 'bow', hp: 21, atk: 9, def: 3, mov: 5,
    range: [2, 3], hit: 92, crit: 14, color: '#e08a1e', trim: '#ffe3b3',
    ability: 'Longshot: range 2-3, +1 more from a bluff. Cannot counter up close.',
  },
  tidecaller: {
    title: 'Tidecaller', weapon: 'tome', icon: 'wave', hp: 20, atk: 7, def: 3, mov: 5,
    range: [1, 2], hit: 90, crit: 6, magic: true, healer: true, healPower: 12,
    color: '#17a8b5', trim: '#c4f4f8',
    ability: 'Mending Tide: heal an ally for 12 HP at range 1-2 instead of attacking.',
  },
  pyre: {
    title: 'Pyre Adept', weapon: 'tome', icon: 'flame', hp: 19, atk: 10, def: 2, mov: 5,
    range: [1, 2], hit: 84, crit: 12, magic: true, color: '#d64541', trim: '#ffd2cc',
    ability: 'Emberfall: magic that halves DEF; a kill splashes 3 damage to adjacent foes.',
  },
  raider: {
    title: 'Fog Raider', weapon: 'blade', icon: 'sword', hp: 19, atk: 8, def: 3, mov: 5,
    range: [1, 1], hit: 86, crit: 6, color: '#7a5fa8', trim: '#e2d4ff',
    ability: 'A corsair of the fog fleet, quick with a cutlass.',
  },
  brute: {
    title: 'Hull Brute', weapon: 'axe', icon: 'axe', hp: 27, atk: 10, def: 4, mov: 4,
    range: [1, 1], hit: 74, crit: 8, color: '#8a5a3b', trim: '#f0d9c2',
    ability: 'Slow and enormously strong; poor aim.',
  },
  slinger: {
    title: 'Reef Slinger', weapon: 'bow', icon: 'bow', hp: 18, atk: 7, def: 2, mov: 5,
    range: [2, 3], hit: 88, crit: 10, color: '#a8568f', trim: '#f6d3ea',
    ability: 'Hurls reef-stones from range 2-3.',
  },
  hexer: {
    title: 'Fog Hexer', weapon: 'tome', icon: 'moon', hp: 17, atk: 8, def: 2, mov: 5,
    range: [1, 2], hit: 86, crit: 8, magic: true, color: '#4b4e8f', trim: '#cfd2ff',
    ability: 'Fog magic that halves DEF.',
  },
  captain: {
    title: 'Fog Captain', weapon: 'blade', icon: 'anchor', hp: 31, atk: 11, def: 5, mov: 5,
    range: [1, 1], hit: 90, crit: 12, color: '#3d2b63', trim: '#ffd76a', boss: true,
    ability: 'Commands the fog fleet. Drops nothing but trouble.',
  },
};

// The five keepers of the last lighthouse. They persist across the campaign
// and level up; the roster order is also the turn-order panel order.
export const KEEPERS = [
  { id: 'mara', name: 'Mara', cls: 'warden' },
  { id: 'tobin', name: 'Tobin', cls: 'lancer' },
  { id: 'sella', name: 'Sella', cls: 'archer' },
  { id: 'nia', name: 'Nia', cls: 'tidecaller' },
  { id: 'orin', name: 'Orin', cls: 'pyre' },
];

// Three campaign maps. grid rows are terrain characters; spawns list
// [keeperId, x, y] and foes list [classId, name, x, y]. objective.kind is
// 'rout' (defeat everyone), 'boss' (defeat the named captain) or 'seize'
// (end a player turn on a beacon tile, or rout). par is the turn count a
// three-star clear aims at.
export const MAPS = [
  {
    id: 'shallows',
    name: 'I. Shallows of First Light',
    objective: { kind: 'rout', text: 'Rout the fog corsairs' },
    par: 7,
    intro: 'Fog corsairs are landing at the shallows to snuff the first light. Hold the bridges, use the pinewood, and drive them back into the tide.',
    grid: [
      '..FF....~~.FF.',
      '.F....HH~~....',
      '....F...~~.F..',
      '.==.....bb....',
      '..B..FF.~~..H.',
      '.....F..~~.FF.',
      '.HH.....~~....',
      '....==..bb..F.',
      '.F....F.~~....',
      '..FF....~~.HH.',
    ],
    spawns: [['mara', 2, 4], ['tobin', 1, 3], ['sella', 1, 6], ['nia', 0, 5], ['orin', 2, 7]],
    foes: [
      ['raider', 'Raider', 11, 3], ['brute', 'Brute', 11, 5],
      ['slinger', 'Slinger', 13, 2], ['hexer', 'Hexer', 12, 8], ['raider', 'Raider', 10, 7],
      ['brute', 'Brute', 12, 4], ['captain', 'Capt. Sable Rook', 13, 5],
    ],
  },
  {
    id: 'causeway',
    name: 'II. The Sunken Causeway',
    objective: { kind: 'boss', text: 'Defeat Captain Vex Morrow' },
    par: 8,
    intro: 'Captain Vex Morrow holds the bastion at the causeway crossing. Cross either plank bridge, mind the slingers on the bluffs, and bring the captain down.',
    grid: [
      '..FF..##..FF..',
      '.F....##....F.',
      '....HH....HH..',
      '~~~b~~~~~~b~~~',
      '==..FF.BB.FF.=',
      '.F...F....F...',
      '~~~b~~~~~~b~~~',
      '..HH...==..HH.',
      '.F....====...F',
      '..FF..B...FF..',
    ],
    spawns: [['mara', 6, 8], ['tobin', 5, 9], ['sella', 4, 7], ['nia', 7, 9], ['orin', 9, 7]],
    foes: [
      ['captain', 'Capt. Vex Morrow', 7, 4], ['brute', 'Brute', 6, 4], ['raider', 'Raider', 8, 5],
      ['slinger', 'Slinger', 4, 2], ['slinger', 'Slinger', 10, 2], ['hexer', 'Hexer', 7, 2],
      ['raider', 'Raider', 11, 5], ['brute', 'Brute', 7, 5],
    ],
  },
  {
    id: 'beacon',
    name: 'III. Beacon of the Ninth Isle',
    objective: { kind: 'seize', text: 'Seize the Beacon (or rout the fleet)' },
    par: 9,
    intro: 'The ninth isle beacon is dark and the fog is rising. Fight up the isle and end a turn standing on the Beacon to relight it — before reinforcements land.',
    grid: [
      '.....#**#.....',
      '..FF..HH..FF..',
      '.F..#....#..F.',
      '....FF..FF....',
      '~..H......H..~',
      '~~....BB....~~',
      '.~~..F..F..~~.',
      '..~~......~~..',
      '.F..==HH==..F.',
      '..FF.B..B.FF..',
    ],
    spawns: [['mara', 6, 9], ['tobin', 5, 8], ['sella', 4, 9], ['nia', 8, 9], ['orin', 9, 8]],
    foes: [
      ['captain', 'Capt. Vex Morrow', 7, 1], ['hexer', 'Hexer', 6, 1], ['brute', 'Brute', 6, 3],
      ['brute', 'Brute', 8, 3], ['slinger', 'Slinger', 2, 2], ['slinger', 'Slinger', 11, 2],
      ['raider', 'Raider', 3, 5], ['raider', 'Raider', 10, 5], ['raider', 'Raider', 7, 5],
    ],
    reinforcements: {
      turn: 4,
      foes: [['raider', 'Raider', 0, 7], ['raider', 'Raider', 13, 7], ['hexer', 'Hexer', 13, 4]],
    },
  },
];
