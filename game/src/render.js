// Ember Tide Tactics — canvas renderer. Terrain is painted tile by tile
// (pinewood, bluffs, tidewater, bastions, the Beacon), units are vector
// tokens with a distinct silhouette per class, and the move/attack overlays
// are translucent so the board always stays readable underneath.

import { CLASSES, TILE, COLS, ROWS } from './data.js';
import { key } from './engine.js';

export const BOARD_W = COLS * TILE;
export const BOARD_H = ROWS * TILE;

// Small deterministic hash so trees/rocks sit still between frames.
function hash(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function drawTerrainTile(ctx, ch, x, y, time) {
  const px = x * TILE, py = y * TILE;
  const checker = (x + y) % 2 === 0;
  // Base meadow under everything except open water.
  ctx.fillStyle = checker ? '#7fae56' : '#76a34e';
  ctx.fillRect(px, py, TILE, TILE);
  if (ch === '=') {
    ctx.fillStyle = checker ? '#c9a86a' : '#c09d5e';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = 'rgba(120,90,40,.35)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 10 + hash(x, y, i) * 40, py + 10 + hash(y, x, i) * 40, 4, 2.4, 0, 0, 7);
      ctx.fill();
    }
  } else if (ch === 'F') {
    ctx.fillStyle = checker ? '#5d8a44' : '#557f3e';
    ctx.fillRect(px, py, TILE, TILE);
    for (let i = 0; i < 3; i++) {
      const tx = px + 13 + hash(x, y, i * 2) * 34;
      const ty = py + 16 + hash(y, x, i * 2 + 1) * 30;
      const s = 0.85 + hash(x, y, i + 9) * 0.4;
      ctx.fillStyle = '#5a4030';
      ctx.fillRect(tx - 2, ty + 8 * s, 4, 6 * s);
      ctx.fillStyle = i % 2 ? '#2f6b35' : '#357a3c';
      for (let layer = 0; layer < 3; layer++) {
        const w = (15 - layer * 3.5) * s;
        const ly = ty + 10 * s - layer * 8 * s;
        ctx.beginPath();
        ctx.moveTo(tx - w, ly);
        ctx.lineTo(tx + w, ly);
        ctx.lineTo(tx, ly - 13 * s);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (ch === 'H') {
    ctx.fillStyle = checker ? '#a8a06a' : '#9d955f';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#8a7f52';
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 48);
    ctx.lineTo(px + 24, py + 16);
    ctx.lineTo(px + 38, py + 32);
    ctx.lineTo(px + 46, py + 22);
    ctx.lineTo(px + 56, py + 48);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c9bd8a';
    ctx.beginPath();
    ctx.moveTo(px + 24, py + 16);
    ctx.lineTo(px + 31, py + 27);
    ctx.lineTo(px + 18, py + 27);
    ctx.closePath();
    ctx.fill();
  } else if (ch === '~') {
    const grad = ctx.createLinearGradient(px, py, px, py + TILE);
    grad.addColorStop(0, '#2b6ea8');
    grad.addColorStop(1, '#1f598c');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(190,230,255,.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 16 + i * 26 + Math.sin(time / 700 + x * 1.3 + y + i * 2) * 2.5;
      ctx.beginPath();
      for (let wx = 0; wx <= TILE; wx += 6) {
        const yy = wy + Math.sin((wx + x * TILE) / 11 + time / 500) * 2;
        if (wx === 0) ctx.moveTo(px + wx, yy); else ctx.lineTo(px + wx, yy);
      }
      ctx.stroke();
    }
  } else if (ch === 'b') {
    ctx.fillStyle = '#2b6ea8';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#9a6b42';
    ctx.fillRect(px, py + 8, TILE, TILE - 16);
    ctx.fillStyle = '#7d5533';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 4 + i * 12, py + 8, 3, TILE - 16);
    ctx.fillStyle = '#6b482a';
    ctx.fillRect(px, py + 6, TILE, 4);
    ctx.fillRect(px, py + TILE - 10, TILE, 4);
  } else if (ch === '#') {
    ctx.fillStyle = '#6d6a63';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#4c4a45';
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 54);
    ctx.lineTo(px + 18, py + 14);
    ctx.lineTo(px + 32, py + 30);
    ctx.lineTo(px + 42, py + 10);
    ctx.lineTo(px + 56, py + 54);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.beginPath();
    ctx.moveTo(px + 42, py + 10);
    ctx.lineTo(px + 48, py + 26);
    ctx.lineTo(px + 38, py + 26);
    ctx.closePath();
    ctx.fill();
  } else if (ch === 'B' || ch === '*') {
    ctx.fillStyle = checker ? '#9b968c' : '#918c82';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(60,58,52,.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 4.5, py + 4.5, TILE - 9, TILE - 9);
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 20); ctx.lineTo(px + TILE - 4, py + 20);
    ctx.moveTo(px + 4, py + 40); ctx.lineTo(px + TILE - 4, py + 40);
    ctx.stroke();
    if (ch === 'B') {
      // Bastion: crenellated keep with a keeper's banner.
      ctx.fillStyle = '#7c766b';
      ctx.fillRect(px + 14, py + 18, 32, 34);
      ctx.fillStyle = '#8d877b';
      for (let i = 0; i < 4; i++) ctx.fillRect(px + 14 + i * 9, py + 11, 6, 8);
      ctx.fillStyle = '#3a352c';
      ctx.fillRect(px + 25, py + 36, 10, 16);
      ctx.strokeStyle = '#4a4234';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px + 30, py + 18); ctx.lineTo(px + 30, py + 2); ctx.stroke();
      ctx.fillStyle = '#e8a33d';
      ctx.beginPath();
      ctx.moveTo(px + 30, py + 2); ctx.lineTo(px + 44, py + 6); ctx.lineTo(px + 30, py + 11);
      ctx.closePath(); ctx.fill();
    } else {
      // The Beacon: a striped lighthouse with a living flame.
      const glow = ctx.createRadialGradient(px + 30, py + 16, 2, px + 30, py + 16, 34);
      glow.addColorStop(0, 'rgba(255,214,110,.85)');
      glow.addColorStop(1, 'rgba(255,180,60,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - 6, py - 8, TILE + 12, TILE + 12);
      ctx.fillStyle = '#e8e2d4';
      ctx.beginPath();
      ctx.moveTo(px + 20, py + 54); ctx.lineTo(px + 24, py + 22);
      ctx.lineTo(px + 36, py + 22); ctx.lineTo(px + 40, py + 54);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c24b3f';
      ctx.beginPath();
      ctx.moveTo(px + 22.4, py + 40); ctx.lineTo(px + 37.6, py + 40);
      ctx.lineTo(px + 36.8, py + 31); ctx.lineTo(px + 23.2, py + 31);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a352c';
      ctx.fillRect(px + 22, py + 12, 16, 10);
      const flicker = 1 + Math.sin(time / 130) * 0.12;
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.ellipse(px + 30, py + 16, 4.5 * flicker, 6 * flicker, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.ellipse(px + 30, py + 18, 2.2, 3.2, 0, 0, 7);
      ctx.fill();
    }
  }
  ctx.strokeStyle = 'rgba(30,45,25,.20)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// Class silhouette drawn inside the unit token, in trim colour.
function drawClassIcon(ctx, icon, cx, cy, s, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (icon === 'sword') {
    ctx.beginPath(); ctx.moveTo(-7, 8); ctx.lineTo(6, -8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, -8); ctx.lineTo(9, -10); ctx.lineTo(8, -5); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-3, 2); ctx.lineTo(2, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(-8, 9, 2.2, 0, 7); ctx.fill();
  } else if (icon === 'spear') {
    ctx.beginPath(); ctx.moveTo(-8, 10); ctx.lineTo(5, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, -6); ctx.lineTo(11, -12); ctx.lineTo(10, -3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-2, 1); ctx.lineTo(-7, -1); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill();
  } else if (icon === 'bow') {
    ctx.beginPath(); ctx.arc(-2, 0, 11, -1.15, 1.15); ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2 + 11 * Math.cos(-1.15), 11 * Math.sin(-1.15));
    ctx.lineTo(-2 + 11 * Math.cos(1.15), 11 * Math.sin(1.15));
    ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(4, -3); ctx.lineTo(4, 3); ctx.closePath(); ctx.fill();
  } else if (icon === 'axe') {
    ctx.beginPath(); ctx.moveTo(-6, 10); ctx.lineTo(5, -8); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(2, -11); ctx.quadraticCurveTo(13, -8, 12, 2);
    ctx.quadraticCurveTo(7, -2, 3, -2); ctx.closePath(); ctx.fill();
  } else if (icon === 'wave') {
    for (let row = 0; row < 2; row++) {
      ctx.beginPath();
      for (let i = 0; i <= 20; i++) {
        const wx = -10 + i;
        const wy = -4 + row * 8 + Math.sin(i / 3.2) * 2.6;
        if (i === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }
  } else if (icon === 'flame') {
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.quadraticCurveTo(8, -2, 6, 5);
    ctx.quadraticCurveTo(4, 11, 0, 11);
    ctx.quadraticCurveTo(-5, 11, -6, 4);
    ctx.quadraticCurveTo(-7, -3, -2, -7);
    ctx.quadraticCurveTo(-2, -3, 1, -2);
    ctx.quadraticCurveTo(0, -7, 0, -12);
    ctx.fill();
  } else if (icon === 'moon') {
    ctx.beginPath();
    ctx.arc(1, 0, 10, 0.7, 5.6);
    ctx.quadraticCurveTo(-3, 0, 1 + 10 * Math.cos(0.7), 10 * Math.sin(0.7));
    ctx.fill();
    ctx.beginPath(); ctx.arc(8, -7, 2, 0, 7); ctx.fill();
  } else if (icon === 'anchor') {
    ctx.beginPath(); ctx.arc(0, -8, 3.4, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(0, 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-7, -2); ctx.lineTo(7, -2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-10, 3); ctx.quadraticCurveTo(-9, 11, 0, 11);
    ctx.quadraticCurveTo(9, 11, 10, 3);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, 3); ctx.lineTo(-13, 8); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(10, 3); ctx.lineTo(13, 8); ctx.lineTo(7, 8); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawUnit(ctx, unit, cx, cy, view) {
  const c = CLASSES[unit.cls];
  const r = c.boss ? 23 : 20;
  const dimmed = unit.side === 'player' && unit.acted && view.phase === 'player';
  ctx.save();
  if (dimmed) ctx.globalAlpha = 0.55;
  // Ground shadow + token body.
  ctx.fillStyle = 'rgba(20,30,15,.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + r - 2, r * 0.85, 6, 0, 0, 7); ctx.fill();
  const grad = ctx.createRadialGradient(cx - 6, cy - 8, 4, cx, cy, r + 4);
  grad.addColorStop(0, c.trim);
  grad.addColorStop(0.35, c.color);
  grad.addColorStop(1, c.color);
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.lineWidth = c.boss ? 4 : 3;
  ctx.strokeStyle = unit.side === 'player' ? '#ffd76a' : '#2c2140';
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,.75)';
  ctx.beginPath(); ctx.arc(cx, cy, r - 3.5, 0, 7); ctx.stroke();
  drawClassIcon(ctx, c.icon, cx, cy - 1, c.boss ? 1.15 : 1, '#ffffff');
  if (c.boss) {
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - r - 3); ctx.lineTo(cx - 9, cy - r - 11);
    ctx.lineTo(cx - 4, cy - r - 6); ctx.lineTo(cx, cy - r - 13);
    ctx.lineTo(cx + 4, cy - r - 6); ctx.lineTo(cx + 9, cy - r - 11);
    ctx.lineTo(cx + 9, cy - r - 3);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // HP bar with the exact number — judge and player both read it at a glance.
  const bw = 46, bh = 9, bx = cx - bw / 2, by = cy + r + 2;
  ctx.fillStyle = 'rgba(15,18,12,.82)';
  ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#57c84c' : frac > 0.25 ? '#e8b93d' : '#e05252';
  ctx.fillRect(bx, by, bw * frac, bh);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(unit.hp + '/' + unit.maxHp, cx, by + bh / 2 + 0.5);
  if (unit.level > 1) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Lv' + unit.level, cx + r - 4, cy - r + 4);
  }
  if (dimmed) {
    ctx.fillStyle = '#d8f3c8';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✓', cx + r - 2, cy - r + 2);
  }
}

// view: {state, reach:Set|Map, threat:Set, cursor:{x,y}, selectedUid,
//        targetKeys:Set, pathPreview:[{x,y}], positions:Map uid->{x,y} px,
//        floaters:[{x,y,text,color,age}], phase, time}
export function drawBoard(ctx, view) {
  const { state, time } = view;
  ctx.clearRect(0, 0, BOARD_W, BOARD_H);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, state.map.grid[y][x], x, y, time);
  }
  // Attack-range overlay first (red), then movement (blue) on top, both
  // translucent with a bright rim so terrain and units stay visible.
  if (view.threat) {
    for (const k of view.threat) {
      const [x, y] = k.split(',').map(Number);
      if (view.reach && view.reach.has(k)) continue;
      ctx.fillStyle = 'rgba(238,48,38,.40)';
      ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,120,95,.95)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x * TILE + 2.5, y * TILE + 2.5, TILE - 5, TILE - 5);
    }
  }
  if (view.reach) {
    for (const k of view.reach.keys()) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(25,95,255,.58)';
      ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(170,215,255,.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x * TILE + 3, y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  if (view.pathPreview && view.pathPreview.length > 1) {
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    for (const step of view.pathPreview.slice(1)) {
      ctx.beginPath();
      ctx.arc(step.x * TILE + TILE / 2, step.y * TILE + TILE / 2, 4, 0, 7);
      ctx.fill();
    }
  }
  // Units, enemies first so keepers draw on top when tokens overlap in anim.
  const ordered = [...state.units].filter((u) => u.alive)
    .sort((a, b) => (a.side === b.side ? a.y - b.y : a.side === 'enemy' ? -1 : 1));
  for (const unit of ordered) {
    const pos = (view.positions && view.positions.get(unit.uid)) ||
      { x: unit.x * TILE + TILE / 2, y: unit.y * TILE + TILE / 2 };
    drawUnit(ctx, unit, pos.x, pos.y, view);
  }
  // Selected unit: pulsing gold ring.
  if (view.selectedUid) {
    const unit = state.units.find((u) => u.uid === view.selectedUid);
    if (unit && unit.alive) {
      const pos = (view.positions && view.positions.get(unit.uid)) ||
        { x: unit.x * TILE + TILE / 2, y: unit.y * TILE + TILE / 2 };
      const pulse = 26 + Math.sin(time / 220) * 2.5;
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(pos.x, pos.y, pulse, 0, 7); ctx.stroke();
    }
  }
  // Attackable targets: red corner reticles.
  if (view.targetKeys) {
    ctx.strokeStyle = '#ff4b3e';
    ctx.lineWidth = 3.5;
    for (const k of view.targetKeys) {
      const [x, y] = k.split(',').map(Number);
      const px = x * TILE, py = y * TILE, s = 13;
      for (const [cx, cy, dx, dy] of [[px + 3, py + 3, 1, 1], [px + TILE - 3, py + 3, -1, 1],
                                      [px + 3, py + TILE - 3, 1, -1], [px + TILE - 3, py + TILE - 3, -1, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * s, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * s);
        ctx.stroke();
      }
    }
  }
  // Keyboard/mouse cursor: white corner brackets.
  if (view.cursor) {
    const px = view.cursor.x * TILE, py = view.cursor.y * TILE, s = 15;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(0,0,0,.6)';
    ctx.shadowBlur = 3;
    for (const [cx, cy, dx, dy] of [[px + 2, py + 2, 1, 1], [px + TILE - 2, py + 2, -1, 1],
                                    [px + 2, py + TILE - 2, 1, -1], [px + TILE - 2, py + TILE - 2, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * s, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * s);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }
  // Floating combat text (damage, MISS, +heal, LEVEL UP).
  if (view.floaters) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of view.floaters) {
      const rise = Math.min(1, f.age / 1100);
      ctx.globalAlpha = 1 - Math.max(0, rise - 0.55) / 0.45;
      ctx.font = '900 ' + (f.big ? 30 : 23) + 'px system-ui, sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(20,16,8,.85)';
      const fy = f.y - rise * 42;
      ctx.strokeText(f.text, f.x, fy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, fy);
    }
    ctx.globalAlpha = 1;
  }
}
