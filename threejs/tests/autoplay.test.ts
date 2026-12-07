import { describe, expect, it } from 'vitest';

import {
  AutoplayController,
  MVP_ORDER,
  STUCK_TICK_LIMIT,
  type AutoplayHost,
} from '../src/systems/AutoplayController';
import { CAMPAIGN_ORDER, SCENE_PLANS, planRoute, type AutoProgressState } from '../src/autobattler/Campaign';
import { FORTRESS_EXITS, doorRequirementsMet } from '../src/data/doorGraph';
import {
  DEFAULT_BOUNDS,
  computeSmoothSteering,
  findPath,
  isBlockedAt,
  type Bounds,
  type ObstacleRect,
} from '../src/autobattler/Pathfinder';
import { getRoomPropColliders } from '../src/systems/NavigationCollisionSystem';

/**
 * A scripted stand-in for the game. It models just enough of the fortress to
 * exercise the controller: a position that only moves when the bot "walks",
 * a door graph, and a task list per room.
 */
export class FakeHost implements AutoplayHost {
  scene = 'S00';
  position = { x: 0, y: 0.6, z: 0 };
  inventory = new Set<string>();
  solvedPuzzles = new Set<string>();
  abilities = new Set<string>();
  visited = new Set<string>(['S00']);
  cleared = new Set<string>();
  flags = new Set<string>();
  obstacles: ObstacleRect[] = [];

  guards: Record<string, { x: number; z: number }[]> = {};
  dialogue = false;
  endingOpen = false;
  endingShown = false;
  speed = 1;
  toasts: string[] = [];
  nudges = 0;
  interactions = 0;
  attacks = 0;
  brands: string[] = [];
  blocked = false;
  onLifecycleChange?: (running: boolean) => void;

  getSceneId(): string {
    return this.scene;
  }

  getPosition() {
    return { ...this.position };
  }

  getState(): AutoProgressState {
    return {
      inventory: this.inventory,
      solvedPuzzles: this.solvedPuzzles,
      abilities: this.abilities,
      visited: this.visited,
      cleared: this.cleared,
      flags: this.flags,
    };
  }

  getObstacles(): readonly ObstacleRect[] {
    return this.obstacles;
  }

  planRoute(from: string, to: string): string[] | null {
    // Simple linear walk over the campaign order.
    const order = [...CAMPAIGN_ORDER];
    const a = order.indexOf(from);
    const b = order.indexOf(to);
    if (a < 0 || b < 0) return null;
    return a <= b ? order.slice(a, b + 1) : [from, to];
  }

  doorAt(sceneId: string, to: string) {
    void sceneId;
    if (!CAMPAIGN_ORDER.includes(to)) return null;
    return { x: 0, z: -4 };
  }

  sceneExists(sceneId: string): boolean {
    return CAMPAIGN_ORDER.includes(sceneId);
  }

  setInput(x: number, z: number): void {
    if (x === 0 && z === 0) return;
    if (this.blocked) return; // simulates a capsule wedged on a collider
    this.position = { x: this.position.x + x * 0.1, y: 0.6, z: this.position.z + z * 0.1 };
  }

  navigate(x: number, z: number, arriveRadius: number): boolean {
    const dx = x - this.position.x;
    const dz = z - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= arriveRadius) return true;
    this.setInput(dx / dist, dz / dist);
    return false;
  }

  interact(): void {
    this.interactions++;
  }

  attack(): void {
    this.attacks++;
  }

  nearestGuard() {
    const list = this.guards[this.scene] ?? [];
    if (list.length === 0) return null;
    const g = list[0];
    return { x: g.x, z: g.z, distance: Math.hypot(g.x - this.position.x, g.z - this.position.z) };
  }

  hasDialogue(): boolean {
    return this.dialogue;
  }

  advanceDialogue(): void {
    this.dialogue = false;
  }

  castMovementBrand(brand: string): boolean {
    if (!this.abilities.has(brand)) return false;
    this.brands.push(brand);
    return true;
  }

  isEndingOpen(): boolean {
    return this.endingOpen;
  }

  showEnding(): void {
    this.endingShown = true;
    this.endingOpen = true;
  }

  closeEnding(): void {
    this.endingOpen = false;
  }

  markCleared(sceneId: string): void {
    this.cleared.add(sceneId);
  }

  markVisited(sceneId: string): void {
    this.visited.add(sceneId);
  }

  probeClearance(): boolean {
    return true;
  }

  nudge(): void {
    this.nudges++;
  }

  setSpeedMultiplier(multiplier: number): void {
    this.speed = multiplier;
  }

  toast(message: string): void {
    this.toasts.push(message);
  }

  questState() {
    const completed = [...this.solvedPuzzles];
    return { active: [], completed, total: 28 };
  }

  /** Marks every task in a room complete, to drive the bot past it. */
  finishRoom(sceneId: string): void {
    const plan = SCENE_PLANS[sceneId];
    if (!plan) return;
    for (const task of plan.tasks) {
      if (task.kind === 'clear') this.cleared.add(sceneId);
      if (task.kind === 'collect' && task.item) this.inventory.add(task.item);
      if (task.kind === 'solve' && task.puzzle) this.solvedPuzzles.add(task.puzzle);
      if (task.kind === 'talk' && task.npc) {
        this.flags.add(`talk:${task.npc}`);
        for (const grant of task.grantsAny ?? []) {
          if (grant.startsWith('ITEM_')) this.inventory.add(grant);
          if (grant.startsWith('PUZZLE_')) this.solvedPuzzles.add(grant);
          if (grant.startsWith('ABILITY_')) this.abilities.add(grant);
        }
      }
    }
  }
}

const runTicks = (controller: AutoplayController, count: number, dt = 1 / 60): void => {
  for (let i = 0; i < count; i++) controller.tick(dt);
};

describe('AutoplayController — lifecycle', () => {
  it('starts, reports status, pauses and resumes', () => {
    const host = new FakeHost();
    const controller = new AutoplayController(host);

    expect(controller.running).toBe(false);
    expect(controller.start({ mode: 'full_campaign', speedMultiplier: 4 })).toBe(true);
    expect(controller.running).toBe(true);
    expect(controller.speed).toBe(4);
    expect(host.speed).toBe(4);

    const status = controller.getStatus();
    expect(Object.keys(status).sort()).toEqual([
      'completedQuests',
      'currentGoal',
      'lastError',
      'running',
      'solvedPuzzles',
      'stuckTicks',
      'visitedScenes',
    ]);
    expect(status.running).toBe(true);

    expect(controller.pause()).toBe(true);
    expect(controller.paused).toBe(true);
    expect(host.speed).toBe(4);
    expect(controller.resume()).toBe(true);
    expect(controller.paused).toBe(false);

    controller.stop();
    expect(controller.running).toBe(false);
    expect(host.speed).toBe(1);
  });

  it('rejects an unknown mode and clamps the speed multiplier', () => {
    const host = new FakeHost();
    const controller = new AutoplayController(host);
    expect(controller.start({ mode: 'nonsense' as never })).toBe(false);
    expect(controller.running).toBe(false);

    controller.start({ mode: 'mvp_slice', speedMultiplier: 99 });
    expect(controller.speed).toBe(8);
  });

  it('does not tick while paused', () => {
    const host = new FakeHost();
    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });
    controller.pause();
    const before = host.interactions;
    runTicks(controller, 120);
    expect(host.interactions).toBe(before);
  });

  it('scales interaction cadence with speedMultiplier', () => {
    // Park both bots on S00's only task so arrival is instant and the only
    // remaining cost is the interact timer.
    const at = { x: -2.5, y: 0.6, z: -4.8 };
    const slowHost = new FakeHost();
    slowHost.position = { ...at };
    const slow = new AutoplayController(slowHost);
    slow.start({ mode: 'full_campaign', speedMultiplier: 1 });
    runTicks(slow, 120);

    const fastHost = new FakeHost();
    fastHost.position = { ...at };
    const fast = new AutoplayController(fastHost);
    fast.start({ mode: 'full_campaign', speedMultiplier: 8 });
    runTicks(fast, 120);

    expect(slowHost.interactions).toBeGreaterThan(0);
    // 8x must actually shorten wall-clock work, not just travel.
    expect(fastHost.interactions).toBeGreaterThan(slowHost.interactions * 3);
  });
});

describe('AutoplayController — navigation', () => {
  it('validates stepToScene targets', () => {
    const host = new FakeHost();
    const controller = new AutoplayController(host);
    expect(controller.stepToScene('NOT_A_ROOM')).toBe(false);
    expect(controller.getStatus().lastError).toContain('unknown-scene');
    expect(controller.stepToScene('GH2')).toBe(true);
    expect(controller.running).toBe(true);
  });

  it('walks toward the current room task', () => {
    const host = new FakeHost();
    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });
    const startZ = host.position.z;
    runTicks(controller, 30);
    // S00's first task is a pickup to the north-west; the bot must move.
    expect(Math.hypot(host.position.x, host.position.z - startZ)).toBeGreaterThan(0);
  });

  it('uses a traversal brand when no walkable path exists', () => {
    const host = new FakeHost();
    // A wall of boxes boxing the player in, with the target outside it.
    host.obstacles = [
      { x: 0, z: 1.2, hx: 6, hz: 0.4 },
      { x: 0, z: -1.2, hx: 6, hz: 0.4 },
      { x: 1.2, z: 0, hx: 0.4, hz: 6 },
      { x: -1.2, z: 0, hx: 0.4, hz: 6 },
    ];
    host.abilities.add('ABILITY_MIRROR_PHASE');
    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });
    runTicks(controller, 30);
    expect(host.brands).toContain('ABILITY_MIRROR_PHASE');
  });
});

describe('AutoplayController — stuck watchdog', () => {
  it('files a P1 bug with exact coordinates after 90 blocked ticks', () => {
    const host = new FakeHost();
    host.blocked = true;
    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });

    runTicks(controller, STUCK_TICK_LIMIT + 5);

    const bugs = controller.bugsFound;
    expect(bugs.length).toBe(1);
    expect(bugs[0].severity).toBe('P1');
    expect(bugs[0].area).toBe('Navigation/Collider Bug');
    expect(bugs[0].scene).toBe('S00');
    expect(bugs[0].position).toEqual({ x: 0, y: 0.6, z: 0 });
    expect(bugs[0].stuckTicks).toBe(STUCK_TICK_LIMIT);
    expect(host.nudges).toBeGreaterThan(0);
    expect(controller.getStatus().lastError).toContain('stuck:S00@0,0.6,0');
  });

  it('does not report while the capsule is actually moving', () => {
    const host = new FakeHost();
    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });
    runTicks(controller, STUCK_TICK_LIMIT * 2);
    expect(controller.bugsFound).toHaveLength(0);
  });

  it('deduplicates repeated stalls at the same coordinates', () => {
    const host = new FakeHost();
    host.blocked = true;
    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });
    runTicks(controller, STUCK_TICK_LIMIT * 3);
    expect(controller.bugsFound).toHaveLength(1);
    expect(controller.stuckEvents).toBeGreaterThan(1);
  });
});

describe('AutoplayController — modes', () => {
  it('mvp_slice only visits the opening chain', () => {
    const host = new FakeHost();
    const controller = new AutoplayController(host);
    controller.start({ mode: 'mvp_slice' });
    expect(MVP_ORDER).toEqual(['S00', 'OW1', 'GH1', 'GH2', 'GH3', 'SQ1']);
    // Visiting S00 is enough to start; the goal must be inside the slice.
    runTicks(controller, 10);
    const goal = controller.getStatus().currentGoal;
    expect(goal === null || MVP_ORDER.includes(goal) || goal.startsWith('s00:')).toBe(true);
  });

  it('pacifist_shadowhand never attacks and still advances', () => {
    const host = new FakeHost();
    host.guards.S00 = [{ x: 0, z: -2 }];
    const controller = new AutoplayController(host);
    controller.start({ mode: 'pacifist_shadowhand' });
    runTicks(controller, 200);
    expect(host.attacks).toBe(0);
  });

  it('finishes when the campaign is complete', () => {
    const host = new FakeHost();
    for (const scene of CAMPAIGN_ORDER) host.visited.add(scene);
    for (const scene of CAMPAIGN_ORDER) host.finishRoom(scene);
    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });
    runTicks(controller, 5);
    expect(controller.finished).toBe(true);
    expect(host.endingShown).toBe(true);
    expect(controller.getStatus().running).toBe(false);
  });

  it('solveCurrentRoom pins the bot to the room', () => {
    const host = new FakeHost();
    const controller = new AutoplayController(host);
    expect(controller.solveCurrentRoom()).toBe(true);
    expect(controller.running).toBe(true);
    // The goal must remain a task in S00, not a travel destination.
    runTicks(controller, 5);
    const goal = controller.getStatus().currentGoal;
    expect(goal === null || goal.startsWith('s00:')).toBe(true);
  });
});

describe('AutoplayController — dialogue and combat', () => {
  it('advances dialogue instead of walking', () => {
    const host = new FakeHost();
    host.dialogue = true;
    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });
    const before = host.position;
    controller.tick(1 / 60);
    expect(host.dialogue).toBe(false);
    expect(host.position).toEqual(before);
  });

  it('attacks a guard inside melee range', () => {
    const host = new FakeHost();
    host.guards.S00 = [{ x: 0.4, z: 0 }];
    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });
    runTicks(controller, 120);
    expect(host.attacks).toBeGreaterThan(0);
  });

  it('recovers from a Failing Forward dialogue that alerts the guards', () => {
    // Mirrors the ORIN_BLUFF branch: a failed skill check closes the dialogue
    // and jams the steam vents, which spawns/alert a guard.
    const host = new FakeHost();
    host.dialogue = true;
    host.advanceDialogue = () => {
      host.dialogue = false;
      host.guards.S00 = [{ x: 0.5, z: 0 }];
    };
    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });

    controller.tick(1 / 60); // consume the dialogue -> guards alerted
    expect(host.guards.S00).toHaveLength(1);
    runTicks(controller, 60);

    expect(host.attacks).toBeGreaterThan(0);
    expect(controller.running).toBe(true);
    expect(controller.bugsFound).toHaveLength(0);
  });

  it('evades the alerted guards instead of drawing a blade in ghost mode', () => {
    const host = new FakeHost();
    host.dialogue = true;
    host.advanceDialogue = () => {
      host.dialogue = false;
      host.guards.S00 = [{ x: 0.5, z: 0 }];
    };
    const controller = new AutoplayController(host);
    controller.start({ mode: 'pacifist_shadowhand' });

    controller.tick(1 / 60);
    runTicks(controller, 180);

    expect(host.attacks).toBe(0);
    expect(controller.running).toBe(true);
  });
  it('notifies host onLifecycleChange when starting and stopping (VK-P8-005)', () => {
    const host = new FakeHost();
    const events: boolean[] = [];
    host.onLifecycleChange = (running: boolean) => events.push(running);
    const controller = new AutoplayController(host);
    controller.start({ mode: 'mvp_slice', speedMultiplier: 2 });
    controller.stop();
    expect(events).toEqual([true, false]);
  });
});

describe('Pathfinder contract used by the controller', () => {
  it('routes around a wall instead of through it', () => {
    const obstacles: ObstacleRect[] = [{ x: 0, z: 0, hx: 1.4, hz: 0.3 }];
    const path = findPath({ x: 0, z: -2 }, { x: 0, z: 2 }, obstacles, DEFAULT_BOUNDS);
    expect(path.length).toBeGreaterThan(0);
    for (const point of path) {
      const insideWall = Math.abs(point.x) <= 1.4 + 0.48 && Math.abs(point.z) <= 0.3 + 0.48;
      expect(insideWall).toBe(false);
    }
  });

  it('returns an empty path when fully enclosed', () => {
    const obstacles: ObstacleRect[] = [
      { x: 0, z: 1.2, hx: 6, hz: 0.4 },
      { x: 0, z: -1.2, hx: 6, hz: 0.4 },
      { x: 1.2, z: 0, hx: 0.4, hz: 6 },
      { x: -1.2, z: 0, hx: 0.4, hz: 6 },
    ];
    expect(findPath({ x: 0, z: 0 }, { x: 4, z: 4 }, obstacles, DEFAULT_BOUNDS)).toHaveLength(0);
  });

  it('recovers when start or target sits slightly inside an inflated collider', () => {
    const wall: ObstacleRect = { x: -5.5, z: 0, hx: 0.45, hz: 4.0 };
    const start = { x: -4.75, z: 0 };
    const target = { x: 0, z: -4.2 };
    expect(isBlockedAt(start.x, start.z, [wall])).toBe(true);
    const path = findPath(start, target, [wall], DEFAULT_BOUNDS);
    expect(path.length).toBeGreaterThan(0);
    expect(isBlockedAt(path[0].x, path[0].z, [wall])).toBe(false);
  });
});

/**
 * Graph-backed host using the real FORTRESS_EXITS table and physical door
 * transitions so we can verify multi-room optional-scene routing end-to-end.
 */
class GraphFakeHost extends FakeHost {
  boundsByScene: Record<string, Bounds> = {};
  obstaclesByScene: Record<string, ObstacleRect[]> = {};
  transitions: string[] = [];
  exitTriggerRadius = 0.65;
  lastExitFrom: string | null = null;
  lastExitBlockTicks = 0;

  override getObstacles(): readonly ObstacleRect[] {
    return this.obstaclesByScene[this.scene] ?? this.obstacles;
  }

  getBounds(): Bounds {
    return this.boundsByScene[this.scene] ?? DEFAULT_BOUNDS;
  }

  override planRoute(from: string, to: string): string[] | null {
    return planRoute(from, to, FORTRESS_EXITS, (door) =>
      doorRequirementsMet(door.requires ?? [], this.inventory, this.solvedPuzzles, this.abilities),
    );
  }

  override doorAt(sceneId: string, to: string): { x: number; z: number } | null {
    const door = (FORTRESS_EXITS[sceneId] ?? []).find((d) => d.to === to);
    if (!door) return null;
    return { x: door.x, z: door.z };
  }

  override navigate(x: number, z: number, arriveRadius: number): boolean {
    const arrived = super.navigate(x, z, arriveRadius);
    if (this.lastExitBlockTicks > 0) this.lastExitBlockTicks--;
    // Mirror main.ts checkExits(): ignore the reciprocal door while the
    // anti-ping-pong timer is active, then trigger the first unlocked exit.
    for (const door of FORTRESS_EXITS[this.scene] ?? []) {
      if (this.lastExitBlockTicks > 0 && door.to === this.lastExitFrom) continue;
      if (!doorRequirementsMet(door.requires, this.inventory, this.solvedPuzzles, this.abilities)) continue;
      if (Math.hypot(door.x - this.position.x, door.z - this.position.z) <= this.exitTriggerRadius) {
        this.transitions.push(`${this.scene}->${door.to}`);
        this.lastExitFrom = this.scene;
        this.lastExitBlockTicks = 240;
        this.scene = door.to;
        this.position = { x: 0, y: 0.6, z: 2.0 };
        break;
      }
    }
    return arrived;
  }
}

describe('AutoplayController — optional scenes & MZ1 routing (VK-P8-008)', () => {
  it('visits and exits MZ1 cleanly to advance to GH2 without stalling or filing stuck bugs', () => {
    const host = new GraphFakeHost();
    // Complete everything prior to MZ1 so GH1 -> MZ1 -> GH1 -> GH2 is the live path.
    for (const id of ['S00', 'OW1', 'OW9', 'GH1']) {
      host.visited.add(id);
      host.finishRoom(id);
    }
    host.scene = 'MZ1';
    host.position = { x: 0, y: 0.6, z: 2.0 };
    // Model MZ1's actual hedge rows, north arch pillars, and ambient hedge stalkers.
    host.obstaclesByScene.MZ1 = [
      { x: -5.5, z: -3, hx: 0.45, hz: 2.0 },
      { x: 5.5, z: -3, hx: 0.45, hz: 2.0 },
      { x: -2.1, z: -3.5, hx: 0.48, hz: 0.5 },
      { x: 2.1, z: -3.5, hx: 0.48, hz: 0.5 },
    ];
    host.guards.MZ1 = [
      { x: -5.5, z: -3 },
      { x: 5.5, z: 4 },
    ];
    // Simulate a brief anti-ping-pong exit cooldown on entry from GH1.
    host.lastExitFrom = 'GH1';
    host.lastExitBlockTicks = 45;

    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign', speedMultiplier: 4 });
    runTicks(controller, 300);

    expect(host.visited.has('MZ1')).toBe(true);
    expect(host.cleared.has('MZ1')).toBe(true);
    expect(host.transitions).toContain('MZ1->GH1');
    expect(host.scene).toBe('GH2');
    expect(controller.bugsFound).toHaveLength(0);
    expect(controller.getStatus().lastError).toBeNull();
  });

  it('marks empty-task optional scenes cleared on entry and routes cleanly out of each', () => {
    const optionalCases: Array<{
      scene: string;
      prereqs: string[];
      expectedFirstHop: string;
    }> = [
      { scene: 'OW9', prereqs: ['S00', 'OW1'], expectedFirstHop: 'OW9->OW1' },
      { scene: 'MZ1', prereqs: ['S00', 'OW1', 'OW9', 'GH1'], expectedFirstHop: 'MZ1->GH1' },
      {
        scene: 'WR1',
        prereqs: ['S00', 'OW1', 'OW9', 'GH1', 'MZ1', 'GH2', 'GH3'],
        expectedFirstHop: 'WR1->S00',
      },
      {
        scene: 'JC1',
        prereqs: ['S00', 'OW1', 'OW9', 'GH1', 'MZ1', 'GH2', 'GH3', 'WR1', 'HM1', 'CR1', 'MS3', 'B1', 'SQ1'],
        expectedFirstHop: 'JC1->SQ1',
      },
      {
        scene: 'RC9',
        prereqs: CAMPAIGN_ORDER.slice(0, CAMPAIGN_ORDER.indexOf('RC9')),
        expectedFirstHop: 'RC9->RC1',
      },
    ];

    for (const tc of optionalCases) {
      const host = new GraphFakeHost();
      for (const id of tc.prereqs) {
        host.visited.add(id);
        host.finishRoom(id);
      }
      host.scene = tc.scene;
      host.position = { x: 0, y: 0.6, z: 0 };

      const controller = new AutoplayController(host);
      controller.start({ mode: 'full_campaign', speedMultiplier: 4 });
      runTicks(controller, 120);

      expect(host.visited.has(tc.scene), `${tc.scene} visited`).toBe(true);
      expect(host.cleared.has(tc.scene), `${tc.scene} cleared`).toBe(true);
      expect(host.transitions, `${tc.scene} exit hop`).toContain(tc.expectedFirstHop);
      expect(controller.bugsFound, `${tc.scene} stuck bugs`).toHaveLength(0);
      expect(controller.getStatus().lastError, `${tc.scene} lastError`).toBeNull();
    }
  });

  it('does not stall in MZ1 when GH2 is still gated behind ITEM_IRON_NAIL', () => {
    const host = new GraphFakeHost();
    host.visited.add('S00');
    host.finishRoom('S00');
    host.visited.add('OW9');
    host.visited.add('GH1');
    host.finishRoom('GH1');
    // Entered MZ1 before collecting ITEM_IRON_NAIL from OW1: GH2 is locked, OW1 is reachable!
    host.scene = 'MZ1';
    host.position = { x: 0, y: 0.6, z: 2.0 };

    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign', speedMultiplier: 4 });
    runTicks(controller, 150);

    expect(host.transitions).toContain('MZ1->GH1');
    expect(controller.getStatus().lastError).toBeNull();
    expect(controller.bugsFound).toHaveLength(0);
  });

  it('skips gated WR1 in pacifist_shadowhand mode instead of stalling on no-route', () => {
    const host = new GraphFakeHost();
    for (const id of ['S00', 'OW1', 'OW9', 'GH1', 'MZ1', 'GH2']) {
      host.visited.add(id);
      host.finishRoom(id);
    }
    // In GH3 with pacifist_shadowhand, the captain clear is skipped so ITEM_GATEHOUSE_KEY is missing.
    host.scene = 'GH3';
    host.visited.add('GH3');
    host.position = { x: 0, y: 0.6, z: 2.0 };

    const controller = new AutoplayController(host);
    controller.start({ mode: 'pacifist_shadowhand', speedMultiplier: 4 });
    runTicks(controller, 150);

    // Must skip gated WR1 and route directly into HM1 instead of idling with no-route:GH3->WR1.
    expect(host.transitions).toContain('GH3->HM1');
    expect(host.scene).toBe('HM1');
    expect(controller.getStatus().lastError).toBeNull();
    expect(controller.bugsFound).toHaveLength(0);
  });
});

describe('AutoplayController — tactical combat, parrying, dodging, & progression AI', () => {
  it('parries amber_parriable telegraphs, dodges red_unblockable cleaves, breaks guard stances, and spends progression points', () => {
    const host = new FakeHost();
    let parries = 0;
    let dodges = 0;
    let guardBreaks = 0;
    let skillsCast = 0;
    let progressionCalls = 0;
    let facedTargets = 0;

    let guardState = {
      x: 1.45,
      z: 0,
      distance: 1.45,
      isGuarding: false,
      isStunned: false,
      telegraphKind: 'amber_parriable' as 'amber_parriable' | 'red_unblockable' | null,
      windupTimer: 0.30,
      isBossOrElite: true,
    };

    host.nearestGuard = () => ({ ...guardState });
    (host as AutoplayHost).parry = () => {
      parries++;
      guardState.windupTimer = 0;
      return true;
    };
    (host as AutoplayHost).dodge = () => {
      dodges++;
      guardState.windupTimer = 0;
      return true;
    };
    (host as AutoplayHost).breakGuard = () => {
      guardBreaks++;
      guardState.isGuarding = false;
      return true;
    };
    (host as AutoplayHost).castCombatSkill = () => {
      skillsCast++;
      return true;
    };
    (host as AutoplayHost).faceTarget = () => {
      facedTargets++;
    };
    (host as AutoplayHost).spendProgression = () => {
      progressionCalls++;
    };

    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign', speedMultiplier: 2 });

    // Tick 1: amber_parriable telegraph in parry window -> triggers parry()
    controller.tick(1 / 60);
    expect(parries).toBe(1);
    expect(facedTargets).toBeGreaterThan(0);
    expect(progressionCalls).toBeGreaterThan(0);

    // Tick 2: red_unblockable telegraph -> triggers dodge()
    guardState.telegraphKind = 'red_unblockable';
    guardState.windupTimer = 0.32;
    controller.tick(1 / 60);
    expect(dodges).toBe(1);

    // Tick 3: enemy raises guard stance -> triggers breakGuard()
    guardState.isGuarding = true;
    controller.tick(1 / 60);
    expect(guardBreaks).toBe(1);

    // Advance timer so skill weave triggers on stunned/boss target
    guardState.isStunned = true;
    runTicks(controller, 25);
    expect(skillsCast).toBeGreaterThan(0);
  });

  it('backpedals directly away when guard.distance < 1.38', () => {
    const host = new FakeHost();
    host.position = { x: 0, y: 0.6, z: 0 };
    host.guards.S00 = [{ x: 0.8, z: 0 }];
    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });

    // At distance 0.8 (< 1.38), Kaelen steps away along -X without attacking yet.
    controller.tick(1 / 60);
    expect(host.position.x).toBeLessThan(0);
    expect(host.attacks).toBe(0);

    // Once backpedaled into the 1.38m-1.65m dueling band, attacks resume cleanly.
    runTicks(controller, 10);
    const dist = Math.hypot(0.8 - host.position.x, -host.position.z);
    expect(dist).toBeGreaterThanOrEqual(1.38);
    expect(dist).toBeLessThanOrEqual(1.65);
    expect(host.attacks).toBeGreaterThan(0);
  });

  it('triggers parry at <= 0.36s windup, suppresses attack while telegraph is <= 0.40s, and ignores premature 0.42s', () => {
    const host = new FakeHost();
    let parries = 0;
    const guardState = {
      x: 1.48,
      z: 0,
      distance: 1.48,
      isGuarding: false,
      isStunned: false,
      telegraphKind: 'amber_parriable' as const,
      windupTimer: 0.42,
      isBossOrElite: false,
    };
    host.nearestGuard = () => ({ ...guardState });
    (host as AutoplayHost).parry = () => {
      parries++;
      return true;
    };

    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });

    // At 0.42s, parry waits and attack is still allowed once timer expires.
    controller.tick(1 / 60);
    expect(parries).toBe(0);
    expect(host.attacks).toBe(1);

    // At 0.39s (<= 0.40s), attack() is held so Kaelen does not cancel his upcoming parry.
    guardState.windupTimer = 0.39;
    runTicks(controller, 20);
    expect(parries).toBe(0);
    expect(host.attacks).toBe(1);

    // At 0.35s (<= 0.36s), parry() fires cleanly and attack() stays suppressed.
    guardState.windupTimer = 0.35;
    controller.tick(1 / 60);
    expect(parries).toBe(1);
    expect(host.attacks).toBe(1);
  });

  it('clamps gentle backpedal at distance 1.20 inside room bounds and uses arriveRadius >= 0.18', () => {
    const host = new FakeHost();
    const roomBounds: Bounds = { minX: -5.85, maxX: 5.85, minZ: -5.85, maxZ: 5.85 };
    host.position = { x: -5.75, y: 0.6, z: 0 };
    host.guards.S00 = [{ x: -4.55, z: 0 }]; // exact distance = 1.20
    (host as AutoplayHost).getBounds = () => roomBounds;

    const navCalls: { x: number; z: number; arriveRadius: number }[] = [];
    const origNavigate = host.navigate.bind(host);
    host.navigate = (x, z, r) => {
      navCalls.push({ x, z, arriveRadius: r });
      return origNavigate(x, z, r);
    };

    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });
    controller.tick(1 / 60);

    expect(navCalls).toHaveLength(1);
    expect(navCalls[0].arriveRadius).toBeGreaterThanOrEqual(0.18);
    expect(navCalls[0].x).toBeGreaterThanOrEqual(roomBounds.minX);
    expect(navCalls[0].x).toBeLessThanOrEqual(roomBounds.maxX);
    expect(navCalls[0].z).toBeGreaterThanOrEqual(roomBounds.minZ);
    expect(navCalls[0].z).toBeLessThanOrEqual(roomBounds.maxZ);
    expect(host.position.x).toBeGreaterThanOrEqual(roomBounds.minX);
  });

  it('resets windowTicks on scene change so previous-room stalls do not carry over', () => {
    const host = new FakeHost();
    host.blocked = true;
    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });

    runTicks(controller, 40);
    expect(controller.getStatus().stuckTicks).toBe(40);

    // Transitioning to a new scene resets the watchdog baseline.
    host.scene = 'OW1';
    host.position = { x: 0, y: 0.6, z: -0.2 };
    host.blocked = false;
    controller.tick(1 / 60);
    expect(controller.getStatus().stuckTicks).toBeLessThanOrEqual(1);
    expect(controller.bugsFound).toHaveLength(0);
  });

  it('waits cleanly at doorway without wall-pushing while exit cooldown is active and dismisses blocking modals', () => {
    const host = new GraphFakeHost();
    host.visited.add('S00');
    host.finishRoom('S00');
    host.scene = 'S00';
    // Already inside doorway approach range of S00 -> OW1 (0, -5.0)
    host.position = { x: 0, y: 0.6, z: -4.4 };
    let cooldownActive = true;
    let dismissed = 0;
    let navigateCalls = 0;
    (host as AutoplayHost).isExitCooldownActive = () => cooldownActive;
    (host as AutoplayHost).dismissBlockingModal = () => {
      dismissed++;
      return true;
    };
    const origNavigate = host.navigate.bind(host);
    host.navigate = (x, z, r) => {
      navigateCalls++;
      return origNavigate(x, z, r);
    };

    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });
    runTicks(controller, 5);
    expect(dismissed).toBe(5);
    expect(navigateCalls).toBe(0);

    cooldownActive = false;
    controller.tick(1 / 60);
    expect(navigateCalls).toBe(1);
  });

  it('clamps slightly out-of-bounds start/goal in findPath instead of returning empty path', () => {
    const walls: ObstacleRect[] = [
      { x: 0, z: -6.2, hx: 6.5, hz: 0.25 },
      { x: 0, z: 6.2, hx: 6.5, hz: 0.25 },
    ];
    const bounds: Bounds = { minX: -5.85, maxX: 5.85, minZ: -5.85, maxZ: 5.85 };
    // Start slightly outside bounds (brushed near doorway wall)
    const path = findPath({ x: 0, z: -6.05 }, { x: 0, z: 2.0 }, walls, bounds);
    expect(path.length).toBeGreaterThan(0);
  });

  it('guides cleanly from (3.4, -2.0) to (0, -17.0) across GH2 -> GH3 without oscillating sideways', () => {
    const host = new GraphFakeHost();
    for (const id of ['S00', 'OW1', 'OW9', 'GH1', 'MZ1']) {
      host.visited.add(id);
      host.finishRoom(id);
    }
    host.inventory.add('ITEM_IRON_NAIL');
    host.solvedPuzzles.add('PUZZLE_MIRROR_LOCK');
    host.visited.add('GH2');
    host.scene = 'GH2';
    // Keep the bot in GH3 once transitioned so we can assert both the transition and destination scene.
    host.guards.GH3 = [{ x: 0, z: -3.0 }];
    host.position = { x: 3.4, y: 0.6, z: -2.0 };
    host.boundsByScene.GH2 = { minX: -17.85, maxX: 17.85, minZ: -17.85, maxZ: 17.85 };
    host.obstaclesByScene.GH2 = [
      ...getRoomPropColliders('GH2'),
      { x: -10.65, z: -18.65, hx: 8.65, hz: 0.65 },
      { x: 10.65, z: -18.65, hx: 8.65, hz: 0.65 },
      { x: -2.65, z: -18.75, hx: 0.65, hz: 0.75 },
      { x: 2.65, z: -18.75, hx: 0.65, hz: 0.75 },
    ];

    const gh2DoorPos = (to: string): { x: number; z: number } | null => {
      const door = (FORTRESS_EXITS.GH2 ?? []).find((d) => d.to === to);
      if (!door) return null;
      return {
        x: door.x >= 4 ? 17.0 : door.x <= -4 ? -17.0 : door.x,
        z: door.z <= -4 ? -17.0 : door.z >= 4 ? 17.0 : door.z,
      };
    };
    const origDoorAt = host.doorAt.bind(host);
    host.doorAt = (sceneId, to) => (sceneId === 'GH2' ? gh2DoorPos(to) : origDoorAt(sceneId, to));

    let prevDir = { x: 0, z: 0 };
    const gh2PathTrace: { x: number; z: number }[] = [{ x: host.position.x, z: host.position.z }];
    const origCheckNavigate = host.navigate.bind(host);
    host.navigate = (tx, tz, arriveRadius, dt = 1 / 60) => {
      if (host.scene !== 'GH2') {
        return origCheckNavigate(tx, tz, arriveRadius);
      }
      const dist = Math.hypot(tx - host.position.x, tz - host.position.z);
      if (dist <= arriveRadius) {
        prevDir = { x: 0, z: 0 };
        return true;
      }
      const obstacles = host.getObstacles();
      if (arriveRadius <= 0.15) {
        const dx = (tx - host.position.x) / dist;
        const dz = (tz - host.position.z) / dist;
        host.setInput(dx, dz);
        prevDir = { x: dx, z: dz };
      } else {
        const path = findPath(
          { x: host.position.x, z: host.position.z },
          { x: tx, z: tz },
          obstacles,
          host.getBounds(),
        );
        const waypoints = path.length > 0 ? path : [{ x: tx, z: tz }];
        const steer = computeSmoothSteering(
          { x: host.position.x, z: host.position.z },
          waypoints,
          prevDir,
          obstacles,
          dt,
        );
        host.setInput(steer.x, steer.z);
        prevDir = { x: steer.x, z: steer.z };
      }
      gh2PathTrace.push({ x: host.position.x, z: host.position.z });

      const gh3Door = gh2DoorPos('GH3')!;
      if (Math.hypot(gh3Door.x - host.position.x, gh3Door.z - host.position.z) <= host.exitTriggerRadius) {
        host.transitions.push('GH2->GH3');
        host.lastExitFrom = 'GH2';
        host.lastExitBlockTicks = 240;
        host.scene = 'GH3';
        host.position = { x: 0, y: 0.6, z: 2.0 };
      }
      return false;
    };

    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign', speedMultiplier: 4 });
    runTicks(controller, 260);

    expect(host.transitions).toContain('GH2->GH3');
    expect(host.scene).toBe('GH3');
    expect(controller.bugsFound).toHaveLength(0);
    expect(controller.getStatus().lastError).toBeNull();

    // Verify no sideways oscillation along X while steering from (3.4, -2.0) to (0, -17.0).
    let lateralSignFlips = 0;
    let lastDxSign = 0;
    for (let i = 1; i < gh2PathTrace.length; i++) {
      const dx = gh2PathTrace[i].x - gh2PathTrace[i - 1].x;
      if (Math.abs(dx) < 1e-3) continue;
      const sign = dx > 0 ? 1 : -1;
      if (lastDxSign !== 0 && sign !== lastDxSign) lateralSignFlips++;
      lastDxSign = sign;
    }
    expect(lateralSignFlips).toBe(0);
    expect(gh2PathTrace[gh2PathTrace.length - 1].z).toBeLessThan(-16.2);
  });

  it('falls through to A* instead of ramming a doorway corner when an obstacle blocks straight-line LOS', () => {
    const host = new GraphFakeHost();
    for (const id of ['S00', 'OW1', 'OW9', 'GH1', 'MZ1']) {
      host.visited.add(id);
      host.finishRoom(id);
    }
    host.inventory.add('ITEM_IRON_NAIL');
    host.solvedPuzzles.add('PUZZLE_MIRROR_LOCK');
    host.visited.add('GH2');
    host.scene = 'GH2';
    // Within doorDist <= approachDist + 0.35 (1.15m) of (0, -17.0), at z = -17.66 behind a corner obstacle.
    host.position = { x: 0.9, y: 0.6, z: -17.66 };
    host.boundsByScene.GH2 = { minX: -17.85, maxX: 17.85, minZ: -17.85, maxZ: 17.85 };
    host.obstaclesByScene.GH2 = [{ x: 0.45, z: -17.35, hx: 0.25, hz: 0.25 }];
    host.doorAt = (sceneId, to) => (sceneId === 'GH2' && to === 'GH3' ? { x: 0, z: -17.0 } : null);

    const navCalls: { x: number; z: number; arriveRadius: number }[] = [];
    const origNavigate = host.navigate.bind(host);
    host.navigate = (x, z, r) => {
      navCalls.push({ x, z, arriveRadius: r });
      return origNavigate(x, z, r);
    };

    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });
    controller.tick(1 / 60);

    expect(navCalls).toHaveLength(1);
    // Must target the A* approach point (0, -16.2) with arriveRadius 0.22 rather than pushing straight into (0, -17.0, 0.1).
    expect(navCalls[0].arriveRadius).toBeCloseTo(0.22, 5);
    expect(navCalls[0].x).toBeCloseTo(0, 2);
    expect(navCalls[0].z).toBeCloseTo(-16.2, 2);
  });

  it('detects HM1-style lateral wall sliding without net goal progress, nudges at 30 ticks, and files P1 at 90 ticks', () => {
    const host = new GraphFakeHost();
    for (const id of CAMPAIGN_ORDER.slice(0, CAMPAIGN_ORDER.indexOf('HM1'))) {
      host.visited.add(id);
      host.finishRoom(id);
    }
    host.scene = 'HM1';
    host.visited.add('HM1');
    host.finishRoom('HM1');
    // Steering toward north door BQ1 (0, -5.0), but sliding laterally +/-0.12m along X at z = -2.0.
    host.position = { x: 0, y: 0.6, z: -2.0 };
    let slideDir = 1;
    host.navigate = () => {
      // Simulate lateral wall slide >= 0.05m per tick while z remains pinned against a wall.
      host.position = { x: slideDir * 0.12, y: 0.6, z: -2.0 };
      slideDir *= -1;
      host.setInput(slideDir, 0);
      return false;
    };

    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });

    runTicks(controller, 35);
    expect(host.nudges).toBeGreaterThan(0);
    expect(controller.getStatus().stuckTicks).toBe(35);

    runTicks(controller, STUCK_TICK_LIMIT - 35);
    expect(controller.bugsFound).toHaveLength(1);
    expect(controller.bugsFound[0].scene).toBe('HM1');
  });

  it('resets watchdog window cleanly when switching currentGoal within the same scene', () => {
    const host = new FakeHost();
    host.blocked = true;
    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });

    runTicks(controller, 45);
    expect(controller.getStatus().stuckTicks).toBe(45);

    // Completing S00's task switches currentGoal from 's00:...' to 'OW1' travel in the same scene.
    host.finishRoom('S00');
    controller.tick(1 / 60);
    expect(controller.getStatus().stuckTicks).toBe(0);
    expect(controller.bugsFound).toHaveLength(0);
  });

  it('re-anchors watchdog cleanly when a teleporting enemy relocates farther away', () => {
    const host = new FakeHost();
    host.position = { x: 0, y: 0.6, z: 0 };
    let wraithPos = { x: 0, z: -2.0 };
    host.nearestGuard = () => ({
      x: wraithPos.x,
      z: wraithPos.z,
      distance: Math.hypot(wraithPos.x - host.position.x, wraithPos.z - host.position.z),
      hp: 120,
      maxHp: 145,
      isGuarding: false,
      telegraphKind: null,
      windupTimer: 0,
    });
    host.navigate = (tx, tz) => {
      const dx = tx - host.position.x;
      const dz = tz - host.position.z;
      const d = Math.hypot(dx, dz) || 1;
      host.position = { x: host.position.x + (dx / d) * 0.2, y: 0.6, z: host.position.z + (dz / d) * 0.2 };
      host.setInput(dx / d, dz / d);
      return false;
    };

    const controller = new AutoplayController(host);
    controller.start({ mode: 'full_campaign' });
    runTicks(controller, 40);

    // Mirror Wraith teleports +8m away on hit while Kaelen chases across open floor.
    wraithPos = { x: 3.5, z: -9.5 };
    controller.tick(1 / 60);
    expect(controller.getStatus().stuckTicks).toBe(0);
    expect(controller.bugsFound).toHaveLength(0);
  });
});
