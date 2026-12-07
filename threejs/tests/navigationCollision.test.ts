import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BOUNDS,
  computeSmoothSteering,
  findPath,
  hasLineOfSight,
  isBlockedAt,
  smoothPath,
  type ObstacleRect,
  type Point,
} from '../src/autobattler/Pathfinder';
import {
  canInteractLineOfSight,
  getRoomPropColliders,
} from '../src/systems/NavigationCollisionSystem';
import { QuestPuzzleRuntime } from '../src/systems/QuestPuzzleRuntime';
import { FORTRESS_EXITS } from '../src/data/doorGraph';

describe('Pathfinder.smoothPath', () => {
  it('handles empty and single-point raw paths', () => {
    expect(smoothPath({ x: 0, z: 0 }, [], [])).toEqual([]);
    expect(smoothPath({ x: 0, z: 0 }, [{ x: 2, z: -3 }], [])).toEqual([{ x: 2, z: -3 }]);
  });

  it('collapses a jagged 8-way stair-step path in open space into the final waypoint', () => {
    const start: Point = { x: -3, z: 3 };
    const jagged: Point[] = [
      { x: -2.5, z: 2.5 },
      { x: -2.0, z: 2.5 },
      { x: -1.5, z: 2.0 },
      { x: -1.5, z: 1.5 },
      { x: -1.0, z: 1.0 },
      { x: -0.5, z: 0.5 },
      { x: 0.0, z: 0.5 },
      { x: 0.5, z: 0.0 },
      { x: 1.5, z: -1.5 },
      { x: 2.5, z: -2.5 },
    ];
    const smoothed = smoothPath(start, jagged, []);
    expect(smoothed).toEqual([{ x: 2.5, z: -2.5 }]);
  });

  it('string-pulls around an obstacle while preserving clean corner turns and the final waypoint', () => {
    const start: Point = { x: -2.5, z: 2.5 };
    const pillar: ObstacleRect = { x: 0, z: 0, hx: 1.0, hz: 1.0 };
    const jagged: Point[] = [
      { x: -2.0, z: 2.5 },
      { x: -1.5, z: 2.0 },
      { x: -1.0, z: 2.0 },
      { x: 0.0, z: 2.0 },
      { x: 1.0, z: 2.0 },
      { x: 2.0, z: 1.5 },
      { x: 2.0, z: 0.5 },
      { x: 2.0, z: -0.5 },
      { x: 2.0, z: -1.5 },
      { x: 2.5, z: -2.5 },
    ];
    const smoothed = smoothPath(start, jagged, [pillar]);
    expect(smoothed.length).toBeLessThan(jagged.length);
    expect(smoothed.length).toBeGreaterThanOrEqual(2);
    expect(smoothed[smoothed.length - 1]).toEqual({ x: 2.5, z: -2.5 });
    let prev = start;
    for (const wp of smoothed) {
      expect(hasLineOfSight(prev, wp, [pillar])).toBe(true);
      prev = wp;
    }
  });

  it('escapes safely when start sits inside an inflated obstacle margin', () => {
    const hedge: ObstacleRect = { x: -5.5, z: -3.0, hx: 0.45, hz: 2.0 };
    const start: Point = { x: -4.8, z: -3.0 };
    const raw: Point[] = [
      { x: -4.25, z: -3.0 },
      { x: -3.75, z: -3.5 },
      { x: -3.25, z: -4.0 },
      { x: 0.0, z: -6.0 },
    ];
    expect(isBlockedAt(start.x, start.z, [hedge])).toBe(true);
    const smoothed = smoothPath(start, raw, [hedge]);
    expect(smoothed.length).toBeGreaterThanOrEqual(2);
    expect(isBlockedAt(smoothed[0].x, smoothed[0].z, [hedge])).toBe(false);
    expect(smoothed[smoothed.length - 1]).toEqual({ x: 0.0, z: -6.0 });
  });

  it('findPath returns smooth waypoints around an obstacle without grid zig-zags', () => {
    const wall: ObstacleRect = { x: 0, z: 0, hx: 1.8, hz: 0.4 };
    const path = findPath({ x: -1.0, z: 3.0 }, { x: 0.5, z: -3.0 }, [wall], DEFAULT_BOUNDS);
    expect(path.length).toBeGreaterThan(1);
    expect(path.length).toBeLessThanOrEqual(5);
    expect(path[path.length - 1]).toEqual({ x: 0.5, z: -3.0 });
  });
});

describe('Pathfinder.computeSmoothSteering', () => {
  it('returns zero direction when waypoints are empty or already within arriveThreshold', () => {
    expect(computeSmoothSteering({ x: 0, z: 0 }, [], { x: 0, z: 0 }, [], 0.016)).toEqual({
      x: 0,
      z: 0,
      nextIndex: 0,
    });
    expect(
      computeSmoothSteering({ x: 1.0, z: 1.0 }, [{ x: 1.1, z: 1.1 }], { x: 1, z: 0 }, [], 0.016),
    ).toEqual({ x: 0, z: 0, nextIndex: 1 });
  });

  it('skips leading waypoints within arriveThreshold and reports nextIndex', () => {
    const waypoints: Point[] = [
      { x: 0.1, z: 0.1 },
      { x: 0.2, z: -0.1 },
      { x: 3.0, z: 0.0 },
    ];
    const res = computeSmoothSteering({ x: 0, z: 0 }, waypoints, { x: 0, z: 0 }, [], 0.016);
    expect(res.nextIndex).toBe(2);
    expect(Math.hypot(res.x, res.z)).toBeCloseTo(1, 5);
    expect(res.x).toBeGreaterThan(0.95);
  });

  it('uses pure-pursuit lookahead to round upcoming corners smoothly', () => {
    const waypoints: Point[] = [
      { x: 0, z: -0.5 }, // 0.5m ahead (> arriveThreshold 0.30, < lookahead 1.4)
      { x: 3.0, z: -0.5 }, // turns right (+X)
    ];
    const res = computeSmoothSteering({ x: 0, z: 0 }, waypoints, { x: 0, z: 0 }, [], 0.016);
    expect(res.nextIndex).toBe(0);
    // Lookahead advances 0.9m past the corner toward +X, so steering begins turning +X early.
    expect(res.x).toBeGreaterThan(0.7);
    expect(res.z).toBeLessThan(0);
    expect(Math.hypot(res.x, res.z)).toBeCloseTo(1, 5);
  });

  it('blends gradually from prevDir when moving and snaps when prevDir is near zero', () => {
    const waypoints: Point[] = [{ x: 0, z: -5 }];
    const blended = computeSmoothSteering(
      { x: 0, z: 0 },
      waypoints,
      { x: 1, z: 0 },
      [],
      0.016,
      { turnRate: 10 },
    );
    expect(Math.hypot(blended.x, blended.z)).toBeCloseTo(1, 5);
    expect(blended.x).toBeGreaterThan(0.8);
    expect(blended.z).toBeLessThan(-0.1);

    const snapped = computeSmoothSteering({ x: 0, z: 0 }, waypoints, { x: 0, z: 0 }, [], 0.016);
    expect(snapped.x).toBeCloseTo(0, 5);
    expect(snapped.z).toBeCloseTo(-1, 5);
  });

  it('slides smoothly around an obstacle corner without bouncing backwards off the target', () => {
    const corner: ObstacleRect = { x: 0.4, z: -0.8, hx: 0.6, hz: 0.6 };
    // Player is just south-west of the corner, steering east-northeast toward (3, -0.8)
    const pos: Point = { x: -0.35, z: -0.25 };
    const target: Point = { x: 3.0, z: -0.25 };
    const res = computeSmoothSteering(pos, [target], { x: 0, z: 0 }, [corner], 0.016);
    expect(Math.hypot(res.x, res.z)).toBeCloseTo(1, 5);
    // Must maintain forward progress (+X) and deflect smoothly outward (+Z) rather than reversing (-X).
    expect(res.x).toBeGreaterThan(0.2);
    expect(res.z).toBeGreaterThan(0.1);
  });
});

describe('NavigationCollisionSystem.canInteractLineOfSight', () => {
  it('returns ok when unobstructed, in range, and not in transition', () => {
    const res = canInteractLineOfSight({
      playerX: 0,
      playerZ: 0,
      targetX: 0,
      targetZ: -1.8,
      maxDist: 2.5,
      obstacles: [{ x: 4, z: 0, hx: 0.5, hz: 2.0 }],
      exitCooldown: 0,
    });
    expect(res).toEqual({ allowed: true, reason: 'ok' });
  });

  it('returns in_transition when exitCooldown > 0.75', () => {
    const res = canInteractLineOfSight({
      playerX: 0,
      playerZ: 0,
      targetX: 0,
      targetZ: -1.0,
      maxDist: 2.5,
      obstacles: [],
      exitCooldown: 0.8,
    });
    expect(res).toEqual({ allowed: false, reason: 'in_transition' });
  });

  it('returns too_far when target exceeds maxDist', () => {
    const res = canInteractLineOfSight({
      playerX: 0,
      playerZ: 0,
      targetX: 3.5,
      targetZ: 0,
      maxDist: 2.5,
      obstacles: [],
      exitCooldown: 0.2,
    });
    expect(res).toEqual({ allowed: false, reason: 'too_far' });
  });

  it('returns blocked_by_wall when a wall or hedge separates player and target', () => {
    const wallBetween: ObstacleRect = { x: 0, z: 0, hx: 3.0, hz: 0.25 };
    const resWall = canInteractLineOfSight({
      playerX: 0,
      playerZ: 1.0,
      targetX: 0,
      targetZ: -1.0,
      maxDist: 3.0,
      obstacles: [wallBetween],
      exitCooldown: 0,
    });
    expect(resWall).toEqual({ allowed: false, reason: 'blocked_by_wall' });

    // Mimic MZ1 hedge separating player from an adjacent-pocket target
    const mz1Hedge: ObstacleRect = { x: -5.5, z: -3.0, hx: 0.45, hz: 2.0 };
    const resHedge = canInteractLineOfSight({
      playerX: -4.2,
      playerZ: -3.0,
      targetX: -6.8,
      targetZ: -3.0,
      maxDist: 3.5,
      obstacles: [mz1Hedge],
      exitCooldown: 0,
    });
    expect(resHedge).toEqual({ allowed: false, reason: 'blocked_by_wall' });
  });

  it('ignores the target prop own compact collider so front interaction is never self-blocked', () => {
    const bench: ObstacleRect = { x: 3.6, z: -2.0, hx: 0.85, hz: 0.6 };
    const res = canInteractLineOfSight({
      playerX: 3.6,
      playerZ: -0.6,
      targetX: 3.6,
      targetZ: -2.0,
      maxDist: 2.5,
      obstacles: [bench],
      exitCooldown: 0,
    });
    expect(res).toEqual({ allowed: true, reason: 'ok' });
  });

  it('enforces the 1.35 compact-furniture threshold so larger boxes (hx = 1.4) block LOS', () => {
    const largeBox: ObstacleRect = { x: 0, z: 0, hx: 1.4, hz: 0.4 };
    const blockedBetween = canInteractLineOfSight({
      playerX: 0,
      playerZ: 1.5,
      targetX: 0,
      targetZ: -1.5,
      maxDist: 4.0,
      obstacles: [largeBox],
      exitCooldown: 0,
    });
    expect(blockedBetween).toEqual({ allowed: false, reason: 'blocked_by_wall' });

    const blockedEdgeTarget = canInteractLineOfSight({
      playerX: 0,
      playerZ: 2.0,
      targetX: 1.0,
      targetZ: 0,
      maxDist: 4.0,
      obstacles: [largeBox],
      exitCooldown: 0,
    });
    expect(blockedEdgeTarget).toEqual({ allowed: false, reason: 'blocked_by_wall' });

    const compactBox: ObstacleRect = { x: 0, z: 0, hx: 1.3, hz: 0.4 };
    const allowedCompact = canInteractLineOfSight({
      playerX: 0,
      playerZ: 2.0,
      targetX: 1.0,
      targetZ: 0,
      maxDist: 4.0,
      obstacles: [compactBox],
      exitCooldown: 0,
    });
    expect(allowedCompact).toEqual({ allowed: true, reason: 'ok' });
  });
});

describe('NavigationCollisionSystem.getRoomPropColliders', () => {
  it('verifies zero prop colliders across all 55 FORTRESS_EXITS scenes overlap cardinal door lanes or door thresholds', () => {
    const sceneIds = Object.keys(FORTRESS_EXITS);
    expect(sceneIds).toHaveLength(55);

    for (const sceneId of sceneIds) {
      const exits = FORTRESS_EXITS[sceneId] ?? [];
      const hasNS = exits.some((d) => Math.abs(d.z) >= 4);
      const hasEW = exits.some((d) => Math.abs(d.x) >= 4);
      const colliders = getRoomPropColliders(sceneId);

      for (const spec of colliders) {
        expect(spec.hx, `${sceneId} ${spec.tag} hx`).toBeGreaterThan(0);
        expect(spec.hz, `${sceneId} ${spec.tag} hz`).toBeGreaterThan(0);
        expect(spec.height ?? 1.6, `${sceneId} ${spec.tag} height`).toBeGreaterThan(0);

        if (hasNS) {
          expect(
            Math.abs(spec.x) - spec.hx,
            `${sceneId} ${spec.tag} overlaps N/S corridor (|x|-hx=${(Math.abs(spec.x) - spec.hx).toFixed(2)})`,
          ).toBeGreaterThanOrEqual(1.85);
        }
        if (hasEW) {
          expect(
            Math.abs(spec.z) - spec.hz,
            `${sceneId} ${spec.tag} overlaps E/W corridor (|z|-hz=${(Math.abs(spec.z) - spec.hz).toFixed(2)})`,
          ).toBeGreaterThanOrEqual(1.85);
        }

        for (const door of exits) {
          const edgeDx = Math.max(0, Math.abs(door.x - spec.x) - spec.hx);
          const edgeDz = Math.max(0, Math.abs(door.z - spec.z) - spec.hz);
          const edgeDist = Math.hypot(edgeDx, edgeDz);
          expect(
            edgeDist,
            `${sceneId} ${spec.tag} edge too close (${edgeDist.toFixed(2)}m) to door -> ${door.to}`,
          ).toBeGreaterThanOrEqual(2.6);
        }
      }
    }
  });

  it('keeps key S00, GH1, GH2, U3, and WR1 interactive targets walkable and approachable', () => {
    const s00Obs = getRoomPropColliders('S00');
    expect(isBlockedAt(-2.4, -2.8, s00Obs)).toBe(false); // Sable Raven
    expect(isBlockedAt(3.4, 2.2, s00Obs, 0.05)).toBe(false); // Starter cache

    const gh1Obs = getRoomPropColliders('GH1');
    expect(isBlockedAt(2.0, -1.0, gh1Obs)).toBe(false); // gh1:ledger

    const gh2Obs = getRoomPropColliders('GH2');
    expect(isBlockedAt(3.4, -1.8, gh2Obs)).toBe(false); // gh2:mirror approach

    const u3Obs = getRoomPropColliders('U3');
    expect(isBlockedAt(3.4, -1.8, u3Obs)).toBe(false); // u3:echo approach

    const wr1Obs = getRoomPropColliders('WR1');
    expect(isBlockedAt(-3.2, -2.0, wr1Obs)).toBe(false); // steward
    expect(isBlockedAt(3.3, -1.8, wr1Obs)).toBe(false); // kord
    expect(isBlockedAt(-6.2, -2.4, wr1Obs)).toBe(false); // venn
  });

  it('includes complete collider sets for MZ1 (11), RC9 (4 levers), BQ1 (2 tables), AG1, MH1, and SAN1 passing clearance invariants', () => {
    const mz1 = getRoomPropColliders('MZ1');
    expect(mz1).toHaveLength(11);
    expect(mz1.some((c) => c.tag === 'starmap_pedestal')).toBe(true);
    expect(mz1.filter((c) => c.tag?.startsWith('hedge_row_'))).toHaveLength(8);
    expect(mz1.filter((c) => c.tag?.startsWith('arch_pillar_'))).toHaveLength(2);

    const rc9 = getRoomPropColliders('RC9');
    const rc9Levers = rc9.filter((c) => c.tag?.startsWith('gravity_lever_'));
    expect(rc9Levers).toHaveLength(4);
    expect(rc9Levers.map((c) => c.tag).sort()).toEqual([
      'gravity_lever_e',
      'gravity_lever_n',
      'gravity_lever_s',
      'gravity_lever_w',
    ]);

    const bq1 = getRoomPropColliders('BQ1');
    expect(bq1).toHaveLength(2);
    expect(isBlockedAt(0, 0, bq1)).toBe(false); // bq1:feast center spine clear

    for (const sceneId of ['MZ1', 'RC9', 'BQ1', 'AG1', 'MH1', 'SAN1']) {
      const exits = FORTRESS_EXITS[sceneId] ?? [];
      const hasNS = exits.some((d) => Math.abs(d.z) >= 4);
      const hasEW = exits.some((d) => Math.abs(d.x) >= 4);
      const colliders = getRoomPropColliders(sceneId);
      expect(colliders.length).toBeGreaterThan(0);

      for (const spec of colliders) {
        if (hasNS) expect(Math.abs(spec.x) - spec.hx).toBeGreaterThanOrEqual(1.85);
        if (hasEW) expect(Math.abs(spec.z) - spec.hz).toBeGreaterThanOrEqual(1.85);
        for (const door of exits) {
          const edgeDx = Math.max(0, Math.abs(door.x - spec.x) - spec.hx);
          const edgeDz = Math.max(0, Math.abs(door.z - spec.z) - spec.hz);
          expect(Math.hypot(edgeDx, edgeDz)).toBeGreaterThanOrEqual(2.6);
        }
      }
    }
  });

  it('keeps GH2 north doorway (0, -17.0) and corridor (0, -16.2) -> (0, -18.5) clear once mirror-lock is unlocked', () => {
    const gh2Props = getRoomPropColliders('GH2');
    expect(gh2Props.length).toBeGreaterThan(0);

    for (const spec of gh2Props) {
      const overlapsTrigger =
        Math.abs(0 - spec.x) <= spec.hx && Math.abs(-17.0 - spec.z) <= spec.hz;
      expect(overlapsTrigger, `${spec.tag} overlaps (0, -17.0)`).toBe(false);
    }

    expect(isBlockedAt(0, -17.0, gh2Props)).toBe(false);
    expect(isBlockedAt(0, -16.2, gh2Props)).toBe(false);
    expect(isBlockedAt(0, -18.5, gh2Props)).toBe(false);
    expect(hasLineOfSight({ x: 0, z: -16.2 }, { x: 0, z: -18.5 }, gh2Props)).toBe(true);

    // Mirror-lock unlocked perimeter jambs (|x| >= 2.0 at z = -18.65) keep (0, -17.0) and transit lane clear.
    const unlockedGh2Obstacles: ObstacleRect[] = [
      ...gh2Props,
      { x: -10.65, z: -18.65, hx: 8.65, hz: 0.65 },
      { x: 10.65, z: -18.65, hx: 8.65, hz: 0.65 },
      { x: -2.65, z: -18.75, hx: 0.65, hz: 0.75 },
      { x: 2.65, z: -18.75, hx: 0.65, hz: 0.75 },
    ];
    expect(isBlockedAt(0, -17.0, unlockedGh2Obstacles)).toBe(false);
    expect(hasLineOfSight({ x: 0, z: -16.2 }, { x: 0, z: -18.5 }, unlockedGh2Obstacles)).toBe(true);
  });
});

describe('QuestPuzzleRuntime counter serialization', () => {
  it('serializes, restores, and resets achievement counters and bossKills', () => {
    const runtime = new QuestPuzzleRuntime({
      inventory: new Set(),
      abilities: new Set(),
      solvedPuzzles: new Set(),
      stats: {},
    });
    runtime.recordParry();
    runtime.recordParry();
    runtime.recordGuardBreak();
    runtime.recordDodge();
    runtime.recordDodge();
    runtime.recordChestOpened();
    runtime.recordZoneCount(12);
    runtime.recordLevelReached(4);
    runtime.recordBossKill('captain');

    const snapshot = runtime.serialize();
    expect(snapshot.parryCount).toBe(2);
    expect(snapshot.guardBreakCount).toBe(1);
    expect(snapshot.dodgeCount).toBe(2);
    expect(snapshot.chestCount).toBe(1);
    expect(snapshot.visitedZoneCount).toBe(12);
    expect(snapshot.maxLevel).toBe(4);
    expect(snapshot.bossKills).toEqual(['captain']);

    const restored = new QuestPuzzleRuntime({
      inventory: new Set(),
      abilities: new Set(),
      solvedPuzzles: new Set(),
      stats: {},
    });
    restored.restore(snapshot);
    expect(restored.serialize()).toEqual(snapshot);
    expect(restored.hasAchievement('ACH_HARMONIC_PARRY')).toBe(true);
    expect(restored.hasAchievement('ACH_SHATTERED_GUARD')).toBe(true);
    expect(restored.hasAchievement('ACH_PHANTOM_STEP')).toBe(true);
    expect(restored.hasAchievement('ACH_CITADEL_CARTOGRAPHER')).toBe(true);
    expect(restored.hasAchievement('ACH_SHADOWHAND_ASCENDANT')).toBe(true);
    expect(restored.hasAchievement('ACH_BARBICAN_BREAKER')).toBe(true);

    restored.reset();
    const resetSnap = restored.serialize();
    expect(resetSnap.parryCount).toBe(0);
    expect(resetSnap.guardBreakCount).toBe(0);
    expect(resetSnap.dodgeCount).toBe(0);
    expect(resetSnap.chestCount).toBe(0);
    expect(resetSnap.visitedZoneCount).toBe(1);
    expect(resetSnap.maxLevel).toBe(1);
    expect(resetSnap.bossKills).toEqual([]);
  });
});
