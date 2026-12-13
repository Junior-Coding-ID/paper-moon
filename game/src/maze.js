// PAPER MOON — pure maze logic. No DOM, no canvas: the same module the
// browser game imports is imported by the Node test-suite, so the floors
// the tests prove solvable are exactly the floors the player sails.
//
// A floor is a perfect maze (a spanning tree: exactly one route between
// any two cells) on a 19x11 grid, carved by an iterative depth-first
// walk driven by a seeded mulberry32 generator. Because the route from
// the start to the Moon Dock is unique, the Moon Seal can be pinned at
// 35% of that route and the Moon Gate's locked door at 72% of it: the
// courier physically cannot reach the gate before the seal, and cannot
// cross the gate without it. That ordering is a property of the graph,
// not a scripted check.

export const COLS = 19;
export const ROWS = 11;

// Wall bits per cell.
export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

export const DIRS = [
  { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S, name: 'north' },
  { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W, name: 'east' },
  { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N, name: 'south' },
  { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E, name: 'west' },
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const inGrid = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const cellIndex = (x, y) => y * COLS + x;
export const sameCell = (a, b) => a.x === b.x && a.y === b.y;

/**
 * Generate one floor.
 * @param {number} seed  run seed (same seed + floor => same maze, always)
 * @param {number} floor 1-based floor number
 * @returns floor object: walls bitmask per cell, start, exit (Moon Dock),
 *          seal cell, gate edge {from,to}, solution path (start..exit),
 *          eel spawn, and the carved-edge count for the perfect-maze proof.
 */
export function genFloor(seed, floor) {
  const rng = mulberry32((seed ^ Math.imul(floor, 0x9e3779b1)) >>> 0);
  const walls = new Uint8Array(COLS * ROWS).fill(WALL_N | WALL_E | WALL_S | WALL_W);
  const visited = new Uint8Array(COLS * ROWS);

  // The courier always launches from the south-west corner dock.
  const start = { x: 0, y: ROWS - 1 };

  // Iterative DFS carve: a spanning tree over all 209 cells.
  let carvedEdges = 0;
  const stack = [start];
  visited[cellIndex(start.x, start.y)] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (inGrid(nx, ny) && !visited[cellIndex(nx, ny)]) options.push({ d, nx, ny });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[Math.floor(rng() * options.length)];
    walls[cellIndex(cur.x, cur.y)] &= ~pick.d.wall;
    walls[cellIndex(pick.nx, pick.ny)] &= ~pick.d.opposite;
    visited[cellIndex(pick.nx, pick.ny)] = 1;
    carvedEdges += 1;
    stack.push({ x: pick.nx, y: pick.ny });
  }

  const floorData = { seed, floor, walls, start, carvedEdges };

  // The Moon Dock is the cell farthest (by canal distance) from the start:
  // the longest possible unique route is the floor's spine.
  const { dist, prev } = bfs(floorData, start, { ignoreGate: true });
  let exit = start;
  let best = -1;
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const d = dist[cellIndex(x, y)];
      if (d > best) {
        best = d;
        exit = { x, y };
      }
    }
  }
  floorData.exit = exit;

  // Reconstruct the unique solution path start -> exit.
  const path = [];
  let node = exit;
  while (node) {
    path.push({ x: node.x, y: node.y });
    node = prev[cellIndex(node.x, node.y)];
  }
  path.reverse();
  floorData.path = path;

  // Seal at 35% of the spine, gate door at 72%: seal strictly before gate.
  const last = path.length - 1;
  const sealIdx = Math.max(1, Math.floor(last * 0.35));
  const gateIdx = Math.min(last - 1, Math.max(sealIdx + 1, Math.floor(last * 0.72)));
  floorData.seal = path[sealIdx];
  floorData.sealIndex = sealIdx;
  floorData.gateIndex = gateIdx;
  floorData.gate = { from: path[gateIdx], to: path[gateIdx + 1] };

  // The Ink Eel nests in the cell farthest from the start that is not
  // camped on an objective: at least 7 canals from the dock and 5 from
  // the seal, so it must hunt across the map instead of guarding the
  // finish line from the first second.
  const distToExit = bfs(floorData, exit, { ignoreGate: true }).dist;
  const distToSeal = bfs(floorData, floorData.seal, { ignoreGate: true }).dist;
  let eelSpawn = exit;
  let eelBest = -1;
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      if (sameCell({ x, y }, exit) || sameCell({ x, y }, floorData.seal)) continue;
      if (distToExit[cellIndex(x, y)] <= 6 || distToSeal[cellIndex(x, y)] <= 4) continue;
      const d = dist[cellIndex(x, y)];
      if (d > eelBest) {
        eelBest = d;
        eelSpawn = { x, y };
      }
    }
  }
  floorData.eelSpawn = eelSpawn;
  return floorData;
}

/** Open neighbours of a cell (no wall between), as {x,y,dir}. */
export function openNeighbours(floorData, cell) {
  const out = [];
  const w = floorData.walls[cellIndex(cell.x, cell.y)];
  for (const d of DIRS) {
    if (w & d.wall) continue;
    const nx = cell.x + d.dx;
    const ny = cell.y + d.dy;
    if (inGrid(nx, ny)) out.push({ x: nx, y: ny, dir: d });
  }
  return out;
}

export function isGateEdge(floorData, a, b) {
  const g = floorData.gate;
  return (sameCell(a, g.from) && sameCell(b, g.to)) || (sameCell(a, g.to) && sameCell(b, g.from));
}

/**
 * Can a traveller step from cell a to adjacent cell b?
 * The gate door blocks anyone without the seal; the eel slips through
 * (ignoreGate) because ink does not respect locks.
 */
export function canCross(floorData, a, b, { hasSeal = false, ignoreGate = false } = {}) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dir = DIRS.find((d) => d.dx === dx && d.dy === dy);
  if (!dir || !inGrid(b.x, b.y)) return false;
  if (floorData.walls[cellIndex(a.x, a.y)] & dir.wall) return false;
  if (!ignoreGate && !hasSeal && isGateEdge(floorData, a, b)) return false;
  return true;
}

/** Breadth-first distances + parents from a cell. Unreached = -1. */
export function bfs(floorData, from, opts = {}) {
  const dist = new Int32Array(COLS * ROWS).fill(-1);
  const prev = new Array(COLS * ROWS).fill(null);
  const queue = [{ x: from.x, y: from.y }];
  dist[cellIndex(from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    for (const n of openNeighbours(floorData, cur)) {
      if (!canCross(floorData, cur, n, opts)) continue;
      const i = cellIndex(n.x, n.y);
      if (dist[i] !== -1) continue;
      dist[i] = dist[cellIndex(cur.x, cur.y)] + 1;
      prev[i] = { x: cur.x, y: cur.y };
      queue.push({ x: n.x, y: n.y });
    }
  }
  return { dist, prev };
}

/** Shortest canal path from -> to (inclusive), or null if unreachable. */
export function findPath(floorData, from, to, opts = {}) {
  if (sameCell(from, to)) return [{ x: from.x, y: from.y }];
  const { dist, prev } = bfs(floorData, from, opts);
  if (dist[cellIndex(to.x, to.y)] === -1) return null;
  const path = [];
  let node = { x: to.x, y: to.y };
  while (node) {
    path.push(node);
    if (sameCell(node, from)) break;
    node = prev[cellIndex(node.x, node.y)];
  }
  path.reverse();
  return path;
}
