// PAPER MOON — all drawing. A storybook sheet of cream paper: ink-blue
// canals are carved between folded-paper walls, a white-and-red paper
// boat carries the Moon Seal past a black-violet Ink Eel to a golden
// Moon Gate. Everything is drawn with canvas paths (no images, no
// fonts to load), sized so boat, eel, seal and gate stay readable at
// thumbnail scale: boat ~58px, eel ~70px, seal 56px, gate ring 96px.

import { COLS, ROWS, WALL_N, WALL_E, WALL_S, WALL_W, cellIndex } from './maze.js';

export const W = 1280;
export const H = 800;
export const HUD_H = 64;
export const OX = 32; // maze origin x
export const OY = 96; // maze origin y
export const TILE = 64;

export const cellPx = (cx, cy) => ({ x: OX + (cx + 0.5) * TILE, y: OY + (cy + 0.5) * TILE });

const PAPER = '#F7E8C3';
const WALL = '#E8C98F';
const WALL_DARK = '#C9A35F';
const CANAL_A = '#173F5F';
const CANAL_B = '#20639B';
const FOG = '#D9C7A5';
const BOAT_WHITE = '#FFFDF5';
const BOAT_RED = '#D7263D';
const GOLD = '#FFC53D';
const GOLD_DARK = '#D9930D';
const EEL_BODY = '#241332';
const EEL_GLOW = '#7B2CBF';
const HUD_BG = '#FFF3D6';
const INK = '#241A12';

// Deterministic per-cell decoration hash (stable across frames/seeds).
function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function label(ctx, text, x, y, fill = 'rgba(36,26,18,0.82)') {
  y = Math.min(y, H - 26);
  ctx.save();
  ctx.font = '700 12px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 16;
  ctx.fillStyle = fill;
  roundRect(ctx, x - w / 2, y - 10, w, 20, 10);
  ctx.fill();
  ctx.fillStyle = '#FFF3D6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
  ctx.restore();
}

/** How fogged a cell is: 0 = clear, 1 = fully hidden under parchment. */
function fogAlpha(state, cx, cy) {
  const p = state.player;
  const d = Math.hypot(cx - p.x, cy - p.y);
  const sight = state.revealT > 0 ? 5 : 3.2;
  if (d <= sight - 0.6) return 0;
  if (d <= sight + 0.6) {
    const t = (d - (sight - 0.6)) / 1.2;
    return t * (state.explored.has(cellIndex(cx, cy)) ? 0.38 : 0.86);
  }
  return state.explored.has(cellIndex(cx, cy)) ? 0.38 : 0.86;
}

const cellSeen = (state, cx, cy) => fogAlpha(state, cx, cy) < 0.6;

function drawPaper(ctx) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  // Paper fibres + fold creases, very faint.
  ctx.save();
  ctx.strokeStyle = 'rgba(160,120,60,0.10)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 90; i += 1) {
    const x = hash(i, 7) * W;
    const y = hash(i, 13) * H;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 14 + hash(i, 21) * 26, y + (hash(i, 31) - 0.5) * 6);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(160,120,60,0.16)';
  ctx.beginPath();
  ctx.moveTo(W / 2, 0);
  ctx.lineTo(W / 2, H);
  ctx.moveTo(0, H / 2 + 32);
  ctx.lineTo(W, H / 2 + 32);
  ctx.stroke();
  ctx.restore();
  // Deckle border.
  ctx.strokeStyle = WALL_DARK;
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, W - 12, H - 12);
  ctx.strokeStyle = 'rgba(201,163,95,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(13, 13, W - 26, H - 26);
}

function drawCanal(ctx, state, now) {
  const mw = COLS * TILE;
  const mh = ROWS * TILE;
  const grad = ctx.createLinearGradient(OX, OY, OX + mw, OY + mh);
  grad.addColorStop(0, CANAL_B);
  grad.addColorStop(0.55, CANAL_A);
  grad.addColorStop(1, '#12314D');
  ctx.save();
  roundRect(ctx, OX - 8, OY - 8, mw + 16, mh + 16, 14);
  ctx.fillStyle = WALL_DARK;
  ctx.fill();
  roundRect(ctx, OX, OY, mw, mh, 8);
  ctx.clip();
  ctx.fillStyle = grad;
  ctx.fillRect(OX, OY, mw, mh);

  // Per-cell water: lighter pool, drifting wave strokes, occasional reeds.
  for (let cy = 0; cy < ROWS; cy += 1) {
    for (let cx = 0; cx < COLS; cx += 1) {
      const { x, y } = cellPx(cx, cy);
      const pool = ctx.createRadialGradient(x, y, 4, x, y, TILE * 0.62);
      pool.addColorStop(0, 'rgba(120,190,235,0.20)');
      pool.addColorStop(1, 'rgba(120,190,235,0)');
      ctx.fillStyle = pool;
      ctx.fillRect(x - TILE / 2, y - TILE / 2, TILE, TILE);
      ctx.strokeStyle = 'rgba(190,225,250,0.35)';
      ctx.lineWidth = 2;
      const phase = hash(cx, cy, 3) * Math.PI * 2;
      for (let k = 0; k < 2; k += 1) {
        const wy = y - 14 + k * 26 + Math.sin(now / 900 + phase + k) * 2;
        const wx = x - 16 + hash(cx, cy, 5 + k) * 14;
        ctx.beginPath();
        ctx.arc(wx, wy, 9, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(wx + 18, wy + 3, 7, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
      }
      if (hash(cx, cy, 9) > 0.82) {
        // Reed tuft in a corner.
        const rx = x + (hash(cx, cy, 11) > 0.5 ? 22 : -22);
        const ry = y + 20;
        ctx.strokeStyle = '#2E7D5B';
        ctx.lineWidth = 3;
        for (let s = -1; s <= 1; s += 1) {
          ctx.beginPath();
          ctx.moveTo(rx + s * 5, ry);
          ctx.quadraticCurveTo(rx + s * 8, ry - 14, rx + s * 11, ry - 24);
          ctx.stroke();
        }
        ctx.fillStyle = '#7A4A21';
        ctx.beginPath();
        ctx.ellipse(rx, ry - 24, 3.5, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawWalls(ctx, state) {
  const { walls } = state.floor;
  ctx.save();
  ctx.lineCap = 'round';
  // Shadow pass, then the folded-paper ridge, then its crease line.
  const passes = [
    { dy: 5, width: 17, style: 'rgba(90,60,20,0.35)' },
    { dy: 0, width: 16, style: WALL },
    { dy: -3, width: 5, style: '#F4DFA9' },
  ];
  for (const pass of passes) {
    ctx.strokeStyle = pass.style;
    ctx.lineWidth = pass.width;
    ctx.beginPath();
    for (let cy = 0; cy < ROWS; cy += 1) {
      for (let cx = 0; cx < COLS; cx += 1) {
        const w = walls[cellIndex(cx, cy)];
        const x0 = OX + cx * TILE;
        const y0 = OY + cy * TILE;
        const x1 = x0 + TILE;
        const y1 = y0 + TILE;
        // Draw each interior wall once (N and W of every cell, plus the
        // far E/S rim) so ridges join cleanly at corners.
        if (w & WALL_N) { ctx.moveTo(x0, y0 + pass.dy); ctx.lineTo(x1, y0 + pass.dy); }
        if (w & WALL_W) { ctx.moveTo(x0, y0 + pass.dy); ctx.lineTo(x0, y1 + pass.dy); }
        if (cx === COLS - 1 && (w & WALL_E)) { ctx.moveTo(x1, y0 + pass.dy); ctx.lineTo(x1, y1 + pass.dy); }
        if (cy === ROWS - 1 && (w & WALL_S)) { ctx.moveTo(x0, y1 + pass.dy); ctx.lineTo(x1, y1 + pass.dy); }
      }
    }
    ctx.stroke();
  }
  // Fold-crease dashes along the ridges.
  ctx.strokeStyle = 'rgba(150,105,45,0.55)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 9]);
  ctx.beginPath();
  for (let cy = 0; cy < ROWS; cy += 1) {
    for (let cx = 0; cx < COLS; cx += 1) {
      const w = walls[cellIndex(cx, cy)];
      const x0 = OX + cx * TILE;
      const y0 = OY + cy * TILE;
      if (w & WALL_N) { ctx.moveTo(x0 + 4, y0); ctx.lineTo(x0 + TILE - 4, y0); }
      if (w & WALL_W) { ctx.moveTo(x0, y0 + 4); ctx.lineTo(x0, y0 + TILE - 4); }
    }
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawSeal(ctx, state, now) {
  if (state.sealTaken) return;
  const s = state.floor.seal;
  if (!cellSeen(state, s.x, s.y)) return;
  const { x, y } = cellPx(s.x, s.y);
  const bob = Math.sin(now / 420) * 4;
  ctx.save();
  // Halo + ripple.
  const halo = ctx.createRadialGradient(x, y + bob, 4, x, y + bob, 52);
  halo.addColorStop(0, 'rgba(255,197,61,0.55)');
  halo.addColorStop(1, 'rgba(255,197,61,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y + bob, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,130,0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(x, y + 26, 30 + Math.sin(now / 300) * 4, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Red ribbon tails.
  ctx.fillStyle = BOAT_RED;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + side * 8, y + bob + 18);
    ctx.lineTo(x + side * 24, y + bob + 44);
    ctx.lineTo(x + side * 10, y + bob + 40);
    ctx.lineTo(x + side * 4, y + bob + 48);
    ctx.closePath();
    ctx.fill();
  }
  // Gold disc with crescent stamp (56px across).
  ctx.beginPath();
  ctx.arc(x, y + bob, 28, 0, Math.PI * 2);
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = GOLD_DARK;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y + bob, 21, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(160,95,0,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#8A5A00';
  ctx.beginPath();
  ctx.arc(x - 3, y + bob, 13, Math.PI * 0.35, Math.PI * 1.65);
  ctx.arc(x + 3, y + bob - 2, 10.5, Math.PI * 1.6, Math.PI * 0.4, true);
  ctx.closePath();
  ctx.fill();
  // Sparkles.
  ctx.fillStyle = '#FFF3D6';
  for (let i = 0; i < 4; i += 1) {
    const a = now / 700 + (i * Math.PI) / 2;
    const sx = x + Math.cos(a) * 38;
    const sy = y + bob + Math.sin(a) * 30;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 6);
    ctx.lineTo(sx + 2, sy - 2);
    ctx.lineTo(sx + 6, sy);
    ctx.lineTo(sx + 2, sy + 2);
    ctx.lineTo(sx, sy + 6);
    ctx.lineTo(sx - 2, sy + 2);
    ctx.lineTo(sx - 6, sy);
    ctx.lineTo(sx - 2, sy - 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  if (state.mode === 'play') label(ctx, 'MOON SEAL', x, y + 52);
}

function drawGate(ctx, state, now) {
  const g = state.floor.gate;
  const a = cellPx(g.from.x, g.from.y);
  const b = cellPx(g.to.x, g.to.y);
  const x = (a.x + b.x) / 2;
  const y = (a.y + b.y) / 2;
  if (!cellSeen(state, g.from.x, g.from.y) && !cellSeen(state, g.to.x, g.to.y)) return;
  const open = state.gateOpen;
  const shake = state.gateShakeT > 0 ? Math.sin(now / 28) * 3 * state.gateShakeT : 0;
  ctx.save();
  ctx.translate(x + shake, y);
  // Glow.
  const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 74);
  glow.addColorStop(0, open ? 'rgba(255,214,90,0.60)' : 'rgba(255,197,61,0.32)');
  glow.addColorStop(1, 'rgba(255,197,61,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.fill();
  // Twin posts.
  ctx.fillStyle = '#8A5A00';
  for (const side of [-1, 1]) {
    roundRect(ctx, side * 46 - 7, -34, 14, 76, 6);
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(side * 46, -40, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8A5A00';
  }
  // The great ring, 96px across; when open it splits into two arcs.
  ctx.lineWidth = 11;
  ctx.strokeStyle = GOLD;
  if (open) {
    const gap = 0.62;
    ctx.beginPath();
    ctx.arc(0, 0, 48, Math.PI / 2 + gap, Math.PI * 1.5 - gap);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 48, -Math.PI / 2 + gap, Math.PI / 2 - gap);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.lineWidth = 3;
  ctx.strokeStyle = GOLD_DARK;
  ctx.beginPath();
  ctx.arc(0, 0, 41, 0, Math.PI * 2);
  ctx.stroke();
  // Crescent crown.
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(0, -56, 15, Math.PI * 0.3, Math.PI * 1.7);
  ctx.arc(6, -59, 12, Math.PI * 1.62, Math.PI * 0.38, true);
  ctx.closePath();
  ctx.fill();
  if (!open) {
    // Locked bars + padlock.
    ctx.strokeStyle = '#5A3D00';
    ctx.lineWidth = 7;
    for (const bx of [-24, 0, 24]) {
      ctx.beginPath();
      ctx.moveTo(bx, -38);
      ctx.lineTo(bx, 38);
      ctx.stroke();
    }
    ctx.fillStyle = BOAT_RED;
    roundRect(ctx, -15, -4, 30, 26, 5);
    ctx.fill();
    ctx.strokeStyle = '#7A1220';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -6, 10, Math.PI, 0);
    ctx.strokeStyle = '#5A3D00';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#FFF3D6';
    ctx.beginPath();
    ctx.arc(0, 8, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-2, 8, 4, 8);
  } else {
    // Open: light spills through, ribbons flutter.
    ctx.fillStyle = 'rgba(255,240,190,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 30, 40, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = BOAT_RED;
    for (const side of [-1, 1]) {
      const wave = Math.sin(now / 260 + side) * 5;
      ctx.beginPath();
      ctx.moveTo(side * 44, -30);
      ctx.quadraticCurveTo(side * 62, -18 + wave, side * 56, 2 + wave);
      ctx.quadraticCurveTo(side * 48, -8, side * 42, -12);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
  if (state.mode === 'play') {
    label(ctx, open ? 'MOON GATE · OPEN' : 'MOON GATE · SEALED', x, y + 68,
      open ? 'rgba(122,84,0,0.9)' : 'rgba(36,26,18,0.85)');
  }
}

function drawDock(ctx, state, now) {
  const e = state.floor.exit;
  if (!cellSeen(state, e.x, e.y)) return;
  const { x, y } = cellPx(e.x, e.y);
  ctx.save();
  const glow = ctx.createRadialGradient(x, y, 4, x, y, 56);
  glow.addColorStop(0, 'rgba(255,230,160,0.65)');
  glow.addColorStop(1, 'rgba(255,230,160,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 56, 0, Math.PI * 2);
  ctx.fill();
  // Wooden dock planks.
  ctx.fillStyle = '#8A5A2B';
  for (let i = 0; i < 4; i += 1) {
    roundRect(ctx, x - 30, y + 8 + i * 9, 60, 7, 3);
    ctx.fill();
  }
  ctx.fillStyle = '#6E451E';
  ctx.fillRect(x - 32, y + 6, 7, 38);
  ctx.fillRect(x + 25, y + 6, 7, 38);
  // Big crescent moon lantern.
  const bob = Math.sin(now / 520) * 3;
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(x - 4, y - 14 + bob, 24, Math.PI * 0.32, Math.PI * 1.68);
  ctx.arc(x + 6, y - 18 + bob, 19, Math.PI * 1.6, Math.PI * 0.4, true);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = GOLD_DARK;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
  if (state.mode === 'play') label(ctx, 'MOON DOCK', x, y + 56);
}

function drawEel(ctx, state, now) {
  const eel = state.eel;
  const cellX = Math.round(eel.x);
  const cellY = Math.round(eel.y);
  if (!cellSeen(state, cellX, cellY) && state.mode === 'play') return;
  const { x, y } = cellPx(eel.x, eel.y);
  const stunned = eel.stun > 0;
  const winding = eel.windup > 0;
  ctx.save();
  ctx.translate(x, y);
  const flip = eel.facing.dx < 0 ? -1 : 1;
  const vertical = eel.facing.dy !== 0;
  ctx.rotate(vertical ? (eel.facing.dy > 0 ? Math.PI / 2.6 : -Math.PI / 2.6) : 0);
  ctx.scale(flip, 1);
  // Ink cloud wake.
  ctx.fillStyle = 'rgba(36,19,50,0.35)';
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.ellipse(-26 - i * 13, Math.sin(now / 240 + i * 1.4) * 7, 13 - i * 2, 7 - i, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sinuous segmented body, ~70px nose to tail.
  const seg = 7;
  for (let i = seg - 1; i >= 0; i -= 1) {
    const t = i / (seg - 1);
    const sx = 26 - t * 62;
    const sy = Math.sin(now / (stunned ? 700 : 190) + i * 1.05) * (stunned ? 3 : 8) * (0.35 + t * 0.65);
    const r = 15 - t * 8.5;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = i === 0 ? '#31194A' : EEL_BODY;
    ctx.fill();
    ctx.strokeStyle = EEL_GLOW;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Dorsal fin spikes.
    if (i > 0 && i < seg - 1) {
      ctx.fillStyle = EEL_GLOW;
      ctx.beginPath();
      ctx.moveTo(sx - 5, sy - r + 3);
      ctx.lineTo(sx + 1, sy - r - 9);
      ctx.lineTo(sx + 7, sy - r + 3);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Head: jaw, fangs, eye.
  const hy = Math.sin(now / (stunned ? 700 : 190)) * 2.8;
  ctx.save();
  ctx.translate(28, hy);
  if (winding) {
    ctx.strokeStyle = 'rgba(215,38,61,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 24 + Math.sin(now / 60) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#31194A';
  ctx.beginPath();
  ctx.ellipse(2, 0, 17, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = EEL_GLOW;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Open jaw.
  const jaw = winding ? 9 : 4.5;
  ctx.fillStyle = '#4A0E18';
  ctx.beginPath();
  ctx.moveTo(6, -3);
  ctx.lineTo(21, -jaw);
  ctx.lineTo(21, jaw);
  ctx.lineTo(6, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFFDF5';
  for (const [fx, fy, len] of [[13, -jaw + 1, 7], [18, -jaw + 2, 6], [13, jaw - 1, -7], [18, jaw - 2, -6]]) {
    ctx.beginPath();
    ctx.moveTo(fx - 2.4, fy);
    ctx.lineTo(fx + 2.4, fy);
    ctx.lineTo(fx, fy + len);
    ctx.closePath();
    ctx.fill();
  }
  // Eye.
  if (stunned) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    for (const [ex, ey] of [[-2, -7]]) {
      ctx.beginPath();
      ctx.moveTo(ex - 4, ey - 4); ctx.lineTo(ex + 4, ey + 4);
      ctx.moveTo(ex + 4, ey - 4); ctx.lineTo(ex - 4, ey + 4);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = winding ? BOAT_RED : GOLD;
    ctx.beginPath();
    ctx.arc(-2, -7, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0, -7, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
  if (stunned) {
    // Circling stars.
    ctx.save();
    ctx.fillStyle = GOLD;
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i += 1) {
      const a = now / 320 + (i * Math.PI * 2) / 3;
      ctx.fillText('★', x + Math.cos(a) * 26, y - 30 + Math.sin(a) * 7);
    }
    ctx.restore();
    if (state.mode === 'play') label(ctx, 'INK EEL · STUNNED', x, y + 44, 'rgba(58,24,92,0.9)');
  } else if (winding) {
    label(ctx, 'INK EEL!', x, y - 44, 'rgba(155,18,38,0.92)');
  }
}

function drawBoat(ctx, state, now) {
  const p = state.player;
  const { x, y } = cellPx(p.x, p.y);
  const bob = Math.sin(now / 380) * 2.6;
  const blink = p.invuln > 0 && Math.floor(now / 130) % 2 === 0;
  ctx.save();
  ctx.translate(x, y + bob);
  if (blink) ctx.globalAlpha = 0.45;
  const flip = p.facing.dx < 0 ? -1 : 1;
  const tilt = p.facing.dy !== 0 ? p.facing.dy * 0.16 : Math.sin(now / 500) * 0.045;
  ctx.rotate(tilt);
  ctx.scale(flip, 1);
  // Wake ripples.
  ctx.strokeStyle = 'rgba(200,232,252,0.75)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.ellipse(-6 - i * 4, 24 + i * 3, 26 + i * 9, 6 + i * 2.4, 0, Math.PI * 0.1, Math.PI * 0.9);
    ctx.stroke();
  }
  // Shadow.
  ctx.fillStyle = 'rgba(8,30,50,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 25, 30, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Origami hull, 58px wide: folded white paper, red waterline stripe.
  ctx.beginPath();
  ctx.moveTo(-29, 2);
  ctx.lineTo(29, 2);
  ctx.lineTo(17, 22);
  ctx.lineTo(-17, 22);
  ctx.closePath();
  ctx.fillStyle = BOAT_WHITE;
  ctx.fill();
  ctx.strokeStyle = '#B9A888';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-29, 2);
  ctx.lineTo(29, 2);
  ctx.lineTo(25, 10);
  ctx.lineTo(-25, 10);
  ctx.closePath();
  ctx.fillStyle = BOAT_RED;
  ctx.fill();
  // Hull fold lines.
  ctx.strokeStyle = 'rgba(150,130,95,0.7)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-17, 22); ctx.lineTo(0, 10); ctx.lineTo(17, 22);
  ctx.moveTo(0, 10); ctx.lineTo(0, 22);
  ctx.stroke();
  // Mast + big triangular sail (white, red crescent).
  ctx.strokeStyle = '#7A4A21';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(0, -34);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(2, -33);
  ctx.lineTo(2, 0);
  ctx.lineTo(27, 0);
  ctx.closePath();
  ctx.fillStyle = BOAT_WHITE;
  ctx.fill();
  ctx.strokeStyle = '#B9A888';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-2, -26);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-19, 0);
  ctx.closePath();
  ctx.fillStyle = '#F1E4C4';
  ctx.fill();
  ctx.stroke();
  // Red crescent on the sail.
  ctx.fillStyle = BOAT_RED;
  ctx.beginPath();
  ctx.arc(11, -13, 8.5, Math.PI * 0.35, Math.PI * 1.65);
  ctx.arc(15, -15, 7, Math.PI * 1.6, Math.PI * 0.4, true);
  ctx.closePath();
  ctx.fill();
  // Pennant.
  const flutter = Math.sin(now / 180) * 3;
  ctx.fillStyle = BOAT_RED;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(17, -30 + flutter);
  ctx.lineTo(0, -25);
  ctx.closePath();
  ctx.fill();
  // Lantern at the bow — the pulse source.
  const lanternGlow = ctx.createRadialGradient(26, -6, 1, 26, -6, 26);
  lanternGlow.addColorStop(0, 'rgba(255,214,90,0.95)');
  lanternGlow.addColorStop(1, 'rgba(255,214,90,0)');
  ctx.fillStyle = lanternGlow;
  ctx.beginPath();
  ctx.arc(26, -6, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(26, -6, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = GOLD_DARK;
  ctx.lineWidth = 2;
  ctx.stroke();
  // The seal rides on deck once collected.
  if (state.hasSeal) {
    ctx.beginPath();
    ctx.arc(-13, -4, 10, 0, Math.PI * 2);
    ctx.fillStyle = GOLD;
    ctx.fill();
    ctx.strokeStyle = GOLD_DARK;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#8A5A00';
    ctx.beginPath();
    ctx.arc(-14, -4, 5, Math.PI * 0.35, Math.PI * 1.65);
    ctx.arc(-11.5, -5, 4, Math.PI * 1.6, Math.PI * 0.4, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawFog(ctx, state) {
  ctx.save();
  for (let cy = 0; cy < ROWS; cy += 1) {
    for (let cx = 0; cx < COLS; cx += 1) {
      const a = fogAlpha(state, cx, cy);
      if (a <= 0.01) continue;
      const x0 = OX + cx * TILE;
      const y0 = OY + cy * TILE;
      ctx.fillStyle = FOG;
      ctx.globalAlpha = a;
      ctx.fillRect(x0, y0, TILE, TILE);
      if (a > 0.6) {
        // Faint fold diagonal so hidden paper still reads as paper.
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = '#B89B6B';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x0 + 6, y0 + TILE - 6);
        ctx.lineTo(x0 + TILE - 6, y0 + 6);
        ctx.stroke();
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#A98B5C';
        ctx.beginPath();
        ctx.arc(x0 + TILE / 2, y0 + TILE / 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawPathDots(ctx, state, now) {
  if (!state.clickPath || state.clickPath.length === 0) return;
  ctx.save();
  state.clickPath.slice(0, 16).forEach((cell, i) => {
    const { x, y } = cellPx(cell.x, cell.y);
    const pulse = 1 + Math.sin(now / 220 - i * 0.7) * 0.25;
    ctx.fillStyle = 'rgba(255,197,61,0.92)';
    ctx.beginPath();
    ctx.arc(x, y, 4.6 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = GOLD_DARK;
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  ctx.restore();
}

function drawPulse(ctx, state) {
  if (!state.pulseFx) return;
  const p = cellPx(state.player.x, state.player.y);
  const t = state.pulseFx.t; // 0..1
  ctx.save();
  for (const [scale, alpha, width] of [[1, 0.85, 7], [0.78, 0.5, 4], [0.55, 0.32, 3]]) {
    ctx.strokeStyle = `rgba(255,197,61,${alpha * (1 - t)})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 24 + t * TILE * 5 * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = `rgba(255,226,150,${0.20 * (1 - t)})`;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 24 + t * TILE * 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSparkles(ctx, state) {
  ctx.save();
  for (const s of state.sparkles) {
    ctx.globalAlpha = Math.max(0, 1 - s.t / s.life);
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHud(ctx, state) {
  ctx.save();
  ctx.fillStyle = HUD_BG;
  ctx.fillRect(16, 14, W - 32, HUD_H);
  ctx.strokeStyle = WALL_DARK;
  ctx.lineWidth = 2.5;
  roundRect(ctx, 16, 14, W - 32, HUD_H, 12);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textBaseline = 'middle';
  // Title + objective.
  ctx.textAlign = 'left';
  ctx.font = '700 25px Georgia, serif';
  ctx.fillText('PAPER MOON', 34, 38);
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillStyle = '#6B543A';
  ctx.fillText(state.objective, 34, 63);
  // Floor pips.
  ctx.fillStyle = INK;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(`FLOOR ${state.floorNum}/3`, 372, 38);
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(380 + i * 26, 62, 8, 0, Math.PI * 2);
    ctx.fillStyle = i < state.floorNum ? GOLD : '#E4D3AC';
    ctx.fill();
    ctx.strokeStyle = GOLD_DARK;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Lives as little boats.
  ctx.fillStyle = INK;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('LIVES', 478, 30);
  for (let i = 0; i < 3; i += 1) {
    const x = 492 + i * 34;
    const y = 56;
    ctx.globalAlpha = i < state.lives ? 1 : 0.22;
    ctx.beginPath();
    ctx.moveTo(x - 13, y);
    ctx.lineTo(x + 13, y);
    ctx.lineTo(x + 7, y + 9);
    ctx.lineTo(x - 7, y + 9);
    ctx.closePath();
    ctx.fillStyle = BOAT_WHITE;
    ctx.fill();
    ctx.strokeStyle = '#B9A888';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = BOAT_RED;
    ctx.fillRect(x - 13, y, 26, 4);
    ctx.beginPath();
    ctx.moveTo(x, y - 16);
    ctx.lineTo(x, y - 1);
    ctx.lineTo(x + 11, y - 1);
    ctx.closePath();
    ctx.fillStyle = BOAT_WHITE;
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Seal status.
  ctx.fillStyle = INK;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('SEAL', 612, 30);
  ctx.beginPath();
  ctx.arc(632, 56, 14, 0, Math.PI * 2);
  ctx.fillStyle = state.hasSeal ? GOLD : '#E4D3AC';
  ctx.fill();
  ctx.strokeStyle = GOLD_DARK;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  if (state.hasSeal) {
    ctx.fillStyle = '#8A5A00';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✓', 632, 57);
    ctx.textAlign = 'left';
  }
  // Score / time / steps.
  const mm = String(Math.floor(state.timeSec / 60)).padStart(2, '0');
  const ss = String(Math.floor(state.timeSec % 60)).padStart(2, '0');
  ctx.fillStyle = INK;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('SCORE', 676, 30);
  ctx.fillText('TIME', 782, 30);
  ctx.fillText('STEPS', 862, 30);
  ctx.font = '800 23px system-ui, sans-serif';
  ctx.fillText(String(Math.max(0, Math.round(state.score))), 676, 57);
  ctx.fillText(`${mm}:${ss}`, 782, 57);
  ctx.fillText(String(state.steps), 862, 57);
  // Lantern pulse meter (also the click target).
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('LANTERN PULSE', 946, 30);
  const ready = state.pulseCd <= 0;
  ctx.fillStyle = '#E4D3AC';
  roundRect(ctx, 946, 42, 128, 18, 9);
  ctx.fill();
  ctx.fillStyle = ready ? GOLD : '#C9A35F';
  const frac = ready ? 1 : 1 - state.pulseCd / 6;
  if (frac > 0.02) {
    roundRect(ctx, 946, 42, Math.max(18, 128 * frac), 18, 9);
    ctx.fill();
  }
  ctx.strokeStyle = GOLD_DARK;
  ctx.lineWidth = 2;
  roundRect(ctx, 946, 42, 128, 18, 9);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(ready ? 'SPACE ✦ READY' : 'CHARGING…', 1010, 52);
  ctx.textAlign = 'left';
  // Minimap of explored canals.
  const mx = 1142;
  const my = 20;
  const cell = 4.9;
  ctx.fillStyle = '#EFE0BC';
  roundRect(ctx, mx - 5, my - 5, COLS * cell + 10, ROWS * cell + 10, 8);
  ctx.fill();
  ctx.strokeStyle = WALL_DARK;
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let cy = 0; cy < ROWS; cy += 1) {
    for (let cx = 0; cx < COLS; cx += 1) {
      if (!state.explored.has(cellIndex(cx, cy))) continue;
      ctx.fillStyle = CANAL_B;
      ctx.fillRect(mx + cx * cell, my + cy * cell, cell - 0.8, cell - 0.8);
    }
  }
  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(mx + (cx + 0.5) * cell, my + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  if (!state.sealTaken && state.explored.has(cellIndex(state.floor.seal.x, state.floor.seal.y))) {
    dot(state.floor.seal.x, state.floor.seal.y, GOLD, 3.2);
  }
  if (state.explored.has(cellIndex(state.floor.exit.x, state.floor.exit.y))) {
    dot(state.floor.exit.x, state.floor.exit.y, '#FFF3D6', 2.8);
  }
  dot(state.player.x, state.player.y, BOAT_RED, 3.6);
  ctx.restore();
}

function drawBanner(ctx, state) {
  if (state.bannerT <= 0 || state.mode !== 'play') return;
  const a = Math.min(1, state.bannerT / 0.4, (state.bannerDur - state.bannerT) / 0.3 + 0.001);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, a));
  ctx.fillStyle = 'rgba(255,243,214,0.96)';
  roundRect(ctx, W / 2 - 330, 118, 660, 92, 16);
  ctx.fill();
  ctx.strokeStyle = GOLD_DARK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 34px Georgia, serif';
  ctx.fillText(state.bannerTitle, W / 2, 152);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = '#6B543A';
  ctx.fillText(state.bannerSub, W / 2, 186);
  ctx.restore();
}

function drawMessage(ctx, state) {
  if (state.messageT <= 0) return;
  ctx.save();
  ctx.font = '700 19px system-ui, sans-serif';
  const w = ctx.measureText(state.message).width + 44;
  ctx.fillStyle = 'rgba(36,26,18,0.88)';
  roundRect(ctx, W / 2 - w / 2, H - 58, w, 40, 20);
  ctx.fill();
  ctx.fillStyle = '#FFF3D6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.message, W / 2, H - 37);
  ctx.restore();
}

function drawEndPanel(ctx, state, now) {
  if (state.mode === 'play') return;
  const victory = state.mode === 'victory';
  ctx.save();
  ctx.fillStyle = victory ? 'rgba(23,63,95,0.28)' : 'rgba(36,19,50,0.42)';
  ctx.fillRect(OX, OY, COLS * TILE, ROWS * TILE);
  if (victory) {
    // Paper confetti drifting over the canal.
    const colors = [GOLD, BOAT_RED, BOAT_WHITE, '#7FB6D9'];
    for (let i = 0; i < 70; i += 1) {
      const x = OX + hash(i, 41) * COLS * TILE;
      const y = OY + ((hash(i, 43) * ROWS * TILE + now / 14 * (0.4 + hash(i, 47))) % (ROWS * TILE));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(now / 500 + i);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(-5, -3, 10, 6);
      ctx.restore();
    }
  }
  const pw = 620;
  const ph = 452;
  const px = W / 2 - pw / 2;
  const py = H / 2 - ph / 2 + 26;
  ctx.fillStyle = HUD_BG;
  roundRect(ctx, px, py, pw, ph, 20);
  ctx.fill();
  ctx.strokeStyle = GOLD_DARK;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(201,163,95,0.6)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, px + 10, py + 10, pw - 20, ph - 20, 14);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Crescent crest.
  ctx.fillStyle = victory ? GOLD : EEL_GLOW;
  ctx.beginPath();
  ctx.arc(W / 2 - 6, py + 48, 30, Math.PI * 0.32, Math.PI * 1.68);
  ctx.arc(W / 2 + 7, py + 42, 24, Math.PI * 1.6, Math.PI * 0.4, true);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = '700 46px Georgia, serif';
  ctx.fillText(victory ? 'THE MOON IS DELIVERED' : 'THE INK TOOK THE BOAT', W / 2, py + 104);
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = '#6B543A';
  ctx.fillText(
    victory
      ? 'Three floors crossed. The last courier rests at the Moon Dock.'
      : `The eel claimed the courier on floor ${state.floorNum} of 3.`,
    W / 2, py + 138,
  );
  // Score breakdown.
  const rows = state.scoreRows;
  ctx.font = '600 19px system-ui, sans-serif';
  let ry = py + 172;
  for (const [name, value] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6B543A';
    ctx.fillText(name, px + 110, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillText(value, px + pw - 110, ry);
    ctx.font = '600 19px system-ui, sans-serif';
    ry += 27;
  }
  ctx.strokeStyle = WALL_DARK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px + 100, ry - 8);
  ctx.lineTo(px + pw - 100, ry - 8);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('FINAL SCORE', px + 110, ry + 20);
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.max(0, Math.round(state.score))), px + pw - 110, ry + 20);
  // Restart button.
  const bw = 300;
  const bh = 52;
  const bx = W / 2 - bw / 2;
  const by = py + ph - 68;
  ctx.fillStyle = BOAT_RED;
  roundRect(ctx, bx, by, bw, bh, 26);
  ctx.fill();
  ctx.strokeStyle = '#7A1220';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#FFFDF5';
  ctx.textAlign = 'center';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText(victory ? '↻  SAIL AGAIN  (R)' : '↻  TRY AGAIN  (R)', W / 2, by + bh / 2 + 1);
  state.restartBtn = { x: bx, y: by, w: bw, h: bh };
  ctx.restore();
}

function drawControlsHint(ctx, state) {
  if (state.mode !== 'play' || state.timeSec > 14) return;
  ctx.save();
  ctx.font = '600 15px system-ui, sans-serif';
  const text = 'WASD / arrows sail · click a canal to chart a course · SPACE lantern pulse stuns the eel';
  const w = ctx.measureText(text).width + 36;
  ctx.fillStyle = 'rgba(255,243,214,0.92)';
  roundRect(ctx, W / 2 - w / 2, OY + ROWS * TILE - 40, w, 32, 16);
  ctx.fill();
  ctx.strokeStyle = WALL_DARK;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, OY + ROWS * TILE - 23);
  ctx.restore();
}

/** Draw one full frame. `now` is a millisecond clock for animation. */
export function draw(ctx, state, now) {
  drawPaper(ctx);
  drawCanal(ctx, state, now);
  drawPathDots(ctx, state, now);
  drawWalls(ctx, state);
  drawDock(ctx, state, now);
  drawSeal(ctx, state, now);
  drawGate(ctx, state, now);
  drawFog(ctx, state);
  drawPulse(ctx, state);
  drawEel(ctx, state, now);
  drawBoat(ctx, state, now);
  drawSparkles(ctx, state);
  drawHud(ctx, state);
  drawBanner(ctx, state);
  drawControlsHint(ctx, state);
  drawMessage(ctx, state);
  drawEndPanel(ctx, state, now);
}
