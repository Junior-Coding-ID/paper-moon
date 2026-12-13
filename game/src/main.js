// PAPER MOON — THE LAST COURIER
// A paper boat carries the Moon Seal through three floors of ink canals
// folded into a sheet of cream paper. Each floor's canal network is a
// perfect maze, so there is exactly one route from dock to Moon Dock:
// the seal waits at 35% of that route and the locked Moon Gate stands
// at 72% — the gate cannot be reached, let alone crossed, without the
// seal aboard. An Ink Eel hunts by canal-distance; the boat's lantern
// pulse reveals the fog and stuns it, at a score cost.
//
// Controls: WASD / arrow keys sail cell to cell, clicking a canal
// charts a golden course there, SPACE fires the lantern pulse, R
// restarts. No libraries, no network, no assets: canvas paths only.

import {
  COLS, ROWS, DIRS, genFloor, findPath, canCross, isGateEdge,
  openNeighbours, cellIndex, sameCell,
} from './maze.js';
import { draw, W, H, OX, OY, TILE, cellPx } from './render.js';

const PLAYER_SPEED = 4.2; // cells per second
const EEL_SPEEDS = [2.2, 2.7, 3.2];
const FLOOR_NAMES = ['THE PAPER CANALS', "THE EEL'S GARDEN", 'THE MOON GATE DEEP'];
const PULSE_COOLDOWN = 6;
const CATCH_DIST = 34 / TILE; // cells

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const stageParam = params.get('stage');
const baseSeed = seedParam !== null ? Number(seedParam) >>> 0 : 20261213;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let view = { scale: 1, ox: 0, oy: 0 };
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  const scale = Math.min(canvas.width / W, canvas.height / H);
  view = { scale, ox: (canvas.width - W * scale) / 2, oy: (canvas.height - H * scale) / 2 };
}
window.addEventListener('resize', resize);
resize();

function makeEntity(cell, speed) {
  return {
    x: cell.x, y: cell.y, queue: [], speed,
    facing: { dx: 1, dy: 0 }, invuln: 0,
    stun: 0, windup: 0, lunge: 0, windupCd: 0,
  };
}

const state = {
  mode: 'play',
  seed: baseSeed,
  floorNum: 1,
  floor: null,
  player: null,
  eel: null,
  hasSeal: false,
  sealTaken: false,
  gateOpen: false,
  gateShakeT: 0,
  lives: 3,
  steps: 0,
  timeSec: 0,
  scoreBase: 0,
  score: 0,
  scoreRows: [],
  pulseCd: 0,
  pulseFx: null,
  revealT: 0,
  explored: new Set(),
  clickPath: [],
  sparkles: [],
  objective: '',
  message: '',
  messageT: 0,
  bannerTitle: '',
  bannerSub: '',
  bannerT: 0,
  bannerDur: 0,
  stats: { floorsDone: 0, seals: 0, pulses: 0 },
  restartBtn: null,
  stageFreeze: false,
  lastCell: null,
  gateMsgCd: 0,
};

function say(text, seconds = 2.6) {
  state.message = text;
  state.messageT = seconds;
  statusEl.textContent = text;
}

function banner(title, sub, seconds = 2.4) {
  state.bannerTitle = title;
  state.bannerSub = sub;
  state.bannerT = seconds;
  state.bannerDur = seconds;
}

function updateObjective() {
  state.objective = state.hasSeal
    ? 'Seal aboard — through the Moon Gate!'
    : 'Find the Moon Seal, then open the Moon Gate.';
}

function burst(cellX, cellY, color, count = 16, spread = 46) {
  const p = cellPx(cellX, cellY);
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = 24 + Math.random() * spread;
    state.sparkles.push({
      x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 26,
      r: 2 + Math.random() * 3.4, t: 0, life: 0.7 + Math.random() * 0.6, color,
    });
  }
}

function exploreAround(cx, cy, radius) {
  for (let y = Math.max(0, Math.floor(cy - radius)); y <= Math.min(ROWS - 1, Math.ceil(cy + radius)); y += 1) {
    for (let x = Math.max(0, Math.floor(cx - radius)); x <= Math.min(COLS - 1, Math.ceil(cx + radius)); x += 1) {
      if (Math.hypot(x - cx, y - cy) <= radius) state.explored.add(cellIndex(x, y));
    }
  }
}

function loadFloor(floorNum) {
  state.floorNum = floorNum;
  state.floor = genFloor(state.seed, floorNum);
  state.player = makeEntity(state.floor.start, PLAYER_SPEED);
  state.eel = makeEntity(state.floor.eelSpawn, EEL_SPEEDS[floorNum - 1]);
  state.hasSeal = false;
  state.sealTaken = false;
  state.gateOpen = false;
  state.explored = new Set();
  state.clickPath = [];
  state.pulseFx = null;
  state.revealT = 0;
  state.lastCell = { ...state.floor.start };
  exploreAround(state.player.x, state.player.y, 3.2);
  updateObjective();
}

function newRun() {
  state.mode = 'play';
  state.lives = 3;
  state.steps = 0;
  state.timeSec = 0;
  state.scoreBase = 0;
  state.pulseCd = 0;
  state.stats = { floorsDone: 0, seals: 0, pulses: 0 };
  state.sparkles = [];
  state.messageT = 0;
  loadFloor(1);
  banner('FLOOR 1 — THE PAPER CANALS', 'Find the Moon Seal. Beware the Ink Eel.');
  statusEl.textContent = 'Paper Moon. Floor 1. Find the Moon Seal.';
}

function buildScoreRows(victory) {
  const mm = String(Math.floor(state.timeSec / 60)).padStart(2, '0');
  const ss = String(Math.floor(state.timeSec % 60)).padStart(2, '0');
  const rows = [
    [`Floors crossed (${state.stats.floorsDone} × 1000)`, String(state.stats.floorsDone * 1000)],
    [`Moon Seals carried (${state.stats.seals} × 250)`, String(state.stats.seals * 250)],
    [`Lantern pulses (${state.stats.pulses} × −25)`, String(-25 * state.stats.pulses)],
    [`Steps sailed (${state.steps} × −2)`, String(-2 * state.steps)],
    [`Time on the canal (${mm}:${ss} × −1)`, String(-Math.floor(state.timeSec))],
  ];
  if (victory) rows.push([`Lives remaining (${state.lives} × 300)`, `+${state.lives * 300}`]);
  return rows;
}

function computeScore() {
  let score = state.scoreBase - 2 * state.steps - Math.floor(state.timeSec);
  if (state.mode === 'victory') score += state.lives * 300;
  state.score = score;
}

function completeFloor() {
  state.stats.floorsDone += 1;
  state.scoreBase += 1000;
  burst(state.player.x, state.player.y, '#FFC53D', 30, 70);
  if (state.floorNum >= 3) {
    state.mode = 'victory';
    state.scoreRows = buildScoreRows(true);
    computeScore();
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) state.explored.add(cellIndex(x, y));
    }
    say('The Moon is delivered!', 4);
    return;
  }
  const next = state.floorNum + 1;
  state.lives = Math.min(3, state.lives + 1); // a fresh hull plank per floor
  loadFloor(next);
  banner(`FLOOR ${next} — ${FLOOR_NAMES[next - 1]}`,
    next === 2 ? 'The eel swims faster here. The seal still comes first.'
      : 'Last floor. Seal, gate, dock — and the fastest eel yet.');
  say(`Floor ${next} of 3. Find the Moon Seal.`, 3);
}

function defeat() {
  state.mode = 'defeat';
  state.scoreRows = buildScoreRows(false);
  computeScore();
  say('The Ink Eel took the boat. Press R to try again.', 4);
}

// ---- movement -----------------------------------------------------------

const playerCell = () => ({ x: Math.round(state.player.x), y: Math.round(state.player.y) });
const eelCell = () => ({ x: Math.round(state.eel.x), y: Math.round(state.eel.y) });

/** Glide an entity along its waypoint queue; onArrive fires per cell. */
function moveEntity(e, dt, onArrive) {
  let remaining = dt;
  while (remaining > 0 && e.queue.length > 0) {
    const target = e.queue[0];
    const dx = target.x - e.x;
    const dy = target.y - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-6) {
      e.queue.shift();
      if (onArrive) onArrive(target);
      continue;
    }
    e.facing = { dx: Math.sign(dx), dy: Math.sign(dy) };
    const step = e.speed * remaining;
    if (step >= dist) {
      e.x = target.x;
      e.y = target.y;
      e.queue.shift();
      remaining -= dist / e.speed;
      if (onArrive) onArrive(target);
    } else {
      e.x += (dx / dist) * step;
      e.y += (dy / dist) * step;
      remaining = 0;
    }
  }
}

const keysHeld = [];
function desiredDir() {
  for (let i = keysHeld.length - 1; i >= 0; i -= 1) {
    const d = DIRS.find((dir) => dir.name === keysHeld[i]);
    if (d) return d;
  }
  return null;
}

function tryKeyboardMove() {
  const dir = desiredDir();
  if (!dir || state.mode !== 'play') return;
  const p = state.player;
  if (p.queue.length > 0) {
    // Instant reverse: turn back toward the cell we just left.
    const target = p.queue[0];
    const travel = { dx: Math.sign(target.x - p.x), dy: Math.sign(target.y - p.y) };
    if (dir.dx === -travel.dx && dir.dy === -travel.dy && (travel.dx !== 0 || travel.dy !== 0)) {
      p.queue = [{ x: target.x - travel.dx, y: target.y - travel.dy }];
      state.clickPath = [];
    }
    return;
  }
  const from = playerCell();
  const to = { x: from.x + dir.dx, y: from.y + dir.dy };
  if (canCross(state.floor, from, to, { hasSeal: state.hasSeal })) {
    p.queue = [to];
    p.facing = { dx: dir.dx, dy: dir.dy };
    state.clickPath = [];
  } else if (isGateEdge(state.floor, from, to) && !state.hasSeal && state.gateMsgCd <= 0) {
    state.gateShakeT = 1;
    state.gateMsgCd = 2;
    say('The Moon Gate is sealed. Bring the Moon Seal first!');
  }
}

function chartCourse(cell) {
  if (state.mode !== 'play') return;
  const p = state.player;
  const from = p.queue.length > 0 ? p.queue[0] : playerCell();
  const path = findPath(state.floor, from, cell, { hasSeal: state.hasSeal });
  if (!path) {
    const throughGate = findPath(state.floor, from, cell, { ignoreGate: true });
    if (throughGate && !state.hasSeal) {
      state.gateShakeT = 1;
      say('That course crosses the Moon Gate — it needs the Moon Seal.');
    } else {
      say('No canal leads there from here.');
    }
    return;
  }
  const waypoints = path.slice(1);
  p.queue = p.queue.length > 0 ? [p.queue[0], ...waypoints] : waypoints;
  state.clickPath = [...p.queue];
  if (waypoints.length > 0) say('Course charted. Sailing…', 1.4);
}

function firePulse() {
  if (state.mode !== 'play' || state.pulseCd > 0) return;
  state.pulseCd = PULSE_COOLDOWN;
  state.revealT = 2.5;
  state.pulseFx = { t: 0 };
  state.scoreBase -= 25;
  state.stats.pulses += 1;
  exploreAround(state.player.x, state.player.y, 5);
  const eelDist = Math.hypot(state.eel.x - state.player.x, state.eel.y - state.player.y);
  if (eelDist <= 5) {
    state.eel.stun = Math.max(state.eel.stun, 1.2);
    state.eel.windup = 0;
    state.eel.queue = [];
    burst(state.eel.x, state.eel.y, '#FFC53D', 18, 40);
    say('Lantern pulse! The Ink Eel is stunned.');
  } else {
    say('Lantern pulse — the fog lifts for a moment.', 1.8);
  }
  burst(state.player.x, state.player.y, '#FFE29A', 12, 34);
}

// ---- eel brain ----------------------------------------------------------

function eelDecide() {
  const eel = state.eel;
  if (eel.queue.length > 0 || eel.stun > 0 || eel.windup > 0) return;
  const from = eelCell();
  // If the eel was stopped mid-cell, first glide back to a cell centre.
  if (Math.abs(eel.x - from.x) > 0.01 || Math.abs(eel.y - from.y) > 0.01) {
    eel.queue = [from];
    return;
  }
  const path = findPath(state.floor, from, playerCell(), { ignoreGate: true });
  const huntRange = eel.lunge > 0 ? 99 : 6;
  if (path && path.length > 1 && path.length - 1 <= huntRange) {
    eel.queue = [path[1]];
    return;
  }
  const options = openNeighbours(state.floor, from);
  if (options.length > 0) {
    const pick = options[Math.floor(Math.random() * options.length)];
    eel.queue = [{ x: pick.x, y: pick.y }];
  }
}

function updateEel(dt) {
  const eel = state.eel;
  eel.windupCd = Math.max(0, eel.windupCd - dt);
  if (eel.stun > 0) {
    eel.stun -= dt;
    eel.queue = [];
    return;
  }
  const distToPlayer = Math.hypot(eel.x - state.player.x, eel.y - state.player.y);
  if (eel.windup > 0) {
    eel.windup -= dt;
    eel.queue = [];
    if (eel.windup <= 0) {
      eel.lunge = 0.38;
      eel.windupCd = 3.4;
    }
    return;
  }
  if (distToPlayer * TILE < 118 && eel.windupCd <= 0 && state.player.invuln <= 0) {
    eel.windup = 0.35;
    eel.queue = [];
    say('The Ink Eel rears back — move!', 1.2);
    return;
  }
  eel.lunge = Math.max(0, eel.lunge - dt);
  const baseSpeed = EEL_SPEEDS[state.floorNum - 1];
  eel.speed = baseSpeed * (eel.lunge > 0 ? 1.9 : 1);
  eelDecide();
  moveEntity(eel, dt, null);
}

function checkCatch() {
  const p = state.player;
  if (p.invuln > 0 || state.eel.stun > 0) return;
  const dist = Math.hypot(state.eel.x - p.x, state.eel.y - p.y);
  if (dist >= CATCH_DIST) return;
  state.lives -= 1;
  burst(p.x, p.y, '#D7263D', 24, 56);
  if (state.lives <= 0) {
    defeat();
    return;
  }
  p.invuln = 2;
  // The eel, gorged on ink, slithers back to its nest.
  state.eel.x = state.floor.eelSpawn.x;
  state.eel.y = state.floor.eelSpawn.y;
  state.eel.queue = [];
  state.eel.stun = 2.2;
  state.eel.windup = 0;
  state.eel.lunge = 0;
  say(`The eel struck! ${state.lives} ${state.lives === 1 ? 'life' : 'lives'} left.`, 3);
}

// ---- pickups & floor events --------------------------------------------

function checkEvents() {
  const p = state.player;
  const cell = playerCell();
  if (state.lastCell && !sameCell(cell, state.lastCell)) {
    state.steps += 1;
    state.lastCell = cell;
    if (state.clickPath.length > 0 && sameCell(state.clickPath[0], cell)) {
      state.clickPath.shift();
    }
  }
  if (!state.sealTaken) {
    const s = state.floor.seal;
    if (Math.hypot(p.x - s.x, p.y - s.y) < 0.48) {
      state.sealTaken = true;
      state.hasSeal = true;
      state.gateOpen = true;
      state.stats.seals += 1;
      state.scoreBase += 250;
      burst(s.x, s.y, '#FFC53D', 26, 58);
      exploreAround(state.floor.gate.from.x, state.floor.gate.from.y, 2);
      updateObjective();
      say('Moon Seal aboard! Somewhere ahead, the Moon Gate swings open.', 3.4);
    }
  }
  const exit = state.floor.exit;
  if (Math.hypot(p.x - exit.x, p.y - exit.y) < 0.42 && state.hasSeal) {
    completeFloor();
  }
}

// ---- main update --------------------------------------------------------

function update(dt) {
  // Sparkles always drift, even on the end panels.
  for (const s of state.sparkles) {
    s.t += dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 60 * dt;
  }
  state.sparkles = state.sparkles.filter((s) => s.t < s.life);
  if (state.stageFreeze) return;
  state.bannerT = Math.max(0, state.bannerT - dt);
  state.messageT = Math.max(0, state.messageT - dt);
  state.gateShakeT = Math.max(0, state.gateShakeT - dt * 1.6);
  state.gateMsgCd = Math.max(0, state.gateMsgCd - dt);
  if (state.pulseFx) {
    state.pulseFx.t += dt / 0.9;
    if (state.pulseFx.t >= 1) state.pulseFx = null;
  }
  if (state.mode !== 'play') return;

  state.timeSec += dt;
  state.pulseCd = Math.max(0, state.pulseCd - dt);
  state.revealT = Math.max(0, state.revealT - dt);
  state.player.invuln = Math.max(0, state.player.invuln - dt);

  tryKeyboardMove();
  moveEntity(state.player, dt, null);
  tryKeyboardMove(); // chain held keys / pending turns without a dead frame
  if (state.clickPath.length > 0 && state.player.queue.length === 0) state.clickPath = [];

  exploreAround(state.player.x, state.player.y, state.revealT > 0 ? 5 : 3.2);
  updateEel(dt);
  checkEvents();
  if (state.mode === 'play') checkCatch();
  computeScore();
}

// ---- input --------------------------------------------------------------

const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault();
  }
  if (event.code === 'Space') {
    firePulse();
    return;
  }
  if (event.code === 'KeyR' || (event.code === 'Enter' && state.mode !== 'play')) {
    if (seedParam === null) state.seed = (Math.random() * 0xffffffff) >>> 0;
    state.stageFreeze = false;
    newRun();
    return;
  }
  const dir = KEY_DIRS[event.code];
  if (dir && !keysHeld.includes(dir)) keysHeld.push(dir);
});

window.addEventListener('keyup', (event) => {
  const dir = KEY_DIRS[event.code];
  if (!dir) return;
  const i = keysHeld.indexOf(dir);
  if (i !== -1) keysHeld.splice(i, 1);
});

canvas.addEventListener('pointerdown', (event) => {
  const rect = canvas.getBoundingClientRect();
  const px = ((event.clientX - rect.left) * (canvas.width / rect.width) - view.ox) / view.scale;
  const py = ((event.clientY - rect.top) * (canvas.height / rect.height) - view.oy) / view.scale;
  if (state.mode !== 'play' && state.restartBtn) {
    const b = state.restartBtn;
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
      if (seedParam === null) state.seed = (Math.random() * 0xffffffff) >>> 0;
      state.stageFreeze = false;
      newRun();
      return;
    }
  }
  // Lantern pulse meter is a button too.
  if (px >= 946 && px <= 1074 && py >= 42 && py <= 60) {
    firePulse();
    return;
  }
  const cx = Math.floor((px - OX) / TILE);
  const cy = Math.floor((py - OY) / TILE);
  if (cx >= 0 && cy >= 0 && cx < COLS && cy < ROWS) chartCourse({ x: cx, y: cy });
});

// ---- staged screenshots -------------------------------------------------
// ?stage=1..4 poses a real, playable game state (same maze generator,
// same entities, same HUD) at a story beat, frozen so the shot is
// deterministic. Removing the parameter plays the identical run live.

function explorePath(uptoIndex, radius) {
  const path = state.floor.path;
  for (let i = 0; i <= Math.min(uptoIndex, path.length - 1); i += 1) {
    exploreAround(path[i].x, path[i].y, radius);
  }
}

function placeOnPath(entity, index) {
  const path = state.floor.path;
  const cell = path[Math.max(0, Math.min(path.length - 1, index))];
  entity.x = cell.x;
  entity.y = cell.y;
  entity.queue = [];
  const next = path[Math.min(path.length - 1, index + 1)];
  entity.facing = { dx: Math.sign(next.x - cell.x) || 1, dy: Math.sign(next.y - cell.y) };
  return cell;
}

function setupStage(stage) {
  state.stageFreeze = true;
  state.bannerT = 0;
  if (stage === 1) {
    // Floor 2, seal aboard, eel astern, sealed-then-open gate ahead.
    loadFloor(2);
    const last = state.floor.path.length - 1;
    state.hasSeal = true;
    state.sealTaken = true;
    state.gateOpen = true;
    state.stats = { floorsDone: 1, seals: 2, pulses: 1 };
    state.scoreBase = 1000 + 500 - 25;
    state.steps = 86;
    state.timeSec = 74;
    state.lives = 3;
    placeOnPath(state.player, Math.floor(last * 0.58));
    placeOnPath(state.eel, Math.floor(last * 0.58) - 4);
    explorePath(state.floor.gateIndex + 2, 2);
    exploreAround(state.eel.x, state.eel.y, 2);
    exploreAround(state.floor.gate.from.x, state.floor.gate.from.y, 2.4);
    state.clickPath = state.floor.path.slice(Math.floor(last * 0.58) + 1, state.floor.gateIndex + 1);
    updateObjective();
  } else if (stage === 2) {
    // Lantern pulse mid-ring, eel stunned astern, seal just ahead.
    loadFloor(2);
    const last = state.floor.path.length - 1;
    state.stats = { floorsDone: 1, seals: 1, pulses: 2 };
    state.scoreBase = 1000 + 250 - 50;
    state.steps = 64;
    state.timeSec = 58;
    state.lives = 3;
    placeOnPath(state.player, Math.floor(last * 0.3));
    placeOnPath(state.eel, Math.floor(last * 0.3) - 2);
    state.eel.stun = 1.2;
    state.pulseFx = { t: 0.42 };
    state.pulseCd = PULSE_COOLDOWN;
    state.revealT = 2.5;
    explorePath(state.floor.sealIndex + 3, 2);
    exploreAround(state.player.x, state.player.y, 5);
    say('Lantern pulse! The Ink Eel is stunned.', 99);
    updateObjective();
  } else if (stage === 3) {
    // Floor 3, just through the open gate, eel left behind it.
    loadFloor(3);
    state.hasSeal = true;
    state.sealTaken = true;
    state.gateOpen = true;
    state.stats = { floorsDone: 2, seals: 3, pulses: 3 };
    state.scoreBase = 2000 + 750 - 75;
    state.steps = 158;
    state.timeSec = 142;
    state.lives = 2;
    placeOnPath(state.player, state.floor.gateIndex + 3);
    placeOnPath(state.eel, state.floor.gateIndex - 3);
    explorePath(state.floor.path.length - 1, 2);
    exploreAround(state.floor.exit.x, state.floor.exit.y, 2.4);
    state.clickPath = state.floor.path.slice(state.floor.gateIndex + 4, state.floor.path.length - 1);
    updateObjective();
  } else if (stage === 4) {
    // Victory at the Moon Dock, full chart revealed.
    loadFloor(3);
    state.hasSeal = true;
    state.sealTaken = true;
    state.gateOpen = true;
    state.stats = { floorsDone: 3, seals: 3, pulses: 4 };
    state.scoreBase = 3000 + 750 - 100;
    state.steps = 214;
    state.timeSec = 186;
    state.lives = 2;
    placeOnPath(state.player, state.floor.path.length - 1);
    placeOnPath(state.eel, state.floor.gateIndex - 2);
    state.eel.stun = 1.2;
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) state.explored.add(cellIndex(x, y));
    }
    state.mode = 'victory';
    state.scoreRows = buildScoreRows(true);
    updateObjective();
  }
  state.lastCell = playerCell();
  computeScore();
}

if (stageParam !== null && ['1', '2', '3', '4'].includes(stageParam)) {
  setupStage(Number(stageParam));
} else {
  newRun();
}

let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  update(dt);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#EFE0BC';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  draw(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
