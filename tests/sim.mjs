// PAPER MOON — Node simulation tests. Imports the exact maze module the
// browser game uses and proves, for 100 seeds x 3 floors:
//   * every floor is a perfect maze (spanning tree, 208 carved edges,
//     every one of the 209 cells reachable);
//   * the Moon Dock is the farthest cell from the start;
//   * the seal sits before the gate on the unique solution route, the
//     dock is unreachable without the seal, reachable with it;
//   * generation is deterministic per seed;
// and then sails a bot through all three floors of every seed against a
// hunting eel (same speeds, detection range, windup/lunge, lantern
// pulse stun/cooldown and 3-lives rules as the game) to prove each run
// is completable. Run: node tests/sim.mjs

import assert from 'node:assert/strict';
import {
  COLS, ROWS, genFloor, bfs, findPath, canCross, openNeighbours,
  cellIndex, mulberry32, sameCell,
} from '../game/src/maze.js';

const SEEDS = 100;
const EEL_SPEEDS = [2.2, 2.7, 3.2];
const PLAYER_SPEED = 4.2;

let floorsChecked = 0;
for (let seed = 1; seed <= SEEDS; seed += 1) {
  for (let floorNum = 1; floorNum <= 3; floorNum += 1) {
    const f = genFloor(seed, floorNum);
    const again = genFloor(seed, floorNum);
    assert.deepEqual([...f.walls], [...again.walls], `seed ${seed} floor ${floorNum}: not deterministic`);
    assert.equal(f.carvedEdges, COLS * ROWS - 1, `seed ${seed} floor ${floorNum}: not a spanning tree`);

    const { dist } = bfs(f, f.start, { ignoreGate: true });
    assert.ok([...dist].every((d) => d >= 0), `seed ${seed} floor ${floorNum}: unreachable cell`);
    const maxDist = Math.max(...dist);
    assert.equal(dist[cellIndex(f.exit.x, f.exit.y)], maxDist, `seed ${seed} floor ${floorNum}: dock not farthest`);
    assert.equal(f.path.length - 1, maxDist, `seed ${seed} floor ${floorNum}: path length != dock distance`);

    assert.ok(f.sealIndex < f.gateIndex, `seed ${seed} floor ${floorNum}: seal not before gate`);
    assert.ok(sameCell(f.path[f.sealIndex], f.seal), 'seal off the solution route');
    assert.ok(sameCell(f.path[f.gateIndex], f.gate.from) && sameCell(f.path[f.gateIndex + 1], f.gate.to),
      'gate door off the solution route');

    // The lock is real: no route to the dock (or past the gate) seal-less,
    // the seal itself is reachable seal-less, the dock opens with it.
    assert.equal(findPath(f, f.start, f.exit, { hasSeal: false }), null,
      `seed ${seed} floor ${floorNum}: dock reachable without seal`);
    assert.equal(findPath(f, f.start, f.gate.to, { hasSeal: false }), null,
      `seed ${seed} floor ${floorNum}: gate crossable without seal`);
    assert.ok(findPath(f, f.start, f.seal, { hasSeal: false }), 'seal unreachable');
    assert.ok(findPath(f, f.seal, f.exit, { hasSeal: true }), 'dock unreachable with seal');
    floorsChecked += 1;
  }
}
console.log(`solvability: ${floorsChecked} floors (${SEEDS} seeds x 3) — perfect mazes, seal before gate, lock holds`);

// ---- bot run -------------------------------------------------------------
// The bot sails the shortest canal route (re-charted twice a second,
// steering around the eel's cell), pulses when the eel closes in, and
// plays by the game's numbers. The eel hunts by canal distance within
// 6 cells, winds up, lunges, and costs a life on contact.

function botPath(f, from, to, hasSeal, avoid) {
  const dist = new Int32Array(COLS * ROWS).fill(-1);
  const prev = new Array(COLS * ROWS).fill(null);
  const queue = [from];
  dist[cellIndex(from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    if (sameCell(cur, to)) break;
    for (const n of openNeighbours(f, cur)) {
      if (!canCross(f, cur, n, { hasSeal })) continue;
      if (avoid && sameCell(n, avoid) && !sameCell(n, to)) continue;
      const i = cellIndex(n.x, n.y);
      if (dist[i] !== -1) continue;
      dist[i] = dist[cellIndex(cur.x, cur.y)] + 1;
      prev[i] = cur;
      queue.push({ x: n.x, y: n.y });
    }
  }
  if (dist[cellIndex(to.x, to.y)] === -1) return null;
  const path = [];
  let node = to;
  while (node) {
    path.push(node);
    if (sameCell(node, from)) break;
    node = prev[cellIndex(node.x, node.y)];
  }
  return path.reverse();
}

function glide(e, dt) {
  let remaining = dt;
  while (remaining > 0 && e.queue.length > 0) {
    const t = e.queue[0];
    const dx = t.x - e.x;
    const dy = t.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) { e.queue.shift(); continue; }
    const step = e.speed * remaining;
    if (step >= d) {
      e.x = t.x; e.y = t.y; e.queue.shift(); remaining -= d / e.speed;
    } else {
      e.x += (dx / d) * step; e.y += (dy / d) * step; remaining = 0;
    }
  }
}

function sailFloor(seed, floorNum, livesIn) {
  const f = genFloor(seed, floorNum);
  const rng = mulberry32(seed * 7919 + floorNum);
  const bot = { x: f.start.x, y: f.start.y, queue: [], speed: PLAYER_SPEED, invuln: 0 };
  const eel = {
    x: f.eelSpawn.x, y: f.eelSpawn.y, queue: [], speed: EEL_SPEEDS[floorNum - 1],
    stun: 0, windup: 0, lunge: 0, windupCd: 0,
  };
  let hasSeal = false;
  let lives = livesIn;
  let pulseCd = 0;
  let rechart = 0;
  const dt = 1 / 60;
  for (let tick = 0; tick < 60 * 240; tick += 1) {
    const botCell = { x: Math.round(bot.x), y: Math.round(bot.y) };
    const eelCell = { x: Math.round(eel.x), y: Math.round(eel.y) };
    if (!hasSeal && Math.hypot(bot.x - f.seal.x, bot.y - f.seal.y) < 0.48) hasSeal = true;
    if (hasSeal && Math.hypot(bot.x - f.exit.x, bot.y - f.exit.y) < 0.42) {
      return { done: true, lives, seconds: tick * dt };
    }
    pulseCd = Math.max(0, pulseCd - dt);
    bot.invuln = Math.max(0, bot.invuln - dt);
    const eelDist = Math.hypot(eel.x - bot.x, eel.y - bot.y);
    if (eelDist <= 2.0 && pulseCd <= 0 && eel.stun <= 0) {
      pulseCd = 6;
      eel.stun = 1.2;
      eel.windup = 0;
      eel.queue = [];
    }
    rechart -= dt;
    if (bot.queue.length === 0 || rechart <= 0) {
      rechart = 0.5;
      // Flee while the pulse recharges: run for the cell that maximises
      // canal distance from the eel, then dash past on the next stun.
      if (eelDist < 2.8 && pulseCd > 0.5 && eel.stun <= 0) {
        const botBfs = bfs(f, botCell, { hasSeal });
        const eelBfs = bfs(f, eelCell, { ignoreGate: true });
        let bestCell = botCell;
        let bestScore = -Infinity;
        for (let y = 0; y < ROWS; y += 1) {
          for (let x = 0; x < COLS; x += 1) {
            const bd = botBfs.dist[cellIndex(x, y)];
            const ed = eelBfs.dist[cellIndex(x, y)];
            if (bd < 0 || bd > 6 || ed < 0) continue;
            const score = ed - bd * 1.15;
            if (score > bestScore) { bestScore = score; bestCell = { x, y }; }
          }
        }
        const from = bot.queue.length > 0 ? bot.queue[0] : botCell;
        const fleePath = botPath(f, from, bestCell, hasSeal, eelCell)
          || botPath(f, from, bestCell, hasSeal, null);
        if (fleePath && fleePath.length > 1) {
          bot.queue = bot.queue.length > 0 ? [bot.queue[0], ...fleePath.slice(1)] : fleePath.slice(1);
        }
      } else {
      const goal = hasSeal ? f.exit : f.seal;
      const from = bot.queue.length > 0 ? bot.queue[0] : botCell;
      const path = botPath(f, from, goal, hasSeal, eelDist < 3 && eel.stun <= 0 ? eelCell : null)
        || botPath(f, from, goal, hasSeal, null);
      if (path) bot.queue = bot.queue.length > 0 ? [bot.queue[0], ...path.slice(1)] : path.slice(1);
      }
    }
    glide(bot, dt);

    // Eel, same rules as main.js.
    eel.windupCd = Math.max(0, eel.windupCd - dt);
    if (eel.stun > 0) {
      eel.stun -= dt;
      eel.queue = [];
    } else if (eel.windup > 0) {
      eel.windup -= dt;
      eel.queue = [];
      if (eel.windup <= 0) { eel.lunge = 0.38; eel.windupCd = 3.4; }
    } else if (eelDist * 64 < 118 && eel.windupCd <= 0 && bot.invuln <= 0) {
      eel.windup = 0.35;
      eel.queue = [];
    } else {
      eel.lunge = Math.max(0, eel.lunge - dt);
      eel.speed = EEL_SPEEDS[floorNum - 1] * (eel.lunge > 0 ? 1.9 : 1);
      if (eel.queue.length === 0) {
        const from = { x: Math.round(eel.x), y: Math.round(eel.y) };
        if (Math.abs(eel.x - from.x) > 0.01 || Math.abs(eel.y - from.y) > 0.01) {
          eel.queue = [from];
        } else {
          const path = findPath(f, from, { x: Math.round(bot.x), y: Math.round(bot.y) }, { ignoreGate: true });
          if (path && path.length > 1 && path.length - 1 <= (eel.lunge > 0 ? 99 : 6)) {
            eel.queue = [path[1]];
          } else {
            const options = openNeighbours(f, from);
            if (options.length > 0) {
              const pick = options[Math.floor(rng() * options.length)];
              eel.queue = [{ x: pick.x, y: pick.y }];
            }
          }
        }
      }
      glide(eel, dt);
    }

    if (bot.invuln <= 0 && eel.stun <= 0
      && Math.hypot(eel.x - bot.x, eel.y - bot.y) < 34 / 64) {
      lives -= 1;
      if (lives <= 0) return { done: false, lives, seconds: tick * dt };
      bot.invuln = 2;
      eel.x = f.eelSpawn.x;
      eel.y = f.eelSpawn.y;
      eel.queue = [];
      eel.stun = 2.2;
      eel.windup = 0;
      eel.lunge = 0;
    }
  }
  return { done: false, lives, seconds: 240 };
}

let runsWon = 0;
let worstLives = 3;
let totalSeconds = 0;
for (let seed = 1; seed <= SEEDS; seed += 1) {
  let lives = 3;
  let won = true;
  for (let floorNum = 1; floorNum <= 3; floorNum += 1) {
    const result = sailFloor(seed, floorNum, lives);
    lives = Math.min(3, result.lives + 1); // +1 life per floor, as in game
    totalSeconds += result.seconds;
    if (!result.done) { console.log(`  fail seed ${seed} floor ${floorNum} lives ${result.lives} after ${result.seconds.toFixed(0)}s`); won = false; break; }
  }
  if (won) runsWon += 1;
  worstLives = Math.min(worstLives, lives);
}
console.log(`bot runs: ${runsWon}/${SEEDS} full 3-floor runs completed, worst lives left ${worstLives}, mean floor time ${(totalSeconds / (SEEDS * 3)).toFixed(1)}s`);
assert.equal(runsWon, SEEDS, 'bot could not complete every seed');
console.log('ALL TESTS PASSED');
