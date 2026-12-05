/**
 * Grid A* pathfinding for the Veilkeep auto-battler.
 *
 * The fortress rooms are axis-aligned shells with a handful of static box
 * colliders (walls, pillars, gate jambs). Rapier exposes those boxes to the
 * game, and the auto-battler turns them into an inflatable obstacle set so the
 * automaton can route around walls instead of grinding into them.
 */

export interface Point {
  x: number;
  z: number;
}

export interface ObstacleRect {
  /** Centre of the box on the X axis. */
  x: number;
  /** Centre of the box on the Z axis. */
  z: number;
  /** Half extent on X. */
  hx: number;
  /** Half extent on Z. */
  hz: number;
}

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const DEFAULT_BOUNDS: Bounds = { minX: -5.9, maxX: 5.9, minZ: -5.9, maxZ: 5.9 };
export const DEFAULT_RADIUS = 0.48;

const EPSILON = 1e-6;

export function isBlockedAt(
  x: number,
  z: number,
  obstacles: readonly ObstacleRect[],
  radius: number = DEFAULT_RADIUS,
): boolean {
  for (const o of obstacles) {
    if (Math.abs(x - o.x) <= o.hx + radius + EPSILON && Math.abs(z - o.z) <= o.hz + radius + EPSILON) {
      return true;
    }
  }
  return false;
}

/** True when a straight walk between two points clears every inflated box. */
export function hasLineOfSight(
  from: Point,
  to: Point,
  obstacles: readonly ObstacleRect[],
  radius: number = DEFAULT_RADIUS,
): boolean {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dz);
  if (dist < EPSILON) return !isBlockedAt(from.x, from.z, obstacles, radius);
  const step = 0.16;
  const steps = Math.max(1, Math.ceil(dist / step));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (isBlockedAt(from.x + dx * t, from.z + dz * t, obstacles, radius)) return false;
  }
  return true;
}

interface GridNode {
  ix: number;
  iz: number;
  g: number;
  f: number;
  parent: GridNode | null;
}

function key(ix: number, iz: number, stride: number): number {
  return iz * stride + ix;
}

function toWorld(ix: number, iz: number, bounds: Bounds, cell: number): Point {
  return { x: bounds.minX + (ix + 0.5) * cell, z: bounds.minZ + (iz + 0.5) * cell };
}

function cellCount(bounds: Bounds, cell: number): { nx: number; nz: number } {
  return {
    nx: Math.max(1, Math.ceil((bounds.maxX - bounds.minX) / cell)),
    nz: Math.max(1, Math.ceil((bounds.maxZ - bounds.minZ) / cell)),
  };
}

/**
 * Finds the geometrically nearest unblocked grid cell to `point`, breaking
 * distance ties slightly in favour of `preferToward` so points inside walls or
 * hedges snap out onto the room-facing side rather than behind the obstacle.
 * Returns null if no walkable cell exists within the search radius.
 */
function nearestWalkableCell(
  point: Point,
  bounds: Bounds,
  cell: number,
  blocked: (x: number, z: number) => boolean,
  preferToward?: Point,
): { ix: number; iz: number } | null {
  const { nx, nz } = cellCount(bounds, cell);
  const clampIx = (v: number): number => Math.min(nx - 1, Math.max(0, v));
  const clampIz = (v: number): number => Math.min(nz - 1, Math.max(0, v));
  const ix0 = clampIx(Math.floor((point.x - bounds.minX) / cell));
  const iz0 = clampIz(Math.floor((point.z - bounds.minZ) / cell));
  if (!blocked(bounds.minX + (ix0 + 0.5) * cell, bounds.minZ + (iz0 + 0.5) * cell)) {
    return { ix: ix0, iz: iz0 };
  }

  const maxRing = Math.min(Math.max(nx, nz), 16);
  let best: { ix: number; iz: number } | null = null;
  let bestScore = Infinity;
  let bestDist = Infinity;

  for (let ring = 1; ring <= maxRing; ring++) {
    // Allow one small discretization margin so an obstacle centred between
    // two grid columns can still snap onto the `preferToward`-facing side,
    // without ever jumping across a thick wall to a far-away cell.
    if (best && (ring - 1) * cell > bestDist + cell * 0.6) break;

    for (let dz = -ring; dz <= ring; dz++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
        const ix = ix0 + dx;
        const iz = iz0 + dz;
        if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
        const wx = bounds.minX + (ix + 0.5) * cell;
        const wz = bounds.minZ + (iz + 0.5) * cell;
        if (blocked(wx, wz)) continue;

        const dist = Math.hypot(wx - point.x, wz - point.z);
        const toward = preferToward ? Math.hypot(wx - preferToward.x, wz - preferToward.z) * 0.25 : 0;
        const score = dist + toward;
        if (score < bestScore) {
          bestScore = score;
          bestDist = dist;
          best = { ix, iz };
        }
      }
    }
  }
  return best;
}

/**
 * Resolves `point` to the nearest walkable grid centre if it falls inside an
 * inflated obstacle. Returns `point` unchanged when already unblocked, or null
 * if no walkable floor exists within range.
 */
export function findNearestWalkablePoint(
  point: Point,
  obstacles: readonly ObstacleRect[],
  bounds: Bounds = DEFAULT_BOUNDS,
  radius: number = DEFAULT_RADIUS,
  cell: number = 0.5,
  preferToward?: Point,
): Point | null {
  if (!isBlockedAt(point.x, point.z, obstacles, radius)) return { x: point.x, z: point.z };
  const margin = Math.max(1.5, radius * 2 + cell);
  const effectiveBounds: Bounds = {
    minX: Math.min(bounds.minX, point.x - margin),
    maxX: Math.max(bounds.maxX, point.x + margin),
    minZ: Math.min(bounds.minZ, point.z - margin),
    maxZ: Math.max(bounds.maxZ, point.z + margin),
  };
  const blocked = (x: number, z: number): boolean => isBlockedAt(x, z, obstacles, radius);
  const found = nearestWalkableCell(point, effectiveBounds, cell, blocked, preferToward);
  return found ? toWorld(found.ix, found.iz, effectiveBounds, cell) : null;
}

/**
 * Collapses jagged 8-way grid waypoints into straight line-of-sight segments
 * using greedy string-pulling from `start`. Always preserves the final
 * waypoint when `rawPath` is non-empty.
 */
export function smoothPath(
  start: Point,
  rawPath: readonly Point[],
  obstacles: readonly ObstacleRect[],
  radius: number = DEFAULT_RADIUS,
): Point[] {
  if (rawPath.length === 0) return [];
  if (rawPath.length === 1) return [{ x: rawPath[0].x, z: rawPath[0].z }];

  const smoothed: Point[] = [];
  let anchor: Point = start;
  let index = 0;

  while (index < rawPath.length) {
    let furthest = -1;
    for (let k = rawPath.length - 1; k >= index; k--) {
      if (hasLineOfSight(anchor, rawPath[k], obstacles, radius)) {
        furthest = k;
        break;
      }
    }
    if (furthest === -1) {
      // `anchor` (e.g. start inside an obstacle margin) has no LOS even to
      // `rawPath[index]`; step onto `rawPath[index]` to escape first.
      furthest = index;
    }
    const wp = rawPath[furthest];
    smoothed.push({ x: wp.x, z: wp.z });
    anchor = wp;
    index = furthest + 1;
  }

  return smoothed;
}

export interface SmoothSteeringOptions {
  lookahead?: number;
  turnRate?: number;
  avoidRadius?: number;
  arriveThreshold?: number;
}

/**
 * Pure-pursuit steering along `waypoints` with local obstacle-edge clearance
 * and turn-rate smoothing from `prevDir`.
 */
export function computeSmoothSteering(
  pos: Point,
  waypoints: readonly Point[],
  prevDir: Point,
  obstacles: readonly ObstacleRect[],
  dt: number,
  opts?: SmoothSteeringOptions,
): { x: number; z: number; nextIndex: number } {
  const arriveThreshold = opts?.arriveThreshold ?? 0.30;
  const lookahead = opts?.lookahead ?? 1.4;
  const turnRate = opts?.turnRate ?? 10;
  const avoidRadius = opts?.avoidRadius ?? 0.72;

  if (waypoints.length === 0) return { x: 0, z: 0, nextIndex: 0 };

  let nextIndex = 0;
  while (
    nextIndex < waypoints.length &&
    Math.hypot(waypoints[nextIndex].x - pos.x, waypoints[nextIndex].z - pos.z) <= arriveThreshold
  ) {
    nextIndex++;
  }
  if (nextIndex >= waypoints.length) {
    return { x: 0, z: 0, nextIndex: waypoints.length };
  }

  // Pure-pursuit lookahead target along upcoming waypoint segments.
  let remaining = lookahead;
  let cursor: Point = pos;
  let target: Point = waypoints[nextIndex];
  for (let i = nextIndex; i < waypoints.length; i++) {
    const wp = waypoints[i];
    const segDx = wp.x - cursor.x;
    const segDz = wp.z - cursor.z;
    const segLen = Math.hypot(segDx, segDz);
    if (segLen >= remaining && segLen > EPSILON) {
      target = {
        x: cursor.x + (segDx / segLen) * remaining,
        z: cursor.z + (segDz / segLen) * remaining,
      };
      break;
    }
    remaining -= segLen;
    cursor = wp;
    target = wp;
  }

  let dirX = target.x - pos.x;
  let dirZ = target.z - pos.z;
  let dirLen = Math.hypot(dirX, dirZ);
  if (dirLen <= EPSILON) {
    dirX = waypoints[nextIndex].x - pos.x;
    dirZ = waypoints[nextIndex].z - pos.z;
    dirLen = Math.hypot(dirX, dirZ);
  }
  if (dirLen <= EPSILON) return { x: 0, z: 0, nextIndex };
  dirX /= dirLen;
  dirZ /= dirLen;

  // Smooth tangential/repulsive clearance push near obstacle edges so the
  // character slides around corners rather than bouncing backwards.
  let avoidX = 0;
  let avoidZ = 0;
  for (const o of obstacles) {
    const ehx = Math.max(0, o.hx - 0.1);
    const ehz = Math.max(0, o.hz - 0.1);
    const cx = Math.max(o.x - ehx, Math.min(pos.x, o.x + ehx));
    const cz = Math.max(o.z - ehz, Math.min(pos.z, o.z + ehz));

    let nx = pos.x - cx;
    let nz = pos.z - cz;
    let dist = Math.hypot(nx, nz);

    if (dist < EPSILON) {
      const penX = ehx - Math.abs(pos.x - o.x);
      const penZ = ehz - Math.abs(pos.z - o.z);
      if (penX < penZ) {
        nx = pos.x >= o.x ? 1 : -1;
        nz = 0;
      } else {
        nx = 0;
        nz = pos.z >= o.z ? 1 : -1;
      }
      dist = 0;
    } else {
      nx /= dist;
      nz /= dist;
    }

    if (dist >= avoidRadius) continue;

    const strength = (avoidRadius - dist) / avoidRadius;
    const intoWall = -(nx * dirX + nz * dirZ);

    // Gentle outward push away from the edge.
    const repelWeight = strength * 0.55;
    avoidX += nx * repelWeight;
    avoidZ += nz * repelWeight;

    // Tangential slide around corners when desired heading points toward the obstacle.
    if (intoWall > 0) {
      let tx = dirX + intoWall * nx;
      let tz = dirZ + intoWall * nz;
      const tLen = Math.hypot(tx, tz);
      if (tLen > 0.05) {
        tx /= tLen;
        tz /= tLen;
      } else {
        // Choose perpendicular tangent pointing toward the target side of the obstacle.
        const perpX = -nz;
        const perpZ = nx;
        const side = (target.x - o.x) * perpX + (target.z - o.z) * perpZ >= 0 ? 1 : -1;
        tx = perpX * side;
        tz = perpZ * side;
      }
      const tangentWeight = strength * 0.65 * intoWall;
      avoidX += tx * tangentWeight;
      avoidZ += tz * tangentWeight;
    }
  }

  let steerX = dirX + avoidX;
  let steerZ = dirZ + avoidZ;
  // Prevent obstacle clearance from reversing desired forward progress.
  const forwardDot = steerX * dirX + steerZ * dirZ;
  if (forwardDot < 0.15) {
    steerX += dirX * (0.15 - forwardDot);
    steerZ += dirZ * (0.15 - forwardDot);
  }

  const steerLen = Math.hypot(steerX, steerZ);
  if (steerLen > EPSILON) {
    steerX /= steerLen;
    steerZ /= steerLen;
  } else {
    steerX = dirX;
    steerZ = dirZ;
  }

  const prevLen = Math.hypot(prevDir.x, prevDir.z);
  if (prevLen > 0.1) {
    const px = prevDir.x / prevLen;
    const pz = prevDir.z / prevLen;
    const alpha = Math.min(1, turnRate * Math.max(0.008, dt));
    const bx = px + (steerX - px) * alpha;
    const bz = pz + (steerZ - pz) * alpha;
    const bLen = Math.hypot(bx, bz);
    if (bLen > EPSILON) {
      return { x: bx / bLen, z: bz / bLen, nextIndex };
    }
  }

  return { x: steerX, z: steerZ, nextIndex };
}

/**
 * Finds a walkable path from `start` to `goal`.
 *
 * Returns an empty array when the goal is already within `arriveRadius`.
 * Returns a single point when a straight line is clear.
 * Safely snaps `start` and `goal` to the nearest walkable cell when either
 * falls inside an inflated obstacle margin (e.g. near hedges, pillars or walls).
 */
export function findPath(
  start: Point,
  goal: Point,
  obstacles: readonly ObstacleRect[],
  bounds: Bounds = DEFAULT_BOUNDS,
  radius: number = DEFAULT_RADIUS,
  cell: number = 0.5,
  arriveRadius = 0.35,
): Point[] {
  if (Math.hypot(goal.x - start.x, goal.z - start.z) <= arriveRadius) return [];
  if (hasLineOfSight(start, goal, obstacles, radius)) return [{ x: goal.x, z: goal.z }];

  const margin = Math.max(1.5, radius * 2 + cell);
  if (
    start.x < bounds.minX || start.x > bounds.maxX ||
    goal.x < bounds.minX || goal.x > bounds.maxX ||
    start.z < bounds.minZ || start.z > bounds.maxZ ||
    goal.z < bounds.minZ || goal.z > bounds.maxZ
  ) {
    bounds = {
      minX: Math.min(bounds.minX, start.x - margin, goal.x - margin),
      maxX: Math.max(bounds.maxX, start.x + margin, goal.x + margin),
      minZ: Math.min(bounds.minZ, start.z - margin, goal.z - margin),
      maxZ: Math.max(bounds.maxZ, start.z + margin, goal.z + margin),
    };
  }

  const blocked = (x: number, z: number): boolean => isBlockedAt(x, z, obstacles, radius);
  const { nx, nz } = cellCount(bounds, cell);
  const stride = nx + 1;
  const startCell = nearestWalkableCell(start, bounds, cell, blocked, goal);
  const goalCell = nearestWalkableCell(goal, bounds, cell, blocked, start);
  if (!startCell || !goalCell) return [];

  const open = new Map<number, GridNode>();
  const closed = new Set<number>();
  const startNode: GridNode = {
    ix: startCell.ix,
    iz: startCell.iz,
    g: 0,
    f: Math.hypot(goalCell.ix - startCell.ix, goalCell.iz - startCell.iz),
    parent: null,
  };
  open.set(key(startNode.ix, startNode.iz, stride), startNode);

  const neighbours: [number, number, number][] = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
  ];

  let guard = nx * nz * 4;
  while (open.size > 0 && guard-- > 0) {
    let current: GridNode | null = null;
    for (const node of open.values()) {
      if (!current || node.f < current.f || (node.f === current.f && node.g < current.g)) current = node;
    }
    if (!current) break;
    const currentKey = key(current.ix, current.iz, stride);
    if (current.ix === goalCell.ix && current.iz === goalCell.iz) {
      const rawPath = reconstructRawPath(current, bounds, cell, goal, obstacles, radius);
      return smoothPath(start, rawPath, obstacles, radius);
    }
    open.delete(currentKey);
    closed.add(currentKey);

    for (const [dx, dz, cost] of neighbours) {
      const ix = current.ix + dx;
      const iz = current.iz + dz;
      if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
      const wx = bounds.minX + (ix + 0.5) * cell;
      const wz = bounds.minZ + (iz + 0.5) * cell;
      if (blocked(wx, wz)) continue;
      if (dx !== 0 && dz !== 0) {
        // Do not shave corners: both orthogonal cells must be free as well.
        const ox = bounds.minX + (current.ix + dx + 0.5) * cell;
        const oz = bounds.minZ + (current.iz + 0.5) * cell;
        const qx = bounds.minX + (current.ix + 0.5) * cell;
        const qz = bounds.minZ + (current.iz + dz + 0.5) * cell;
        if (blocked(ox, oz) || blocked(qx, qz)) continue;
      }
      const nk = key(ix, iz, stride);
      if (closed.has(nk)) continue;
      const g = current.g + cost;
      const h = Math.hypot(goalCell.ix - ix, goalCell.iz - iz);
      const existing = open.get(nk);
      if (existing && existing.g <= g) continue;
      open.set(nk, { ix, iz, g, f: g + h, parent: current });
    }
  }

  return [];
}

function reconstructRawPath(
  node: GridNode,
  bounds: Bounds,
  cell: number,
  goal: Point,
  obstacles: readonly ObstacleRect[],
  radius: number,
): Point[] {
  const raw: Point[] = [];
  let n: GridNode | null = node;
  while (n) {
    raw.push(toWorld(n.ix, n.iz, bounds, cell));
    n = n.parent;
  }
  raw.reverse();
  if (raw.length === 0) return [];

  // If the exact goal is reachable from the final cell, finish on it so the
  // automaton lands precisely on pickups and levers.
  const last = raw[raw.length - 1];
  if (last && hasLineOfSight(last, goal, obstacles, radius)) {
    raw.push({ x: goal.x, z: goal.z });
  }
  return raw;
}

/**
 * Pulls the final waypoint ~0.55 units toward the room centre so door triggers
 * (which sit inside wall colliders) remain reachable.
 */
export function doorApproachPoint(door: Point, roomCenter: Point = { x: 0, z: 0 }, inset = 0.55): Point {
  const dx = roomCenter.x - door.x;
  const dz = roomCenter.z - door.z;
  const dist = Math.hypot(dx, dz);
  if (dist < EPSILON) return { ...door };
  return { x: door.x + (dx / dist) * inset, z: door.z + (dz / dist) * inset };
}
