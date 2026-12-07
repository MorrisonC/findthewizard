/**
 * Deterministic full-game autoplay controller.
 *
 * The controller is the "brain stem" of the hands-free bot: it owns the mode,
 * lifecycle, speed, stuck watchdog and status reporting, and drives the game
 * through a narrow `AutoplayHost` interface so the same logic can be unit
 * tested without a browser.
 *
 * Low-level movement still goes through the proven A* grid pathfinder in
 * `autobattler/Pathfinder.ts`; combat, dialogue and interaction are delegated
 * to the host, which maps them onto the real game systems.
 *
 * Contract (also exposed at `window.__veilkeep.autoplay`):
 *
 *   start({ mode, speedMultiplier })
 *   stop() / pause() / resume()
 *   stepToScene(sceneId) / solveCurrentRoom()
 *   getStatus() -> { running, currentGoal, visitedScenes, solvedPuzzles,
 *                    completedQuests, stuckTicks, lastError }
 *   bugsFound -> AutoplayBug[]
 */

import {
  CAMPAIGN_ORDER,
  SCENE_PLANS,
  isEmptyScenePlan,
  taskDone,
  taskReady,
  type AutoProgressState,
  type AutoTask,
} from '../autobattler/Campaign';
import {
  DEFAULT_BOUNDS,
  doorApproachPoint,
  findPath,
  hasLineOfSight,
  type Bounds,
  type ObstacleRect,
  type Point,
} from '../autobattler/Pathfinder';

// ---------------------------------------------------------------- public API

export type AutoplayMode = 'mvp_slice' | 'full_campaign' | 'pacifist_shadowhand' | 'all_quests';

export interface AutoplayOptions {
  mode?: AutoplayMode;
  speedMultiplier?: number;
}

export interface AutoplayStatus {
  running: boolean;
  currentGoal: string | null;
  visitedScenes: string[];
  solvedPuzzles: string[];
  completedQuests: string[];
  stuckTicks: number;
  lastError: string | null;
}

export interface AutoplayBug {
  id: string;
  severity: 'P1';
  area: 'Navigation/Collider Bug';
  scene: string;
  position: { x: number; y: number; z: number };
  goal: string | null;
  stuckTicks: number;
  detectedAt: string;
  detail: string;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface AutoplayGuardInfo {
  x: number;
  z: number;
  distance: number;
  hp?: number;
  maxHp?: number;
  isGuarding?: boolean;
  isStunned?: boolean;
  telegraphKind?: 'amber_parriable' | 'red_unblockable' | null;
  windupTimer?: number;
  isBossOrElite?: boolean;
  blockedByObstacle?: boolean;
}

/**
 * Everything the controller needs from the game. Implemented once in `main.ts`;
 * faked wholesale in the unit tests.
 */
export interface AutoplayHost {
  getSceneId(): string;
  getPosition(): Vec3Like;
  getState(): AutoProgressState;
  getObstacles(): readonly ObstacleRect[];

  /** BFS route through the door graph, honouring story gates. */
  planRoute(from: string, to: string): string[] | null;
  doorAt(sceneId: string, to: string): { x: number; z: number } | null;
  sceneExists(sceneId: string): boolean;

  setInput(x: number, z: number): void;
  /** Current steering vector; zero means the bot is standing on purpose. */
  getInput?(): { x: number; z: number };
  /** A* navigation; returns true once within `arriveRadius`. */
  navigate(x: number, z: number, arriveRadius: number, dt: number): boolean;
  interact(): void;
  attack(): void;
  /** Execute a timed Harmonic Parry against an incoming parriable telegraph. */
  parry?(): boolean;
  /** Execute an evasive Shadow Step / dodge roll against an unblockable cleave. */
  dodge?(): boolean;
  /** Shatter a raised enemy guard stance using Echo Bell or Heavy Cleave. */
  breakGuard?(): boolean;
  /** Weave combat skills (Heavy Cleave, Arcane Burst) or heal tonics when appropriate. */
  castCombatSkill?(): boolean;
  /** Smoothly aim player/camera toward the active combat target. */
  faceTarget?(x: number, z: number, dt: number): void;
  /** Automatically invest unspent level-up attribute & talent points. */
  spendProgression?(): void;
  /** Locate an unopened room loot chest when safe to collect. */
  findUnopenedChest?(): { x: number; z: number; distance: number } | null;
  /**
   * Resolve a multi-solution puzzle panel the bot has opened (the game freezes
   * movement behind it). True when an action was taken.
   */
  solveOpenPuzzle?(): boolean;
  /** Dismiss any non-puzzle blocking UI modal before running AI steering. */
  dismissBlockingModal?(): boolean;
  /** True while an exit cooldown prevents immediate room transition. */
  isExitCooldownActive?(): boolean;

  nearestGuard(): AutoplayGuardInfo | null;
  hasDialogue(): boolean;
  /** True while a modal/pause screen freezes player movement. */
  isInputBlocked?(): boolean;
  advanceDialogue(dt: number): void;

  /** Fire a traversal brand (wall leap, air dash, ...). False if unavailable. */
  castMovementBrand(brand: string): boolean;

  isEndingOpen(): boolean;
  showEnding(): void;
  /** Dismiss the finale so a fresh autoplay run can start cleanly. */
  closeEnding(): void;
  markCleared(sceneId: string): void;
  /** Record that the bot has physically entered this room. */
  markVisited(sceneId: string): void;

  /** Capsule sweep between two points; false when the segment is obstructed. */
  probeClearance(from: Vec3Like, to: Vec3Like): boolean;

  /** Drop the current path and slide sideways for a moment. */
  nudge(): void;
  getBounds?(): Bounds;
  setSpeedMultiplier(multiplier: number): void;
  /** Optional hook fired whenever the controller starts or stops. */
  onLifecycleChange?(running: boolean): void;
  toast(message: string): void;
  questState(): { active: string[]; completed: string[]; total: number };
}

// ----------------------------------------------------------------- constants

/** The opening slice chain named in the Phase-2 brief. */
export const MVP_ORDER: readonly string[] = ['S00', 'OW1', 'GH1', 'GH2', 'GH3', 'SQ1'];

/**
 * Traversal brands in the order the bot tries them when a straight path is
 * blocked. The host decides whether the brand is owned and whether the current
 * room actually responds to it.
 */
export const MOVEMENT_BRANDS: readonly string[] = [
  'ABILITY_WALL_LEAP',
  'ABILITY_AIR_DASH',
  'ABILITY_GRAV_INVERSION',
  'ABILITY_MIRROR_PHASE',
  'ABILITY_STARLIGHT_DASH',
];

/** Consecutive ticks of sub-5cm travel before the watchdog files a P1. */
export const STUCK_TICK_LIMIT = 90;
/** Displacement that counts as "actually moved" across the watchdog window. */
export const STUCK_EPSILON_METERS = 0.05;

const MODES: readonly AutoplayMode[] = ['mvp_slice', 'full_campaign', 'pacifist_shadowhand', 'all_quests'];
const MAX_SPEED_MULTIPLIER = 8;

const distance = (a: Vec3Like, b: Vec3Like): number => Math.hypot(a.x - b.x, a.z - b.z);

// ------------------------------------------------------------------ controller

export class AutoplayController {
  private readonly host: AutoplayHost;

  private isRunning = false;
  private isPaused = false;
  private isFinished = false;
  private mode: AutoplayMode = 'full_campaign';
  private speedMultiplier = 1;

  /** Scene the operator explicitly asked for via `stepToScene`. */
  private forcedScene: string | null = null;
  /** Scene pinned by `solveCurrentRoom`; the bot will not leave until it is done. */
  private focusScene: string | null = null;

  private currentGoal: string | null = null;
  private lastError: string | null = null;

  private windowStart: Vec3Like | null = null;
  private windowTicks = 0;
  private stuckTicksTotal = 0;
  private lastTickScene: string | null = null;
  private lastGoalKey: string | null = null;
  private prevGoalDist: number | null = null;
  private lastGoalDist: number | null = null;

  private readonly skippedTasks = new Set<string>();
  private readonly bugs: AutoplayBug[] = [];
  private readonly bugKeys = new Set<string>();
  private readonly brandLog: { scene: string; brand: string; at: number }[] = [];

  private actionTimer = 0;
  private ticks = 0;

  constructor(host: AutoplayHost) {
    this.host = host;
  }

  // ------------------------------------------------------------- lifecycle

  start(options: AutoplayOptions = {}): boolean {
    const mode = options.mode ?? 'full_campaign';
    if (!MODES.includes(mode)) {
      this.lastError = `bad-mode:${String(mode)}`;
      return false;
    }
    const rawSpeed = options.speedMultiplier ?? 1;
    const speed = Number.isFinite(rawSpeed) ? Math.min(MAX_SPEED_MULTIPLIER, Math.max(1, rawSpeed)) : 1;

    this.mode = mode;
    this.speedMultiplier = speed;
    this.isRunning = true;
    this.isPaused = false;
    this.isFinished = false;
    if (this.host.isEndingOpen()) this.host.closeEnding();
    this.forcedScene = null;
    this.focusScene = null;
    this.currentGoal = null;
    this.lastError = null;
    this.windowStart = this.host.getPosition();
    this.windowTicks = 0;
    this.stuckTicksTotal = 0;
    this.lastTickScene = this.host.getSceneId();
    this.lastGoalKey = null;
    this.prevGoalDist = null;
    this.lastGoalDist = null;
    this.skippedTasks.clear();
    this.brandLog.length = 0;
    this.actionTimer = 0;
    this.ticks = 0;
    this.host.setSpeedMultiplier(speed);
    this.host.onLifecycleChange?.(true);
    this.host.toast(`Autoplay engaged — ${mode.replace(/_/g, ' ')} at ${speed}x.`);
    return true;
  }

  stop(): void {
    if (!this.isRunning && !this.isPaused) return;
    this.isRunning = false;
    this.isPaused = false;
    this.currentGoal = null;
    this.forcedScene = null;
    this.focusScene = null;
    this.host.setInput(0, 0);
    this.host.setSpeedMultiplier(1);
    this.host.onLifecycleChange?.(false);
    this.host.toast('Autoplay disengaged — manual control restored.');
  }

  pause(): boolean {
    if (!this.isRunning || this.isPaused) return false;
    this.isPaused = true;
    this.host.setInput(0, 0);
    return true;
  }

  resume(): boolean {
    if (!this.isRunning || !this.isPaused) return false;
    this.isPaused = false;
    this.windowStart = this.host.getPosition();
    this.windowTicks = 0;
    this.lastGoalKey = null;
    this.prevGoalDist = null;
    this.lastGoalDist = null;
    return true;
  }

  /** Route to a specific room. Returns false for unknown scene ids. */
  stepToScene(sceneId: string): boolean {
    if (!this.host.sceneExists(sceneId)) {
      this.lastError = `unknown-scene:${sceneId}`;
      return false;
    }
    this.forcedScene = sceneId;
    this.focusScene = null;
    this.lastError = null;
    if (!this.isRunning) this.start({ mode: this.mode, speedMultiplier: this.speedMultiplier });
    return true;
  }

  /** Pin the bot to the current room until every task in it is resolved. */
  solveCurrentRoom(): boolean {
    const scene = this.host.getSceneId();
    if (!SCENE_PLANS[scene]) return false;
    this.focusScene = scene;
    this.forcedScene = null;
    if (!this.isRunning) this.start({ mode: this.mode, speedMultiplier: this.speedMultiplier });
    return true;
  }

  // ------------------------------------------------------------------ status

  getStatus(): AutoplayStatus {
    const state = this.host.getState();
    return {
      running: this.isRunning,
      currentGoal: this.currentGoal,
      visitedScenes: [...state.visited],
      solvedPuzzles: [...state.solvedPuzzles],
      completedQuests: this.host.questState().completed,
      stuckTicks: this.windowTicks,
      lastError: this.lastError,
    };
  }

  get bugsFound(): AutoplayBug[] {
    return [...this.bugs];
  }

  get paused(): boolean {
    return this.isPaused;
  }

  get running(): boolean {
    return this.isRunning;
  }

  get finished(): boolean {
    return this.isFinished;
  }

  get modeName(): AutoplayMode {
    return this.mode;
  }

  get speed(): number {
    return this.speedMultiplier;
  }

  get brandsUsed(): { scene: string; brand: string; at: number }[] {
    return [...this.brandLog];
  }

  // -------------------------------------------------------------------- tick

  tick(dt: number): void {
    if (!this.isRunning || this.isPaused || dt <= 0) return;
    this.ticks++;

    if (this.host.isEndingOpen()) {
      this.finish('ending already open');
      return;
    }
    this.host.dismissBlockingModal?.();
    if (this.host.solveOpenPuzzle?.()) {
      this.lastError = null;
      this.sampleWatchdog(false);
      this.idle();
      return;
    }

    const scene = this.host.getSceneId();
    if (scene !== this.lastTickScene) {
      this.lastTickScene = scene;
      this.windowStart = this.host.getPosition();
      this.windowTicks = 0;
      this.lastGoalKey = null;
      this.prevGoalDist = null;
      this.lastGoalDist = null;
    }

    if (this.host.hasDialogue()) {
      this.sampleWatchdog(false);
      this.host.advanceDialogue(dt * this.speedMultiplier);
      return;
    }

    const state = this.host.getState();
    this.host.markVisited(scene);
    this.host.spendProgression?.();
    const guard = this.host.nearestGuard();
    const pacifist = this.mode === 'pacifist_shadowhand';

    // A room is "cleared" for campaign purposes once nothing hostile remains,
    // or immediately on entry for empty-task optional/corridor scenes (MZ1,
    // OW9, RC9, JC1, WR1, etc.) so ambient guards never stall campaign routing.
    if (!guard || isEmptyScenePlan(scene)) this.host.markCleared(scene);

    const pending = this.selectTask(scene, state);

    // Combat outranks chores, except in ghost mode where guards are evaded.
    if (guard && !pacifist && (pending?.kind === 'clear' || guard.distance < 3.4)) {
      this.currentGoal = pending?.kind === 'clear' ? pending.id : `guard:${scene}`;
      this.combat(guard, dt);
      return;
    }

    if (pending) {
      this.currentGoal = pending.id;
      this.runTask(pending, state, dt);
      return;
    }

    // Loot any nearby unopened room chest before departing a cleared room.
    const chest = this.host.findUnopenedChest?.();
    if (chest && this.ensureReachable(chest.x, chest.z)) {
      this.currentGoal = `chest:${scene}`;
      const arrivedChest = this.host.navigate(chest.x, chest.z, 1.35, dt);
      if (arrivedChest || chest.distance <= 1.85) {
        this.sampleWatchdog(false);
        this.idle();
        this.actionTimer -= dt * this.speedMultiplier;
        if (this.actionTimer <= 0) {
          this.actionTimer = 0.45;
          this.host.interact();
        }
      } else {
        this.sampleWatchdog(true, chest);
      }
      return;
    }

    this.travel(state, dt);
  }

  // ------------------------------------------------------------------ tasks

  /**
   * First unfinished task in the room. `pacifist_shadowhand` treats lethal
   * clear-tasks as satisfied by evasion, so the run never raises a blade.
   */
  private selectTask(scene: string, state: AutoProgressState): AutoTask | null {
    const plan = SCENE_PLANS[scene];
    if (!plan) return null;
    for (const task of plan.tasks) {
      if (taskDone(task, scene, state)) continue;
      if (this.mode === 'pacifist_shadowhand' && task.kind === 'clear') {
        this.skippedTasks.add(task.id);
        continue;
      }
      if (this.skippedTasks.has(task.id)) continue;
      return task;
    }
    return null;
  }

  private runTask(task: AutoTask, state: AutoProgressState, dt: number): void {
    // A multi-solution puzzle panel freezes movement: operate it, don't steer into it.
    if (this.host.solveOpenPuzzle?.()) {
      this.lastError = null;
      this.sampleWatchdog(false);
      this.idle();
      return;
    }
    if (!taskReady(task, state)) {
      this.lastError = `blocked:${task.id}`;
      this.idle();
      return;
    }
    if (task.kind === 'clear') {
      this.host.markCleared(this.host.getSceneId());
      return;
    }
    if (typeof task.x !== 'number' || typeof task.z !== 'number') {
      this.lastError = `no-position:${task.id}`;
      this.idle();
      return;
    }

    if (!this.ensureReachable(task.x, task.z)) return;

    const arrived = this.host.navigate(task.x, task.z, 0.6, dt);
    if (!arrived) {
      // Props such as the mirror and relativity anchor sit on the task point,
      // so the 0.6 m arrival ring can be unreachable even though the prop is
      // already inside interaction range. Stand and interact instead of
      // grinding against it forever (and filing a false navigation P1).
      const here = this.host.getPosition();
      const nearTask = Math.hypot(task.x - here.x, task.z - here.z) <= 1.0;
      if (nearTask) {
        this.sampleWatchdog(false);
        this.idle();
        this.actionTimer -= dt * this.speedMultiplier;
        if (this.actionTimer <= 0) {
          this.actionTimer = 0.55;
          this.host.interact();
        }
        return;
      }
      this.sampleWatchdog(true, { x: task.x, z: task.z });
      return;
    }
    this.sampleWatchdog(false);
    this.lastError = null;

    this.idle();
    this.actionTimer -= dt * this.speedMultiplier;
    if (this.actionTimer <= 0) {
      this.actionTimer = 0.55;
      this.host.interact();
    }
  }

  private combat(guard: AutoplayGuardInfo, dt: number): void {
    this.host.faceTarget?.(guard.x, guard.z, dt);

    // Steer around obstacles rather than swinging blindly into a wall.
    if (guard.blockedByObstacle) {
      this.sampleWatchdog(true, guard);
      this.host.navigate(guard.x, guard.z, 0.45, dt);
      return;
    }

    // 1. Active defensive reaction against enemy telegraphs (Parry / Dodge)
    if (guard.windupTimer && guard.windupTimer > 0 && guard.distance <= 1.98) {
      if (guard.telegraphKind === 'red_unblockable' && guard.windupTimer <= 0.44) {
        if (this.host.dodge?.()) {
          this.sampleWatchdog(false);
          this.idle();
          this.actionTimer = 0.22;
          return;
        }
      } else if (guard.telegraphKind !== 'red_unblockable' && guard.windupTimer <= 0.36) {
        if (this.host.parry?.()) {
          this.sampleWatchdog(false);
          this.idle();
          this.actionTimer = 0.18;
          return;
        }
      }
    }

    // 2. Keep clean dueling spacing (~1.38m–1.65m) so the camera frames the enemy
    // without clipping into their chest mesh in FP view.
    if (guard.distance > 1.65) {
      this.sampleWatchdog(true, guard);
      this.host.navigate(guard.x, guard.z, 1.42, dt);
      return;
    }
    if (guard.distance < 1.38) {
      const here = this.host.getPosition();
      const dx = here.x - guard.x;
      const dz = here.z - guard.z;
      const len = Math.hypot(dx, dz);
      const ux = len > 0.001 ? dx / len : 0;
      const uz = len > 0.001 ? dz / len : 1;
      const bounds = this.host.getBounds?.() ?? DEFAULT_BOUNDS;
      const targetX = Math.max(bounds.minX, Math.min(bounds.maxX, here.x + ux * 0.35));
      const targetZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, here.z + uz * 0.35));
      this.sampleWatchdog(false);
      this.host.navigate(targetX, targetZ, 0.22, dt);
      return;
    }
    // Standing still inside melee range to duel is not a navigation stall.
    this.sampleWatchdog(false);
    this.idle();

    // 3. Shatter enemy guard stance immediately with Echo Bell or Heavy Cleave
    if (guard.isGuarding && this.host.breakGuard?.()) {
      this.actionTimer = 0.28;
      return;
    }

    // 4. Weave skills / tonics and fluid 3-hit melee combos (hold attack while enemy windup is imminent)
    const holdingForTelegraph =
      !!guard.windupTimer &&
      guard.windupTimer > 0 &&
      guard.windupTimer <= 0.40 &&
      guard.distance <= 1.98;
    this.actionTimer -= dt * this.speedMultiplier;
    if (!holdingForTelegraph && guard.distance <= 1.65 && this.actionTimer <= 0) {
      if ((guard.isStunned || guard.isBossOrElite) && this.host.castCombatSkill?.()) {
        this.actionTimer = 0.32;
        return;
      }
      this.actionTimer = 0.26;
      this.host.attack();
    }
  }

  // ----------------------------------------------------------------- travel

  private travel(state: AutoProgressState, dt: number): void {
    const scene = this.host.getSceneId();

    // Release pins before choosing a destination, so finishing a room does not
    // look like "standing on the goal" and end the run early.
    if (this.focusScene && this.planDone(this.focusScene, state)) this.focusScene = null;
    if (this.forcedScene === scene) this.forcedScene = null;

    const destination = this.forcedScene ?? this.focusScene ?? this.nextGoalScene(state, scene);
    if (!destination) {
      this.finish('all campaign work complete');
      return;
    }
    if (destination === scene) {
      // Pinned to this room with nothing left to do in it.
      this.currentGoal = scene;
      this.idle();
      return;
    }

    this.currentGoal = destination;
    const route = this.host.planRoute(scene, destination);
    if (!route || route.length < 2) {
      this.lastError = `no-route:${scene}->${destination}`;
      this.idle();
      return;
    }
    const nextScene = route[1];
    const door = this.host.doorAt(scene, nextScene);
    if (!door) {
      this.lastError = `no-door:${scene}->${nextScene}`;
      this.idle();
      return;
    }

    const approach = doorApproachPoint(door, { x: 0, z: 0 }, 0.8);
    const here = this.host.getPosition();
    const doorDist = Math.hypot(door.x - here.x, door.z - here.z);
    const approachDist = Math.hypot(door.x - approach.x, door.z - approach.z);

    const obstacles = this.host.getObstacles();
    const hasDirectDoorSight =
      hasLineOfSight({ x: here.x, z: here.z }, door, obstacles) &&
      this.isWalkableTo(door.x, door.z);

    // Once already inside the doorway staging zone with straight-line clearance,
    // push straight into the trigger instead of turning backward toward
    // `approach` (prevents doorway oscillation while waiting out exit
    // cooldowns in single-exit rooms). When an obstacle blocks direct approach,
    // fall through to A* pathfinding around it instead of ramming a corner.
    if (doorDist <= approachDist + 0.35 && hasDirectDoorSight) {
      this.lastError = null;
      this.sampleWatchdog(false);
      if (this.host.isExitCooldownActive?.()) {
        this.idle();
        return;
      }
      this.host.navigate(door.x, door.z, 0.1, dt);
      return;
    }

    let targetApproach = approach;
    if (!this.isWalkableTo(targetApproach.x, targetApproach.z)) {
      const deeper = doorApproachPoint(door, { x: 0, z: 0 }, 1.25);
      if (this.isWalkableTo(deeper.x, deeper.z)) {
        targetApproach = deeper;
      } else if (!this.ensureReachable(approach.x, approach.z)) {
        return;
      }
    }

    const arrived = this.host.navigate(targetApproach.x, targetApproach.z, 0.22, dt);
    this.sampleWatchdog(!arrived, targetApproach);
    if (arrived) {
      this.lastError = null;
      if (this.host.isExitCooldownActive?.()) {
        this.sampleWatchdog(false);
        this.idle();
        return;
      }
      // Door triggers sit inside the wall collider; nudge into it directly when clear,
      // otherwise steer around remaining obstacles via A*.
      if (hasDirectDoorSight || !this.isWalkableTo(door.x, door.z)) {
        this.host.navigate(door.x, door.z, 0.1, dt);
      } else {
        this.host.navigate(door.x, door.z, 0.22, dt);
      }
    }
  }

  // ------------------------------------------------------------------ goals

  private allowedOrder(): readonly string[] {
    return this.mode === 'mvp_slice' ? MVP_ORDER : CAMPAIGN_ORDER;
  }

  private planDone(scene: string, state: AutoProgressState): boolean {
    const plan = SCENE_PLANS[scene];
    if (!plan) return true;
    return plan.tasks.every((task) => taskDone(task, scene, state) || this.skippedTasks.has(task.id));
  }

  /**
   * Picks the first unvisited or unfinished scene that is currently reachable
   * from `currentScene`. Skipping gated scenes (e.g. when entering MZ1 early
   * or skipping lethal key-holders in pacifist mode) prevents routing stalls
   * while letting the bot collect prerequisites and return later.
   */
  private nextGoalScene(state: AutoProgressState, currentScene: string): string | null {
    let fallback: string | null = null;
    for (const sceneId of this.allowedOrder()) {
      const needsWork = !state.visited.has(sceneId) || !this.planDone(sceneId, state);
      if (!needsWork) continue;
      if (sceneId === currentScene) return sceneId;
      const route = this.host.planRoute(currentScene, sceneId);
      if (route && route.length >= 2) return sceneId;
      if (!fallback) fallback = sceneId;
    }
    return fallback;
  }

  /** `all_quests` keeps hunting until the journal itself is empty. */
  private questsOutstanding(): number {
    return this.host.questState().active.length;
  }

  private finish(reason: string): void {
    if (this.isFinished) return;
    this.isFinished = true;
    this.isRunning = false;
    this.currentGoal = null;
    this.host.setInput(0, 0);
    this.host.setSpeedMultiplier(1);
    if (this.mode === 'all_quests' && this.questsOutstanding() > 0) {
      this.lastError = `quests-remaining:${this.questsOutstanding()}`;
    }
    if (!this.host.isEndingOpen()) this.host.showEnding();
    this.host.toast(`Autoplay complete — ${reason}.`);
  }

  // --------------------------------------------------------- traversal brands

  private isWalkableTo(x: number, z: number): boolean {
    const from = this.host.getPosition();
    if (Math.hypot(x - from.x, z - from.z) <= 0.35) return true;
    const bounds = this.host.getBounds?.() ?? DEFAULT_BOUNDS;
    return findPath({ x: from.x, z: from.z }, { x, z }, this.host.getObstacles(), bounds).length > 0;
  }

  /**
   * Returns false when the target is unreachable on foot and no owned traversal
   * brand opens the way. Attempting a brand counts as progress for one tick.
   */
  private ensureReachable(x: number, z: number): boolean {
    const from = this.host.getPosition();
    const target: Point = { x, z };
    if (Math.hypot(x - from.x, z - from.z) <= 0.35) return true;

    const bounds = this.host.getBounds?.() ?? DEFAULT_BOUNDS;
    const path = findPath({ x: from.x, z: from.z }, target, this.host.getObstacles(), bounds);
    if (path.length > 0) return true;

    // No walkable route: a ledge, chasm, gravity rune or portcullis is in the way.
    if (this.tryMovementBrand(target)) return true;

    this.lastError = `unreachable:${x.toFixed(2)},${z.toFixed(2)}`;
    this.idle();
    return false;
  }

  private tryMovementBrand(target: Point): boolean {
    const abilities = this.host.getState().abilities;
    for (const brand of MOVEMENT_BRANDS) {
      if (!abilities.has(brand)) continue;
      if (!this.host.castMovementBrand(brand)) continue;
      this.brandLog.push({ scene: this.host.getSceneId(), brand, at: this.ticks });
      return true;
    }
    void target;
    return false;
  }

  // --------------------------------------------------------------- watchdog

  /**
   * Files a P1 when the capsule travels less than 5 cm across 90 consecutive
   * ticks (or slides laterally without net goal progress) while steering.
   */
  private sampleWatchdog(moving: boolean, goalTarget?: Point): void {
    const position = this.host.getPosition();
    const goalDist = goalTarget ? Math.hypot(goalTarget.x - position.x, goalTarget.z - position.z) : null;
    this.lastGoalDist = goalDist;
    const input = this.host.getInput?.();
    const actuallySteering = !input || Math.hypot(input.x, input.z) > 0.01;
    // A lore panel, puzzle modal or dialogue freezes the capsule while the bot
    // is "steering"; that is not a collider bug, so hold the window open.
    if (!moving || !actuallySteering || this.host.isInputBlocked?.()) {
      this.windowStart = position;
      this.windowTicks = 0;
      this.lastGoalKey = this.currentGoal;
      this.prevGoalDist = goalDist;
      return;
    }
    if (!this.windowStart || (this.lastGoalKey !== null && this.currentGoal !== this.lastGoalKey)) {
      this.windowStart = position;
      this.windowTicks = 0;
      this.lastGoalKey = this.currentGoal;
      this.prevGoalDist = goalDist;
      return;
    }
    if (this.lastGoalKey === null) {
      this.lastGoalKey = this.currentGoal;
    }
    if (this.prevGoalDist === null && goalDist !== null) {
      this.prevGoalDist = goalDist;
    }
    if (
      this.prevGoalDist !== null &&
      this.lastGoalDist !== null &&
      this.lastGoalDist - this.prevGoalDist > 1.5
    ) {
      // Target itself relocated/teleported farther away (e.g. Mirror Wraith phasing); re-anchor cleanly.
      this.windowStart = position;
      this.windowTicks = 0;
      this.prevGoalDist = this.lastGoalDist;
      return;
    }
    const goalImproved =
      this.prevGoalDist !== null && this.lastGoalDist !== null
        ? this.prevGoalDist - this.lastGoalDist
        : null;
    const displacement = distance(position, this.windowStart);
    if (
      displacement >= 1.25 ||
      (displacement >= STUCK_EPSILON_METERS && (goalImproved === null || goalImproved >= 0.4))
    ) {
      this.windowStart = position;
      this.windowTicks = 0;
      this.prevGoalDist = this.lastGoalDist;
      return;
    }
    this.windowTicks++;
    if (
      this.windowTicks >= 30 &&
      this.windowTicks % 30 === 0 &&
      this.windowTicks < STUCK_TICK_LIMIT &&
      goalImproved !== null &&
      goalImproved < 0.4
    ) {
      this.host.nudge?.();
    }
    if (this.windowTicks < STUCK_TICK_LIMIT) return;

    this.recordStuckBug(position);
    this.windowStart = position;
    this.windowTicks = 0;
    this.prevGoalDist = this.lastGoalDist;
  }

  private recordStuckBug(position: Vec3Like): void {
    this.stuckTicksTotal++;
    const scene = this.host.getSceneId();
    const goal = this.currentGoal;
    const key = `${scene}:${position.x.toFixed(1)}:${position.z.toFixed(1)}:${goal ?? '-'}`;
    // Re-path regardless of whether this spot was already reported.
    this.host.nudge();
    if (this.bugKeys.has(key)) return;
    this.bugKeys.add(key);

    const bug: AutoplayBug = {
      id: `VK-P1-NAV-${String(this.bugs.length + 1).padStart(3, '0')}`,
      severity: 'P1',
      area: 'Navigation/Collider Bug',
      scene,
      position: {
        x: Number(position.x.toFixed(3)),
        y: Number(position.y.toFixed(3)),
        z: Number(position.z.toFixed(3)),
      },
      goal,
      stuckTicks: STUCK_TICK_LIMIT,
      detectedAt: new Date().toISOString(),
      detail: `Capsule moved < ${STUCK_EPSILON_METERS}m over ${STUCK_TICK_LIMIT} ticks while steering toward ${goal ?? 'travel'}.`,
    };
    this.bugs.push(bug);
    this.lastError = `stuck:${scene}@${bug.position.x},${bug.position.y},${bug.position.z}`;
  }

  // ----------------------------------------------------------------- helpers

  private idle(): void {
    this.host.setInput(0, 0);
  }

  /** Exposed for the HUD: how many watchdog trips have happened this run. */
  get stuckEvents(): number {
    return this.stuckTicksTotal;
  }

  get tickCount(): number {
    return this.ticks;
  }

}
