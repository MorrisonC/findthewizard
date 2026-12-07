import * as THREE from 'three';
import { GameEngine } from './core/Engine';
import { GlobalEventBus } from './core/EventBus';
import { QualityManager } from './core/Quality';
import { AudioManager } from './core/AudioManager';
import { RapierPhysics } from './physics/PhysicsWorld';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { batchStaticRoomMeshes, mergeStaticSubtrees } from './core/MeshBatcher';
import { spawnMainCharacter, type WeaponId } from './character';
import { loadPlayerCharacter } from './character/PlayerCharacter';
import { SoundFX } from './core/SoundFX';
import worldManifest from './data/world_manifest.json';
import itemsData from './data/items.json';
import questsData from './data/quests.json';
import puzzlesData from './data/puzzles.json';
import zonesData from './data/zones.json';
import dialogueData from './data/dialogue.json';
import { FORTRESS_EXITS, doorRequirementsMet } from './data/doorGraph';
import {
  CAMPAIGN_ORDER,
  SCENE_PLANS,
  TOTAL_TASKS,
  completedTaskCount,
  nextGoal,
  nextPendingTask,
  planRoute,
  taskReady,
  type AutoProgressState,
} from './autobattler/Campaign';
import { computeSmoothSteering, doorApproachPoint, findPath, hasLineOfSight, isBlockedAt, type ObstacleRect } from './autobattler/Pathfinder';
import { AutoplayController, type AutoplayHost, type AutoplayMode } from './systems/AutoplayController';
import { QuestPuzzleRuntime } from './systems/QuestPuzzleRuntime';
import { ItemPickupFactory } from './systems/ItemPickupFactory';
import { createContactShadow, EnemyFactory, snapObjectToFloor } from './systems/EnemyFactory';
import { NpcFactory } from './systems/NpcFactory';
import {
  canInteractLineOfSight,
  getRoomPropColliders,
} from './systems/NavigationCollisionSystem';
import { PuzzleFactory } from './systems/PuzzleFactory';
import { DoorFactory } from './systems/DoorFactory';
import { MAX_TONICS, MAX_UPGRADE_RANK, TownEconomy, type EconomySnapshot } from './systems/TownEconomy';
import { TutorialDirector, type TutorialControlGroup, type TutorialSnapshot } from './systems/TutorialDirector';
import { WorldStateManager, type WorldStateSnapshot } from './systems/WorldStateManager';
import {
  ProgressionSystem,
  SHADOWHAND_TALENTS,
  type AttributeKey,
  type ProgressionSnapshot,
  type TalentId,
} from './systems/ProgressionSystem';
import { LootSystem, type LootChestSpec, type LootSnapshot, type OpenChestResult } from './systems/LootSystem';
import {
  QuestChainManager,
  type QuestChainSnapshot,
  type QuestCompletionResult,
} from './systems/QuestChainManager';
import {
  applyBiomePbrMaterials,
  buildBiomeDressing,
  getBiomeForScene,
} from './core/BiomeDressing';
import { AtmosphereFX } from './core/AtmosphereFX';
import {
  createStoryEventDirector,
  type FocalInteractionResult,
  type StoryBeat,
  type StoryDirectorSnapshot,
  type StoryFocalProp,
} from './systems/StoryEventDirector';
import {
  applyMouseLookYaw,
  chooseEnemyTelegraph,
  computeMovementInput,
  getEnemyCombatProfile,
  resolvePlayerStrike,
  ROOM_ENTRY_GRACE_SECONDS,
  STAMINA_COSTS,
  stepSmoothVelocity,
  stepSmoothYaw,
  updateEnemyAwareness,
  type AwarenessStage,
  type EnemyCombatKind,
  type MovementControlStyle,
} from './systems/CombatEncounterEngine';
console.log('⚔️ VEILKEEP Initialized with:');
console.log(`- ${itemsData.length} items`);
console.log(`- ${questsData.length} quests (7 Main, 31 Side, 4 Hidden)`);
console.log(`- ${puzzlesData.length} illusionist puzzles`);
console.log(`- ${zonesData.length} fortress zones`);
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
// ---------- QA runtime error capture ----------
/** Ring buffer of runtime failures, surfaced through __veilkeep.getDiagnostics(). */
const runtimeErrors: string[] = [];
const MAX_RUNTIME_ERRORS = 50;
function describeError(value: unknown): string {
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
function recordRuntimeError(kind: string, value: unknown): void {
  runtimeErrors.push(`[${kind}] ${describeError(value)}`);
  if (runtimeErrors.length > MAX_RUNTIME_ERRORS) runtimeErrors.shift();
}
const nativeConsoleError = console.error.bind(console);
console.error = (...args: unknown[]): void => {
  recordRuntimeError('console.error', args.map(describeError).join(' '));

  nativeConsoleError(...args);

};

window.addEventListener('error', (event) => {

  recordRuntimeError('window.error', event.error ?? event.message);

});

window.addEventListener('unhandledrejection', (event) => {

  recordRuntimeError('unhandledrejection', event.reason);

});

const hudZone = document.getElementById('hud-zone-name');

const hudQuest = document.getElementById('hud-active-quest');

const hpFill = document.querySelector('.bar-fill-hp') as HTMLElement | null;

const hudToast = document.getElementById('hud-toast');

const lowHpOverlay = document.getElementById('hud-lowhp');

const hudInteract = document.getElementById('hud-interact');
const hudInteractText = document.getElementById('hud-interact-text');
const damageContainer = document.getElementById('hud-damage-container');
const staFill = document.querySelector('.bar-fill-sta') as HTMLElement | null;
const fpFill = document.querySelector('.bar-fill-fp') as HTMLElement | null;
const stealthBadge = document.getElementById('hud-stealth-badge');
const questModal = document.getElementById('hud-quest-modal');
const questObjectivesList = document.getElementById('quest-objectives-list');
const questCloseBtn = document.getElementById('quest-close-btn');
const hudQuestCard = document.getElementById('hud-quest-card');

const minimapCanvas = document.getElementById('hud-minimap') as HTMLCanvasElement | null;
const minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
// Dialogue UI Elements
const dialogueModal = document.getElementById('hud-dialogue-modal');
const dialogueSpeaker = document.getElementById('dialogue-speaker');

const dialogueTitle = document.getElementById('dialogue-title');
const dialogueText = document.getElementById('dialogue-text');
const dialogueChoices = document.getElementById('dialogue-choices');
// Inventory UI Elements
const invModal = document.getElementById('hud-inventory-modal');

const invGrid = document.getElementById('inv-grid');

const invDetailsTitle = document.getElementById('inv-details-title');

const invDetailsBody = document.getElementById('inv-details-body');

const invCloseBtn = document.getElementById('inv-close-btn');

// Truth Lens UI

const truthLensOverlay = document.getElementById('hud-truth-lens');

const parryBadge = document.getElementById('hud-parry-badge');

// Lore Archival UI Elements

const loreModal = document.getElementById('hud-lore-modal');

const loreModalTitle = document.getElementById('lore-modal-title');

const loreText = document.getElementById('lore-text');

const loreCloseBtn = document.getElementById('lore-close-btn');

// Pause Settings UI Elements

const pauseModal = document.getElementById('hud-pause-modal');

const pauseCloseBtn = document.getElementById('pause-close-btn');

const volMusic = document.getElementById('vol-music') as HTMLInputElement | null;

const btnResume = document.getElementById('btn-resume');

const btnRestartCp = document.getElementById('btn-restart-cp');

// Cartography Map UI Elements

const mapModal = document.getElementById('hud-map-modal');

const mapCloseBtn = document.getElementById('map-close-btn');

const hudMapCard = document.getElementById('hud-map-card');

const hudMapSubtitle = document.getElementById('hud-map-subtitle');

const mapDiscoveryBadge = document.getElementById('map-discovery-badge');

const mapNodesContainer = document.getElementById('map-nodes-container');

const mapDossierTitle = document.getElementById('map-dossier-title');

const mapDossierTag = document.getElementById('map-dossier-tag');

const mapDossierDesc = document.getElementById('map-dossier-desc');

const mapDossierStatus = document.getElementById('map-dossier-status');

const btnFastTravel = document.getElementById('btn-fast-travel') as HTMLButtonElement | null;

// Character & Relic Folio UI Elements

const charModal = document.getElementById('hud-character-modal');

const charCloseBtn = document.getElementById('char-close-btn');

const hudCharCard = document.getElementById('hud-char-card');

const charRelicLoreTitle = document.getElementById('char-relic-lore-title');

const charRelicLoreBody = document.getElementById('char-relic-lore-body');

let isCharFolioOpen = false;

// Audio Toggle Button

const hudAudioBtn = document.getElementById('hud-audio-btn');

const hudAudioLabel = document.getElementById('hud-audio-label');

// Ending Epilogue Modal

const endingModal = document.getElementById('hud-ending-modal');

const endingChoicesGrid = document.getElementById('ending-choices-grid');

const endingEpilogueScroll = document.getElementById('ending-epilogue-scroll');

let isEndingModalOpen = false;

void endingChoicesGrid;

void isEndingModalOpen;

let toastTimer: number | null = null;
let qaParriesLanded = 0;
let qaGuardBreaks = 0;
let qaDodgesTriggered = 0;
let qaMinEngageDist: number | null = null;
let lastModalOpenClass = false;

function syncModalOpenClass(): void {
  const anyModalOpen =
    isMapOpen ||
    isQuestLogOpen ||
    isCharFolioOpen ||
    isInventoryOpen ||
    isLoreOpen ||
    isPaused ||
    isCraftingOpen ||
    isLoreCodexOpen ||
    isStoryModalOpen ||
    isEndingModalOpen ||
    !!activeDialogue ||
    !!puzzlePanel;
  if (anyModalOpen !== lastModalOpenClass) {
    lastModalOpenClass = anyModalOpen;
    document.body.classList.toggle('modal-open', anyModalOpen);
  }
}

function showToast(message: string, duration = 2400): void {

  if (!hudToast) return;

  hudToast.textContent = message;

  hudToast.classList.add('visible');

  if (toastTimer) clearTimeout(toastTimer);

  toastTimer = window.setTimeout(() => {

    hudToast.classList.remove('visible');

    toastTimer = null;

  }, duration);

}

function showInteractPrompt(text: string): void {

  if (!hudInteract || !hudInteractText) return;

  if (activeDialogue || isStoryModalOpen) {
    hudInteract.classList.remove('visible');
    return;
  }

  const hasStoryBeat = !!hudStoryBeat?.classList.contains('visible');
  hudInteract.style.bottom = hasStoryBeat ? '86px' : '';

  hudInteractText.textContent = text;

  hudInteract.classList.add('visible');

}

function hideInteractPrompt(): void {

  if (!hudInteract) return;

  hudInteract.classList.remove('visible');

}

let recentPopupTime = 0;

let recentPopupCount = 0;

function spawnDamagePopup(pos: { x: number; y: number; z: number }, text: string, isCrit = false): void {

  if (!damageContainer) return;

  const now = performance.now();

  if (now - recentPopupTime < 160) {

    recentPopupCount++;

  } else {

    recentPopupCount = 0;

  }

  recentPopupTime = now;

  // Differentiate status banners (COUNTER HIT!, GUARD BROKEN!, etc.) from numeric HP damage

  const isStatus = isCrit || text.includes('!') || !text.includes('HP');

  // Status banners float visibly higher above the character so they never overlap numeric damage

  const heightOffset = isStatus ? 1.45 : 0.82;

  const tempV = new THREE.Vector3(pos.x, pos.y + heightOffset, pos.z);

  tempV.project(engine.activeCamera);

  // Drop popups anchored behind the active camera (a first-person issue when

  // this still projected through the isometric rig).

  if (tempV.z < -1 || tempV.z > 1) return;

  // Apply subtle vertical stacking and horizontal stagger to prevent overlapping popups

  const staggerY = recentPopupCount * 22;

  const jitterX = (Math.random() - 0.5) * 16;

  const x = (tempV.x * 0.5 + 0.5) * window.innerWidth + jitterX;

  const y = Math.max(120, (-(tempV.y * 0.5) + 0.5) * window.innerHeight - staggerY);

  const el = document.createElement('div');

  el.className = `damage-popup ${isStatus ? 'status-popup' : ''}`;

  el.textContent = text;

  el.style.left = `${Math.round(x)}px`;

  el.style.top = `${Math.round(y)}px`;

  if (isStatus) {

    el.style.color = '#fbbf24';

    el.style.fontSize = '18px';

  } else if (isCrit) {

    el.style.color = '#f59e0b';

    el.style.fontSize = '20px';

  }

  damageContainer.appendChild(el);

  setTimeout(() => el.remove(), 850);

}

const FLASH_TARGET_COLOR = new THREE.Color();

function flashMesh(group: THREE.Group, colorHex: number, durationMs = 110): void {
  if (group.userData.__flashTimerId) {
    clearTimeout(group.userData.__flashTimerId as ReturnType<typeof setTimeout>);
  }
  const mats: THREE.MeshStandardMaterial[] = [];
  FLASH_TARGET_COLOR.setHex(colorHex);

  group.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || !node.material) return;
    const nodeMats = Array.isArray(node.material) ? node.material : [node.material];
    for (const rawMat of nodeMats) {
      if (!rawMat || !('emissive' in rawMat)) continue;
      const stdMat = rawMat as THREE.MeshStandardMaterial;
      if (!stdMat.userData.__origEmissiveSaved) {
        stdMat.userData.__origEmissiveSaved = true;
        stdMat.userData.__origEmissive = stdMat.emissive.clone();
        stdMat.userData.__origEmissiveIntensity = stdMat.emissiveIntensity;
      }
      const origEmissive = stdMat.userData.__origEmissive as THREE.Color;
      mats.push(stdMat);
      stdMat.emissive.copy(origEmissive).lerp(FLASH_TARGET_COLOR, 0.35);
      stdMat.emissiveIntensity = 0.08;
    }
  });

  group.userData.__flashTimerId = setTimeout(() => {
    group.userData.__flashTimerId = null;
    for (const mat of mats) {
      if (mat.userData.__origEmissive instanceof THREE.Color) {
        mat.emissive.copy(mat.userData.__origEmissive);
      }
      if (typeof mat.userData.__origEmissiveIntensity === 'number') {
        mat.emissiveIntensity = mat.userData.__origEmissiveIntensity;
      }
    }
  }, Math.min(durationMs, 120));
}
type Spawn = { x: number; y: number; z: number };
type SceneId = 'S00' | 'OW1' | 'GH1' | 'B1' | 'SQ1' | 'GH2' | 'GH3' | 'GH4' | 'HM1' | 'BQ1' | 'AG1' | 'MH1' | 'SAN1' | 'RC1' | 'BT1' | 'CO1' | 'CO3' | 'U1' | 'U2' | 'U3' | 'U4' | 'TR1' | 'TR2' | 'TR3' | 'TR4' | 'AT1' | 'AT2' | 'AT3' | 'AL1' | 'AL2' | 'AL3' | 'PB1' | 'PB2' | 'PB3' | 'PB4' | 'RG1' | 'RG2' | 'RG3' | 'RG4' | 'VR1' | 'VR2' | 'VR3' | 'RS1' | 'RS2' | 'RS3' | 'RS4' | 'RS5' | 'RS6' | 'CR1' | 'MS3' | 'OW9' | 'RC9' | 'JC1' | 'MZ1' | 'WR1';

type GuardState = 'patrol' | 'chase' | 'dead';
interface Guard {

  sceneId: SceneId;
  mesh: THREE.Group;
  hp: number;
  maxHp: number;
  patrol: THREE.Vector3[];
  patrolIndex: number;
  state: GuardState;

  cooldown: number;
  speed: number;
  captain: boolean;
  isWraith?: boolean;
  isVaelorClone?: boolean;

  isHound?: boolean;
  hpBarEl?: HTMLDivElement;
  hpFillEl?: HTMLDivElement;
  hpBarTimer?: number;
  alertEl?: HTMLDivElement;

  detection?: number;
  poise?: number;
  maxPoise?: number;
  poiseRegenTimer?: number;
  isStunned?: boolean;
  stunTimer?: number;
  windupTimer?: number;

  poiseFillEl?: HTMLDivElement;
  mixer?: THREE.AnimationMixer;
  actions?: Record<string, THREE.AnimationAction>;

  currentAction?: string;
  xpReward?: number;
  moonReward?: number;
  archetype?: string;
  awareness?: AwarenessStage;
  combatKind?: EnemyCombatKind;
  isGuarding?: boolean;
  guardTimer?: number;
  consecutiveLightHits?: number;
  attackCount?: number;
  telegraphKind?: 'amber_parriable' | 'red_unblockable';
  telegraphTotal?: number;

}

/**

 * Every hostile instantiated anywhere in the fortress. Scene builders used to

 * keep block-scoped `guard` / `captain` locals (U2/U4/TR1-4/PB1-4/CO1), so

 * those enemies were never ticked or attackable. Every spawner registers here.

 */

const activeGuards: Guard[] = [];

interface ExitTrigger {

  x: number;

  z: number;

  to: SceneId;

  spawn?: Spawn;

  requires: string[];

}

const exits: Record<SceneId, ExitTrigger[]> = FORTRESS_EXITS as unknown as Record<SceneId, ExitTrigger[]>;

// Capsule: half-height 0.45 + radius 0.32 = 0.77 m below centre. Spawning at

// the old 0.6 buried the capsule 0.17 m in the floor, which made Rapier resolve

// penetration instead of horizontal movement (the VK-P1-NAV room-centre stalls).

const PLAYER_CAPSULE_Y = 0.8;

const sceneById = new Map(worldManifest.mvpVerticalSliceScenes.map((scene) => [scene.id as SceneId, scene]));

const sceneSpawn = (id: SceneId): Spawn => {

  const scene = sceneById.get(id)!;

  return { x: scene.spawn[0], y: PLAYER_CAPSULE_Y, z: scene.spawn[2] };

};

let currentSceneId: SceneId = 'S00';

const inventory = new Set<string>();

const solvedPuzzles = new Set<string>();

const discoveredLore = new Set<string>();

let bestCombo = Number(localStorage.getItem('veilkeep.bestCombo') || '0');

// Combo counter

let comboCount = 0;

let comboTimer = 0;

// Retrocausal rewind history (Relativity Cloister)

const positionHistory: { x: number; z: number; t: number }[] = [];

let rewindCooldown = 0;

const abilities = new Set<string>();

const discoveredScenes = new Set<SceneId>(['S00']);

let isMapOpen = false;
let selectedMapSceneId: SceneId = 'S00';
let playerHP = 100;
/** Wayfarer's Rest economy: moons, curios, portable tonics, reputation, and upgrades. */
const townEconomy = new TownEconomy();
const tutorialDirector = new TutorialDirector();
const worldState = new WorldStateManager();
const progressionSystem = new ProgressionSystem();
const lootSystem = new LootSystem();
const questChainManager = new QuestChainManager();
const atmosphereFX = new AtmosphereFX(getBiomeForScene('S00'));
let isAutoplayControllerRunning = false;

let showAllControls = false;
const controlsHintEl = document.getElementById('controls-hint');
const controlsToggleBtn = document.getElementById('controls-toggle-all');
const tutorialCardEl = document.getElementById('hud-tutorial-step');
const tutorialBadgeEl = document.getElementById('tutorial-step-badge');
const tutorialTitleEl = document.getElementById('tutorial-step-title');
const tutorialInstructionEl = document.getElementById('tutorial-step-instruction');
const tutorialSkipBtn = document.getElementById('tutorial-skip-btn');

function getPlayerMaxHp(): number {
  const prog = progressionSystem.getDerivedBonuses();
  const gear = lootSystem.getEquipmentBonuses();
  return townEconomy.maxHp + prog.maxHpFromVit + gear.maxHpBonus;
}

function getTruthLensRadius(): number {
  return 12.0 * progressionSystem.getDerivedBonuses().truthLensRadiusMult;
}

function scaleMoonBounty(baseMoons: number): number {
  if (baseMoons <= 0) return 0;
  return Math.max(1, Math.round(baseMoons * progressionSystem.getDerivedBonuses().moonBountyMult));
}

function syncTutorialUi(): void {
  const step = tutorialDirector.getCurrentStep();
  const autoRunning = autoEnabled || isAutoplayControllerRunning;
  const showCard = !!step && !tutorialDirector.isComplete() && !autoRunning && discoveredScenes.size <= 2;

  if (tutorialCardEl) {
    tutorialCardEl.classList.toggle('visible', showCard);
  }
  document.body.classList.toggle('tutorial-active', showCard);

  if (step && tutorialBadgeEl && tutorialTitleEl && tutorialInstructionEl) {
    tutorialBadgeEl.textContent = `Prologue ${step.stepNumber}/6 · ${step.sceneId}`;
    tutorialTitleEl.textContent = step.title;
    tutorialInstructionEl.textContent = step.instruction;
  }

  if (controlsHintEl) {
    controlsHintEl.classList.toggle('expanded', showAllControls);
    const items = controlsHintEl.querySelectorAll<HTMLElement>('span[data-ctrl-group]');
    items.forEach((el) => {
      const grp = el.dataset.ctrlGroup as TutorialControlGroup | undefined;
      if (!grp) return;
      const isCompactCore = el.dataset.coreCtrl === '1';
      const unlocked =
        showAllControls ||
        (autoRunning && isCompactCore) ||
        (tutorialDirector.isComplete() && isCompactCore) ||
        (isCompactCore &&
          (grp === ('menus' as TutorialControlGroup) || tutorialDirector.isControlUnlocked(grp))) ||
        (step?.stepNumber === 1 && isCompactCore && (grp === 'move' || grp === 'look' || grp === 'interact'));
      el.style.display = unlocked ? '' : 'none';
    });
  }
  if (controlsToggleBtn) {
    controlsToggleBtn.classList.toggle('active', showAllControls);
    controlsToggleBtn.textContent = showAllControls ? '[−]' : '[?]';
  }
}

controlsToggleBtn?.addEventListener('click', () => {
  showAllControls = !showAllControls;
  syncTutorialUi();
});

tutorialSkipBtn?.addEventListener('click', () => {
  tutorialDirector.skipAll();
  syncTutorialUi();
  showToast('Prologue skipped — all Citadel controls unlocked.');
  saveCheckpoint();
});

const ACHIEVEMENT_META: Record<string, { title: string; desc: string; xp: number }> = {
  ACH_FIRST_BLOOD: { title: 'First Blood', desc: 'Fell your first adversary inside Veilkeep.', xp: 20 },
  ACH_QUIET_BLADE: { title: 'Quiet Blade', desc: 'Neutralize 3 threats without taking a human life.', xp: 35 },
  ACH_THIEF_TRADECRAFT: { title: 'Thief Tradecraft', desc: 'Resolve a guarded encounter through non-lethal sabotage.', xp: 35 },
  ACH_PUZZLER: { title: 'Illusion Piercer', desc: 'Solve 3 illusionist puzzles across the fortress.', xp: 30 },
  ACH_MASTER_ILLUSIONIST: { title: 'Master Illusionist', desc: 'Unravel 10 arcane puzzles inside Veilkeep.', xp: 60 },
  ACH_SHARDKEEPER: { title: 'Shardkeeper', desc: 'Recover a fractured Memory Shard.', xp: 30 },
  ACH_DEBT_PAID: { title: 'Debt Paid', desc: 'Fulfill your first Shadowhand contract.', xp: 25 },
  ACH_MASTER_CONTRACTOR: { title: 'Master Contractor', desc: 'Complete 8 contracts across the fortress.', xp: 65 },
  ACH_HARMONIC_PARRY: { title: 'Harmonic Deflection', desc: 'Execute a timed Harmonic Parry in combat.', xp: 25 },
  ACH_DUELIST_MAESTRO: { title: 'Duelist Maestro', desc: 'Land 5 Harmonic Parries against fortress sentinels.', xp: 55 },
  ACH_SHATTERED_GUARD: { title: 'Guard Shatterer', desc: 'Break an enemy guard stance or poise bar.', xp: 30 },
  ACH_PHANTOM_STEP: { title: 'Phantom Step', desc: 'Evade 2 incoming strikes using Shadow Step.', xp: 35 },
  ACH_RELIC_HUNTER: { title: 'Relic Hunter', desc: 'Plunder 2 hidden treasure chests.', xp: 30 },
  ACH_CITADEL_CARTOGRAPHER: { title: 'Citadel Cartographer', desc: 'Explore 10 distinct zones of Veilkeep.', xp: 40 },
  ACH_VEILKEEP_EXPLORER: { title: 'Grand Explorer', desc: 'Chart 25 zones across the illusionist fortress.', xp: 75 },
  ACH_SHADOWHAND_ASCENDANT: { title: 'Shadowhand Ascendant', desc: 'Reach Shadowhand Level 3.', xp: 35 },
  ACH_APEX_SHADOWHAND: { title: 'Apex Shadowhand', desc: 'Reach Shadowhand Level 6.', xp: 70 },
  ACH_BARBICAN_BREAKER: { title: 'Barbican Breaker', desc: 'Overcome Captain Brutus and claim the Wall Leap brand.', xp: 50 },
  ACH_ARCHILLUSIONIST_BANE: { title: "Archillusionist's Bane", desc: 'Shatter Archillusionist Vaelor in the Sanctum.', xp: 100 },
};

const announcedAchievements = new Set<string>();
let isCheckingAchievements = false;

function checkAchievements(): void {
  if (isCheckingAchievements) return;
  isCheckingAchievements = true;
  try {
    questRuntime.recordZoneCount(discoveredScenes.size);
    questRuntime.recordLevelReached(progressionSystem.getSummary().level);
    const current = questRuntime.achievements;
    for (const id of current) {
      if (announcedAchievements.has(id)) continue;
      announcedAchievements.add(id);
      const meta = ACHIEVEMENT_META[id] ?? { title: id.replace(/^ACH_/, '').replace(/_/g, ' '), desc: 'Achievement unlocked.', xp: 25 };
      showToast(`🏆 Achievement Unlocked: ${meta.title} — ${meta.desc} (+${meta.xp} XP)`, 3600);
      progressionSystem.grantXp(meta.xp, `achievement:${id}`);
    }
  } finally {
    isCheckingAchievements = false;
  }
}

function awardPlayerXp(amount: number, reason: string): ReturnType<ProgressionSystem['grantXp']> {
  const res = progressionSystem.grantXp(amount, reason);
  if (res.leveledUp) {
    playerHP = getPlayerMaxHp();
    SoundFX.playPuzzleSolved();
    showToast(
      `LEVEL UP! Shadowhand Lv. ${res.newLevel} (+${res.attributePointsGained} Attr, +${res.talentPointsGained} Talent)`
    );
  }
  checkAchievements();
  updateHUD();
  if (isCharFolioOpen) renderCharacterFolio();
  return res;
}

function handleQuestCompletions(results: QuestCompletionResult[]): void {
  for (const res of results) {
    questRuntime.completeQuest(res.questId);
    for (const itemId of res.itemIds) {
      inventory.add(itemId);
    }
    const moons = scaleMoonBounty(res.moonsReward);
    if (moons > 0) {
      townEconomy.setMoons(townEconomy.moons + moons);
      updateMoonsHud();
    }
    if (res.xpReward > 0) {
      awardPlayerXp(res.xpReward, `quest:${res.questId}`);
    }
    SoundFX.playPuzzleSolved();
    showToast(`Contract Complete: ${res.title} (+${res.xpReward} XP, +${moons} moons)`);
  }
  if (results.length > 0) {
    syncActiveRoomLocks();
  }
}

function syncWorldStateMilestones(puzzleId: string): void {
  worldState.setShardCount(questRuntime.memoryShardCount);
  if (puzzleId === 'PUZZLE_S00_BRAMBLES' || puzzleId === 'PUZ_S00_BRAMBLES') {
    worldState.recordWingCleared('courtyard');
  } else if (puzzleId === 'PUZZLE_TRUE_MIRROR' || puzzleId === 'PUZ_HM1_TRUE_MIRROR') {
    worldState.recordWingCleared('mirror_hall');
  } else if (puzzleId === 'PUZZLE_FEAST_SATIETY' || puzzleId === 'PUZ_BQ1_FEAST') {
    worldState.recordWingCleared('banquet');
  } else if (puzzleId === 'PUZZLE_ARBOREAL_WEAVE' || puzzleId === 'PUZ_AG1_ROOT_WALL') {
    worldState.recordWingCleared('ancient_bough');
  } else if (puzzleId === 'PUZZLE_HOSPITALITY_GAMBIT' || puzzleId === 'PUZ_MH1_KETTLE') {
    worldState.recordWingCleared('witch_hearth');
    worldState.recordAllyRecruited('hazel');
  } else if (puzzleId === 'PUZZLE_CONSTELLATION' || puzzleId === 'PUZ_AT2_CONSTELLATION') {
    worldState.recordWingCleared('astronomy');
    worldState.recordAllyRecruited('maren');
  } else if (puzzleId === 'PUZZLE_ECHO_CHAMBER' || puzzleId === 'PUZ_U3_ECHO' || puzzleId === 'PUZZLE_MIRROR_VAULT') {
    worldState.recordWingCleared('undercrypt');
  } else if (puzzleId === 'PUZZLE_HUNTERS_LIE' || puzzleId === 'PUZ_TR4_CURATOR') {
    worldState.recordWingCleared('trophy_hall');
  } else if (puzzleId === 'PUZZLE_PRISON_ESCAPE' || puzzleId === 'PUZ_PB4_WARDEN') {
    worldState.recordWingCleared('prison_block');
  } else if (puzzleId === 'PUZZLE_UNSTABLE_FORMULA' || puzzleId === 'PUZ_AL3_FORMULA') {
    worldState.recordWingCleared('alchemy_wing');
  }
}

/** Small HUD chip showing moon balance, tonics, curios, and town reputation. */
let moonsChip: HTMLDivElement | null = null;

function updateMoonsHud(): void {
  if (!moonsChip) {
    moonsChip = document.createElement('div');
    moonsChip.id = 'hud-moons';
    moonsChip.style.cssText = 'position:fixed;right:20px;top:112px;padding:6px 10px;background:rgba(15,23,42,.85);border:1px solid rgba(212,175,55,.35);border-radius:8px;font:12px system-ui;color:#d4af37;pointer-events:none;z-index:5;white-space:nowrap';
    document.body.appendChild(moonsChip);
  }
  const tier = townEconomy.getTier();
  moonsChip.textContent = `${townEconomy.moons} moons · Tonics [H]: ${townEconomy.tonics} · Curios: ${townEconomy.curios} · ${tier.name}`;
}

function useVeilTonic(): boolean {
  const maxHp = getPlayerMaxHp();
  if (playerHP >= maxHp) {
    showToast('Health is already full.');
    SoundFX.playLocked();
    return false;
  }
  const res = townEconomy.useTonic(Math.min(playerHP, townEconomy.maxHp - 1));
  if (!res.ok) {
    if (res.reason === 'no_tonics') showToast('No Veil Tonics left — restock at Wayfarer\'s Rest.');
    else if (res.reason === 'full_hp') showToast('Health is already full.');
    SoundFX.playLocked();
    return false;
  }
  const beforeHp = playerHP;
  playerHP = Math.min(maxHp, beforeHp + 45);
  const healedAmount = Math.max(0, Math.round(playerHP - beforeHp));
  updateHUD();
  updateMoonsHud();
  SoundFX.playPickup();
  spawnDamagePopup(playerMesh.position, `+${healedAmount} HP`, true);
  showToast(`Drank Veil Tonic (+${healedAmount} HP, ${townEconomy.tonics} left).`);
  return true;
}

function awardPuzzleEconomy(puzzleId: string): string {
  const aftermathBeats = storyDirector.notifyPuzzleSolved(currentSceneId);
  for (const beat of aftermathBeats) dispatchStoryBeat(beat);
  tutorialDirector.notifyEvent('puzzle_solved', puzzleId);
  syncTutorialUi();
  handleQuestCompletions(questChainManager.notifyPuzzleSolved(puzzleId));
  syncWorldStateMilestones(puzzleId);
  syncActiveRoomLocks();
  awardPlayerXp(45, `puzzle:${puzzleId}`);
  const bonus = townEconomy.awardPuzzleBounty(puzzleId);
  if (!bonus.awarded) return '';
  const extraMoons = Math.max(0, scaleMoonBounty(bonus.moons) - bonus.moons);
  if (extraMoons > 0) townEconomy.setMoons(townEconomy.moons + extraMoons);
  updateMoonsHud();
  return ` (+${bonus.moons + extraMoons} moons, +${bonus.curios} curio, +45 XP)`;
}

updateMoonsHud();

// ---------- Real-Time Story Event Director & Bespoke Room Centerpieces ----------
const storyDirector = createStoryEventDirector();
const storyPropModelCache = new Map<string, Promise<THREE.Group | null>>();
interface MountedStoryFocalProp {
  group: THREE.Group;
  prop: StoryFocalProp;
  pointLight: THREE.PointLight;
  baseY: number;
  resolved: boolean;
}
const roomStoryFocalProps = new Map<SceneId, MountedStoryFocalProp>();
let isStoryModalOpen = false;
let activeStoryModalSceneId: SceneId | null = null;
let storyBannerTimer: number | null = null;
let storyAnimTime = 0;

const hudStoryBeat = document.getElementById('hud-story-beat');
const storyBeatSpeakerEl = document.getElementById('story-beat-speaker');
const storyBeatProgressEl = document.getElementById('story-beat-progress');
const storyBeatTextEl = document.getElementById('story-beat-text');
const storyFocalModal = document.getElementById('story-focal-modal');
const storyFocalTagEl = document.getElementById('story-focal-tag');
const storyFocalTitleEl = document.getElementById('story-focal-title');
const storyFocalPurposeEl = document.getElementById('story-focal-purpose');
const storyFocalInspectEl = document.getElementById('story-focal-inspect');
const storyFocalChoicesEl = document.getElementById('story-focal-choices');
const storyModalCloseBtn = document.getElementById('story-modal-close');
const storyModalCloseXBtn = document.getElementById('story-focal-close-x');
const dialogueCloseBtn = document.getElementById('dialogue-close-btn');
const btnToggleControlStyle = document.getElementById('btn-toggle-control-style');

function hideStoryBanner(): void {
  if (storyBannerTimer !== null) {
    window.clearTimeout(storyBannerTimer);
    storyBannerTimer = null;
  }
  if (hudStoryBeat) hudStoryBeat.classList.remove('visible');
  if (storyBeatTextEl) storyBeatTextEl.textContent = '';
}

function showStoryBanner(speaker: string, text: string): void {
  if (!hudStoryBeat || !storyBeatSpeakerEl || !storyBeatTextEl) return;
  const progress = storyDirector.getProgress();
  storyBeatSpeakerEl.textContent = speaker;
  if (storyBeatProgressEl) {
    storyBeatProgressEl.textContent = `Chronicle ${progress.resolvedRooms.length}/${progress.totalRooms}`;
  }
  storyBeatTextEl.textContent = text;
  hudStoryBeat.classList.add('visible');
  if (storyBannerTimer !== null) window.clearTimeout(storyBannerTimer);
  storyBannerTimer = window.setTimeout(() => {
    hudStoryBeat.classList.remove('visible');
    storyBannerTimer = null;
  }, 6500);
}

function dispatchStoryBeat(beat: StoryBeat): void {
  showStoryBanner(beat.speaker, beat.text);
  switch (beat.sfx) {
    case 'chime':
    case 'pickup':
      SoundFX.playPickup();
      break;
    case 'bell':
      SoundFX.playEchoBell();
      break;
    case 'gravity':
      SoundFX.playGravityFlip();
      break;
    case 'shatter':
      SoundFX.playGlassShatter();
      break;
    case 'whisper':
      SoundFX.playDialogueNext();
      break;
  }
  if (beat.cameraPulse > 0) {
    cameraShake = Math.max(cameraShake, beat.cameraPulse * 0.6);
  }
}

function preBatchPropPrototype(root: THREE.Group): THREE.Group {
  batchStaticRoomMeshes(root, {
    skipNamePattern: /^(Orrery_|Jester_Orb_|Chest_Lid)/i,
  });
  root.traverse((n) => {
    if (n instanceof THREE.Mesh) {
      if (n.geometry) n.geometry.userData.sharedResource = true;
      if (Array.isArray(n.material)) n.material.forEach((m) => (m.userData.sharedResource = true));
      else if (n.material) n.material.userData.sharedResource = true;
    }
  });
  return root;
}

function loadStoryPropTemplate(modelPath: string): Promise<THREE.Group | null> {
  const normalized = modelPath.replace(/^\//, '');
  let cached = storyPropModelCache.get(normalized);
  if (!cached) {
    cached = gltfLoader
      .loadAsync(normalized)
      .then((gltf) => preBatchPropPrototype(gltf.scene))
      .catch((err) => {
        console.error(`[veilkeep] Failed to load story prop "${normalized}":`, err);
        return null;
      });
    storyPropModelCache.set(normalized, cached);
  }
  return cached;
}

function ensureRoomStoryFocalProp(id: SceneId, roomGroup: THREE.Group): void {
  const script = storyDirector.getScript(id);
  if (!script) return;
  const isResolved = storyDirector.isRoomResolved(id);
  const existing = roomStoryFocalProps.get(id);
  if (existing) {
    if (existing.group.parent !== roomGroup) roomGroup.add(existing.group);
    existing.resolved = isResolved;
    existing.pointLight.intensity = isResolved ? 1.85 : 0.9;
    return;
  }

  const focal = script.focalProp;
  const anchor = new THREE.Group();
  anchor.name = `StoryFocalProp_${id}`;
  anchor.userData.dynamic = true;
  anchor.userData.interactive = true;
  anchor.userData.storyFocalPropId = focal.id;
  anchor.position.set(focal.position[0], focal.position[1], focal.position[2]);

  const accentColor = new THREE.Color(focal.accentColor || '#d4af37');
  const pointLight = new THREE.PointLight(accentColor, isResolved ? 1.85 : 0.9, 6.5);
  pointLight.position.set(0, 1.5, 0);
  anchor.add(pointLight);
  roomGroup.add(anchor);

  const entry: MountedStoryFocalProp = {
    group: anchor,
    prop: focal,
    pointLight,
    baseY: focal.position[1],
    resolved: isResolved,
  };
  roomStoryFocalProps.set(id, entry);

  void loadStoryPropTemplate(focal.model).then((template) => {
    if (!template) return;
    const instance = SkeletonUtils.clone(template) as THREE.Group;
    instance.scale.setScalar(focal.scale || 1);
    instance.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(instance);
    if (Number.isFinite(box.min.y)) {
      instance.position.y -= box.min.y;
    }
    instance.traverse((node) => {
      node.userData.dynamic = true;
      node.userData.interactive = true;
      if (node instanceof THREE.Mesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    anchor.add(instance);
  });
}

function applyRoomStoryMood(id: SceneId): void {
  const script = storyDirector.getScript(id);
  const skyMood = worldState.getSkyMood();
  if (engine.scene.fog instanceof THREE.FogExp2) {
    if (script?.ambientMood) {
      const roomCol = new THREE.Color(script.ambientMood.fogHex);
      const actCol = new THREE.Color(skyMood.fogHex);
      roomCol.lerp(actCol, 0.28);
      engine.scene.fog.color.copy(roomCol);
      const gentleDensity = Math.max(0.006, Math.min(0.014, script.ambientMood.fogDensity * 0.55));
      engine.scene.fog.density = gentleDensity;
    } else {
      engine.scene.fog.color.set(skyMood.fogHex);
      engine.scene.fog.density = Math.max(0.006, Math.min(0.014, skyMood.fogDensity * 0.55));
    }
  }
}

type ModalName =
  | 'pause'
  | 'map'
  | 'questLog'
  | 'charFolio'
  | 'inventory'
  | 'lore'
  | 'dialogue'
  | 'storyFocal'
  | 'crafting'
  | 'loreCodex'
  | 'ending';

function closeAllModals(except?: ModalName): void {
  if (except !== 'pause' && isPaused) {
    isPaused = false;
    pauseModal?.classList.remove('visible');
  }
  if (except !== 'map' && isMapOpen) {
    isMapOpen = false;
    mapModal?.classList.remove('visible');
  }
  if (except !== 'questLog' && isQuestLogOpen) {
    isQuestLogOpen = false;
    questModal?.classList.remove('visible');
  }
  if (except !== 'charFolio' && isCharFolioOpen) {
    isCharFolioOpen = false;
    if (charModal) charModal.style.display = 'none';
  }
  if (except !== 'inventory' && isInventoryOpen) {
    isInventoryOpen = false;
    invModal?.classList.remove('visible');
  }
  if (except !== 'lore' && isLoreOpen) {
    closeLore();
  }
  if (except !== 'dialogue' && activeDialogue) {
    closeDialogue();
  }
  if (except !== 'storyFocal' && isStoryModalOpen) {
    closeStoryFocalModal();
  }
  if (except !== 'crafting' && isCraftingOpen) {
    isCraftingOpen = false;
    document.getElementById('hud-crafting-modal')?.classList.remove('visible');
  }
  if (except !== 'loreCodex' && isLoreCodexOpen) {
    isLoreCodexOpen = false;
    document.getElementById('hud-lore-codex-modal')?.classList.remove('visible');
  }
  if (except !== 'ending' && isEndingModalOpen) {
    closeEndingModal();
  }
  syncModalOpenClass();
}

function closeStoryFocalModal(): void {
  if (!isStoryModalOpen) return;
  isStoryModalOpen = false;
  activeStoryModalSceneId = null;
  if (storyFocalModal) storyFocalModal.classList.remove('open');
}

function resolveRoomStoryChoice(sceneId: SceneId, choice: 'A' | 'B'): FocalInteractionResult {
  const script = storyDirector.getScript(sceneId);
  const res = storyDirector.triggerFocalInteraction(sceneId, choice);
  if (!res.ok) {
    closeStoryFocalModal();
    return res;
  }

  if (res.beat) {
    dispatchStoryBeat(res.beat);
  }
  if (res.choiceResult && script) {
    awardConviction(res.choiceResult.conviction, 1, `story:${sceneId}`);
    const moons = scaleMoonBounty(res.choiceResult.moons);
    townEconomy.setMoons(townEconomy.moons + moons);
    updateMoonsHud();
    awardPlayerXp(35, `story:${sceneId}`);
    SoundFX.playPickup();
    showStoryBanner(
      `${script.storyInteraction.title} · ${res.choiceResult.conviction.toUpperCase()} +1`,
      res.choiceResult.outcomeText,
    );
    showToast(`${script.storyInteraction.title} (+${moons} moons, +35 XP, +1 ${res.choiceResult.conviction})`);
  }

  const focalEntry = roomStoryFocalProps.get(sceneId);
  if (focalEntry) {
    focalEntry.resolved = true;
    focalEntry.pointLight.intensity = 1.85;
  }

  closeStoryFocalModal();
  saveCheckpoint();
  return res;
}

function openStoryFocalModal(sceneId: SceneId): void {
  const script = storyDirector.getScript(sceneId);
  if (!script || !storyFocalModal || !storyFocalTitleEl || !storyFocalPurposeEl || !storyFocalInspectEl || !storyFocalChoicesEl) {
    return;
  }
  closeAllModals('storyFocal');
  const interaction = script.storyInteraction;
  isStoryModalOpen = true;
  activeStoryModalSceneId = sceneId;
  hideInteractPrompt();
  if (storyFocalTagEl) storyFocalTagEl.textContent = `${script.wing} · ${script.focalProp.label}`;
  storyFocalTitleEl.textContent = interaction.title;
  storyFocalPurposeEl.textContent = script.purpose;
  storyFocalInspectEl.textContent = interaction.inspectText;
  storyFocalChoicesEl.innerHTML = '';

  const resolved = storyDirector.isRoomResolved(sceneId);
  if (resolved) {
    const snap = storyDirector.serialize();
    const chosenKey = snap.resolvedChoices[sceneId];
    const chosen = chosenKey === 'B' ? interaction.choiceB : interaction.choiceA;
    const entryBox = document.createElement('div');
    entryBox.className = 'story-focal-inspect';
    entryBox.style.borderColor = 'rgba(212, 175, 55, 0.5)';
    entryBox.innerHTML = `<strong style="color:#d4af37;display:block;margin-bottom:4px;">Chronicle Entry Recorded (${chosen.conviction.toUpperCase()})</strong>${chosen.outcomeText}`;
    storyFocalChoicesEl.appendChild(entryBox);
    if (storyModalCloseBtn) storyModalCloseBtn.textContent = '[Esc] Close';
  } else {
    const makeChoiceBtn = (key: 'A' | 'B', shortcut: '1' | '2') => {
      const choice = key === 'A' ? interaction.choiceA : interaction.choiceB;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = key === 'A' ? 'story-choice-a' : 'story-choice-b';
      btn.className = 'story-choice-btn';
      btn.innerHTML = `<span><strong>[${shortcut}]</strong> ${choice.label}</span><span class="story-choice-meta">+1 ${choice.conviction} · +${choice.moons} moons</span>`;
      btn.addEventListener('click', () => {
        resolveRoomStoryChoice(sceneId, key);
      });
      return btn;
    };
    storyFocalChoicesEl.appendChild(makeChoiceBtn('A', '1'));
    storyFocalChoicesEl.appendChild(makeChoiceBtn('B', '2'));
    if (storyModalCloseBtn) storyModalCloseBtn.textContent = '[Esc] Leave';
  }

  storyFocalModal.classList.add('open');
  SoundFX.playDialogueNext();
}

if (storyModalCloseBtn) {
  storyModalCloseBtn.addEventListener('click', () => closeStoryFocalModal());
}
if (storyModalCloseXBtn) {
  storyModalCloseXBtn.addEventListener('click', () => closeStoryFocalModal());
}
if (dialogueCloseBtn) {
  dialogueCloseBtn.addEventListener('click', () => closeDialogue());
}

function updateStoryRuntime(dt: number): void {
  const gameplayActive =
    !isPaused &&
    !activeDialogue &&
    !isStoryModalOpen &&
    !isInventoryOpen &&
    !isQuestLogOpen &&
    !isMapOpen &&
    !isLoreOpen &&
    !isCharFolioOpen &&
    !isEndingModalOpen;

  if (gameplayActive) {
    const fired = storyDirector.tick(dt);
    for (const beat of fired) {
      dispatchStoryBeat(beat);
    }
  }

  storyAnimTime += dt;
  const focalEntry = roomStoryFocalProps.get(currentSceneId);
  if (!focalEntry) return;
  const resolved = storyDirector.isRoomResolved(currentSceneId);
  focalEntry.resolved = resolved;
  const baseIntensity = resolved ? 1.85 : 0.9;

  switch (focalEntry.prop.animation) {
    case 'float':
      focalEntry.group.position.y = focalEntry.baseY + Math.sin(storyAnimTime * 1.6) * 0.08;
      focalEntry.pointLight.intensity = baseIntensity;
      break;
    case 'spin':
      focalEntry.group.rotation.y += dt * 0.45;
      focalEntry.pointLight.intensity = baseIntensity;
      break;
    case 'pendulum':
      focalEntry.group.rotation.z = Math.sin(storyAnimTime * 2.0) * 0.14;
      focalEntry.pointLight.intensity = baseIntensity;
      break;
    case 'pulse': {
      const s = 1 + Math.sin(storyAnimTime * 2.4) * 0.035;
      focalEntry.group.scale.setScalar(s);
      focalEntry.pointLight.intensity = baseIntensity + Math.sin(storyAnimTime * 2.4) * 0.35;
      break;
    }
    case 'sway':
      focalEntry.group.rotation.y = Math.sin(storyAnimTime * 1.1) * 0.25;
      focalEntry.pointLight.intensity = baseIntensity;
      break;
  }
}

let exitCooldown = 0;

/** Scene we just arrived from; its reciprocal door is briefly ignored. */

let lastExitFrom: SceneId | null = null;
let lastExitBlockTimer = 0;
let lockedMessageCooldown = 0;
const initialSpawn = sceneSpawn('S00');
const stats = { STR: 10, AGI: 10, VIT: 10, INT: 10, CHA: 10, LCK: 10 };
const playerOrigin = {
  id: '',

  staggerBonus: 0,

  socialDisguise: false,

  cursePenaltyReduction: 0,

  tag: '',

  traits: [] as string[],

  flags: {} as Record<string, boolean | number>,

};

// ---------- Quest, puzzle and encounter runtime ----------

const questPickupMeshes: { id: string; mesh: THREE.Group }[] = [];

const questRuntime = new QuestPuzzleRuntime({

  inventory,

  abilities,

  solvedPuzzles,
  stats,
  originId: () => playerOrigin.id,
  socialDisguise: () => playerOrigin.socialDisguise,

});

const playerState = {

  x: initialSpawn.x,

  z: initialSpawn.z,

  speed: 5.5,

  stamina: 100,

  maxStamina: 100,

  fp: 100,

  maxFp: 100,

  isSprinting: false,

  isSneaking: false,

  surfaceNoise: 1.0,

  keys: { w: false, a: false, s: false, d: false, shift: false, ctrl: false },

};

// ---------- Auto-battler runtime state ----------

type AutoStatus = 'off' | 'travel' | 'task' | 'combat' | 'finale' | 'done';

const autoVisited = new Set<SceneId>(['S00']);

const autoCleared = new Set<SceneId>();

const autoFlags = new Set<string>();

let autoEnabled = false;

let autoStatus: AutoStatus = 'off';

let autoGoalId: SceneId | null = null;

let autoTaskId: string | null = null;

let autoRoute: SceneId[] = [];

let autoPath: { x: number; z: number }[] = [];

let autoPathTarget: { x: number; z: number } | null = null;

let autoRepathTimer = 0;

let autoStuckTimer = 0;

let autoStuckAnchor = { x: playerState.x, z: playerState.z };

let autoNudgeUntil = 0;

let autoAttackTimer = 0;

let autoActionTimer = 0;

let autoDialogueTurns = 0;

let autoDialogueNpc = '';

let autoDialogueDelay = 0;

let autoExitTarget: SceneId | null = null;

let autoInput = { x: 0, z: 0 };

let autoplaySpeedScale = 1;

let autoCombatTimer = 0;

let autoEndingShown = false;

let autoTaskSince = 0;

let autoTaskWatch = '';

let autoLastError = '';

let autoNudges = 0;

let autoHudTimer = 0;

// ---------- Deterministic QA state: quest log & convictions ----------

type ConvictionAxis = 'empathy' | 'rationalism' | 'solipsism';

const convictions: Record<ConvictionAxis, number> = { empathy: 0, rationalism: 0, solipsism: 0 };

const convictionAwards = new Set<string>();

/**

 * Shift the epistemic conviction triangle (GDD 5b). `reason` makes an award

 * idempotent, so replaying a room or reopening a dialogue cannot farm ranks.

 */

function awardConviction(axis: ConvictionAxis, amount = 1, reason = ''): void {

  if (reason) {

    if (convictionAwards.has(reason)) return;

    convictionAwards.add(reason);

  }

  convictions[axis] = Math.max(0, Math.min(5, convictions[axis] + amount));

}

interface QuestObjectiveView {

  id: string;

  desc: string;

  scene: SceneId;

  done: boolean;

}

/** Single source of truth for the journal UI, the HUD and QA diagnostics. */

function questObjectives(): QuestObjectiveView[] {

  return [

    { id: 'Q_INFILTRATE_COURTYARD', scene: 'S00', desc: 'Infiltrate the Sunken Courtyard (S00)', done: true },

    { id: 'Q_GATEKEEPER_DOUBT', scene: 'GH1', desc: 'Ground Gatekeeper Orin and take the Gatehouse Key (GH1)', done: inventory.has('ITEM_GATEHOUSE_KEY') },

    { id: 'Q_BRAMBLES', scene: 'S00', desc: 'Part the Moonlit Brambles (S00)', done: solvedPuzzles.has('PUZZLE_S00_BRAMBLES') },

    { id: 'Q_PANOPTICON', scene: 'OW1', desc: 'Blind the Panopticon Gaze (OW1)', done: solvedPuzzles.has('PUZZLE_PANOPTICON_GAZE') },

    { id: 'Q_IRON_NAIL', scene: 'OW1', desc: 'Acquire Cold-Iron Nail Relic (OW1)', done: inventory.has('ITEM_IRON_NAIL') },

    { id: 'Q_RELATIVITY_STAIRS', scene: 'RC1', desc: 'Anchor Escher Stairs in Relativity Cloister (RC1)', done: solvedPuzzles.has('PUZZLE_RELATIVITY_STAIRS') },

    { id: 'Q_MIRROR_LOCK', scene: 'GH2', desc: 'Shatter Gatehouse Mirror Lock (GH2)', done: solvedPuzzles.has('PUZZLE_MIRROR_LOCK') },

    { id: 'Q_AEOLIAN_CHIME', scene: 'BT1', desc: 'Tune Aeolian Baffles in Bell Tower (BT1)', done: solvedPuzzles.has('PUZZLE_AEOLIAN_CHIME') },

    { id: 'Q_BARBICAN_CAPTAIN', scene: 'GH3', desc: 'Neutralize Barbican Captain (GH3)', done: abilities.has('ABILITY_WALL_LEAP') },

    { id: 'Q_ENTER_MIRROR_HALL', scene: 'HM1', desc: 'Infiltrate the Halls of Mirrors (HM1)', done: discoveredScenes.has('HM1') },

    { id: 'Q_TRUE_MIRROR', scene: 'HM1', desc: 'Shatter True Mirror & Banish Wraith (HM1)', done: solvedPuzzles.has('PUZZLE_TRUE_MIRROR') },

    { id: 'Q_FEAST_SATIETY', scene: 'BQ1', desc: 'Dispel the Cenacle Feast & Free Morvath (BQ1)', done: solvedPuzzles.has('PUZZLE_FEAST_SATIETY') },

    { id: 'Q_ARBOREAL_WEAVE', scene: 'AG1', desc: 'Commune with Yggdra the Ancient Bough (AG1)', done: solvedPuzzles.has('PUZZLE_ARBOREAL_WEAVE') },

    { id: 'Q_HOSPITALITY_GAMBIT', scene: 'MH1', desc: "Solve Mother Hazel's Hospitality Gambit (MH1)", done: solvedPuzzles.has('PUZZLE_HOSPITALITY_GAMBIT') },

    { id: 'Q_HOLLOW_GLASS', scene: 'SAN1', desc: "Shatter Vaelor's Glass Heart & Liberate Cynthia (SAN1)", done: solvedPuzzles.has('PUZZLE_HOLLOW_GLASS') },

    { id: 'Q_PRISON_ESCAPE', scene: 'PB4', desc: 'Liberate the Abyssal Prison Block (PB4)', done: solvedPuzzles.has('PUZZLE_PRISON_ESCAPE') },

    { id: 'Q_WIND_SECRET', scene: 'RG4', desc: "Reveal the Wind's Secret in Rooftop Gardens (RG4)", done: solvedPuzzles.has('PUZZLE_WIND_SECRET') },

    { id: 'Q_DREAM_DESCENT', scene: 'VR3', desc: 'Complete the Dream Descent in Void Realm (VR3)', done: solvedPuzzles.has('PUZZLE_DREAM_DESCENT') },

    { id: 'Q_HUNTERS_LIE', scene: 'TR4', desc: "Expose the Hunter's Lie in Trophy Hall (TR4)", done: solvedPuzzles.has('PUZZLE_HUNTERS_LIE') },

    { id: 'Q_MONK_TOMBS', scene: 'U2', desc: 'Lay Monk Spirits to Rest in Undercrypt (U2)', done: solvedPuzzles.has('PUZZLE_MONK_TOMBS') },

    { id: 'Q_STAR_MAP', scene: 'AT3', desc: 'Align the Star Map in Astronomy Tower (AT3)', done: solvedPuzzles.has('PUZZLE_STAR_MAP') },

    { id: 'Q_UNSTABLE_FORMULA', scene: 'AL3', desc: 'Stabilize the Unstable Formula in Alchemist Lab (AL3)', done: solvedPuzzles.has('PUZZLE_UNSTABLE_FORMULA') },

    { id: 'Q_CRYSTAL_THEATER', scene: 'CO3', desc: 'Unveil the Crystal Theater (CO3)', done: solvedPuzzles.has('PUZZLE_CRYSTAL_THEATER') },

    { id: 'Q_RETROCAUSAL_PORTCULLIS', scene: 'CR1', desc: 'Solve Retrocausal Portcullis (CR1)', done: solvedPuzzles.has('PUZZLE_RETROCAUSAL_PORTCULLIS') },

    { id: 'Q_RESONANT_HARMONIES', scene: 'MS3', desc: 'Perform Resonant Harmonies (MS3)', done: solvedPuzzles.has('PUZZLE_RESONANT_HARMONIES') },

    { id: 'Q_GATEHOUSE_EXTERIOR', scene: 'GH1', desc: 'Clear the Gatehouse Exterior (GH1)', done: solvedPuzzles.has('PUZZLE_GATEHOUSE_EXTERIOR') },

    { id: 'Q_VENT_ASCENT', scene: 'GH4', desc: 'Ascend the Vent Passage (GH4)', done: solvedPuzzles.has('PUZZLE_VENT_ASCENT') },

    { id: 'Q_SERVANT_SECRET', scene: 'SQ1', desc: 'Uncover the Servant Secret (SQ1)', done: solvedPuzzles.has('PUZZLE_SERVANT_SECRET') },

    { id: 'Q_BARRACKS_RAID', scene: 'B1', desc: 'Raid the Barracks Armory (B1)', done: solvedPuzzles.has('PUZZLE_BARRACKS_RAID') },

    { id: 'Q_RELATIVITY_ANCHOR', scene: 'RC1', desc: 'Anchor the Relativity Cloister (RC1)', done: solvedPuzzles.has('PUZZLE_RELATIVITY_ANCHOR') },

    { id: 'Q_MIRROR_VAULT', scene: 'U4', desc: 'Phase Through Sealed Vault in Undercrypt (U4)', done: solvedPuzzles.has('PUZZLE_MIRROR_VAULT') },

  ];

}

const questLog = {

  get objectives(): QuestObjectiveView[] { return questObjectives(); },

  get active(): string[] { return questObjectives().filter((o) => !o.done).map((o) => o.id); },

  get completed(): string[] { return questObjectives().filter((o) => o.done).map((o) => o.id); },

  get activeCount(): number { return questObjectives().filter((o) => !o.done).length; },

  get completedCount(): number { return questObjectives().filter((o) => o.done).length; },

  get percent(): number {

    const all = questObjectives();

    return all.length === 0 ? 0 : Math.round((all.filter((o) => o.done).length / all.length) * 100);

  },

  isComplete(id: string): boolean {

    return questObjectives().some((o) => o.id === id && o.done);

  },

};

const physics = await RapierPhysics.create(initialSpawn);

let targetPlayerYaw = 0;

let attackLungeOffset = 0;

let cameraShake = 0;

/** Micro-freeze applied on melee impact (hitstop), in seconds. */

let hitstopTimer = 0;

let firstPersonMode = true;

/** First-person look state (yaw matches the character convention: +Z at 0). */

let fpYaw = Math.PI;

let fpPitch = -0.06;

const FP_MAX_PITCH = THREE.MathUtils.degToRad(78);

let fpBobPhase = 0;

const FP_EYE_HEIGHT = 1.62;

/** Player visuals are grounded at y=0; the physics capsule keeps its own height. */

const PLAYER_VISUAL_Y = 0;

let footstepTimer = 0;

let truthLensActive = false;

let isInventoryOpen = false;

let isQuestLogOpen = false;

let isLoreOpen = false;

let isPaused = false;

let parryTimer = 0;
let roomEntryGraceTimer = 0;
let movementControlStyle: MovementControlStyle =
  localStorage.getItem('veilkeep.controlStyle') === 'isometric' ? 'isometric' : 'cardinal';
let smoothMoveX = 0;
let smoothMoveZ = 0;

// Active Spells & Decoys

let activeDecoy: { mesh: THREE.Group; timer: number } | null = null;

interface ActiveProjectile {

  mesh: THREE.Mesh;

  dir: THREE.Vector3;

  distTraveled: number;

  maxDist: number;

}

const activeProjectiles: ActiveProjectile[] = [];

const enemyProjectiles: ActiveProjectile[] = [];

// Extended Room Entities & Boss State

let morvathMesh: THREE.Group | null = null;

let banquetBoarMesh: THREE.Mesh | null = null;

let themisScaleMesh: THREE.Group | null = null;

let yggdraMesh: THREE.Group | null = null;

let rootWallMesh: THREE.Mesh | null = null;

let treeGuardian: Guard | null = null;

let hazelMesh: THREE.Group | null = null;

let kettleMesh: THREE.Mesh | null = null;

let vaelorBoss: Guard | null = null;

let cynthiaCrystal: THREE.Group | null = null;

let vaelorPhase: 1 | 2 | 3 | 4 = 1;

let vaelorPhase2Triggered = false;

const vaelorClones: Guard[] = [];

const phantasmalHounds: Guard[] = [];

let gravityInversionTimer = 0;

void vaelorPhase;

void vaelorClones;

void phantasmalHounds;

void gravityInversionTimer;

// Quest Log Modal

function toggleQuestLog(): void {
  isQuestLogOpen = !isQuestLogOpen;
  if (!questModal) return;
  if (isQuestLogOpen) {
    closeAllModals('questLog');
    questModal.classList.add('visible');
    SoundFX.playInventoryToggle(true);
    renderQuestObjectives();
  } else {

    questModal.classList.remove('visible');

    SoundFX.playInventoryToggle(false);

  }

  syncModalOpenClass();

}

function renderQuestObjectives(): void {
  const chainsContainer = document.getElementById('quest-chains-container');
  if (chainsContainer) {
    chainsContainer.innerHTML = '';
    const completedRuntimeIds = new Set(questRuntime.completedQuestIds);
    const active = questChainManager.getActiveQuests().filter(
      (q) => !completedRuntimeIds.has(q.id) && !(q.id === 'Q1' && completedRuntimeIds.has('Q_GATEKEEPER_DOUBT')),
    );
    const board = questChainManager.getAvailableBoardQuests();
    const completed = questChainManager.getCompletedQuests();

    const renderGroup = (title: string, color: string, list: ReturnType<typeof questChainManager.getActiveQuests>, showBoardAction = false) => {
      const header = document.createElement('div');
      header.style.cssText = `font-size:10px;text-transform:uppercase;letter-spacing:1.3px;color:${color};font-weight:700;margin-top:4px;`;
      header.textContent = `${title} (${list.length})`;
      chainsContainer.appendChild(header);
      if (list.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size:11px;color:#64748b;font-style:italic;';
        empty.textContent = 'None yet.';
        chainsContainer.appendChild(empty);
        return;
      }
      for (const q of list) {
        const card = document.createElement('div');
        card.style.cssText = 'background:rgba(15,23,42,0.85);border:1px solid rgba(71,85,105,0.55);border-radius:6px;padding:8px 10px;';
        const objHtml = q.objectives
          .map((o) => `<div style="font-size:11px;color:${o.completed ? '#10b981' : '#cbd5e1'};text-decoration:${o.completed ? 'line-through' : 'none'};">${o.completed ? '✓' : '○'} ${o.description} (${o.currentCount}/${o.requiredCount})</div>`)
          .join('');
        card.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;"><strong style="font-size:12px;color:#fef08a;">${q.title}</strong><span style="font-size:10px;color:#fbbf24;">${q.rewards.xp} XP · ${q.rewards.moons}m</span></div><div style="font-size:11px;color:#94a3b8;margin:3px 0 5px;">${q.summary}</div>${objHtml}`;
        if (showBoardAction) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = 'Accept Contract';
          btn.style.cssText = 'margin-top:6px;padding:3px 9px;border-radius:4px;border:1px solid #38bdf8;background:rgba(2,132,199,0.25);color:#e0f2fe;font-size:10.5px;cursor:pointer;';
          btn.addEventListener('click', () => {
            const res = questChainManager.acceptQuest(q.id);
            if (res.ok) {
              SoundFX.playPickup();
              showToast(`Contract Accepted: ${q.title}`);
              renderQuestObjectives();
              updateHUD();
              saveCheckpoint();
            }
          });
          card.appendChild(btn);
        }
        chainsContainer.appendChild(card);
      }
    };

    renderGroup('Active Contracts', '#f59e0b', active);
    renderGroup('Wayfarer Board Contracts', '#38bdf8', board, true);
    renderGroup('Completed Contracts', '#10b981', completed);
  }

  if (!questObjectivesList) return;

  const objs = questObjectives();

  questObjectivesList.innerHTML = '';

  objs.forEach((o) => {

    const item = document.createElement('div');

    item.className = `quest-objective-item ${o.done ? 'done' : ''}`;

    item.innerHTML = `<span>${o.done ? '✓' : '○'}</span> <span>${o.desc}</span>`;

    questObjectivesList.appendChild(item);

  });

}

questCloseBtn?.addEventListener('click', () => {

  if (isQuestLogOpen) toggleQuestLog();

});

hudQuestCard?.addEventListener('click', () => {

  toggleQuestLog();

});

// Victorian Parchment Cartography Map Modal

interface SceneDossierEntry {

  chapter: string;

  subtitle: string;

  desc: string;

  hazards: string;

  isCleansed: () => boolean;

}

const SCENE_DOSSIER: Record<SceneId, SceneDossierEntry> = {

  S00: {

    chapter: 'Prologue: The Arrival',

    subtitle: 'Sunken Courtyard',

    desc: 'A submerged flagstone courtyard choked with photophobic purple briars. Guildmaster Sable\'s starlight raven roosts upon the south balustrade overlooking the mountain mist.',

    hazards: 'Photophobic veil brambles (retreat under light). Safe threshold.',

    isCleansed: () => true,

  },

  OW1: {

    chapter: 'Chapter 1: The Threshold',

    subtitle: 'Outer Barbican',

    desc: 'Outer watchtower ramparts guarded by automaton sentries. Gatekeeper Orin stands at the threshold with a trembling halberd, whispering of forgotten dawn.',

    hazards: 'Clockwork sentry patrols. Grounding required.',

    isCleansed: () => inventory.has('ITEM_IRON_NAIL'),

  },

  GH1: {

    chapter: 'Chapter 1: The Ascent',

    subtitle: 'Guardhouse Vestibule',

    desc: 'A cold-vaulted antechamber echoing with water drips. The iron portcullis bars passage to the upper gatehouse without cold-iron anchoring.',

    hazards: 'Heavy portcullis. Requires Cold-Iron Nail grounding.',

    isCleansed: () => inventory.has('ITEM_IRON_NAIL'),

  },

  GH2: {

    chapter: 'Chapter 1: The Reflection',

    subtitle: 'Gatehouse Upper Tier',

    desc: 'A silver-paned corridor sealed by Duke Vaelor\'s enchanted mirror lock. The silver silhouettes of forgotten guardsmen watch your reflection.',

    hazards: 'Enchanted Mirror Lock mechanism.',

    isCleansed: () => solvedPuzzles.has('PUZZLE_MIRROR_LOCK'),

  },

  GH3: {

    chapter: 'Chapter 1: The Parapet',

    subtitle: 'Barbican Parapet',

    desc: 'Wind-whipped parapet battlements where the heavily armored Gatehouse Captain patrols with a lethal halberd.',

    hazards: 'Gatehouse Captain encounter (Heavy strikes).',
    isCleansed: () => abilities.has('ABILITY_WALL_LEAP'),
  },

  GH4: {

    chapter: 'Chapter 1: The Ascent',

    subtitle: 'Vent Passage',

    desc: 'A narrow vertical shaft connecting the gatehouse to the servants quarters via a dumbwaiter-style climbing puzzle.',

    hazards: 'Falling debris. Requires Climbing 2.',

    isCleansed: () => solvedPuzzles.has('PUZZLE_VENT_ASCENT'),

  },

  B1: {

    chapter: 'Chapter 2: The Servants Hall',

    subtitle: 'Barracks Hall',

    desc: 'Guard quarters with steam-heated radiator pipes. Combat-heavy; an armory holds rare illusion-bane reagents.',

    hazards: 'Guard patrols. Combat encounters.',

    isCleansed: () => solvedPuzzles.has('PUZZLE_BARRACKS_RAID'),

  },

  SQ1: {

    chapter: 'Chapter 2: The Servants Hall',

    subtitle: 'Servants Quarters Main Hall',

    desc: 'Hub of the servant district. NPCs, quests, rumors, and a save point. A hearth mantle hides a servant diary.',

    hazards: 'None. Safe hub.',

    isCleansed: () => solvedPuzzles.has('PUZZLE_SERVANT_SECRET'),

  },

  HM1: {

    chapter: 'Chapter 2: Hall of Mirrors',

    subtitle: 'The Glass Gallery',

    desc: 'A kaleidoscopic labyrinth of silver mirrors inhabited by a phasing Mirror Wraith. The True Mirror conceals a hidden portal.',

    hazards: 'Phasing Mirror Wraith & reflective mirror bolts.',

    isCleansed: () => solvedPuzzles.has('PUZZLE_TRUE_MIRROR'),

  },

  BQ1: {

    chapter: 'Chapter 3: The Cenacle',

    subtitle: 'The Cenacle of Eternal Satiety',

    desc: 'A grand banquet hall hosting an unending Victorian feast. Aristocrats chew cold fireplace ash under Nozick\'s phantom satiety glamour.',

    hazards: 'Gastronomic phantom glamour. Requires Truth Lens or Tantalus Goblet.',

    isCleansed: () => solvedPuzzles.has('PUZZLE_FEAST_SATIETY'),

  },

  AG1: {

    chapter: 'Chapter 4: The Arboreal Bough',

    subtitle: 'The Weeping Heartwood',

    desc: 'A moss-carpeted primordial glade housing Yggdra the Ancient Bough. Thorny root brambles choke the mountain passage.',

    hazards: 'Thorny root wall & Ancient Tree Guardian.',

    isCleansed: () => solvedPuzzles.has('PUZZLE_ARBOREAL_WEAVE'),

  },

  MH1: {

    chapter: 'Chapter 5: The Dollhouse',

    subtitle: 'Mother Hazel\'s Hearth',

    desc: 'A quaint gingerbread cottage with a boiling confectionery hearth and shelves of petrified porcelain dolls.',

    hazards: 'Drugged chamomile tea & boiling phantasmic kettle.',

    isCleansed: () => solvedPuzzles.has('PUZZLE_HOSPITALITY_GAMBIT'),

  },

  SAN1: {

    chapter: 'Finale: The Apex Spire',

    subtitle: 'Sanctum of the Glass Heart',

    desc: 'The crystalline throne room of Archillusionist Vaelor. Cynthia\'s spirit is imprisoned within the spinning dodecahedron Glass Heart.',

    hazards: 'Archillusionist Vaelor (Phase 2 Inversion, Levitation, Starlight Beams).',

    isCleansed: () => solvedPuzzles.has('PUZZLE_HOLLOW_GLASS'),

  },

  RC1: {

    chapter: 'Secret Vault: Non-Euclidean Cloister',

    subtitle: 'The Relativity Cloister',

    desc: 'An impossible Escher-like cloister where stone stairways wrap onto vertical walls. Cold-iron grounding is required to stabilize the perspective flux.',
    hazards: 'Non-Euclidean gravitational flux & vertigo loops.',
    isCleansed: () => solvedPuzzles.has('PUZZLE_RELATIVITY_STAIRS'),
  },
  CR1: {
    chapter: 'Act III: The Chronomantic Scriptorium',
    subtitle: 'Threshold of Backward Rain',

    desc: 'A sanctuary of inverted entropy. Rain falls upward, clocks run backward, and the portcullis of retrocausality guards the vault.',
    hazards: 'Temporal paradox. Requires Tachyon Phial.',
    isCleansed: () => solvedPuzzles.has('PUZZLE_RETROCAUSAL_PORTCULLIS'),
  },
  MS3: {
    chapter: 'Act III: The Gilded Music Salon',
    subtitle: 'Parquet of Resonant Harmonies',

    desc: 'A 3-lane rhythm floor of glass-armonica keys. Strike the lanes in harmony to break the stasis.',
    hazards: 'Dissonant resonance. Requires Glass-Armonica Mallet.',
    isCleansed: () => solvedPuzzles.has('PUZZLE_RESONANT_HARMONIES'),
  },
  BT1: {
    chapter: 'Secret Spire: The Aeolian Baffles',
    subtitle: 'The Aeolian Bell Tower',

    desc: 'A windswept Victorian bell tower housing giant bronze acoustic baffles. Ringing the Echo Bell harmonizes the gale-force chime resonance.',

    hazards: 'Gale dissonance & resonant shockwaves.',

    isCleansed: () => solvedPuzzles.has('PUZZLE_AEOLIAN_CHIME'),

  },

  CO1: {

    chapter: 'Act IV: The Veil Colosseum',

    subtitle: 'The Veil Colosseum',

    desc: 'An illusionist arena with silent bulb-headed spectators, combat gauntlets, and puzzle-trials. Hidden passage leads to the Undercrypt.',

    hazards: 'Colosseum Beast and arena waves.',

    isCleansed: () => solvedPuzzles.has('PUZZLE_HOLLOW_GLASS'),

  },

  CO3: {

    chapter: 'Act IV: Crystal Theater',

    subtitle: 'Crystal Theater',

    desc: 'A crystalline theater where Duchess Seraphina Vane performs her phantasmal plays. The Mirror Phase brand is hidden behind the shattered vanity mirror.',

    hazards: 'Phantom audience and illusion traps.',

    isCleansed: () => solvedPuzzles.has('PUZZLE_MIRROR_VAULT'),

  },

  U1: { chapter: 'Undercrypt', subtitle: 'Undercrypt Entrance', desc: 'Real undead and broken monk spirits beneath the keep.', hazards: 'Undead monks.', isCleansed: () => true },

  U2: { chapter: 'Undercrypt', subtitle: 'Monk Tombs', desc: 'Three monk spirits must be laid to rest.', hazards: 'Undead monks.', isCleansed: () => solvedPuzzles.has('PUZZLE_ECHO_CHAMBER') },

  U3: { chapter: 'Undercrypt', subtitle: 'Echo Chamber', desc: 'Repeat Vaelor\'s oath via Echo Bell.', hazards: 'Echo puzzle.', isCleansed: () => solvedPuzzles.has('PUZZLE_ECHO_CHAMBER') },

  U4: { chapter: 'Undercrypt', subtitle: 'Secret Vault', desc: 'True backstory and Heart hint.', hazards: 'None.', isCleansed: () => true },

  TR1: { chapter: 'Trophy Hall', subtitle: 'Gallery Entrance', desc: 'Mounted beasts line the walls; Curator greets.', hazards: 'Mimic chests.', isCleansed: () => true },

  TR2: { chapter: 'Trophy Hall', subtitle: 'Beast Row', desc: 'Five trophies; examine each.', hazards: 'Mimic chests.', isCleansed: () => true },

  TR3: { chapter: 'Trophy Hall', subtitle: 'The Slain Beast', desc: 'Hidden passage behind largest trophy.', hazards: 'Mimic chests.', isCleansed: () => true },

  TR4: { chapter: 'Trophy Hall', subtitle: 'Curator\'s Alcove', desc: 'Confront Curator; lore reveal.', hazards: 'None.', isCleansed: () => true },

  AT1: { chapter: 'Astronomy Tower', subtitle: 'Star Chamber', desc: 'Telescope and star-map floor.', hazards: 'None.', isCleansed: () => true },

  AT2: { chapter: 'Astronomy Tower', subtitle: 'Constellation Floor', desc: 'Align telescope to 3 constellations.', hazards: 'Puzzle.', isCleansed: () => solvedPuzzles.has('PUZZLE_CONSTELLATION') },

  AT3: { chapter: 'Astronomy Tower', subtitle: 'Hidden Room', desc: 'Star map reveals secret doors at night.', hazards: 'None.', isCleansed: () => true },

  AL1: { chapter: 'Alchemist\'s Lab', subtitle: 'Lab', desc: 'Brewing bench and reagents.', hazards: 'Unstable experiments.', isCleansed: () => true },

  AL2: { chapter: 'Alchemist\'s Lab', subtitle: 'Storage', desc: 'Explosive reagents.', hazards: 'Explosions.', isCleansed: () => true },

  AL3: { chapter: 'Alchemist\'s Lab', subtitle: 'Vex Office', desc: 'Recipes and crafting.', hazards: 'None.', isCleansed: () => true },

  PB1: { chapter: 'Prison Block', subtitle: 'Cell Row', desc: 'Real prisoners in cells.', hazards: 'Guards.', isCleansed: () => true },

  PB2: { chapter: 'Prison Block', subtitle: 'Guard Post', desc: 'Guard patrols.', hazards: 'Guards.', isCleansed: () => true },

  PB3: { chapter: 'Prison Block', subtitle: 'Warden Office', desc: 'Warden\'s office.', hazards: 'Warden.', isCleansed: () => true },

  PB4: { chapter: 'Prison Block', subtitle: 'Escape Tunnel', desc: 'Escape route.', hazards: 'None.', isCleansed: () => true },

  RG1: { chapter: 'Rooftop Gardens', subtitle: 'Terrace', desc: 'Exterior terraces with wind puzzles.', hazards: 'Wind.', isCleansed: () => true },

  RG2: { chapter: 'Rooftop Gardens', subtitle: 'Wind Maze', desc: 'Redirect gusts.', hazards: 'Wind.', isCleansed: () => true },

  RG3: { chapter: 'Rooftop Gardens', subtitle: 'Glider Launch', desc: 'Unlock glider.', hazards: 'None.', isCleansed: () => true },

  RG4: { chapter: 'Rooftop Gardens', subtitle: 'Vista Point', desc: 'Glider shortcut.', hazards: 'None.', isCleansed: () => true },

  VR1: { chapter: 'Void Realm', subtitle: 'Threshold', desc: 'Enter at midnight.', hazards: 'Dream logic.', isCleansed: () => true },

  VR2: { chapter: 'Void Realm', subtitle: 'Dream Logic Room', desc: 'Survive dream-logic.', hazards: 'Dream logic.', isCleansed: () => true },

  VR3: { chapter: 'Void Realm', subtitle: 'The Core', desc: 'Return sane.', hazards: 'None.', isCleansed: () => true },
  RS1: { chapter: 'Relativity Cloister', subtitle: 'Entry Landing', desc: 'First stairway; gravity feels normal.', hazards: 'Dreamwalkers.', isCleansed: () => true },
  RS2: { chapter: 'Relativity Cloister', subtitle: 'Double-Sided Stair', desc: 'One stroller walks above, another walks below upside-down.', hazards: 'Dreamwalkers.', isCleansed: () => true },
  RS3: { chapter: 'Relativity Cloister', subtitle: 'Wall-Floor Gallery', desc: 'A wall here is a floor to a Dreamwalker; window opens onto a park illusion.', hazards: 'Dreamwalkers.', isCleansed: () => true },
  RS4: { chapter: 'Relativity Cloister', subtitle: 'Perspective Hub', desc: 'Central hub; set landing as floor via interact.', hazards: 'Dreamwalkers.', isCleansed: () => true },
  RS5: { chapter: 'Relativity Cloister', subtitle: 'Window Garden', desc: 'Doorway leads to park-like outdoor setting.', hazards: 'Dreamwalkers.', isCleansed: () => true },
  RS6: { chapter: 'Relativity Cloister', subtitle: 'The Dining Table', desc: 'The Diner sits eternally.', hazards: 'None.', isCleansed: () => true },

  OW9: { chapter: 'Outer Wards', subtitle: 'Planetary Watcher OW9', desc: 'Orrery of planetary motion.', hazards: 'None.', isCleansed: () => true },
  RC9: { chapter: 'Relativity Cloister', subtitle: 'Tumbling Chamber RC9', desc: 'A tumbling gravity chamber.', hazards: 'None.', isCleansed: () => true },
  JC1: { chapter: 'Jester Court', subtitle: "Jester's Court JC1", desc: 'A court of jesters.', hazards: 'None.', isCleansed: () => true },
  MZ1: { chapter: 'Hedge Maze', subtitle: 'Arcane Hedge Maze MZ1', desc: 'A labyrinthine hedge maze.', hazards: 'None.', isCleansed: () => true },
  WR1: { chapter: 'Wayfarer\'s Rest', subtitle: "Wayfarer's Rest", desc: 'A town of rest.', hazards: 'None.', isCleansed: () => true },
};
const ORDERED_SCENES: SceneId[] = [...CAMPAIGN_ORDER] as SceneId[];
const zoneBannerEl = document.getElementById('hud-zone-banner');
const zoneBannerChapterEl = document.getElementById('hud-zone-banner-chapter');
const zoneBannerTitleEl = document.getElementById('hud-zone-banner-title');
const transitionCurtainEl = document.getElementById('scene-transition-curtain');
let zoneBannerTimer: number | null = null;
let transitionCurtainTimer: number | null = null;

function showZoneTransitionEffects(id: SceneId, skipCurtain = false): void {
  if (hudToast) {
    hudToast.classList.remove('visible');
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
  }
  if (!skipCurtain && transitionCurtainEl) {
    transitionCurtainEl.style.opacity = '0.72';
    if (transitionCurtainTimer) clearTimeout(transitionCurtainTimer);
    transitionCurtainTimer = window.setTimeout(() => {
      transitionCurtainEl.style.opacity = '0';
      transitionCurtainTimer = null;
    }, 110);
  }
  const scene = sceneById.get(id);
  const dossier = SCENE_DOSSIER[id];
  if (zoneBannerEl && zoneBannerTitleEl) {
    if (zoneBannerChapterEl) {
      zoneBannerChapterEl.textContent = dossier?.chapter ?? 'Citadel of Veilkeep';
    }
    zoneBannerTitleEl.textContent = scene?.name ?? id;
    zoneBannerEl.classList.add('visible');
    if (zoneBannerTimer) clearTimeout(zoneBannerTimer);
    zoneBannerTimer = window.setTimeout(() => {
      zoneBannerEl.classList.remove('visible');
      zoneBannerTimer = null;
    }, 1650);
  }
}
function toggleMap(): void {

  isMapOpen = !isMapOpen;

  if (!mapModal) return;

  if (isMapOpen) {
    closeAllModals('map');
    selectedMapSceneId = currentSceneId;

    mapModal.classList.add('visible');

    SoundFX.playMapToggle(true);

    renderMap();

  } else {

    mapModal.classList.remove('visible');

    SoundFX.playMapToggle(false);

  }

  syncModalOpenClass();

}

function toggleFirstPerson(force?: boolean): void {

  firstPersonMode = force !== undefined ? !!force : !firstPersonMode;
  if (firstPersonMode) {
    engine.activeCamera = engine.perspectiveCamera;
    playerMesh.visible = false;
    // Enter looking where the hero is already facing.
    fpYaw = playerMesh.rotation.y;
    fpPitch = -0.06;

    showToast('First Person Mode');

  } else {

    engine.activeCamera = engine.cameraRig.camera;

    playerMesh.visible = true;

    if (document.pointerLockElement === canvas) document.exitPointerLock?.();

    showToast('Third Person Mode');

  }

  syncFrontWallVisibility(activeGroup, firstPersonMode);
  updateCrosshairVisibility();

}

function updateCrosshairVisibility(): void {

  const el = document.getElementById('fp-crosshair');

  if (!el) return;

  el.classList.toggle('active', firstPersonMode && !isPaused && !isInventoryOpen && !isQuestLogOpen && !isMapOpen && !isLoreOpen && !isCharFolioOpen && !isStoryModalOpen);

}

function renderMap(): void {

  if (!mapNodesContainer || !mapDiscoveryBadge || !hudMapSubtitle) return;

  const exploredCount = discoveredScenes.size;

  mapDiscoveryBadge.textContent = `${exploredCount} / ${ORDERED_SCENES.length} Explored`;

  hudMapSubtitle.textContent = `${exploredCount} / ${ORDERED_SCENES.length} Explored`;

  mapNodesContainer.innerHTML = '';

  ORDERED_SCENES.forEach((sId) => {
    const isDiscovered = discoveredScenes.has(sId);
    const sceneInfo = sceneById.get(sId);
    const dossier = SCENE_DOSSIER[sId];
    const isCurrent = sId === currentSceneId;

    const isSelected = sId === selectedMapSceneId;
    const isCleansed = dossier ? dossier.isCleansed() : false;

    const card = document.createElement('div');

    card.className = `map-room-card ${isCurrent ? 'current-player' : ''} ${isSelected ? 'active' : ''} ${!isDiscovered ? 'undiscovered' : ''}`;

    if (isDiscovered && sceneInfo && dossier) {

      card.innerHTML = `

        <div class="map-room-top">

          <span class="map-room-code">${sId}</span>

          ${isCurrent ? '<span class="status-current" style="font-size:11px; font-weight:700">🧭 HERE</span>' : isCleansed ? '<span class="status-cleansed" style="font-size:11px; font-weight:700">✓ CLEANSED</span>' : '<span class="status-hazardous" style="font-size:11px; font-weight:700">⚔️ UNCLEANSED</span>'}

        </div>

        <div class="map-room-name">${sceneInfo.name}</div>

        <div class="map-room-status ${isCurrent ? 'status-current' : isCleansed ? 'status-cleansed' : 'status-hazardous'}">

          ${isCurrent ? '<span>● Active Infiltration Post</span>' : isCleansed ? '<span>● Citadel Ward Restored</span>' : '<span>● Hostile Phantasms</span>'}

        </div>
      `;
      card.addEventListener('click', () => {
        selectedMapSceneId = sId;
        renderMap();
      });
    } else {
      card.innerHTML = `
        <div class="map-room-top">
          <span class="map-room-code">${sId}</span>
          <span class="status-unknown" style="font-size:11px; font-weight:700">🌫️ FOG</span>
        </div>
        <div class="map-room-name" style="color: #78716c">??? [Terra Incognita]</div>
        <div class="map-room-status status-unknown">
          <span>● Undiscovered Chamber</span>
        </div>
      `;

    }
    mapNodesContainer.appendChild(card);
  });
  renderMapDossier(selectedMapSceneId);
}

function renderMapDossier(sId: SceneId): void {

  if (!mapDossierTitle || !mapDossierTag || !mapDossierDesc || !mapDossierStatus || !btnFastTravel) return;

  const isDiscovered = discoveredScenes.has(sId);

  const sceneInfo = sceneById.get(sId);

  const dossier = SCENE_DOSSIER[sId];

  if (!isDiscovered || !sceneInfo || !dossier) {

    mapDossierTag.textContent = 'Uncharted Sector';

    mapDossierTitle.textContent = 'Terra Incognita';

    mapDossierDesc.textContent = 'This sector has not yet been surveyed. Advance through the fortress corridors to ink this chamber onto your map.';

    mapDossierStatus.textContent = 'Veil mists obscure all topological details.';

    mapDossierStatus.style.color = '#78716c';

    btnFastTravel.disabled = true;

    btnFastTravel.textContent = '⚡ Fast Travel Unavailable';

    return;

  }

  const isCurrent = sId === currentSceneId;

  const isCleansed = dossier.isCleansed();

  mapDossierTag.textContent = dossier.chapter;

  mapDossierTitle.textContent = `${sceneInfo.name} (${sId})`;

  mapDossierDesc.textContent = dossier.desc;

  mapDossierStatus.textContent = dossier.hazards;

  mapDossierStatus.style.color = isCleansed ? '#10b981' : '#f59e0b';

  if (isCurrent) {

    btnFastTravel.disabled = true;

    btnFastTravel.textContent = '🧭 Currently Present';

  } else {

    btnFastTravel.disabled = false;

    btnFastTravel.textContent = `⚡ Fast Travel to ${sceneInfo.name}`;

    btnFastTravel.onclick = () => {

      loadScene(sId);

      toggleMap();

      SoundFX.playShadowStep();

      SoundFX.playEchoBell();

      showToast(`Fast Traveled to: ${sceneInfo.name}`);

    };

  }

}

mapCloseBtn?.addEventListener('click', () => {

  if (isMapOpen) toggleMap();

});

hudMapCard?.addEventListener('click', () => {

  toggleMap();

});

// Spell 1: Mirror Decoy ([R])

function castMirrorDecoy(): void {

  if (playerState.fp < 25) {

    showToast('Insufficient Focus Points (Requires 25 FP)');

    SoundFX.playLocked();

    return;

  }

  playerState.fp -= 25;

  SoundFX.playDecoyCast();

  if (activeDecoy) {

    engine.scene.remove(activeDecoy.mesh);

    activeDecoy = null;

  }

  const decoyMesh = kaelenModel.clone();

  decoyMesh.position.set(playerState.x, 0.6, playerState.z);

  decoyMesh.rotation.y = playerMesh.rotation.y;

  decoyMesh.traverse((node) => {

    if (node instanceof THREE.Mesh) {

      node.material = new THREE.MeshBasicMaterial({

        color: 0x38bdf8,

        wireframe: true,

        transparent: true,

        opacity: 0.65

      });

    }

  });

  const decoyLight = new THREE.PointLight(0x38bdf8, 2.0, 5);

  decoyMesh.add(decoyLight);

  engine.scene.add(decoyMesh);

  activeDecoy = { mesh: decoyMesh, timer: 5.5 };

  showToast('Spell: Mirror Decoy Dispatched');

}

// Spell 2: Shadow Step / Smoke Dash ([C])

function castShadowStep(): void {

  if (playerState.fp < 15) {

    showToast('Insufficient Focus Points (Requires 15 FP)');

    SoundFX.playLocked();

    return;

  }

  playerState.fp -= 15;

  SoundFX.playShadowStep();

  SoundFX.playDodgeRoll();

  const dirX = Math.sin(playerMesh.rotation.y);

  const dirZ = Math.cos(playerMesh.rotation.y);

  if (mainChar) {

    if (mainChar.combat.pressDodge(dirX, dirZ)) qaDodgesTriggered++;

    mainChar.combatParticles?.spawnDodgeDust(playerMesh.position, { x: dirX, y: 0, z: dirZ });

  }

  cameraShake = 0.15;

  flashMesh(playerMesh, 0x7c3aed, 120);

  showToast('Spell: Shadow Step');

}

// Spell 3: Glass Dart ([V])

function spawnGlassDartProjectile(originPos?: THREE.Vector3, shootDir?: THREE.Vector3): void {

  const geom = new THREE.ConeGeometry(0.08, 0.45, 6);

  geom.rotateX(Math.PI / 2);

  const mat = new THREE.MeshStandardMaterial({

    color: 0x67e8f9,

    emissive: 0x38bdf8,

    emissiveIntensity: 1.5,

    roughness: 0.1

  });

  const projectileMesh = new THREE.Mesh(geom, mat);

  if (originPos) {

    projectileMesh.position.copy(originPos);

  } else {

    projectileMesh.position.set(playerState.x, 0.8, playerState.z);

  }

  const dir = shootDir ? shootDir.clone().normalize() : new THREE.Vector3(Math.sin(playerMesh.rotation.y), 0, Math.cos(playerMesh.rotation.y)).normalize();

  projectileMesh.rotation.y = Math.atan2(dir.x, dir.z);

  engine.scene.add(projectileMesh);

  activeProjectiles.push({

    mesh: projectileMesh,

    dir,

    distTraveled: 0,

    maxDist: 9.0

  });

}

function castGlassDart(): void {

  if (playerState.fp < 15) {

    showToast('Insufficient Focus Points (Requires 15 FP)');

    SoundFX.playLocked();
    return;
  }
  playerState.fp -= 15;
  if (mainChar) {
    mainChar.combat.setAimYaw(playerMesh.rotation.y);
    mainChar.combat.pressCast();
  } else {
    SoundFX.playGlassDart();
    spawnGlassDartProjectile();
  }
  showToast('Spell: Glass Dart');
}
// 3D Echo Bell Rings
const echoRings: { mesh: THREE.Mesh; scale: number; opacity: number }[] = [];
function triggerEchoBellRing(origin: THREE.Vector3): void {
  const geom = new THREE.RingGeometry(0.2, 0.38, 36);
  geom.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({

    color: 0x38bdf8,

    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide
  });
  const ringMesh = new THREE.Mesh(geom, mat);
  ringMesh.position.set(origin.x, 0.08, origin.z);
  engine.scene.add(ringMesh);
  echoRings.push({ mesh: ringMesh, scale: 1.0, opacity: 1.0 });
}
// Dialogue Controller
interface DialogueChoice {
  text: string;
  nextDialogueNodeId?: string;
  requiredItemId?: string;
  requiredStat?: { stat: string; minVal: number };
  actionTrigger?: string;
  actionPayload?: string;
}
interface DialogueNode {
  id: string;
  speaker: string;
  speakerTitle?: string;
  text: string;
  choices: DialogueChoice[];
}

let activeDialogue: { npcKey: string; currentNodeId: string } | null = null;
function openDialogue(npcKey: string, startNodeId?: string, npcPos?: { x: number; z: number }): void {
  const npcData = (dialogueData as Record<string, any>)[npcKey];
  if (!npcData) return;
  closeAllModals('dialogue');
  if (npcPos) {
    const yaw = Math.atan2(npcPos.x - playerState.x, npcPos.z - playerState.z);
    if (Number.isFinite(yaw)) {
      playerMesh.rotation.y = yaw;
      targetPlayerYaw = yaw;
    }
  }
  const nodeId = startNodeId || npcData.rootNodeId;
  activeDialogue = { npcKey, currentNodeId: nodeId };
  renderDialogueNode(npcKey, nodeId);
  dialogueModal?.classList.add('visible');
  SoundFX.playDialogueNext();

  if (npcKey === 'sable') {
    tutorialDirector.notifyEvent('sable_talked');
    syncTutorialUi();
  }
  handleQuestCompletions(questChainManager.notifyNpcTalked(npcKey));
  if (npcKey === 'maren') worldState.recordAllyRecruited('maren');
  if (npcKey === 'hazel') worldState.recordAllyRecruited('hazel');
  if (npcKey === 'watcher') worldState.recordAllyRecruited('watcher');
}
function closeDialogue(): void {
  activeDialogue = null;
  dialogueModal?.classList.remove('visible');
  SoundFX.playDialogueNext();
}
function renderDialogueNode(npcKey: string, nodeId: string): void {

  const npcData = (dialogueData as Record<string, any>)[npcKey];

  const node: DialogueNode | undefined = npcData?.nodes[nodeId];

  if (!node || !dialogueSpeaker || !dialogueTitle || !dialogueText || !dialogueChoices) {

    closeDialogue();

    return;

  }

  dialogueSpeaker.textContent = node.speaker;

  if (npcKey === 'steward') {
    const tier = townEconomy.getTier();
    const pct = Math.round(tier.discount * 100);
    dialogueTitle.textContent = `${node.speakerTitle || ''} · ${tier.name}${pct > 0 ? ` (${pct}% off)` : ''}`;
  } else {
    dialogueTitle.textContent = node.speakerTitle || '';
  }

  dialogueText.textContent = node.text;

  dialogueChoices.innerHTML = '';

  let validCount = 0;

  node.choices.forEach((choice) => {

    if (choice.requiredItemId) {

      const hasItem = inventory.has(choice.requiredItemId) || (choice.requiredItemId === 'relic_iron_nails' && inventory.has('ITEM_IRON_NAIL'));

      if (!hasItem) return;

    }

    if (choice.requiredStat) {

      const statVal = stats[choice.requiredStat.stat as keyof typeof stats] ?? 0;

      if (statVal < choice.requiredStat.minVal) return;

    }

    validCount++;

    const btn = document.createElement('button');

    btn.className = 'dialogue-choice-btn';

    let label = choice.text;
    if (choice.actionTrigger === 'STEWARD_BUY_HEAL') {
      const price = townEconomy.discountedPrice(Number(choice.actionPayload ?? 25));
      label = `[Buy a healing draught — ${price} moons]`;
    } else if (choice.actionTrigger === 'STEWARD_BUY_TONIC') {
      const price = townEconomy.discountedPrice(Number(choice.actionPayload ?? 30));
      label = `[Buy portable Veil Tonic — ${price} moons (${townEconomy.tonics}/${MAX_TONICS})]`;
    } else if (choice.actionTrigger === 'STEWARD_UPGRADE_BLADE') {
      const nextPrice = townEconomy.nextBladePrice();
      label = nextPrice === null
        ? `[Blade Honing — MAXED (Rank ${MAX_UPGRADE_RANK}/${MAX_UPGRADE_RANK})]`
        : `[Hone Blade Rank ${townEconomy.bladeLevel + 1}/${MAX_UPGRADE_RANK} (+20% dmg) — ${nextPrice} moons]`;
    } else if (choice.actionTrigger === 'STEWARD_UPGRADE_CLOAK') {
      const nextPrice = townEconomy.nextCloakPrice();
      label = nextPrice === null
        ? `[Reinforced Cloak — MAXED (Rank ${MAX_UPGRADE_RANK}/${MAX_UPGRADE_RANK})]`
        : `[Reinforce Cloak Rank ${townEconomy.cloakLevel + 1}/${MAX_UPGRADE_RANK} (+20 Max HP) — ${nextPrice} moons]`;
    } else if (choice.actionTrigger === 'STEWARD_SELL') {
      const payout = townEconomy.curioSellPayout(Number(choice.actionPayload ?? 15));
      label = `[Sell a fortress curio — +${payout} moons (${townEconomy.curios} held)]`;
    }

    btn.innerHTML = `<kbd>${validCount}</kbd> <span>${label}</span>`;

    btn.addEventListener('click', () => chooseDialogueOption(choice));

    dialogueChoices.appendChild(btn);

  });

  if (validCount === 0) {

    const btn = document.createElement('button');

    btn.className = 'dialogue-choice-btn';

    btn.innerHTML = `<kbd>E</kbd> <span>[Farewell / Close]</span>`;

    btn.addEventListener('click', closeDialogue);

    dialogueChoices.appendChild(btn);

  }

}

function chooseDialogueOption(choice: DialogueChoice): void {

  SoundFX.playDialogueNext();

  if (choice.actionTrigger === 'STEWARD_BUY_HEAL') {

    const basePrice = Number(choice.actionPayload ?? 25);
    const maxHp = getPlayerMaxHp();
    const res = townEconomy.buyHealingDraught(playerHP >= maxHp ? townEconomy.maxHp : Math.min(playerHP, townEconomy.maxHp - 1), basePrice);

    if (res.ok) {
      if (res.stashedTonic) {
        updateMoonsHud();
        showToast(`Full HP — stashed as portable Veil Tonic (-${-res.moonsDelta} moons, [H] to drink).`);
      } else {
        const before = playerHP;
        playerHP = Math.min(maxHp, before + 35);
        const healed = Math.max(0, Math.round(playerHP - before));
        updateHUD();
        updateMoonsHud();
        showToast(`Bought a healing draught (-${-res.moonsDelta} moons, +${healed} HP).`);
      }
      SoundFX.playPickup();
      saveCheckpoint();
    } else if (res.reason === 'max_tonics') {
      showToast(`Tonic belt is full (${MAX_TONICS}/${MAX_TONICS}).`);
      SoundFX.playLocked();
    } else {
      showToast('Not enough moons for a draught.');
      SoundFX.playLocked();
    }

  } else if (choice.actionTrigger === 'STEWARD_BUY_TONIC') {

    const basePrice = Number(choice.actionPayload ?? 30);
    const res = townEconomy.buyTonic(basePrice);
    if (res.ok) {
      updateMoonsHud();
      showToast(`Bought portable Veil Tonic (-${-res.moonsDelta} moons, ${townEconomy.tonics}/${MAX_TONICS} — press H to drink).`);
      SoundFX.playPickup();
      saveCheckpoint();
    } else if (res.reason === 'max_tonics') {
      showToast(`Tonic belt is already full (${MAX_TONICS}/${MAX_TONICS}).`);
      SoundFX.playLocked();
    } else {
      showToast('Not enough moons for a Veil Tonic.');
      SoundFX.playLocked();
    }

  } else if (choice.actionTrigger === 'STEWARD_UPGRADE_BLADE') {

    const res = townEconomy.upgradeBlade();
    if (res.ok) {
      updateMoonsHud();
      showToast(`Blade Honed to Rank ${res.rank} (-${-res.moonsDelta} moons, ${Math.round(townEconomy.damageMultiplier * 100)}% melee damage).`);
      SoundFX.playPuzzleSolved();
      saveCheckpoint();
    } else if (res.reason === 'max_rank') {
      showToast('Whisper is already honed to masterwork edge.');
      SoundFX.playLocked();
    } else {
      showToast('Not enough moons for blade honing.');
      SoundFX.playLocked();
    }

  } else if (choice.actionTrigger === 'STEWARD_UPGRADE_CLOAK') {

    const res = townEconomy.upgradeCloak(playerHP);
    if (res.ok) {
      const maxHp = getPlayerMaxHp();
      playerHP = Math.min(maxHp, playerHP + 20);
      updateHUD();
      updateMoonsHud();
      showToast(`Cloak Reinforced to Rank ${res.rank} (-${-res.moonsDelta} moons, Max HP ${maxHp}).`);
      SoundFX.playPuzzleSolved();
      saveCheckpoint();
    } else if (res.reason === 'max_rank') {
      showToast('Your cloak is already fully reinforced.');
      SoundFX.playLocked();
    } else {
      showToast('Not enough moons to reinforce your cloak.');
      SoundFX.playLocked();
    }

  } else if (choice.actionTrigger === 'STEWARD_SELL') {

    const basePayout = Number(choice.actionPayload ?? 15);
    const res = townEconomy.sellCurio(basePayout);
    if (res.ok) {
      updateMoonsHud();
      showToast(`Sold a fortress curio (+${res.moonsDelta} moons, ${townEconomy.curios} left).`);
      SoundFX.playPickup();
      saveCheckpoint();
    } else {
      showToast('No fortress curios to sell — loot guards or solve puzzles first.');
      SoundFX.playLocked();
    }

  } else if (choice.actionTrigger === 'STEWARD_HEAL') {

    playerHP = getPlayerMaxHp();
    townEconomy.addReputation(1);

    updateHUD();
    updateMoonsHud();

    showToast('Rested at the Wayfarer\'s Rest — wounds closed, clock paused.');

    SoundFX.playPickup();
    saveCheckpoint();

  } else if (choice.actionTrigger === 'ACCEPT_QUEST' && choice.actionPayload) {

    const questId = choice.actionPayload;
    const res = questChainManager.acceptQuest(questId);
    if (questId === 'Q0') {
      tutorialDirector.notifyEvent('sable_talked');
      syncTutorialUi();
    }
    if (res.ok && res.quest) {
      SoundFX.playPickup();
      showToast(`Contract Accepted: ${res.quest.title}`);
      updateHUD();
      saveCheckpoint();
    } else if (res.reason === 'already_active') {
      showToast(`Contract already active: ${res.quest?.title ?? questId}`);
    } else if (res.reason === 'already_completed') {
      showToast(`Contract already completed: ${res.quest?.title ?? questId}`);
    }

  } else if (choice.actionTrigger === 'GIVE_ITEM' && choice.actionPayload) {

    if (choice.actionPayload.startsWith('ABILITY_')) {

      abilities.add(choice.actionPayload);

    } else {

      inventory.add(choice.actionPayload);

    }

    tutorialDirector.notifyEvent('item_acquired', choice.actionPayload);
    syncTutorialUi();
    SoundFX.playPickup();

    showToast(`Acquired: ${choice.actionPayload.replace(/_/g, ' ').toUpperCase()}`);

    awardConviction('empathy', 1, `gift:${activeDialogue?.npcKey ?? choice.actionPayload}`);

    syncActiveRoomLocks();

    // Trigger associated room puzzle resolution upon quest dialogue completion

    if (choice.actionPayload === 'ITEM_TANTALUS_GOBLET') {

      solvedPuzzles.add('PUZZLE_FEAST_SATIETY');
      awardPuzzleEconomy('PUZZLE_FEAST_SATIETY');

      SoundFX.playFeastWaltz();

      if (banquetBoarMesh) {

        (banquetBoarMesh.material as THREE.MeshStandardMaterial).color.setHex(0x374151);

        (banquetBoarMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x111827);

      }

    } else if (choice.actionPayload === 'ABILITY_STARLIGHT_DASH') {

      solvedPuzzles.add('PUZZLE_ARBOREAL_WEAVE');
      awardPuzzleEconomy('PUZZLE_ARBOREAL_WEAVE');

      if (rootWallMesh) rootWallMesh.visible = false;

      SoundFX.playTreeGroan();

    } else if (choice.actionPayload === 'ITEM_SUGAR_SPOON') {

      solvedPuzzles.add('PUZZLE_HOSPITALITY_GAMBIT');
      awardPuzzleEconomy('PUZZLE_HOSPITALITY_GAMBIT');

      SoundFX.playWitchGiggle();

    }

    saveCheckpoint();

  } else if (choice.actionTrigger === 'START_COMBAT') {

    closeDialogue();

    if (choice.actionPayload === 'tree_guardian' && treeGuardian) {

      treeGuardian.state = 'chase';

    }

    showToast('Encounter Initiated: Defend yourself!');

    return;

  } else if (choice.actionTrigger === 'ORIN_BLUFF') {

    if (stats.CHA >= 9) {

      questRuntime.setFlag('ORIN_CHA_CHECK_PASSED', true);

      questRuntime.completeQuest('Q_GATEKEEPER_DOUBT');
      tutorialDirector.notifyEvent('orin_resolved');
      syncTutorialUi();
      worldState.recordAllyRecruited('orin');
      const q1Res = questChainManager.completeQuest('Q1');
      if (q1Res) handleQuestCompletions([q1Res]);

      if (activeDialogue) {

        activeDialogue.currentNodeId = 'ORIN_REWARD';

        renderDialogueNode(activeDialogue.npcKey, 'ORIN_REWARD');

      }

      return;

    } else {

      closeDialogue();

      if (orinMesh) {

        orinMesh.traverse((node) => {

          if (node instanceof THREE.Mesh && node.material && 'emissive' in node.material) {

            (node.material as THREE.MeshStandardMaterial).emissive.setHex(0xef4444);

          }

        });

      }

      questRuntime.triggerSteamJam('GH1', 0, -2);

      questRuntime.setFlag('ORIN_CHA_CHECK_FAILED', true);

      showToast('Orin panics! The portcullis jams half-open and scalding steam floods the gatehouse.');

      SoundFX.playGlassShatter();

      return;

    }

  }

  if (choice.nextDialogueNodeId === 'ORIN_GROUNDED') {

    questRuntime.completeQuest('Q_GATEKEEPER_DOUBT');

    questRuntime.setFlag('ORIN_GROUNDED', true);
    tutorialDirector.notifyEvent('orin_resolved');
    syncTutorialUi();
    worldState.recordAllyRecruited('orin');
    const q1Res = questChainManager.completeQuest('Q1');
    if (q1Res) handleQuestCompletions([q1Res]);

  }

  if (choice.nextDialogueNodeId === 'ORIN_REWARD') {

    questRuntime.completeQuest('Q_GATEKEEPER_DOUBT');

    questRuntime.setFlag('QUEST_Q1_REWARDED', true);
    tutorialDirector.notifyEvent('orin_resolved');
    syncTutorialUi();
    worldState.recordAllyRecruited('orin');
    const q1Res = questChainManager.completeQuest('Q1');
    if (q1Res) handleQuestCompletions([q1Res]);

  }

  if (choice.nextDialogueNodeId === 'ORIN_COMBAT') {

    questRuntime.setFlag('ORIN_STR_CHECK_PASSED', true);
    tutorialDirector.notifyEvent('orin_resolved');
    syncTutorialUi();

  }

  if (choice.nextDialogueNodeId && activeDialogue) {

    activeDialogue.currentNodeId = choice.nextDialogueNodeId;

    renderDialogueNode(activeDialogue.npcKey, choice.nextDialogueNodeId);

  } else {

    closeDialogue();

  }

}

// Inventory Database & Modal

const ITEM_LORE_DATABASE: Record<string, { name: string; tier: string; category: string; stats: string; desc: string; icon: string }> = {

  stiletto_shadowhand: {

    name: 'Stiletto of the Shadowhand',

    tier: 'Master Thief Weapon',

    category: 'Dagger',

    stats: '+25 Piercing Dmg, 1.35m Reach',

    desc: 'Folded Victorian carbon steel tempered in whale-oil. Light, silent, and balanced specifically for severing clockwork tension springs.',

    icon: '🗡️'

  },

  ITEM_VOLATILE_SULFUR_POUCH: {

    name: 'Volatile Sulfur Pouch',

    tier: 'Greyport Origin Tool',

    category: 'Alchemical Reagent',

    stats: 'Synthesises Acid Vials that melt Grade-3 brass locks',

    desc: 'A thumbed leather pouch of Greyport brimstone, saltpetre and glass dust. The Gutter-Alchemist never asks whether a lock wants to open — only whether it wants to burn.',

    icon: '🧪'

  },

  ITEM_IRON_NAIL: {

    name: 'Iron Nail (Grounding Relic)',

    tier: 'Common Relic',

    category: 'Tactical Curio',

    stats: '+5 Ethereal Resistance, Grounding',

    desc: 'A heavy forged cold-iron carpenter nail. When driven into stone or held tightly, its sheer material density dispels local phantasms, anchors non-Euclidean perspective stairways, and awakens clockwork automatons from their dream stasis.',

    icon: '📌'

  },

  ABILITY_WALL_LEAP: {

    name: 'Wall Leap',

    tier: 'Acrobatic Traversal',

    category: 'Infiltration Feat',

    stats: 'Enables vertical rebound across walls',

    desc: 'Technique claimed from the Gatehouse Captain. Spring from vertical stonework to reach high parapet embrasures and bypass floor pressure plates.',

    icon: '⚡'

  },

  key_gatehouse: {

    name: 'Gatehouse Key',

    tier: 'Essential Key',

    category: 'Door Mechanism',

    stats: 'Unlocks Inner Barbican Portcullis',

    desc: 'A heavy brass mortise key stamped with Duke Vaelor\'s twin-raven crest. Given by Gatekeeper Orin after his mind was grounded by cold iron.',

    icon: '🗝️'

  },

  ITEM_TANTALUS_GOBLET: {

    name: 'The Tantalus Goblet',

    tier: 'Ethereal Relic',

    category: 'Vessel of Ash',

    stats: 'Dispels Phantom Satiety & Gastronomic Glamours',

    desc: 'Forged in Nozick\'s Crucible. Liquid poured into it drains through invisible capillaries into the nether, demonstrating the hollow nature of phantom sustenance.',

    icon: '🍷'

  },

  ABILITY_STARLIGHT_DASH: {

    name: 'Starlight Dash',

    tier: 'Ancient Arboreal Feat',

    category: 'Phase Traversal',

    stats: 'Surges forward with starlight phase evasion',

    desc: 'Bestowed by Yggdra the Ancient Bough. Uncoils spatial knots and pierces thorny root barriers with pure starlight acceleration.',

    icon: '✨'

  },

  ABILITY_MIRROR_PHASE: {

    name: 'Mirror Phase',

    tier: 'Prismatic Traversal',

    category: 'Phase Traversal',

    stats: 'Phases through iron portcullises and cracked illusion seams',

    desc: 'Acquired by shattering the True Mirror in the Halls of Mirrors. Dash forward into barred gates and cracked illusion seams, phasing through them.',

    icon: 'Prismatic'

  },

  ITEM_SUGAR_SPOON: {

    name: 'Witch\'s Sugar Spoon',

    tier: 'Alchemical Relic',

    category: 'Confectionery Tool',

    stats: 'Stirs Phantasmic Concoctions & Reveals Flues',

    desc: 'Carved by Mother Hazel from petrified sugar cane. Dissolves confectionery illusions and unlocks chimney flue escape routes.',

    icon: '🥄'

  },

  ABILITY_GRAVITON_INVERSION: {

    name: 'Graviton Inversion',

    tier: 'Master Illusionist Feat',

    category: 'Transmutation',

    stats: 'Inverts local gravitational flux',

    desc: 'Acquired upon shattering Archillusionist Vaelor\'s Glass Heart. Inverts local gravitational flux, allowing ascension to the Highest Spire.',

    icon: '🌌'

  },

  ITEM_COLD_IRON_KEY: {

    name: 'Cold-Iron Cloister Key',

    tier: 'Ancient Key',

    category: 'Non-Euclidean Vault',

    stats: 'Unlocks Escherian Wall Portals',

    desc: 'Found in the Relativity Cloister. Stamped with impossible geometry runes, this key stabilizes perspective stairs.',

    icon: '🗝️'

  },

  ITEM_CHIME_TUNER: {

    name: 'Aeolian Chime Tuner',

    tier: 'Harmonic Relic',

    category: 'Acoustic Tool',

    stats: 'Harmonizes Baffle Resonance & Echo Bells',

    desc: 'Constructed of resonant bronze from the Aeolian Bell Tower. Vibrates with pure fourths and fifths when brought near secret passageways.',

    icon: '🔔'

  }

};

// Crafting / Alchemy System

const CRAFTING_RECIPES: { id: string; name: string; icon: string; requires: Record<string, number>; result: string; desc: string }[] = [

  { id: 'smoke_pellet', name: 'Smoke Pellet x3', icon: '💨', requires: { 'ITEM_SULFUR': 2, 'ITEM_CHARCOAL': 1 }, result: 'ITEM_SMOKE_PELLET', desc: 'Break line of sight for 4 seconds. Requires 2 Sulfur + 1 Charcoal.' },

  { id: 'starlight_vial', name: 'Starlight Vial', icon: '✨', requires: { 'ITEM_STARLIGHT_PEPPER': 1, 'ITEM_GLASS_VIAL': 1 }, result: 'ITEM_STARLIGHT_VIAL', desc: 'Restore 40 STA, cure Confused. Requires 1 Starlight Pepper + 1 Glass Vial.' },

  { id: 'focus_draught', name: 'Focus Draught', icon: '👁️', requires: { 'ITEM_MIRROR_SHARD': 1, 'ITEM_STARLIGHT_PEPPER': 1 }, result: 'ITEM_FOCUS_DRAUGHT', desc: '+20% crit for 60s. Requires 1 Mirror Shard + 1 Starlight Pepper.' },

  { id: 'iron_nail', name: 'Iron Nail x5', icon: '📌', requires: { 'ITEM_IRON_ORE': 2 }, result: 'ITEM_IRON_NAIL', desc: 'Grounding relic. Requires 2 Iron Ore.' },

];

let isCraftingOpen = false;

let selectedRecipeId: string | null = null;

function toggleCrafting(): void {

  isCraftingOpen = !isCraftingOpen;

  const modal = document.getElementById('hud-crafting-modal');

  if (!modal) return;

  if (isCraftingOpen) {
    closeAllModals('crafting');
    modal.classList.add('visible');

    renderCraftingRecipes();

    SoundFX.playInventoryToggle(true);

  } else {

    modal.classList.remove('visible');

    SoundFX.playInventoryToggle(false);

  }

}

function renderCraftingRecipes(): void {

  const container = document.getElementById('craft-recipes');

  const titleEl = document.getElementById('craft-details-title');

  const bodyEl = document.getElementById('craft-details-body');

  if (!container) return;

  container.innerHTML = '';

  for (const recipe of CRAFTING_RECIPES) {

    const canCraft = Object.entries(recipe.requires).every(([item, count]) => {

      let have = 0;

      for (const inv of inventory) if (inv === item) have++;

      return have >= count;

    });

    const btn = document.createElement('button');

    btn.className = 'inv-slot';

    btn.style.cssText = 'width:100%;aspect-ratio:auto;padding:10px 14px;flex-direction:row;justify-content:flex-start;gap:12px;cursor:pointer;';

    btn.innerHTML = `<span style="font-size:22px">${recipe.icon}</span><div style="flex:1;text-align:left;"><div style="font-size:13px;font-weight:600;color:#f8fafc">${recipe.name}</div><div style="font-size:10px;color:${canCraft ? '#10b981' : '#ef4444'}">${canCraft ? 'Ready to brew' : 'Missing reagents'}</div></div>`;

    btn.addEventListener('click', () => {

      selectedRecipeId = recipe.id;

      if (titleEl) titleEl.textContent = recipe.name;

      if (bodyEl) bodyEl.innerHTML = `${recipe.desc}<br><br><button id="brew-btn" style="background:#0284c7;border:1px solid #38bdf8;color:#fff;padding:8px 16px;border-radius:6px;cursor:pointer;font-weight:600;${canCraft ? '' : 'opacity:0.4;pointer-events:none;'}" ${canCraft ? '' : 'disabled'}>Brew</button>`;

      const brewBtn = document.getElementById('brew-btn');

      if (brewBtn) brewBtn.addEventListener('click', () => brewRecipe(recipe.id));

    });

    container.appendChild(btn);

  }

  if (titleEl && !selectedRecipeId) titleEl.textContent = 'Select a recipe';

  if (bodyEl && !selectedRecipeId) bodyEl.textContent = 'Click a recipe to see requirements and brew.';

}

function brewRecipe(recipeId: string): void {

  const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);

  if (!recipe) return;

  const canCraft = Object.entries(recipe.requires).every(([item, count]) => {

    let have = 0;

    for (const inv of inventory) if (inv === item) have++;

    return have >= count;

  });

  if (!canCraft) { showToast('Missing reagents'); return; }

  // Consume reagents

  for (const [item, count] of Object.entries(recipe.requires)) {

    let removed = 0;

    for (const inv of [...inventory]) {

      if (inv === item && removed < count) { inventory.delete(inv); removed++; }

    }

  }

  // Add result

  inventory.add(recipe.result);

  syncActiveRoomLocks();

  showToast(`Brewed: ${recipe.name}`);

  SoundFX.playPickup();

  saveCheckpoint();

  renderCraftingRecipes();

  // Update details

  const titleEl = document.getElementById('craft-details-title');

  const bodyEl = document.getElementById('craft-details-body');

  if (titleEl) titleEl.textContent = recipe.name;

  if (bodyEl) bodyEl.innerHTML = `${recipe.desc}<br><br><span style="color:#10b981">Brewed successfully!</span>`;

}

// Lore Codex toggle

let isLoreCodexOpen = false;

function toggleLoreCodex(): void {

  isLoreCodexOpen = !isLoreCodexOpen;

  const modal = document.getElementById('hud-lore-codex-modal');

  if (!modal) return;

  if (isLoreCodexOpen) {
    closeAllModals('loreCodex');
    modal.classList.add('visible');

    renderLoreCodex();

    SoundFX.playInventoryToggle(true);

  } else {

    modal.classList.remove('visible');

    SoundFX.playInventoryToggle(false);

  }

}

function renderLoreCodex(): void {

  const list = document.getElementById('lore-codex-list');

  const titleEl = document.getElementById('lore-codex-title');

  const bodyEl = document.getElementById('lore-codex-body');

  if (!list) return;

  list.innerHTML = '';

  for (const lore of loreObjects) {

    const discovered = discoveredLore.has(lore.id);

    const btn = document.createElement('button');

    btn.className = 'inv-slot';

    btn.style.cssText = 'width:100%;aspect-ratio:auto;padding:10px 14px;flex-direction:row;justify-content:flex-start;gap:12px;cursor:pointer;';

    btn.innerHTML = '<span style="font-size:18px">' + (discovered ? 'scroll' : 'fog') + '</span><div style="flex:1;text-align:left;"><div style="font-size:13px;font-weight:600;color:' + (discovered ? '#f8fafc' : '#64748b') + '">' + (discovered ? lore.name : 'Undiscovered Record') + '</div><div style="font-size:10px;color:#94a3b8">' + (discovered ? lore.sceneId : '???') + '</div></div>';

    if (discovered) {

      btn.addEventListener('click', () => {

        if (titleEl) titleEl.textContent = lore.title;

        if (bodyEl) bodyEl.textContent = lore.text;

      });

    } else {

      btn.style.opacity = '0.4';

      btn.style.cursor = 'default';

    }

    list.appendChild(btn);

  }

  if (titleEl && !discoveredLore.size) titleEl.textContent = 'No records discovered yet';

  if (bodyEl && !discoveredLore.size) bodyEl.textContent = 'Inspect lore objects in the world to fill this codex.';

}

document.getElementById('lore-codex-close-btn')?.addEventListener('click', () => toggleLoreCodex());

// Inventory toggle

function toggleInventory(): void {

  isInventoryOpen = !isInventoryOpen;

  if (!invModal) return;

  if (isInventoryOpen) {
    closeAllModals('inventory');
    invModal.classList.add('visible');

    SoundFX.playInventoryToggle(true);

    renderInventorySlots();

  } else {

    invModal.classList.remove('visible');

    SoundFX.playInventoryToggle(false);

  }

  syncModalOpenClass();

}

function renderInventorySlots(): void {

  if (!invGrid || !invDetailsTitle || !invDetailsBody) return;

  invGrid.innerHTML = '';

  const allItems = ['stiletto_shadowhand', ...Array.from(inventory), ...Array.from(abilities)];

  allItems.forEach((id, idx) => {

    const info = ITEM_LORE_DATABASE[id] || {

      name: id

        .replace(/^(ITEM|ABILITY)_/, '')

        .replace(/_/g, ' ')

        .replace(/\b\w/g, (c) => c.toUpperCase()),

      tier: 'Curio',

      category: 'Item',

      stats: 'Mysterious artifact',

      desc: 'An artifact recovered from the corridors of Veilkeep.',

      icon: '📦'

    };

    const slot = document.createElement('div');

    slot.className = `inv-slot ${idx === 0 ? 'active' : ''}`;

    slot.innerHTML = `<span>${info.icon}</span><span class="inv-slot-name">${info.name}</span>`;

    slot.addEventListener('click', () => {

      document.querySelectorAll('.inv-slot').forEach(s => s.classList.remove('active'));

      slot.classList.add('active');

      invDetailsTitle.innerHTML = `<span style="color:#d4af37">${info.name}</span> <span style="font-size:11px; color:#94a3b8">(${info.tier} · ${info.category})</span>`;

      invDetailsBody.innerHTML = `<div style="color:#38bdf8; font-weight:600; margin-bottom:4px;">${info.stats}</div><div>${info.desc}</div>`;

    });

    invGrid.appendChild(slot);

  });

  if (allItems.length > 0) {

    const first = ITEM_LORE_DATABASE[allItems[0]] || { name: allItems[0], tier: '', category: '', stats: '', desc: '' };

    invDetailsTitle.innerHTML = `<span style="color:#d4af37">${first.name}</span> <span style="font-size:11px; color:#94a3b8">(${first.tier} · ${first.category})</span>`;

    invDetailsBody.innerHTML = `<div style="color:#38bdf8; font-weight:600; margin-bottom:4px;">${first.stats}</div><div>${first.desc}</div>`;

  }

}

invCloseBtn?.addEventListener('click', () => {

  if (isInventoryOpen) toggleInventory();

});

// Victorian Character & Relic Folio Modal

function toggleCharacterFolio(): void {

  isCharFolioOpen = !isCharFolioOpen;

  if (!charModal) return;

  if (isCharFolioOpen) {
    closeAllModals('charFolio');
    charModal.style.display = 'block';

    SoundFX.playFolioToggle();

    renderCharacterFolio();

  } else {

    charModal.style.display = 'none';

  }

  syncModalOpenClass();

}

function renderCharacterFolio(): void {
  const summary = progressionSystem.getSummary();
  const badgeEl = document.getElementById('char-modal-badge');
  if (badgeEl) {
    badgeEl.textContent = `Kaelen Vance • Shadowhand Lv. ${summary.level}`;
  }

  const xpTextEl = document.getElementById('char-xp-text');
  const pointsEl = document.getElementById('char-points-summary');
  const xpFillEl = document.getElementById('char-xp-fill');
  if (xpTextEl) {
    xpTextEl.textContent = summary.xpToNext > 0
      ? `Lv. ${summary.level} • XP ${summary.xp} / ${summary.xpToNext}`
      : `Lv. ${summary.level} • MAX LEVEL`;
  }
  if (pointsEl) {
    pointsEl.textContent = `Attr: ${summary.attributePoints} • Talents: ${summary.talentPoints}`;
  }
  if (xpFillEl) {
    const pct = summary.xpToNext > 0 ? Math.min(100, Math.round((summary.xp / summary.xpToNext) * 100)) : 100;
    xpFillEl.style.width = `${pct}%`;
  }

  const statIds: Array<{ key: AttributeKey; elId: string }> = [
    { key: 'STR', elId: 'stat-str' },
    { key: 'AGI', elId: 'stat-agi' },
    { key: 'VIT', elId: 'stat-vit' },
    { key: 'INT', elId: 'stat-int' },
    { key: 'CHA', elId: 'stat-cha' },
    { key: 'LCK', elId: 'stat-lck' },
  ];
  for (const { key, elId } of statIds) {
    const valEl = document.getElementById(elId);
    if (valEl) valEl.textContent = String(summary.attributes[key]);
  }

  document.querySelectorAll<HTMLButtonElement>('.stat-plus-btn').forEach((btn) => {
    const stat = btn.dataset.stat as AttributeKey | undefined;
    btn.disabled = summary.attributePoints < 1;
    btn.onclick = () => {
      if (!stat) return;
      const res = progressionSystem.spendAttribute(stat);
      if (res.ok) {
        if (stat in stats) stats[stat as keyof typeof stats] += 1;
        playerHP = Math.min(getPlayerMaxHp(), playerHP + (stat === 'VIT' ? 8 : 0));
        SoundFX.playPickup();
        renderCharacterFolio();
        updateHUD();
        saveCheckpoint();
      }
    };
  });

  // 3-Branch Shadowhand Talent Tree
  const talentsContainer = document.getElementById('char-talents-container');
  if (talentsContainer) {
    talentsContainer.innerHTML = '';
    const branches: Array<{ key: 'steel' | 'shadow' | 'veil'; label: string }> = [
      { key: 'steel', label: 'Steel' },
      { key: 'shadow', label: 'Shadow' },
      { key: 'veil', label: 'Veil' },
    ];
    for (const branch of branches) {
      const col = document.createElement('div');
      col.className = 'talent-branch-col';
      col.innerHTML = `<div class="talent-branch-head">${branch.label}</div>`;
      for (const talent of SHADOWHAND_TALENTS.filter((t) => t.branch === branch.key)) {
        const unlocked = progressionSystem.hasTalent(talent.id);
        const card = document.createElement('div');
        card.className = `talent-node-card ${unlocked ? 'unlocked' : ''}`;
        card.title = talent.description;
        card.innerHTML = `<div class="talent-node-name">${talent.name}</div><div class="talent-node-effect">${talent.effectSummary}</div>`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'talent-unlock-btn';
        btn.textContent = unlocked ? 'Unlocked' : 'Unlock';
        btn.disabled = unlocked || summary.talentPoints < 1;
        btn.addEventListener('click', () => {
          const res = progressionSystem.unlockTalent(talent.id);
          if (res.ok) {
            SoundFX.playPuzzleSolved();
            showToast(`Talent Unlocked: ${talent.name} (${talent.effectSummary})`);
            renderCharacterFolio();
            updateHUD();
            saveCheckpoint();
          }
        });
        card.appendChild(btn);
        col.appendChild(card);
      }
      talentsContainer.appendChild(col);
    }
  }

  // Equipped Gear Slots & Owned Gear Armory
  const gearContainer = document.getElementById('char-gear-container');
  if (gearContainer) {
    gearContainer.innerHTML = '';
    const equipped = lootSystem.getEquipped();
    const owned = lootSystem.getOwnedEquipment();
    const bonuses = lootSystem.getEquipmentBonuses();

    const summaryBar = document.createElement('div');
    summaryBar.style.cssText = 'font-size:11px;font-family:Inter,sans-serif;color:#38bdf8;margin-bottom:8px;';
    summaryBar.textContent = `Gear Bonuses: +${bonuses.damageBonus} Dmg · +${bonuses.maxHpBonus} HP · +${Math.round(bonuses.critBonus * 100)}% Crit · +${Math.round(bonuses.sneakBonus * 100)}% Sneak`;
    gearContainer.appendChild(summaryBar);

    for (const slot of ['weapon', 'cloak', 'relic'] as const) {
      const item = equipped[slot];
      const slotLabel = slot.charAt(0).toUpperCase() + slot.slice(1);
      const row = document.createElement('div');
      row.className = `gear-slot-row ${item ? 'equipped' : ''}`;
      row.innerHTML = `<div><strong style="color:#d4af37;">${slotLabel}:</strong> ${item ? `${item.label} <span style="color:#94a3b8;">(${item.rarity})</span>` : '<span style="color:#64748b;">Empty</span>'}</div>`;
      gearContainer.appendChild(row);
    }

    const ownedHeader = document.createElement('div');
    ownedHeader.style.cssText = 'font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#94a3b8;margin:8px 0 4px;';
    ownedHeader.textContent = `Owned Gear (${owned.length})`;
    gearContainer.appendChild(ownedHeader);

    for (const gear of owned) {
      const isEq = equipped[gear.slot]?.id === gear.id;
      const row = document.createElement('div');
      row.className = `gear-slot-row ${isEq ? 'equipped' : ''}`;
      row.innerHTML = `<div><strong style="color:#f8fafc;">${gear.label}</strong> <span style="color:#94a3b8;">(${gear.slot})</span><div style="font-size:10px;color:#94a3b8;">+${gear.damageBonus} Dmg, +${gear.maxHpBonus} HP, +${Math.round(gear.critBonus * 100)}% Crit</div></div>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gear-equip-btn';
      btn.textContent = isEq ? 'Equipped' : 'Equip';
      btn.disabled = isEq;
      btn.addEventListener('click', () => {
        const res = lootSystem.equipItem(gear.id);
        if (res.ok) {
          playerHP = Math.min(getPlayerMaxHp(), playerHP);
          SoundFX.playPickup();
          showToast(`Equipped: ${gear.label}`);
          renderCharacterFolio();
          updateHUD();
          saveCheckpoint();
        }
      });
      row.appendChild(btn);
      gearContainer.appendChild(row);
    }

    const unlockedSet = new Set(questRuntime.achievements);
    const achIds = Object.keys(ACHIEVEMENT_META);
    const achHeader = document.createElement('div');
    achHeader.style.cssText = 'font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#d4af37;margin:10px 0 4px;';
    achHeader.textContent = `Shadowhand Honours (${unlockedSet.size}/${achIds.length})`;
    gearContainer.appendChild(achHeader);

    for (const achId of achIds) {
      const meta = ACHIEVEMENT_META[achId];
      const isUnlocked = unlockedSet.has(achId);
      const row = document.createElement('div');
      row.className = `gear-slot-row ${isUnlocked ? 'equipped' : ''}`;
      row.style.opacity = isUnlocked ? '1' : '0.52';
      row.innerHTML = `<div><strong style="color:${isUnlocked ? '#fbbf24' : '#94a3b8'};">${isUnlocked ? '🏆 ' : '🔒 '}${meta.title}</strong><div style="font-size:10px;color:#94a3b8;">${meta.desc}</div></div>`;
      gearContainer.appendChild(row);
    }
  }

  const cynthiaTierEl = document.getElementById('cynthia-resonance-tier');
  if (cynthiaTierEl) {
    const solvedCount = solvedPuzzles.size;
    cynthiaTierEl.textContent = solvedCount >= 4 ? 'Tier IV · Transcendental Synthesis' :
      solvedCount >= 2 ? 'Tier III · Harmonic Resonance' : 'Tier II · Harmonic Reverberation';
  }

  // Relic Click Listeners

  const relicCards = document.querySelectorAll('.relic-slot-card');

  const relicInfo: Record<string, { title: string; desc: string }> = {

    truth_lens: {

      title: 'Truth Lens (Nozick Glaze Glass)',

      desc: 'Forged in the Royal Lensworks. Holding [Q] pierces phantom satieties, reveals secret passages, and highlights invisible ethereal triggers.'

    },

    echo_bell: {

      title: 'Echo Bell (Aeolian Acoustic Tuning)',

      desc: 'Tapping [F] sends forth an expanding acoustic pulse that vibrates chime crystals, opens echo doors, and disrupts stealth.'

    },

    iron_nails: {

      title: 'Cold-Iron Nails (Grounding Artifact)',

      desc: 'Dense cold-iron nails that pin down dream-flux, stabilize non-Euclidean stairways, and awaken clockwork guards from illusion stasis.'

    },

    starlight_dash: {

      title: 'Starlight Dash (Arboreal Phase Surge)',

      desc: 'Claimed from Yggdra the Ancient Bough. Pressing [C] or [Shift] propels Kaelen through solid thorns and hazardous traps with invulnerability.'

    },

    graviton: {

      title: 'Graviton Inversion (The Highest Spire)',

      desc: 'Bestowed upon shattering the Glass Heart. Inverts local gravitational vectors, permitting vertical ascent and non-Euclidean traversal.'

    },

    tantalus: {

      title: 'Tantalus Goblet (Vessel of Emptiness)',

      desc: 'Acquired in the Cenacle of Eternal Satiety. Drains phantom wine into the void, dissolving false feasts and breaking illusions of satiety.'

    }

  };

  relicCards.forEach((card) => {

    card.addEventListener('click', () => {

      const relicKey = card.getAttribute('data-relic') || '';

      const data = relicInfo[relicKey];

      if (data && charRelicLoreTitle && charRelicLoreBody) {

        charRelicLoreTitle.textContent = data.title;

        charRelicLoreBody.textContent = data.desc;

        SoundFX.playMenuClick();

      }

    });

  });

}

charCloseBtn?.addEventListener('click', () => {

  if (isCharFolioOpen) toggleCharacterFolio();

});

hudCharCard?.addEventListener('click', () => {

  toggleCharacterFolio();

});

// Audio Toggle Button Handler

hudAudioBtn?.addEventListener('click', () => {

  const isMuted = SoundFX.toggleMute();

  if (hudAudioLabel) {

    hudAudioLabel.textContent = isMuted ? 'Music: OFF' : 'Music: ON';

  }

});

// Ending Epilogue Modal Handlers

function openEndingModal(): void {

  isEndingModalOpen = true;

  if (!endingModal) return;

  endingModal.style.display = 'block';

  SoundFX.playChimeTune();

  const endingCards = document.querySelectorAll('.ending-card');

  endingCards.forEach((card) => {

    card.addEventListener('click', () => {

      const endingType = card.getAttribute('data-ending');

      const endingAxis = endingType === 'weave' ? 'empathy' : endingType === 'crown' ? 'solipsism' : 'rationalism';

      awardConviction(endingAxis, 2, `ending:${endingType}`);

      SoundFX.playPuzzleSolved();

      renderEndingEpilogue(endingType || 'shatter');

    });

  });

}

const closeEndingModal = (): void => {
  isEndingModalOpen = false;
  if (endingModal) endingModal.style.display = 'none';
};

document.getElementById('ending-close-btn')?.addEventListener('click', closeEndingModal);
document.getElementById('ending-close-footer-btn')?.addEventListener('click', closeEndingModal);

void openEndingModal;

function renderEndingEpilogue(type: string): void {

  if (!endingEpilogueScroll) return;

  endingEpilogueScroll.style.display = 'block';

  let title = '';

  let body = '';

  if (type === 'shatter') {

    title = 'EPILOGUE I — EXILE OF THE TRUE SKY';

    body = 'You drive your silver stiletto into the facets of the Glass Heart. The crystal explodes into a blinding tempest of starlight, tearing away all illusions, mirrors, and gilded glamours from the mountain citadel. Cynthia\'s spirit ascends like an incandescent comet into the aurora above. As the stone towers crumble into silent ruins, you step onto the mountain pass alone—free of dreams, unburdened by false comfort, facing the cold, beautiful dawn of mortal reality.';

  } else if (type === 'crown') {

    title = 'EPILOGUE II — SOVEREIGN OF THE FRACTAL THRONE';

    body = 'Stepping past the fallen form of Duke Vaelor, you ascend the three obsidian tiers of the Dais and don the Starlight Diadem. The infinite reflections in every corridor bow in unison. The spinning Glass Heart becomes your eternal lamp, and Cynthia remains preserved within the crystal cage as your muse. The outer gates of Veilkeep seal shut against the mundane world. You have become the new Archillusionist, monarch of a kingdom that never was and never shall fade.';

  } else if (type === 'weave') {

    title = 'EPILOGUE III — THE LUCID SANCTUARY';

    body = 'Refusing both destruction and tyranny, you channel your own illusionist will into the resonant frequency of the Glass Heart. Your mind merges with Cynthia\'s spirit in gentle harmony. The cold nightmare of Veilkeep softens into a radiant, lucid sanctuary where weary wanderers find peace and lost souls are sheltered from the harsh world. Together, you weave the living starlight into an everlasting haven between dream and memory.';

  } else {

    title = 'EPILOGUE IV — GROUNDED IN COLD IRON';

    body = 'You draw the heavy cold-iron nail and the ancient mortise key from your satchel and drive them straight into the heart of the obsidian dais. A deep resonant shockwave shudders through the rock. Every mirror shatters, every starlight spire dematerializes, and the gilded phantasms vanish like smoke. What remains is a quiet, weathered Victorian manor of damp slate and moss, washed clean by the morning autumn rain. The spell is broken. The world is awake.';

  }

  endingEpilogueScroll.innerHTML = `

    <div style="font-size: 15px; font-weight: 700; color: #fbbf24; margin-bottom: 8px;">${title}</div>

    <div style="font-family: 'Inter', sans-serif; font-size: 12.5px; line-height: 1.8; color: #e2e8f0; margin-bottom: 14px;">${body}</div>

    <div style="text-align: center;">

      <button class="map-travel-btn" style="display: inline-flex; width: auto; padding: 8px 18px;" onclick="location.reload()">↺ Begin New Expedition</button>

    </div>

  `;

}

// Inspectable Lore Objects

interface LoreObject {

  id: string;

  sceneId: SceneId;

  name: string;

  pos: { x: number; y: number; z: number };

  title: string;

  text: string;

  mesh?: THREE.Group;

}

const loreObjects: LoreObject[] = [

  {

    id: 'LORE_S00',

    sceneId: 'S00',

    name: "Cynthia's Glass Rose",

    pos: { x: -3.5, y: 0.5, z: 2.0 },

    title: "Archival Record — Cynthia's Glass Rose",

    text: "A delicate spun-glass rose left on the sunken courtyard balustrade.\n\nEtched into the stem with an artisan's diamond burr:\n'To Alistair, before the clocks stop and the reflections take the throne. Never look into the Grand Mirror with both eyes open.'",

  },

  {

    id: 'LORE_OW1',

    sceneId: 'OW1',

    name: "Duke Vaelor's Despatch",

    pos: { x: -3.5, y: 0.5, z: 2.0 },

    title: "Archival Record — Despatch from Duke Vaelor",

    text: "Field Orders recovered from an abandoned courier pouch:\n\n'The mirror seals are holding along the outer barbican, but the reflection in the Great Hall has ceased to imitate my movements. It watches. It smiles. Orin has grounded his post with cold iron, but even iron cannot stop a dream once it learns to breathe.'",

  },

  {

    id: 'LORE_GH2',

    sceneId: 'GH2',

    name: "Garrison Daguerreotype",

    pos: { x: 3.5, y: 0.5, z: -1.0 },

    title: "Archival Record — Garrison Daguerreotype (1888)",

    text: "A silver-plate photograph of the Gatehouse garrison dated Autumn 1888.\n\nThe faces of all twelve guardsmen have been scratched away with a cold-iron stylus, leaving only silver silhouettes reflecting the room behind you.",

  },

  {

    id: 'LORE_BQ1',

    sceneId: 'BQ1',

    name: "Banquet of Ashes Menu",

    pos: { x: 3.2, y: 0.5, z: 0.5 },

    title: "Archival Record — Archival Menu of the Eve of Betrothal (1886)",

    text: "An ornate gold-leaf menu recovered from Lord Morvath's place setting:\n\n'First Course: Roasted Swan in Spun Amber.\nSecond Course: Candied Nightingale Tongue in Fig Wine.\n\nNote in margins: We have chewed these phantom figs for two hundred years. Our teeth are worn to dust, yet the hunger never ceases.'",

  },

  {

    id: 'LORE_AG1',

    sceneId: 'AG1',

    name: "Yggdra's Heartwood Rings",

    pos: { x: 3.2, y: 0.5, z: 0.5 },

    title: "Archival Record — Arborist's Chronicle of the World Bough",

    text: "Inscribed upon a ring of petrified sapwood:\n\n'The root does not hunger for light, nor does the branch fear the night. Speak three truths to the ringed eye, and the bramble road shall yield.'",

  },

  {

    id: 'LORE_MH1',

    sceneId: 'MH1',

    name: "Hazel's Confectionery Ledger",

    pos: { x: -3.2, y: 0.5, z: 0.5 },

    title: "Archival Record — Mother Hazel's Recipe Folio",

    text: "A sticky parchment bound with dried peppermint bark:\n\n'Three parts marzipan to six parts spun starlight. Let the guests sip until their feet turn into gingerbread pedestals. True hospitality never lets a traveler leave hungry.'",

  },

  {

    id: 'LORE_SAN1',

    sceneId: 'SAN1',

    name: "Vaelor's Final Epilogue",

    pos: { x: 3.2, y: 0.5, z: -3.0 },

    title: "Archival Record — Archillusionist Vaelor's Testament",

    text: "Fragment of crystalline glass suspended in midair:\n\n'The Glass Heart beats not with blood, but with the memory of light. Break the mirror, and you break the world we built to keep out the void.'",

  },

  {

    id: 'LORE_HM1',

    sceneId: 'HM1',

    name: "Mirror Wraith's Reflection",

    pos: { x: 0, y: 0.5, z: -2.0 },

    title: "Archival Record - The True Mirror",

    text: "A silvered glass shard from the shattered True Mirror.\n\nWithin its fractured surface, a single eye stares back - not your own. It blinks. It smiles. It remembers every face that ever looked into it, and it has been waiting for yours since the fortress was built.",

  },

  {

    id: 'LORE_BQ1',

    sceneId: 'BQ1',

    name: "Lord Morvath's Menu",

    pos: { x: 2.0, y: 0.5, z: 1.0 },

    title: "Archival Record - The Cenacle Menu",

    text: "A handwritten menu card, the ink still wet despite decades of abandonment.\n\nFirst Course: Phantasmic Roast Boar (served with Hollow Satiety). Second Course: Starlight Pepper Consomme. Third Course: The Glass Heart (Vaelor's own recipe - not for consumption).\n\nA footnote reads: The feast is eternal. The guests are not.",

  },

  {

    id: 'LORE_AG1',

    sceneId: 'AG1',

    name: "Yggdra's Ring Count",

    pos: { x: -2.0, y: 0.5, z: 0.0 },

    title: "Archival Record - The Ancient Bough",

    text: "Carved into the bark of the great tree, in a script older than the fortress:\n\nEach ring is a year Vaelor stole from the world above. I have counted seven hundred and twelve. He will take seven hundred and thirteen unless the thief with the cold-iron nail finds the root of the lie.",

  },

  {

    id: 'LORE_MH1',

    sceneId: 'MH1',

    name: "Hazel's Recipe Book",

    pos: { x: 1.5, y: 0.5, z: -1.5 },

    title: "Archival Record - Mother Hazel's Confectionery",

    text: "A sugar-stained recipe book, open to a page titled Phantasmic Confectionery:\n\n1 part Starlight Pepper, 2 parts Dream-Sugar, 1 pinch of Truth. Stir counter-clockwise with the Sugar Spoon. The resulting confection will dissolve any illusion it touches - including the illusion of safety.",

  },

  {

    id: 'LORE_SAN1',

    sceneId: 'SAN1',

    name: "Vaelor's Confession",

    pos: { x: 0, y: 0.5, z: 2.0 },

    title: "Archival Record - The Archillusionist's Confession",

    text: "A parchment nailed to the Starlight Throne with a cold-iron nail:\n\nI built this fortress to protect Cynthia's heart from the world. Instead, I imprisoned her in glass and called it love. The thief who reads this has already gone further than I ever dared. Shatter the heart. Free her. And forgive me, if you can.",

  },

  {

    id: 'LORE_CO3',

    sceneId: 'CO3',

    name: "Duchess Seraphina's Playbill",

    pos: { x: 0, y: 0.5, z: -2.0 },

    title: "Archival Record - The Crystal Theater",

    text: "A playbill for 'The Mirror's Lament' by Duchess Seraphina Vane.\n\nThe performance requires a volunteer from the audience. The volunteer will be asked to look into the Crystal Mirror and describe what they see. WARNING: The mirror does not reflect what is. It reflects what was. Or what will be.\n\nA handwritten note: I tried to warn them. The mirror shows not the future, but the truth. And the truth is that the fortress is already broken. We are all just reflections of what we used to be.",

  },

  {

    id: 'LORE_PB1',

    sceneId: 'PB1',

    name: "Warden's Logbook",

    pos: { x: 2.0, y: 0.5, z: -1.0 },

    title: "Archival Record - The Abyssal Prison",

    text: "Warden Malakor's logbook, entries spanning three centuries:\n\n'Day 1: The first prisoner arrived. He claimed to be a mirror-maker. He said the mirrors in the fortress were not reflections but windows. I had him locked in the deepest cell.\n\nDay 400: The mirror-maker is dead, but his mirrors still show things that are not there. The guards refuse to patrol past Cell 7.\n\nDay 1200: I have become what I guarded against. The cold iron keyring burns in my hand, and I can hear the mirrors whispering my name. I am no longer the warden. I am the prisoner.'",

  },

  {

    id: 'LORE_RG1',

    sceneId: 'RG1',

    name: "Gardener's Almanac",

    pos: { x: -2.0, y: 0.5, z: 1.0 },

    title: "Archival Record - The Rooftop Gardens",

    text: "A gardener's almanac, entries in increasingly frantic handwriting:\n\n'Spring: The starlight peppers are blooming early this year. The wind carries their scent down into the fortress, and the guards say they can taste starlight on their tongues.\n\nSummer: The wind cones are spinning backward. I have tried to stop them, but they seem to be powered by something deeper than wind. The vista point shows a view of the fortress that does not match the architecture.\n\nAutumn: I climbed to the vista point today and saw myself standing in the courtyard below. I was not there. I was here. The wind knows something I do not.'",

  },

  {

    id: 'LORE_TR1',

    sceneId: 'TR1',

    name: "Curator's Catalogue",

    pos: { x: 1.0, y: 0.5, z: 0.0 },

    title: "Archival Record - The Trophy Hall",

    text: "A curator's catalogue of the fortress's collected trophies:\n\n'Item 1: The Glass Heart of Cynthia (on loan from the Sanctum). Item 2: The Captain's Halberd (recovered from the Gatehouse). Item 3: The Warden's Keyring (confiscated). Item 4: The Starlight Lens (donated by Astromancer Zephyra).\n\nNOTE: Item 7 (The Mimic Chest) has been reclassified from 'Decorative' to 'Active Threat' after it consumed a junior curator. Please do not open. Please do not touch. Please do not look at it for too long. It is watching.'",

  },

  {

    id: 'LORE_CR1',

    sceneId: 'CR1',

    name: "Archivist Aurelia's Inverted Journal",

    pos: { x: 0, y: 0.5, z: -2.0 },

    title: "Archival Record - The Chronomantic Scriptorium",

    text: "Lady Aurelia the Inverted's journal, written in reverse chronology:\\n\\n'I have already told you the answer to the bridge. You will ask me tomorrow. I am writing this yesterday.\\n\\nThe portcullis does not lock forward. It locks backward. To unlock it, you must present the ending before the beginning. The ash is the memory of the fire. The fire is the memory of the spark. Deposit the Ouroboros, reverse-ignite the braziers, and turn the key against the clock. Only then will the vault remember that it was always open.'",

  },

  {

    id: 'LORE_MS3',

    sceneId: 'MS3',

    name: "Maestro's Annotated Score",

    pos: { x: 0, y: 0.5, z: -2.0 },

    title: "Archival Record - The Gilded Music Salon",

    text: "Maestro Niccolo's annotated score for 'The Cadence of Resonant Harmonies':\\n\\n'The salon is trapped in dissonant stasis. The spirits of the Royal Starlight Consort play eternally, never resolving. To break the loop, one must strike the three glass-armonica lanes in harmonic sequence. The mallet must be wielded by one who has heard the true chord. The score is written in starlight ink; it can only be read by moonlight.'",

  },

  {

    id: 'LORE_GH1',

    sceneId: 'GH1',

    name: "Guard Captain's Patrol Ledger",

    pos: { x: 2, y: 0.5, z: -1 },

    title: "Archival Record - Gatehouse Exterior",

    text: "Captain Malakor's patrol ledger, water-stained and dog-eared:\\n\\n'0600: Perimeter check. East cliff trellis secure. 0800: Orin reported at the gatehouse door. Refused entry to a hooded figure. 1200: Steam-jam in the lift gate. Iron nail required. 1800: Dreamwalker patrol spotted on the battlements. They do not attack, but they watch. 2200: All quiet. The mirrors in the gatehouse reflect things that are not there. I have stopped looking.'",

  },

  {

    id: 'LORE_B1',

    sceneId: 'B1',
    name: "Barracks Quartermaster's Inventory",
    pos: { x: 0, y: 0.5, z: 2 },
    title: "Archival Record - Barracks Hall",
    text: "A quartermaster's inventory of the barracks armory:\\n\\n'Standard issue: 12 halberds, 6 crossbows, 200 iron bolts. Special issue: 1 Cold-Iron Nail (confiscated from Gatehouse), 1 Tachyon Phial (on loan from Chronomantic Scriptorium), 1 Brass Cog (jam repair kit). NOTE: The armory key has been duplicated. The warden holds one copy. The other is hidden in the warden's desk, beneath the false bottom. Do not tell the captain.'",
  },
  {
    id: 'LORE_SQ1',
    sceneId: 'SQ1',
    name: "Servant's Hidden Diary",
    pos: { x: -2, y: 0.5, z: 1 },
    title: "Archival Record - Servants Quarters",
    text: "A servant's diary, hidden beneath the hearth mantle:\\n\\n'Mother says the fortress is alive. She says the mirrors are its eyes and the steam pipes are its veins. I think she is right. Last night I saw the Dreamwalkers walking through the walls. They did not see me. I think they are looking for something. Or someone. The warden's daughter. She is not dead. She is in the mirrors. I heard her singing.'",
  },
  {
    id: 'LORE_RC1',
    sceneId: 'RC1',

    name: "Escher's Perspective Notes",
    pos: { x: 0, y: 0.5, z: -2 },
    title: "Archival Record - Relativity Cloister",
    text: "Architect Escher's perspective notes, found pinned to a ceiling that functions as a floor:\\n\\n'Gravity is a convention, not a law. The cloister has no single up. Each stairway landing declares itself the floor, and the world rearranges to agree. The Dreamwalkers walk on whatever plane they believe is down. To navigate, one must choose a floor and commit. Iron Nails anchor the choice. Without them, the perspective shifts beneath your feet. The dining table at the center is the only place where all perspectives agree.'",
  },
  {
    id: 'LORE_AL1',
    sceneId: 'AL1',

    name: "Vex's Lab Notebook",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Alchemist's Lab",
    text: "Vex's lab notebook, pages stained with volatile compounds:\\n\\n'Experiment 47: The unstable formula reacts to starlight. When exposed to moonlight, it crystallizes into a stable compound. When exposed to sunlight, it detonates. I have lost three apprentices to sunlight.\\n\\nExperiment 52: The formula can be stabilized with a catalyst. The catalyst is starlight pepper extract, found only in the Rooftop Gardens. The gardener will not sell it. I will have to steal it.'",
  },
  {
    id: 'LORE_AT1',
    sceneId: 'AT1',
    name: "Astromancer Zephyra's Star Chart",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Astronomy Tower",
    text: "Astromancer Zephyra's star chart, annotated in silver ink:\\n\\n'The constellation of the Veil is not a constellation. It is a map. Each star corresponds to a room in the fortress. When the stars align, the hidden door in the Star Chamber opens. The alignment occurs once per century, during the midnight bell toll. Vaelor built the tower to watch for this alignment. He is waiting for something. Or someone.'",
  },
  {
    id: 'LORE_BT1',
    sceneId: 'BT1',
    name: "Bell Ringer's Journal",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Belfry of the Void",
    text: "The bell ringer's journal, found in the belfry:\\n\\n'The bells do not ring. They sing. Each bell produces a note that corresponds to a floor of the fortress. When all five bells ring in harmony, the Aeolian baffles open, and the wind carries the sound to the void. The void listens. The void answers. I have heard it answer. It said: The mirror is already broken. You are just the last to know.",
  },
  {
    id: 'LORE_VR1',
    sceneId: 'VR1',
    name: "Dreamwalker's Testimony",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Void Realm Threshold",
    text: "A Dreamwalker's testimony, transcribed by a scribe who has since forgotten his own name:\\n\\n'I walked through the wall. I did not choose to. The wall chose for me. On the other side, there is no fortress. There is no courtyard. There is only the dream. The dream is not Vaelor's. The dream is ours. We are all dreaming the same dream, and the dream is that the fortress is real. It is not. It never was.'",
  },
  {
    id: 'LORE_TR2',
    sceneId: 'TR2',
    name: "Beast Handler's Field Notes",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Trophy Hall Beast Row",
    text: "A beast handler's field notes, found beside a trophy case:\\n\\n'Beast 7: The Colosseum Beast. Captured from the Void Realm. It is not a beast. It is a reflection of a beast. It has no body. It has only a shape. When the shape is broken, the reflection shatters. The curator wants to display it. I have told him: do not display it. It will show the audience what they are afraid of. And the audience is always afraid of themselves.'",
  },
  {
    id: 'LORE_U1',
    sceneId: 'U1',
    name: "Monk's Prayer Beads",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Undercrypt Entrance",
    text: "A monk's prayer beads, each bead engraved with a name:\\n\\n'These are the names of the monks who built the Undercrypt. They came to the fortress to pray for Vaelor's daughter. Vaelor thanked them by sealing them in the crypt. They did not mind. They said the crypt was closer to God. They were wrong. The crypt is closer to the mirrors. And the mirrors are closer to the truth. And the truth is that God is a reflection, and the reflection is broken.'",
  },
  {
    id: 'LORE_AL2',
    sceneId: 'AL2',
    name: "Storage Room Inventory",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Alchemist Storage",
    text: "An inventory of the alchemist's storage room:\\n\\n'Standard reagents: 12 flasks of starlight extract, 6 vials of volatile sulfur, 3 crucibles. Special items: 1 Cracked Pocket Watch (on loan from Master Vane), 1 Tachyon Phial (on loan from Chronomantic Scriptorium). WARNING: Do not store volatile sulfur near open flame. The last accident cost us the east wall.'",
  },
  {
    id: 'LORE_AT2',
    sceneId: 'AT2',
    name: "Constellation Floor Inscription",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Constellation Floor",
    text: "An inscription on the constellation floor, worn smooth by centuries of footsteps:\\n\\n'When the stars are right, the floor becomes a map. Each constellation is a room. Each line is a door. The door opens only when the star it points to is directly overhead. The Astromancer watches. The Astromancer waits. The Astromancer knows that the alignment will come, and when it comes, the hidden room will reveal what Vaelor hid there: the truth about Cynthia.'",
  },
  {
    id: 'LORE_GH4',
    sceneId: 'GH4',
    name: "Vent Passage Graffiti",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Gatehouse Vent",
    text: "Graffiti scratched into the vent passage wall by a desperate hand:\\n\\n'I climbed up through the vent to escape the guards. The vent goes up, but it also goes sideways. I think it goes everywhere. The fortress is hollow. The walls are not walls. They are pipes. The steam is not steam. It is breath. The fortress is breathing. I can hear it breathing. I am inside its lungs.'",
  },
  {
    id: 'LORE_PB2',
    sceneId: 'PB2',
    name: "Guard Post Orders",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Prison Guard Post",
    text: "Standing orders posted at the guard post:\\n\\n'1. Do not speak to the prisoners. 2. Do not look in the mirrors. 3. Do not enter Cell 7 after midnight. 4. If you hear singing, report to the warden immediately. 5. If the singing stops, do not investigate. 6. If the singing starts again, pray. NOTE: The singing has not stopped in 300 years. The guards who pray are the ones who survive.'",
  },
  {
    id: 'LORE_RG2',
    sceneId: 'RG2',
    name: "Wind Maze Carving",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Rooftop Wind Maze",
    text: "A carving on the wind maze wall, weathered by centuries of wind:\\n\\n'The wind does not blow. It speaks. Each gust is a word. Each silence is a sentence. The maze is a message, written in wind, for anyone who can read it. The message is: the fortress is a mirror. The mirror is a door. The door is a dream. The dream is yours. Wake up.'",
  },
  {
    id: 'LORE_U2',
    sceneId: 'U2',
    name: "Monk Tomb Inscription",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Monk Tombs",
    text: "An inscription on a monk's tomb:\\n\\n'Brother Aldric. He prayed for 40 years. He never saw the sun. He said the mirrors were enough. He said the mirrors showed him God. On his deathbed, he said: God is not in the mirrors. The mirrors are in God. And God is broken. And we are the pieces.'",
  },
  {
    id: 'LORE_AL3',
    sceneId: 'AL3',
    name: "Vex's Final Formula",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Vex's Office",
    text: "Vex's final formula, written on a scrap of parchment:\\n\\n'The unstable formula is not a weapon. It is a key. When stabilized, it opens a door that has no physical location. The door is in the mirrors. The mirrors are in the mind. The mind is in the dream. And the dream is the fortress. The fortress is the formula. The formula is unstable because the fortress is unstable. Stabilize the formula, and the fortress stabilizes. Or shatters.'",
  },
  {
    id: 'LORE_AT3',
    sceneId: 'AT3',
    name: "Hidden Room Star Map",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Hidden Room",
    text: "A star map hidden behind a false wall in the astronomy tower:\\n\\n'The hidden room contains the answer to the constellation puzzle. The constellation of the Veil, when mapped onto the fortress floor, reveals the location of Vaelor's sanctum. The sanctum is not in the fortress. It is beneath it. The entrance is in the courtyard, beneath the fountain. The fountain is a mirror. The mirror is a door. The door is sealed with starlight.'",
  },
  {
    id: 'LORE_PB3',
    sceneId: 'PB3',
    name: "Warden's Confession",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Warden Office",
    text: "The warden's confession, found in a locked drawer:\\n\\n'I have been the warden for 300 years. I did not choose this. The fortress chose me. The mirrors chose me. I see things in the mirrors that are not there. I see Cynthia. She is not dead. She is in the mirrors. She is in all the mirrors. She is the mirrors. Vaelor did not crystallize her. He crystallized himself. Cynthia is the fortress. And the fortress is dreaming.'",
  },
  {
    id: 'LORE_PB4',
    sceneId: 'PB4',
    name: "Escape Tunnel Map",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Escape Tunnel",
    text: "A map of the escape tunnel, drawn in charcoal on a scrap of cloth:\\n\\n'The tunnel leads from the prison block to the outer wards. It was dug by a prisoner who escaped 200 years ago. He did not escape. He came back. He said the outside was worse than the inside. He said the fortress is the only real place. Everything outside is a dream. He went back to his cell. He locked the door from the inside. He never left again.'",
  },
  {
    id: 'LORE_RG3',
    sceneId: 'RG3',
    name: "Glider Launch Instructions",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Glider Launch",
    text: "Instructions for the glider launch, carved into the launch platform:\\n\\n'The glider is not a glider. It is a mirror. When you launch, you do not fly. You reflect. The wind carries your reflection to the vista point. At the vista point, you will see yourself standing in the courtyard. You were never in the courtyard. You were always here. The glider does not move you. It moves the world.'",
  },
  {
    id: 'LORE_U3',
    sceneId: 'U3',
    name: "Echo Chamber Resonance",
    // Keep the lore lectern off the bell's centre line: at (0,-1) it sat
    // between the player and the Echo Chamber mirror and always claimed the E
    // press before the puzzle handler.
    pos: { x: -3.0, y: 0.5, z: 1.2 },
    title: "Archival Record - Echo Chamber",
    text: "A resonance map of the echo chamber:\\n\\n'The chamber amplifies sound. But it also amplifies thought. When you speak in the chamber, your words echo. But the echoes are not your words. They are the words of someone else. Someone who spoke here before you. Someone who will speak here after you. The chamber does not echo the past. It echoes the future. Listen carefully. The future is trying to warn you.'",
  },
  {
    id: 'LORE_CO1',
    sceneId: 'CO1',
    name: "Colosseum Spectator's Note",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - The Veil Colosseum",
    text: "A note found beneath a spectator's seat in the colosseum:\\n\\n'The audience is not watching the fight. The audience is the fight. Each spectator is a Dreamwalker, and each Dreamwalker is a mirror. When the fighter dies, the mirror shatters, and the audience sees themselves. Vaelor stages these trials to watch his subjects confront their own reflections. The beast in the arena is not a beast. It is the fighter's fear, given form.'",
  },
  {
    id: 'LORE_GH3',
    sceneId: 'GH3',
    name: "Captain's Last Orders",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Captain's Landing",
    text: "The captain's last orders, found on his body:\\n\\n'If you are reading this, I am dead. The hooded figure who entered the gatehouse was not a thief. It was a mirror. It wore my face. It knew my name. It knew my wife's name. I could not strike it. You cannot strike a mirror. You can only shatter it. And when you shatter it, you shatter yourself. Do not look in the gatehouse mirrors. They are not mirrors. They are doors. And the doors are opening.'",
  },
  {
    id: 'LORE_RG4',
    sceneId: 'RG4',
    name: "Vista Point Inscription",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Rooftop Vista",
    text: "An inscription at the vista point, overlooking the fortress:\\n\\n'From here, you can see the entire fortress. You can see the courtyard, the gatehouse, the spire, the gardens. You can see everything. But you cannot see yourself. Because you are not here. You are in the courtyard. You are in the gatehouse. You are in the spire. You are everywhere. And you are nowhere. The fortress is a mirror, and you are the reflection.'",
  },
  {
    id: 'LORE_TR3',
    sceneId: 'TR3',
    name: "The Slain Beast's Tag",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - The Slain Beast",
    text: "A tag attached to a trophy in the hall:\\n\\n'Specimen 7: The Colosseum Beast. Origin: Void Realm. Classification: Reflection. Status: Slain. Note: The beast was not slain. It was unmade. When the fighter struck the killing blow, the beast's reflection shattered, and the beast ceased to exist. It was never real. It was a mirror. And the mirror is broken. And the fighter is now a mirror. And the mirror is watching.'",
  },
  {
    id: 'LORE_TR4',
    sceneId: 'TR4',
    name: "Curator's Final Entry",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Curator's Alcove",
    text: "The curator's final entry, written in a shaking hand:\\n\\n'I have catalogued 47 trophies. I have not catalogued the 48th. The 48th trophy is a mirror. It shows the curator. I am the curator. The mirror shows me sitting at my desk, cataloguing trophies. I am cataloguing the mirror. The mirror is cataloguing me. I do not know which of us is real. I think neither of us is. I think the trophy hall is the mirror, and we are all trophies.'",
  },
  {
    id: 'LORE_U4',
    sceneId: 'U4',
    name: "Sealed Vault Inscription",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Secret Vault",
    text: "An inscription on the sealed vault door:\\n\\n'The vault contains what Vaelor feared most. Not his daughter's death. Not his own madness. The truth. The truth is that the fortress is a mirror, and the mirror is a door, and the door is a dream, and the dream is a reflection, and the reflection is Cynthia. Cynthia is not in the mirrors. Cynthia is the mirrors. And the mirrors are breaking. And when they break, the dream ends. And when the dream ends, we wake up. And waking up is dying.'",
  },
  {
    id: 'LORE_VR2',
    sceneId: 'VR2',
    name: "Dream Logic Room Notes",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Dream Logic Room",
    text: "Notes found in the dream logic room, written in a hand that is not the author's:\\n\\n'The room does not follow logic. It follows dream. In the dream, up is down, left is right, and the door you entered through is not the door you will exit through. The Dreamwalkers know this. They have always known this. They are not walking. They are dreaming. And the dream is the fortress. And the fortress is a mirror. And the mirror is you.'",
  },
  {
    id: 'LORE_VR3',
    sceneId: 'VR3',
    name: "The Core's Whisper",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - The Void Core",
    text: "A whisper, transcribed by a scribe who has since forgotten his own name:\\n\\n'At the core of the void, there is no void. There is a mirror. The mirror shows the dreamer. The dreamer is you. You are dreaming the fortress. The fortress is dreaming you. Neither of you is real. Both of you are real. The mirror does not lie. The mirror does not tell the truth. The mirror shows what is. And what is, is a dream. And the dream is waking up.'",
  },
  {
    id: 'LORE_RS6',
    sceneId: 'RS6',
    name: "The Diner's Perspective Lens",
    pos: { x: 0, y: 0.5, z: -1 },
    title: "Archival Record - Relativity Cloister Dining Table",
    text: "A perspective lens, found on the dining table where a Dreamwalker sits eternally:\\n\\n'The diner has been sitting here for 300 years. He has not eaten. He has not spoken. He has only watched. When you sit across from him and share the meal, he will give you the lens. The lens shows the true up. The true up is not above. The true up is inside. The fortress is inside you. You are inside the fortress. The mirror is inside the mirror. And the mirror is you.'",
  },
  {
    id: 'LORE_MZ1_A',
    sceneId: 'MZ1',
    name: 'Seeker Plaque',
    pos: { x: -6, y: 0.5, z: 2.5 },
    title: 'Archival Record — The Hedge Seeker Plaque',
    text: "A weathered brass plaque half-swallowed by bramble, scratched over many times by many hands:\n\n'I followed the raven through the hedge for nine nights. On the ninth night the hedge turned and I turned with it, and I came out where I began, but younger. The Wizard is not at the centre. The Wizard is the one who keeps turning the hedge. Do not walk to the centre. Walk against the turn.'\n\nBeneath it, fresher: 'It lies. The centre is real. - K.'",
  },
  {
    id: 'LORE_MZ1_B',
    sceneId: 'MZ1',
    name: 'Wizard Trail Marker',
    pos: { x: 7, y: 0.5, z: -3.5 },
    title: 'Archival Record — Trail Marker of the Star-Seeker',
    text: "A ring of blue phosphor flora grown into the shape of an arrow, all of it leaning toward the south gate:\n\n'The Wizard passed here in the year the clocks stopped. He cut the false stars out of the sky with a paring knife and left them in the hedge to rot. Where a false star rots, the flora turns blue. Follow the blue and you will find what he could not cut.'",
  },
];
function openLore(obj: LoreObject): void {
  if (!loreModal || !loreModalTitle || !loreText) return;
  closeAllModals('lore');
  loreModalTitle.textContent = obj.title;
  loreText.textContent = obj.text;
  discoveredLore.add(obj.id);
  loreModal.classList.add('visible');
  SoundFX.playLoreInspect();
  isLoreOpen = true;
}
function closeLore(): void {
  loreModal?.classList.remove('visible');
  isLoreOpen = false;
}
loreCloseBtn?.addEventListener('click', closeLore);
// Pause Menu Handlers
function togglePause(force?: boolean): void {
  isPaused = force !== undefined ? force : !isPaused;
  if (!pauseModal) return;
  if (isPaused) {
    closeAllModals('pause');
    pauseModal.classList.add('visible');
  } else {

    pauseModal.classList.remove('visible');

  }

  syncModalOpenClass();

}

pauseCloseBtn?.addEventListener('click', () => togglePause(false));

btnResume?.addEventListener('click', () => togglePause(false));

btnRestartCp?.addEventListener('click', () => {

  togglePause(false);

  respawn();

});

volMusic?.addEventListener('input', (e) => {

  const val = Number((e.target as HTMLInputElement).value);

  SoundFX.setMusicVolume(val / 100);

  audioManager.setVolume(val / 100);

});

function syncControlStyleButton(): void {
  if (!btnToggleControlStyle) return;
  btnToggleControlStyle.textContent =
    movementControlStyle === 'cardinal' ? 'Cardinal (Skyrim)' : 'Isometric Diagonal';
}
syncControlStyleButton();

btnToggleControlStyle?.addEventListener('click', () => {
  movementControlStyle = movementControlStyle === 'cardinal' ? 'isometric' : 'cardinal';
  localStorage.setItem('veilkeep.controlStyle', movementControlStyle);
  syncControlStyleButton();
  showToast(
    movementControlStyle === 'cardinal'
      ? 'Controls: Cardinal WASD (Skyrim Style)'
      : 'Controls: Isometric Diagonal WASD',
  );
});

// Harmonic Parry Stance
function tryParry(): void {
  if (parryTimer > 0) return;
  parryTimer = 0.42;
  parryBadge?.classList.remove('parry-ready');
  parryBadge?.classList.add('active');
  const cState = mainChar?.combat.state ?? 'Light_Attack_1';
  const tier: 1 | 2 | 3 = cState === 'Heavy_Combo_Finisher' ? 3 : (cState === 'Light_Attack_2' ? 2 : 1);
  SoundFX.playComboSlash(tier);
  mainChar?.combat.setBlock(true);
  flashMesh(playerMesh, 0xf59e0b, 110);
}
const magicalBushes: {
  mesh: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
  mixer?: THREE.AnimationMixer;
  idleAction?: THREE.AnimationAction;
  retractAction?: THREE.AnimationAction;
  isRetracted: boolean;
  everRetracted?: boolean;
  originalScale: THREE.Vector3;

  targetScale: THREE.Vector3;

}[] = [];

let quality: QualityManager;

const engine = new GameEngine({

  canvas,

  onRender: () => { quality.frame(); drawMinimap(); },

  onUpdate: (dt) => {

    // One-shot batching of S00 static vines once the courtyard GLB has

    // streamed in (150 meshes -> a handful of merged draws).

    if (!s00VinesMerged && currentSceneId === 'S00' && s00VineMergeAttempts < 10) {

      s00VineMergeTimer += dt;

      if (s00VineMergeTimer >= 0.5) {

        s00VineMergeTimer = 0;

        s00VineMergeAttempts++;

        if (mergeStaticSubtrees(s00Group, /^Vine_\d+$/).createdMeshes > 0) s00VinesMerged = true;

      }

    }

    if (currentSceneId === 'JC1' && jc1Orbs.length > 0) {

      const t = performance.now() * 0.0016;

      for (let i = 0; i < jc1Orbs.length; i++) {

        const phase = t + (i / jc1Orbs.length) * Math.PI * 2;

        jc1Orbs[i].position.set(Math.cos(phase) * 0.55, 1.05 + Math.abs(Math.sin(phase)) * 0.75, -1.5 + Math.sin(phase) * 0.28);

        jc1Orbs[i].rotation.y += 0.05;

      }

    }

    if (currentSceneId === 'RC9' && rc9Anchor) {

      const gravitySolved = questRuntime.puzzle('PUZ_RC9_GRAVITY')?.solved || solvedPuzzles.has('PUZZLE_RC9_GRAVITY');

      const target = gravitySolved ? Math.PI / 2 : 0;

      rc9Tilt += (target - rc9Tilt) * Math.min(1, dt * 2.2);

      rc9Anchor.rotation.z = rc9Tilt;

      rc9Anchor.traverse((node) => {

        if (!(node instanceof THREE.Mesh)) return;

        const mats = Array.isArray(node.material) ? node.material : [node.material];

        for (const mat of mats) {

          const std = mat as THREE.MeshStandardMaterial;

          if (std && std.emissive) std.emissiveIntensity = gravitySolved ? 1.8 : 0.35;

        }

      });

    }

    if (currentSceneId === 'MZ1' && mz1Trail.length > 0) {

      const pulse = 0.28 + Math.abs(Math.sin(performance.now() * 0.002)) * 0.45;

      for (const mark of mz1Trail) {

        mark.visible = truthLensActive;

        if (truthLensActive) ((mark.material as THREE.MeshBasicMaterial).opacity = pulse);

      }

    }

    if (currentSceneId === 'MZ1' && mz1Waystones.length > 0) {

      const mazeSolved = questRuntime.puzzle('PUZ_MZ1_WAYSTONES')?.solved || solvedPuzzles.has('PUZZLE_MZ1_WAYSTONES');

      const pulse = mazeSolved ? 3.4 + Math.sin(performance.now() * 0.003) * 0.9 : 1.15 + Math.sin(performance.now() * 0.002) * 0.12;
      const attunedPulse = 2.4 + Math.sin(performance.now() * 0.004) * 0.35;

      for (let stoneIndex = 0; stoneIndex < mz1Waystones.length; stoneIndex++) {
        const stone = mz1Waystones[stoneIndex];
        const stonePulse = mz1Attuned.has(stoneIndex) ? attunedPulse : pulse;

        stone.traverse((node) => {

          if (!(node instanceof THREE.Mesh)) return;

          const mats = Array.isArray(node.material) ? node.material : [node.material];

          for (const mat of mats) {

            const std = mat as THREE.MeshStandardMaterial;

            if (std && std.emissive && std.name === 'Waystone_Rune') {

              std.emissiveIntensity = stonePulse;

            }

          }

        });

      }

    }

    if (currentSceneId === 'JC1') {

      const glyphSolved = questRuntime.puzzle('PUZ_JC1_GLYPHS')?.solved || solvedPuzzles.has('PUZZLE_JC1_GLYPHS');

      jc1Glyphs.forEach((plate, i) => {

        const mat = plate.material as THREE.MeshStandardMaterial;

        mat.emissiveIntensity = glyphSolved ? 2.2 : 0.5;

        mat.emissive.setHex(glyphSolved ? 0xfbbf24 : 0x1e1b4b);

        plate.position.y = 0.08 + (glyphSolved ? Math.sin(performance.now() * 0.002 + i) * 0.03 : 0);

      });

    }

    if (currentSceneId === 'OW9') {
      for (let i = 0; i < ow9Planets.length; i++) {
        const orbit = performance.now() * 0.00035 * (0.7 + i * 0.12);

        const radius = 1.0 + (i % 3) * 0.16;
        ow9Planets[i].position.set(Math.cos(orbit + i) * radius, 1.62 + Math.sin(orbit * 1.7 + i) * 0.3, -3 + Math.sin(orbit + i) * radius);

      }

      for (let i = 0; i < ow9Rings.length; i++) ow9Rings[i].rotation.z += dt * (0.25 + i * 0.18);

      const orrerySolved = questRuntime.puzzle('PUZ_OW9_ORRERY')?.solved || solvedPuzzles.has('PUZZLE_OW9_ORRERY');

      if (ow9Beam) {

        ow9Beam.visible = orrerySolved;

        if (orrerySolved) ow9Beam.rotation.y += dt * 1.4;

      }

      for (const ring of ow9Rings) {

        const mat = ring.material as THREE.MeshStandardMaterial;

        mat.emissiveIntensity = orrerySolved ? 2.4 : 0.8;

        mat.emissive.setHex(orrerySolved ? 0x38bdf8 : 0x4a3413);

      }

    }

    const timerSpeedScale = (autoEnabled || autoplayController.running)
      ? Math.max(1, autoplayController.running ? autoplayController.speed : autoplaySpeedScale)
      : 1;
    if (lastExitBlockTimer > 0) lastExitBlockTimer = Math.max(0, lastExitBlockTimer - dt * timerSpeedScale);
    if (roomEntryGraceTimer > 0) roomEntryGraceTimer = Math.max(0, roomEntryGraceTimer - dt);

    if (hitstopTimer > 0) {

      hitstopTimer = Math.max(0, hitstopTimer - dt);

      return;

    }

    // Keep the first-person reticle in sync with pause/menu/dialogue state.

    updateCrosshairVisibility();

    const steamDps = 0;

    if (steamDps > 0) {

      // The half-open portcullis vents are a hazard, never a softlock: HP floors at 1.

      playerHP = Math.max(1, playerHP - steamDps * dt);
    }

    for (const marker of questPickupMeshes) {

      marker.mesh.visible = false;

    }

    if (typeof playerMixer !== 'undefined' && playerMixer) playerMixer.update(dt);

    if (ravenMixer) ravenMixer.update(dt);

    if (orinMixer) orinMixer.update(dt);

    if (hazelMixer) hazelMixer.update(dt);

    for (const child of activeGroup.children) {
      const npcHandle = child.userData?.npcHandle as {
        mixer?: THREE.AnimationMixer | null;
        update?: (pos: THREE.Vector3, dt: number) => void;
      } | undefined;
      if (npcHandle?.update && npcHandle.mixer !== orinMixer && npcHandle.mixer !== hazelMixer) {
        npcHandle.update(playerMesh.position, dt);
      }
    }

    mainChar.combat.update(dt);

    // Pause movement during dialogue, inventory, quest log, lore archival, or pause menu
    playerState.surfaceNoise = currentSceneId === 'GH2' ? 0.35 : currentSceneId === 'OW1' ? 0.85 : 1.0;
    let moveX = 0;
    let moveZ = 0;
    const modalBlockingMove = activeDialogue || isInventoryOpen || isQuestLogOpen || isLoreOpen || isPaused || isMapOpen || isCharFolioOpen || isStoryModalOpen;
    if (!modalBlockingMove) {
      const computed = computeMovementInput(playerState.keys, firstPersonMode, fpYaw, movementControlStyle);
      moveX = computed.x;
      moveZ = computed.z;
    }

    if (autoEnabled) autoTick(dt);

    else if (autoplayController.running) {
      autoplayController.tick(dt);
      autoHudTimer -= dt;
      if (autoHudTimer <= 0) {
        autoHudTimer = 0.2;
        autoUpdateHud();
      }
    }
    if (autoEnabled || autoplayController.running) {

      moveX = autoInput.x;
      moveZ = autoInput.z;
      smoothMoveX = moveX;
      smoothMoveZ = moveZ;

    } else if (modalBlockingMove) {

      smoothMoveX = 0;
      smoothMoveZ = 0;

    } else {

      const smoothed = stepSmoothVelocity(smoothMoveX, smoothMoveZ, moveX, moveZ, dt);
      smoothMoveX = smoothed.x;
      smoothMoveZ = smoothed.z;

    }

    // Parry Timer Stance Update

    if (parryTimer > 0) {

      parryTimer -= dt;

      if (parryTimer <= 0) {

        parryTimer = 0;

        mainChar?.combat.setBlock(false);

        parryBadge?.classList.remove('active');

        parryBadge?.classList.add('parry-ready');

      }

    }

    if (parryTimer > 0) parryBadge?.classList.remove('parry-ready');

    else parryBadge?.classList.add('parry-ready');
    if (rewindCooldown > 0) rewindCooldown -= dt;
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {

        if (comboCount > bestCombo) {

          bestCombo = comboCount;

          localStorage.setItem('veilkeep.bestCombo', String(bestCombo));

          if (comboCount > 3) showToast('New Best Combo: x' + bestCombo + '!');

        }
        comboCount = 0;
      }
    }
    // Sneaking Mode & FP Regeneration
    playerState.isSneaking = playerState.keys.ctrl;
    if (playerState.isSneaking) {
      stealthBadge?.classList.add('active');
      playerMesh.scale.y = THREE.MathUtils.lerp(playerMesh.scale.y, 0.78, 12 * dt);

    } else {

      stealthBadge?.classList.remove('active');

      playerMesh.scale.y = THREE.MathUtils.lerp(playerMesh.scale.y, 1.0, 12 * dt);

    }

    playerState.fp = Math.min(playerState.maxFp, playerState.fp + 4.5 * dt);

    if (fpFill) fpFill.style.width = `${Math.round((playerState.fp / playerState.maxFp) * 100)}%`;

    // Sprinting & Stamina Regeneration Loop

    const isMoving = moveX !== 0 || moveZ !== 0;
    if (mainChar) {
      mainChar.combat.setMove(moveX, moveZ, !!playerState.keys.shift && playerState.stamina > 2);
      mainChar.combat.setAimYaw(playerMesh.rotation.y);
    }
    if (playerMixer) {

      if (!isMoving) playPlayerAnim('Idle');

      else if (playerState.keys.shift && playerState.stamina > 2) playPlayerAnim('Run');
      else playPlayerAnim('Walk');

    }

    if (playerState.keys.shift && isMoving && playerState.stamina > 2 && !playerState.isSneaking && !activeDialogue && !isInventoryOpen && !isQuestLogOpen && !isLoreOpen && !isPaused && !isMapOpen && !isCharFolioOpen && !isStoryModalOpen) {

      playerState.isSprinting = true;

      playerState.speed = 8.4;

      playerState.stamina = Math.max(0, playerState.stamina - 28 * dt);

    } else {

      playerState.isSprinting = false;

      const sneakBonus = progressionSystem.getDerivedBonuses().sneakSpeedMult + lootSystem.getEquipmentBonuses().sneakBonus;
      playerState.speed = (autoEnabled || autoplayController.running) ? 8.6 : (playerState.isSneaking ? 3.2 * sneakBonus : 5.5);

      playerState.stamina = Math.min(playerState.maxStamina, playerState.stamina + 20 * dt);

    }

    if (staFill) {

      staFill.style.width = `${Math.round((playerState.stamina / playerState.maxStamina) * 100)}%`;

      if (playerState.stamina <= 0) {

        staFill.style.background = 'linear-gradient(90deg, #ef4444, #dc2626)';

        staFill.classList.remove('sta-regen');

      } else if (playerState.stamina < playerState.maxStamina) {

        staFill.style.background = 'linear-gradient(90deg, #10b981, #059669)';

        staFill.classList.add('sta-regen');

      } else {

        staFill.style.background = 'linear-gradient(90deg, #10b981, #059669)';

        staFill.classList.remove('sta-regen');

      }

    }

    // Footstep Sound Synthesis Cadence (Silent while sneaking)

    if (isMoving && !playerState.isSneaking && !activeDialogue && !isInventoryOpen && !isQuestLogOpen && !isLoreOpen && !isPaused && !isMapOpen && !isCharFolioOpen && !isStoryModalOpen) {

      footstepTimer -= dt;

      if (footstepTimer <= 0) {

        SoundFX.playFootstep(playerState.isSprinting);

        footstepTimer = (playerState.isSprinting ? 0.22 : 0.36) * playerState.surfaceNoise;

      }

    }

    // Music State Controller based on Enemy Alertness

    const anyEnemyChasing = activeGuards.some((g) => g.state === 'chase' && g.sceneId === currentSceneId);

    SoundFX.setMusicState(anyEnemyChasing ? 'combat' : 'explore');

    // Decoy Timer Update

    if (activeDecoy) {

      activeDecoy.timer -= dt;

      if (activeDecoy.timer <= 0) {

        engine.scene.remove(activeDecoy.mesh);
        activeDecoy = null;
      }
    }

    // Player Projectile Movement & Collision
    for (let i = activeProjectiles.length - 1; i >= 0; i--) {

      const p = activeProjectiles[i];

      const stepDist = 18 * dt;

      p.mesh.position.addScaledVector(p.dir, stepDist);

      p.distTraveled += stepDist;

      if (physics.isInsideStatic(p.mesh.position.x, Math.max(0.5, p.mesh.position.y), p.mesh.position.z, 0.12)) {
        engine.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        (p.mesh.material as THREE.Material).dispose();
        activeProjectiles.splice(i, 1);
        continue;
      }

      const enemies = activeGuards.filter((g) => g.state !== 'dead' && g.sceneId === currentSceneId);

      let hitTarget = false;

      for (const g of enemies) {

        const d = Math.hypot(g.mesh.position.x - p.mesh.position.x, g.mesh.position.z - p.mesh.position.z);

        if (d < 0.9) {

          hitTarget = true;

          comboCount++;
          comboTimer = 2.0;
          const comboMult2 = Math.min(2.0, 1.0 + (comboCount - 1) * 0.1);
          g.hp -= Math.round(20 * comboMult2);
          SoundFX.playGlassShatter();
          flashMesh(g.mesh, 0x67e8f9, 100);

          spawnDamagePopup(g.mesh.position, '-20 HP');

          g.hpBarTimer = 3.5;

          if (g.hp > 0) playGuardAnim(g, 'Hit');

          if (g.isWraith && g.hp > 0) {

            const spots = [

              new THREE.Vector3(-3.5, 1.1, -1.0),

              new THREE.Vector3(3.5, 1.1, -1.0),

              new THREE.Vector3(-2.5, 1.1, 2.5),

              new THREE.Vector3(2.5, 1.1, 2.5),

            ];

            const spot = pickSafeWraithSpot(spots);

            g.mesh.position.x = spot.x;

            g.mesh.position.z = spot.z;

            clampEnemyToRoom(g);

            SoundFX.playWraithTeleport();

            flashMesh(g.mesh, 0xc084fc, 120);

            spawnDamagePopup(g.mesh.position, 'TELEPORT!', true);

          }

          if (g.hp <= 0) {
            handleEnemyDeath(g, true);
          }

          break;

        }

      }

      if (hitTarget || p.distTraveled >= p.maxDist) {

        engine.scene.remove(p.mesh);
        p.mesh.geometry.dispose();

        (p.mesh.material as THREE.Material).dispose();
        activeProjectiles.splice(i, 1);
      }
    }
    // Enemy Projectile Movement & Collision
    for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = enemyProjectiles[i];
      const stepDist = 9.5 * dt;
      ep.mesh.position.addScaledVector(ep.dir, stepDist);
      ep.distTraveled += stepDist;
      if (physics.isInsideStatic(ep.mesh.position.x, Math.max(0.5, ep.mesh.position.y), ep.mesh.position.z, 0.12)) {
        engine.scene.remove(ep.mesh);
        ep.mesh.geometry.dispose();
        (ep.mesh.material as THREE.Material).dispose();
        enemyProjectiles.splice(i, 1);
        continue;
      }
      const playerDist = Math.hypot(ep.mesh.position.x - playerState.x, ep.mesh.position.z - playerState.z);
      let hit = false;
      if (playerDist < 0.85) {
        hit = true;

        const outcome = mainChar ? mainChar.combat.receiveHit({ damage: 14, kind: 'spell' }) : (parryTimer > 0 ? 'parried' : 'hit');
        if (outcome === 'evaded') {
          qaDodgesTriggered++;
          spawnDamagePopup(playerMesh.position, 'EVADED!', true);
        } else if (outcome === 'parried' || outcome === 'countered' || parryTimer > 0) {

          qaParriesLanded++;
          SoundFX.playParry();

          cameraShake = 0.18;

          spawnDamagePopup(playerMesh.position, outcome === 'countered' ? 'SPELL DISPELLED!' : 'BOLT REFLECTED!', true);

          flashMesh(playerMesh, 0xf59e0b, 110);

          showToast(outcome === 'countered' ? 'Arcane Burst Dispelled Enemy Bolt!' : 'Mirror Bolt Reflected with Harmonic Parry!');

        } else if (outcome === 'blocked') {

          playerHP -= 4;

          SoundFX.playShieldBlock();

          cameraShake = 0.1;

          spawnDamagePopup(playerMesh.position, '-4 HP (BLOCKED)');

          flashMesh(playerMesh, 0x38bdf8, 100);

          updateHUD();

          if (playerHP <= 0) respawn();

        } else {

          playerHP -= 14;

          comboCount = 0;

          comboTimer = 0;

          SoundFX.playPlayerHurt();

          cameraShake = 0.22;

          spawnDamagePopup(playerMesh.position, '-14 HP');

          flashMesh(playerMesh, 0xef4444, 110);

          updateHUD();

          if (playerHP <= 0) respawn();

        }

      }

      if (hit || ep.distTraveled >= ep.maxDist) {

        engine.scene.remove(ep.mesh);

        ep.mesh.geometry.dispose();

        (ep.mesh.material as THREE.Material).dispose();

        enemyProjectiles.splice(i, 1);

      }

    }

    const rootMotion = mainChar ? mainChar.combat.consumeRootMotion() : new THREE.Vector3();

    const isBusy = mainChar ? mainChar.combat.busy : false;

    let nextPos = { x: playerState.x, y: PLAYER_VISUAL_Y, z: playerState.z };

    let deltaX = rootMotion.x;

    let deltaZ = rootMotion.z;

    const isAutomatedLoop = autoEnabled || autoplayController.running;
    const enemyNearCombat = isAutomatedLoop && activeGuards.some(
      (g) =>
        g.sceneId === currentSceneId &&
        g.state !== 'dead' &&
        g.hp > 0 &&
        Math.hypot(g.mesh.position.x - playerState.x, g.mesh.position.z - playerState.z) < 5.5,
    );
    const inCombatSlowdown = isAutomatedLoop && (enemyNearCombat || !!mainChar?.combat.isDodging);
    const combatSpeedScale = inCombatSlowdown ? Math.min(autoplaySpeedScale, 1.6) : autoplaySpeedScale;

    if ((smoothMoveX !== 0 || smoothMoveZ !== 0) && !isPaused && !isBusy) {
      if (isAutomatedLoop) {
        const len = Math.hypot(smoothMoveX, smoothMoveZ);
        const scale = len > 1.0 ? 1.0 / len : 1.0;
        deltaX += smoothMoveX * scale * playerState.speed * dt * combatSpeedScale;
        deltaZ += smoothMoveZ * scale * playerState.speed * dt * combatSpeedScale;
      } else {
        deltaX += smoothMoveX * playerState.speed * dt * autoplaySpeedScale;
        deltaZ += smoothMoveZ * playerState.speed * dt * autoplaySpeedScale;
      }
    }
    if (isAutomatedLoop) {
      const maxAutoStep = inCombatSlowdown ? 0.18 : 0.34;
      const deltaMag = Math.hypot(deltaX, deltaZ);
      if (deltaMag > maxAutoStep) {
        const capScale = maxAutoStep / deltaMag;
        deltaX *= capScale;
        deltaZ *= capScale;
      }
    }

    nextPos = physics.movePlayer(deltaX, deltaZ);
    {
      const { hw, hh } = getRoomHalfExtents(currentSceneId);
      const limX = Math.abs(nextPos.z) <= 1.85 ? hw + 0.6 : hw - 0.2;
      const limZ = Math.abs(nextPos.x) <= 1.85 ? hh + 0.6 : hh - 0.2;
      const clampedX = THREE.MathUtils.clamp(nextPos.x, -limX, limX);
      const clampedZ = THREE.MathUtils.clamp(nextPos.z, -limZ, limZ);
      if (clampedX !== nextPos.x || clampedZ !== nextPos.z) {
        nextPos.x = clampedX;
        nextPos.z = clampedZ;
        physics.teleportPlayer({ x: clampedX, y: PLAYER_CAPSULE_Y, z: clampedZ });
      }
    }
    if (isAutomatedLoop && !mainChar?.combat.isDodging) {
      const { hw, hh } = getRoomHalfExtents(currentSceneId);
      const minX = -hw + 0.35;
      const maxX = hw - 0.35;
      const minZ = -hh + 0.35;
      const maxZ = hh - 0.35;
      let sepX = nextPos.x;
      let sepZ = nextPos.z;
      let separated = false;
      for (const g of activeGuards) {
        if (g.sceneId !== currentSceneId || g.state === 'dead' || g.hp <= 0) continue;
        const dx = sepX - g.mesh.position.x;
        const dz = sepZ - g.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.32) {
          const nx = dist > 1e-4 ? dx / dist : 1;
          const nz = dist > 1e-4 ? dz / dist : 0;
          const candidates: [number, number][] = [
            [nx, nz],
            [-nz, nx],
            [nz, -nx],
            [-nx, -nz],
          ];
          for (const [cx, cz] of candidates) {
            const pushedX = THREE.MathUtils.clamp(g.mesh.position.x + cx * 1.34, minX, maxX);
            const pushedZ = THREE.MathUtils.clamp(g.mesh.position.z + cz * 1.34, minZ, maxZ);
            if (!physics.isInsideStatic(pushedX, 0.7, pushedZ, 0.28)) {
              sepX = pushedX;
              sepZ = pushedZ;
              separated = true;
              break;
            }
          }
        }
      }
      if (separated) {
        nextPos.x = sepX;
        nextPos.z = sepZ;
        physics.teleportPlayer({ x: sepX, y: PLAYER_CAPSULE_Y, z: sepZ });
      }
    }
    playerState.x = nextPos.x;
    playerState.z = nextPos.z;
    // Record position history for retrocausal rewind (Relativity Cloister)
    if (currentSceneId.startsWith('RS')) {
      const now = performance.now();
      positionHistory.push({ x: playerState.x, z: playerState.z, t: now });
      while (positionHistory.length > 0 && now - positionHistory[0].t > 5000) positionHistory.shift();
    } else {
      positionHistory.length = 0;
    }
    // Update combo display
    const comboEl = document.getElementById('hud-combo');
    if (comboEl) {
      if (comboCount > 1) {
        comboEl.style.opacity = '1';
        const timerBar = document.getElementById('hud-combo-timer');
        if (timerBar) timerBar.style.width = (comboTimer / 2.0 * 100) + '%';
        const textDiv = comboEl.querySelector('div');
        if (textDiv) textDiv.textContent = 'Combo x' + comboCount;
      } else {
        comboEl.style.opacity = '0';
      }
    }
    // Update Echo Bell expanding 3D rings
    for (let i = echoRings.length - 1; i >= 0; i--) {
      const ring = echoRings[i];
      ring.scale += dt * 8.5;
      ring.opacity -= dt * 0.85;
      ring.mesh.scale.set(ring.scale, ring.scale, ring.scale);
      (ring.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, ring.opacity);

      if (ring.opacity <= 0) {

        engine.scene.remove(ring.mesh);

        ring.mesh.geometry.dispose();

        (ring.mesh.material as THREE.Material).dispose();

        echoRings.splice(i, 1);

      }

    }

    // Portal rotation & True mirror pulse under Truth Lens
    if (starlightPortalMesh && starlightPortalMesh.visible) {
      starlightPortalMesh.rotation.z += 1.2 * dt;
    }
    if (currentSceneId === 'HM1' && trueMirrorMesh && trueMirrorMesh.visible) {
      trueMirrorMesh.traverse((node) => {
        if (node instanceof THREE.Mesh && node.material && node.material.name === 'VK_Mirror_Violet_Surface' && 'emissive' in node.material) {
          if (truthLensActive) {
            node.material.emissive.setHex(0xfbbf24);
            node.material.emissiveIntensity = 0.9;
          } else {

            node.material.emissive.setHex(0x38bdf8);

            node.material.emissiveIntensity = 0.6;

          }

        }

      });

    }

    // Rotate active lore orbs

    for (const lore of loreObjects) {

      if (lore.sceneId === currentSceneId && lore.mesh) {

        const orb = lore.mesh.getObjectByName('LoreOrbMesh');

        if (orb) {

          orb.rotation.y += 1.8 * dt;

          orb.position.y = 1.25 + Math.sin(Date.now() * 0.003) * 0.08;

        } else {

          lore.mesh.rotation.y += 1.8 * dt;

          lore.mesh.position.y = lore.pos.y + Math.sin(Date.now() * 0.003) * 0.08;

        }

      }

    }

    // Smooth player rotation to face movement direction

    if (moveX !== 0 || moveZ !== 0) {

      targetPlayerYaw = Math.atan2(moveX, moveZ);

    }

    if (firstPersonMode) {

      // In first person the hero always faces the look direction so attacks

      // (and the sword trail) go where the crosshair points.

      playerMesh.rotation.y = fpYaw;

    } else {

      if (!mainChar || !mainChar.combat.busy) {

        playerMesh.rotation.y = stepSmoothYaw(playerMesh.rotation.y, targetPlayerYaw, dt, 14);

      }

    }

    // Attack lunge decay & positioning

    attackLungeOffset = THREE.MathUtils.lerp(attackLungeOffset, 0, 10 * dt);

    const lungeX = Math.sin(playerMesh.rotation.y) * attackLungeOffset;

    const lungeZ = Math.cos(playerMesh.rotation.y) * attackLungeOffset;

    playerMesh.position.set(nextPos.x + lungeX, PLAYER_VISUAL_Y, nextPos.z + lungeZ);

    // Camera shake application / first-person toggle

    if (firstPersonMode) {

      const cam = engine.perspectiveCamera;

      // Autoplay steers in world space, so let the view follow its heading.

      if ((autoEnabled || autoplayController.running) && isMoving) {

        let follow = Math.atan2(moveX, moveZ) - fpYaw;

        while (follow < -Math.PI) follow += Math.PI * 2;

        while (follow > Math.PI) follow -= Math.PI * 2;

        fpYaw += follow * Math.min(1, 6 * dt);

      }

      const nextBobPhase = fpBobPhase + dt * (playerState.isSprinting ? 12 : 8.5);

      if (isMoving) fpBobPhase = nextBobPhase;

      const bob = isMoving ? Math.sin(fpBobPhase * 2) * 0.035 : 0;

      const shake = cameraShake > 0 ? cameraShake * 0.05 : 0;

      cam.position.set(

        playerMesh.position.x + (Math.random() - 0.5) * shake,

        PLAYER_VISUAL_Y + FP_EYE_HEIGHT + bob + (playerState.isSneaking ? -0.35 : 0),

        playerMesh.position.z + (Math.random() - 0.5) * shake,

      );

      cam.rotation.order = 'YXZ';

      cam.rotation.set(fpPitch, fpYaw + Math.PI, 0);

      if (cameraShake > 0) cameraShake = Math.max(0, cameraShake - dt * 2.5);

    } else if (cameraShake > 0) {

      cameraShake = Math.max(0, cameraShake - dt * 2.5);

      const shakeX = (Math.random() - 0.5) * cameraShake * 0.4;

      const shakeZ = (Math.random() - 0.5) * cameraShake * 0.4;

      engine.cameraRig.setTargetSmooth(nextPos.x + shakeX, 0, nextPos.z + shakeZ, dt, 14, isMoving);

    } else {

      engine.cameraRig.setTargetSmooth(nextPos.x, 0, nextPos.z, dt, 11, isMoving);

    }

    updateFpViewmodel(dt);
    torchFlameTime += dt;
    for (const flame of torchFlames) {

      if (!flame.mesh.parent) continue;

      const t = torchFlameTime * 7.5 + flame.phase;

      const k = 1 + Math.sin(t) * 0.13 + Math.sin(t * 2.3) * 0.06;

      flame.mesh.scale.set(1 + Math.sin(t * 1.7) * 0.08, k, 1 + Math.cos(t * 1.3) * 0.08);

      const mat = flame.mesh.material as THREE.MeshBasicMaterial;

      mat.opacity = 0.72 + Math.sin(t * 3.1) * 0.18;

    }

    for (const bush of magicalBushes) {
      if (currentSceneId !== 'S00') continue;
      if (bush.mixer) {

        bush.mixer.update(dt);

      }

      const dist = Math.hypot(bush.mesh.position.x - playerState.x, bush.mesh.position.z - playerState.z);

      if (dist < 2.5) {

        if (!bush.isRetracted) {

          bush.isRetracted = true;

          bush.everRetracted = true;
          if (bush.retractAction) {

            bush.retractAction.reset().fadeIn(0.2).play();

          }

          if (bush.idleAction) {

            bush.idleAction.fadeOut(0.2);

          }

        }
        bush.targetScale.set(0.35 * bush.originalScale.x, 0.12 * bush.originalScale.y, 0.35 * bush.originalScale.z);

        for (const veilMat of bush.mats) {

          veilMat.emissiveIntensity = THREE.MathUtils.lerp(veilMat.emissiveIntensity, 0.2, 0.1);

        }

      } else {

        if (bush.isRetracted) {

          bush.isRetracted = false;

          if (bush.idleAction) {

            bush.idleAction.reset().fadeIn(0.3).play();

          }

          if (bush.retractAction) {

            bush.retractAction.fadeOut(0.3);

          }

        }

        bush.targetScale.copy(bush.originalScale);

        for (const veilMat of bush.mats) {

          veilMat.emissiveIntensity = THREE.MathUtils.lerp(

            veilMat.emissiveIntensity,

            (veilMat.userData.baseEmissive as number | undefined) ?? 1,

            0.05,
          );
        }
      }
      bush.mesh.scale.lerp(bush.targetScale, 0.08);
    }
    // Parting every veil bramble in the courtyard solves the S00 grove puzzle.
    if (currentSceneId === 'S00'
      && magicalBushes.length > 0
      && magicalBushes.every((b) => b.everRetracted)

      && !solvedPuzzles.has('PUZZLE_S00_BRAMBLES')) {

      solvedPuzzles.add('PUZZLE_S00_BRAMBLES');

      const brambleBounty = awardPuzzleEconomy('PUZZLE_S00_BRAMBLES');
      SoundFX.playPuzzleSolved();
      showToast(`Puzzle Solved: The Moonlit Brambles Part Before You${brambleBounty}`);
      saveCheckpoint();
    }
    // Update hidden chest reveal state under Truth Lens
    updateHiddenChestsVisibility();
    // Interaction Proximity Detection
    let hasPrompt = false;
    if (!hasPrompt) {
      const nearChest = findNearbyUnopenedChest(currentSceneId, playerState.x, playerState.z, 2.3);
      if (nearChest) {
        showInteractPrompt(`Open ${nearChest.spec.label}`);
        hasPrompt = true;
      }
    }
    if (!hasPrompt) hasPrompt = updateQuestRuntimePrompt();
    // Check Lore Objects
    for (const lore of loreObjects) {
      if (lore.sceneId === currentSceneId && !activeDialogue && !isLoreOpen) {
        const d = Math.hypot(lore.pos.x - playerState.x, lore.pos.z - playerState.z);
        if (d < 2.0) {
          showInteractPrompt(`Inspect ${lore.name}`);
          hasPrompt = true;
          break;
        }
      }
    }
    if (!hasPrompt && currentSceneId === 'S00' && ravenMesh && !activeDialogue) {
      if (checkNpcTalkAccess(ravenMesh.position.x, ravenMesh.position.z, 2.5).allowed) {
        showInteractPrompt('Speak with Starlight Raven (Guildmaster Sable)');
        hasPrompt = true;
      }
    } else if (!hasPrompt && currentSceneId === 'OW1' && orinMesh && !activeDialogue) {
      if (checkNpcTalkAccess(orinMesh.position.x, orinMesh.position.z, 2.5).allowed) {
        showInteractPrompt('Speak with Gatekeeper Orin');
        hasPrompt = true;
      }
    } else if (!hasPrompt && currentSceneId === 'OW9' && !activeDialogue) {
      if (checkNpcTalkAccess(0, -2, 2.5).allowed) {
        showInteractPrompt('Speak with the Planetary Watcher');
        hasPrompt = true;
      }
    } else if (!hasPrompt && currentSceneId === 'WR1' && !activeDialogue) {
      if (checkNpcTalkAccess(-3.2, -2.0, 2.6).allowed) {
        showInteractPrompt('Speak with Steward Sterling');
        hasPrompt = true;
      } else if (checkNpcTalkAccess(3.3, -1.8, 2.5).allowed) {
        showInteractPrompt('Speak with Blacksmith Kord');
        hasPrompt = true;
      } else if (checkNpcTalkAccess(-6.2, -2.4, 2.5).allowed) {
        showInteractPrompt('Speak with Alchemist Venn');
        hasPrompt = true;
      } else if (checkNpcTalkAccess(-4.0, -4.6, 2.6).allowed) {
        showInteractPrompt('Inspect Wayfarer\'s Contract Board');
        hasPrompt = true;
      } else {
        for (const resId of worldState.getTownResidents()) {
          const spot = WR1_RESIDENT_SPOTS[resId];
          if (spot && checkNpcTalkAccess(spot.x, spot.z, 2.4).allowed) {
            showInteractPrompt(`Speak with ${spot.label}`);
            hasPrompt = true;
            break;
          }
        }
      }

    } else if (!hasPrompt && currentSceneId === 'SQ1' && !activeDialogue) {
      if (checkNpcTalkAccess(-3.2, -2.0, 2.6).allowed) {
        showInteractPrompt('Speak with Head Steward Bartholomew');
        hasPrompt = true;
      }
    } else if (!hasPrompt && currentSceneId === 'AT1' && !activeDialogue) {
      if (checkNpcTalkAccess(-3.0, -2.0, 2.6).allowed) {
        showInteractPrompt('Speak with Librarian Maren');
        hasPrompt = true;
      }
    } else if (!hasPrompt && currentSceneId === 'AT2' && !activeDialogue) {
      if (checkNpcTalkAccess(3.0, -2.0, 2.6).allowed) {
        showInteractPrompt('Speak with Starcarver Eldrin');
        hasPrompt = true;
      }
    } else if (!hasPrompt && currentSceneId === 'JC1' && !activeDialogue) {
      if (checkNpcTalkAccess(0, -3, 2.5).allowed) {
        showInteractPrompt('Speak with Pip the Perpetual');
        hasPrompt = true;
      }
    }

    if (!hasPrompt && ironNailMesh && currentSceneId === 'OW1' && !inventory.has('ITEM_IRON_NAIL')) {
      const d = Math.hypot(ironNailMesh.position.x - playerState.x, ironNailMesh.position.z - playerState.z);
      if (d < 1.8) {
        showInteractPrompt('Pick up Iron Nail');
        hasPrompt = true;
      }
      if (d < 0.9) {
        inventory.add('ITEM_IRON_NAIL');
        ironNailMesh.parent?.remove(ironNailMesh);

        ironNailMesh = null;

        tutorialDirector.notifyEvent('item_acquired', 'ITEM_IRON_NAIL');
        syncTutorialUi();
        SoundFX.playPickup();

        showToast('Acquired: Iron Nail (Grounding Relic)');

        saveCheckpoint();

      }

    } else if (!hasPrompt && currentSceneId === 'GH2' && mirrorMesh && mirrorMesh.visible) {

      const d = Math.hypot(mirrorMesh.position.x - playerState.x, mirrorMesh.position.z - playerState.z);

      if (d < 2.5) {

        if (inventory.has('ITEM_IRON_NAIL')) {

          showInteractPrompt('Shatter Mirror Lock with Iron Nail');

        } else {

          showInteractPrompt('Mirror Lock (Requires Iron Nail)');

        }

        hasPrompt = true;

      }

    } else if (!hasPrompt && currentSceneId === 'HM1' && trueMirrorMesh && trueMirrorMesh.visible) {

      const d = Math.hypot(trueMirrorMesh.position.x - playerState.x, trueMirrorMesh.position.z - playerState.z);

      if (d < 2.5) {

        if (truthLensActive) {

          showInteractPrompt('Shatter True Mirror to Unseal Portal');

        } else {

          showInteractPrompt('Suspicious Mirror (Requires Truth Lens Resonance)');

        }

        hasPrompt = true;

      }

    } else if (!hasPrompt && currentSceneId === 'BQ1' && !activeDialogue) {

      if (morvathMesh && Math.hypot(morvathMesh.position.x - playerState.x, morvathMesh.position.z - playerState.z) < 2.5) {

        showInteractPrompt('Speak with Lord Morvath (Master of the Cenacle)');

        hasPrompt = true;

      } else if (banquetBoarMesh && !solvedPuzzles.has('PUZZLE_FEAST_SATIETY') && Math.hypot(banquetBoarMesh.position.x - playerState.x, banquetBoarMesh.position.z - playerState.z) < 2.8) {

        showInteractPrompt(inventory.has('ITEM_TANTALUS_GOBLET') || truthLensActive ? 'Expose Phantom Feast with Tantalus Goblet' : 'Phantom Roast Boar (Requires Tantalus Goblet or Truth Lens)');

        hasPrompt = true;

      }

    } else if (!hasPrompt && currentSceneId === 'AG1' && !activeDialogue) {

      if (yggdraMesh && Math.hypot(yggdraMesh.position.x - playerState.x, yggdraMesh.position.z - playerState.z) < 3.2) {

        showInteractPrompt('Commune with Yggdra the Ancient Bough');

        hasPrompt = true;

      } else if (rootWallMesh && rootWallMesh.visible && Math.hypot(rootWallMesh.position.x - playerState.x, rootWallMesh.position.z - playerState.z) < 2.5) {

        showInteractPrompt(abilities.has('ABILITY_STARLIGHT_DASH') ? 'Pierce Root Wall with Starlight Dash' : 'Thorny Root Wall (Requires Starlight Dash)');

        hasPrompt = true;

      }

    } else if (!hasPrompt && currentSceneId === 'MH1' && !activeDialogue) {

      if (hazelMesh && Math.hypot(hazelMesh.position.x - playerState.x, hazelMesh.position.z - playerState.z) < 2.5) {

        showInteractPrompt('Speak with Mother Hazel (The Confectioner)');

        hasPrompt = true;

      } else if (kettleMesh && !solvedPuzzles.has('PUZZLE_HOSPITALITY_GAMBIT') && Math.hypot(kettleMesh.position.x - playerState.x, kettleMesh.position.z - playerState.z) < 2.5) {

        showInteractPrompt(inventory.has('ITEM_SUGAR_SPOON') ? 'Stir Boiling Kettle with Sugar Spoon' : 'Boiling Hearth Kettle (Requires Sugar Spoon)');

        hasPrompt = true;

      }

    } else if (!hasPrompt && currentSceneId === 'SAN1' && !activeDialogue) {

      if (cynthiaCrystal && Math.hypot(cynthiaCrystal.position.x - playerState.x, cynthiaCrystal.position.z - playerState.z) < 2.8) {

        showInteractPrompt(solvedPuzzles.has('PUZZLE_HOLLOW_GLASS') ? 'Commune with Liberated Cynthia' : 'Cynthia in Glass Heart (Defeat Archillusionist Vaelor)');

        hasPrompt = true;

      } else if (vaelorBoss && vaelorBoss.hp > 0 && Math.hypot(vaelorBoss.mesh.position.x - playerState.x, vaelorBoss.mesh.position.z - playerState.z) < 2.8) {

        showInteractPrompt('Confront Archillusionist Vaelor');

        hasPrompt = true;

      }

    } else if (!hasPrompt && currentSceneId.startsWith('RS') && !solvedPuzzles.has('PUZZLE_RELATIVITY_STAIRS')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) {

        showInteractPrompt(inventory.has('ITEM_IRON_NAIL') || inventory.has('ITEM_COLD_IRON_KEY') ? 'Anchor Escher Stairs with Cold Iron' : 'Escher Stair Anchor (Requires Iron Nail or Cold-Iron Key)');

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'PB1' && !inventory.has('ITEM_WARDEN_KEYRING')) {

      const d = Math.hypot(3 - playerState.x, -2 - playerState.z);

      if (d < 1.8) {

        showInteractPrompt("Pick up Warden's Abyssal Keyring");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'PB4' && !solvedPuzzles.has('PUZZLE_PRISON_ESCAPE')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) {

        showInteractPrompt(inventory.has('ITEM_WARDEN_KEYRING') ? "Liberate Prison Block with Warden's Keyring" : "Warden Office (Requires Warden's Keyring)");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'RG2' && !inventory.has('ITEM_WIND_VANE')) {

      const d = Math.hypot(2 - playerState.x, -1 - playerState.z);

      if (d < 1.8) {

        showInteractPrompt("Pick up Wind Vane");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'RG4' && !solvedPuzzles.has('PUZZLE_WIND_SECRET')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) {

        showInteractPrompt(inventory.has('ITEM_WIND_VANE') ? "Reveal the Wind's Secret" : "Vista Point (Requires Wind Vane)");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'VR2' && !inventory.has('ITEM_DREAM_CORE')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 1.8) {

        showInteractPrompt("Pick up Dream Core");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'VR3' && !solvedPuzzles.has('PUZZLE_DREAM_DESCENT')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) {

        showInteractPrompt(inventory.has('ITEM_DREAM_CORE') ? "Complete Dream Descent" : "Core Return (Requires Dream Core)");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'TR2' && !inventory.has('ITEM_CURATOR_TROPHY')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 1.8) {

        showInteractPrompt("Open Mimic Chest");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'TR4' && !solvedPuzzles.has('PUZZLE_HUNTERS_LIE')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) {

        showInteractPrompt(inventory.has('ITEM_CURATOR_TROPHY') ? "Expose the Hunter's Lie" : "Curator's Lore Orb (Requires Trophy)");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'U1' && !inventory.has('ITEM_PRAYER_BEADS')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 1.8) {

        showInteractPrompt("Pick up Prayer Beads");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'U2' && !solvedPuzzles.has('PUZZLE_MONK_TOMBS')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) {

        showInteractPrompt(inventory.has('ITEM_PRAYER_BEADS') ? "Lay Monk Spirits to Rest" : "Monk Tombs (Requires Prayer Beads)");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'U3' && !solvedPuzzles.has('PUZZLE_ECHO_CHAMBER')) {

      const d = Math.hypot(0 - playerState.x, -2.5 - playerState.z);

      if (d < 2.5) {

        showInteractPrompt("Resonate the Echo Bell");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'AT1' && !inventory.has('ITEM_ASTROMANCERS_LENS')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 1.8) {

        showInteractPrompt("Pick up Astromancer's Lens");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'AT2' && !solvedPuzzles.has('PUZZLE_CONSTELLATION')) {

      const d = Math.hypot(0 - playerState.x, -2.0 - playerState.z);

      if (d < 2.5) {

        showInteractPrompt("Align Constellations with Telescope");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'AT3' && !solvedPuzzles.has('PUZZLE_STAR_MAP')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) {

        showInteractPrompt(inventory.has('ITEM_ASTROMANCERS_LENS') ? "Align Star Map" : "Star Map Pedestal (Requires Lens)");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'BT1' && !solvedPuzzles.has('PUZZLE_AEOLIAN_CHIME')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) {

        showInteractPrompt("Tune Aeolian Baffles");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'AL1' && !inventory.has('ITEM_VOLATILE_SULFUR')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 1.8) {

        showInteractPrompt("Pick up Volatile Sulfur");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'AL3' && !solvedPuzzles.has('PUZZLE_UNSTABLE_FORMULA')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) {

        showInteractPrompt(inventory.has('ITEM_VOLATILE_SULFUR') ? "Stabilize Unstable Formula" : "Brewing Bench (Requires Sulfur)");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'U4' && !solvedPuzzles.has('PUZZLE_MIRROR_VAULT')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) {

        showInteractPrompt(abilities.has('ABILITY_MIRROR_PHASE') ? "Phase Through Sealed Vault" : "Sealed Vault (Requires Mirror Phase)");

        hasPrompt = true;

      }

    }

    if (!hasPrompt && currentSceneId === 'CO3' && !solvedPuzzles.has('PUZZLE_CRYSTAL_THEATER')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) {

        showInteractPrompt(abilities.has('ABILITY_MIRROR_PHASE') ? "Unveil Crystal Theater" : "Crystal Mirror (Requires Mirror Phase)");

        hasPrompt = true;

      }

    }

    // GH1

    if (!hasPrompt && currentSceneId === 'GH1' && !inventory.has('ITEM_CAPTAIN_LEDGER')) {

      const d = Math.hypot(2 - playerState.x, -1 - playerState.z);

      if (d < 1.8) { showInteractPrompt("Pick up Captain's Patrol Ledger"); hasPrompt = true; }

    }

    if (!hasPrompt && currentSceneId === 'GH1' && !solvedPuzzles.has('PUZZLE_GATEHOUSE_EXTERIOR')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) { showInteractPrompt(inventory.has('ITEM_CAPTAIN_LEDGER') ? "Clear Gatehouse Exterior" : "Gatehouse Exterior (Requires Captain's Patrol Ledger)"); hasPrompt = true; }

    }

    // GH4

    if (!hasPrompt && currentSceneId === 'GH4' && !inventory.has('ITEM_VENT_KEY')) {

      const d = Math.hypot(1 - playerState.x, 0 - playerState.z);

      if (d < 1.8) { showInteractPrompt("Pick up Vent Grate Key"); hasPrompt = true; }

    }

    if (!hasPrompt && currentSceneId === 'GH4' && !solvedPuzzles.has('PUZZLE_VENT_ASCENT')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) { showInteractPrompt(inventory.has('ITEM_VENT_KEY') ? "Ascend the Vent Passage" : "Vent Ascent (Requires Vent Grate Key)"); hasPrompt = true; }

    }

    // SQ1

    if (!hasPrompt && currentSceneId === 'SQ1' && !inventory.has('ITEM_SERVANT_DIARY')) {

      const d = Math.hypot(-2 - playerState.x, 1 - playerState.z);

      if (d < 1.8) { showInteractPrompt("Pick up Servant's Diary"); hasPrompt = true; }

    }

    if (!hasPrompt && currentSceneId === 'SQ1' && !solvedPuzzles.has('PUZZLE_SERVANT_SECRET')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) { showInteractPrompt(inventory.has('ITEM_SERVANT_DIARY') ? "Uncover Servant Secret" : "Servant Secret (Requires Servant's Diary)"); hasPrompt = true; }

    }

    // B1

    if (!hasPrompt && currentSceneId === 'B1' && !inventory.has('ITEM_ARMORY_KEY')) {

      const d = Math.hypot(0 - playerState.x, 2 - playerState.z);

      if (d < 1.8) { showInteractPrompt("Pick up Barracks Armory Key"); hasPrompt = true; }

    }

    if (!hasPrompt && currentSceneId === 'B1' && !solvedPuzzles.has('PUZZLE_BARRACKS_RAID')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) { showInteractPrompt(inventory.has('ITEM_ARMORY_KEY') ? "Raid Barracks Armory" : "Barracks Raid (Requires Armory Key)"); hasPrompt = true; }

    }

    // RC1

    if (!hasPrompt && currentSceneId === 'RC1' && !inventory.has('ITEM_IRON_NAILS')) {

      const d = Math.hypot(0 - playerState.x, -2 - playerState.z);

      if (d < 1.8) { showInteractPrompt("Pick up Iron Nail Bundle"); hasPrompt = true; }

    }

    if (!hasPrompt && currentSceneId === 'RC1' && !solvedPuzzles.has('PUZZLE_RELATIVITY_ANCHOR')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) { showInteractPrompt(inventory.has('ITEM_IRON_NAILS') ? "Anchor the Relativity Cloister" : "Anchor Cloister (Requires Iron Nails)"); hasPrompt = true; }

    }

    // CR1

    if (!hasPrompt && currentSceneId === 'CR1' && !inventory.has('ITEM_TACHYON_PHIAL')) {

      const d = Math.hypot(2 - playerState.x, -1 - playerState.z);

      if (d < 1.8) { showInteractPrompt("Pick up Tachyon Phial"); hasPrompt = true; }

    }

    if (!hasPrompt && currentSceneId === 'CR1' && !solvedPuzzles.has('PUZZLE_RETROCAUSAL_PORTCULLIS')) {

      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);

      if (d < 2.5) { showInteractPrompt(inventory.has('ITEM_TACHYON_PHIAL') ? "Solve Retrocausal Portcullis" : "Portcullis (Requires Tachyon Phial)"); hasPrompt = true; }
    }
    // MS3
    if (!hasPrompt && currentSceneId === 'MS3' && !inventory.has('ITEM_GLASS_MALLET')) {
      const d = Math.hypot(2 - playerState.x, -1 - playerState.z);
      if (d < 1.8) { showInteractPrompt("Pick up Glass-Armonica Mallet"); hasPrompt = true; }
    }

    if (!hasPrompt && currentSceneId === 'MS3' && !solvedPuzzles.has('PUZZLE_RESONANT_HARMONIES')) {
      const d = Math.hypot(0 - playerState.x, 0 - playerState.z);
      if (d < 2.5) { showInteractPrompt(inventory.has('ITEM_GLASS_MALLET') ? "Perform Resonant Harmonies" : "Harmonies (Requires Glass-Armonica Mallet)"); hasPrompt = true; }
    }
    if (!hasPrompt && !isStoryModalOpen && !activeDialogue) {
      const focalEntry = roomStoryFocalProps.get(currentSceneId);
      const storyScript = storyDirector.getScript(currentSceneId);
      if (focalEntry && storyScript) {
        const d = Math.hypot(focalEntry.prop.position[0] - playerState.x, focalEntry.prop.position[2] - playerState.z);
        if (d < 2.4) {
          showInteractPrompt(storyScript.storyInteraction.prompt);
          hasPrompt = true;
        }
      }
    }
    if (!hasPrompt) hideInteractPrompt();
    syncModalOpenClass();
    updateStoryRuntime(dt);
    if (pendingAsyncBatchTimer > 0) {
      pendingAsyncBatchTimer -= dt;
      if (pendingAsyncBatchTimer <= 0 && !asyncBatchedScenes.has(currentSceneId) && !NO_BATCH_SCENES.has(currentSceneId)) {
        asyncBatchedScenes.add(currentSceneId);
        if (currentSceneId === 'S00' && !s00VinesMerged) {
          if (mergeStaticSubtrees(s00Group, /^Vine_\d+$/).createdMeshes > 0) s00VinesMerged = true;
        }
        batchStaticRoomMeshes(activeGroup);
        void applyBiomePbrMaterials(activeGroup, currentSceneId);
      }
    }
    atmosphereFX.update(dt, playerMesh.position);
    // Rotate Cynthia's Dodecahedron crystal in SAN1
    if (currentSceneId === 'SAN1' && cynthiaCrystal) {
      cynthiaCrystal.rotation.y += 0.8 * dt;
    }
    for (const g of activeGuards) {
      updateGuard(g, dt);
      if (g.sceneId === currentSceneId && g.state !== 'dead' && g.hp > 0) {
        const dist = Math.hypot(g.mesh.position.x - playerState.x, g.mesh.position.z - playerState.z);
        if (dist < 4.0 && (qaMinEngageDist === null || dist < qaMinEngageDist)) {
          qaMinEngageDist = dist;
        }
      }
    }
    // Update detection meter HUD
    const detEl = document.getElementById('hud-detection');
    const detFill = document.getElementById('hud-detection-fill');
    if (detEl && detFill) {
      const guards = activeGuards.filter((g) => g.sceneId === currentSceneId && g.state !== 'dead');
      const maxDet = guards.reduce((m, g) => Math.max(m, g.detection || 0), 0);
      detFill.style.width = (maxDet * 100) + '%';
      detEl.style.opacity = maxDet > 0.05 ? '1' : '0';
    }
    if (exitCooldown > 0) exitCooldown = Math.max(0, exitCooldown - dt * timerSpeedScale);
    if (lockedMessageCooldown > 0) lockedMessageCooldown -= dt;
    checkExits();
  },
});
engine.scene.add(atmosphereFX.points);
quality = new QualityManager(engine.renderer);
const audioManager = new AudioManager(engine.cameraRig.camera);
function createCitadelNightSkyTexture(): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#050814');
  grad.addColorStop(0.55, '#0c1326');
  grad.addColorStop(1, '#141f38');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Faint deterministic starlight dust and soft horizon mist (no characters/structures).
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 110; i++) {
    const sx = rand() * canvas.width;
    const sy = rand() * canvas.height * 0.72;
    const r = 0.6 + rand() * 1.1;
    const alpha = 0.12 + rand() * 0.34;
    ctx.fillStyle = i % 5 === 0 ? `rgba(186, 230, 253, ${alpha})` : `rgba(226, 232, 240, ${alpha})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const mist = ctx.createRadialGradient(256, 440, 20, 256, 440, 280);
  mist.addColorStop(0, 'rgba(30, 48, 84, 0.36)');
  mist.addColorStop(1, 'rgba(5, 8, 20, 0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const skyTex = createCitadelNightSkyTexture();
if (skyTex) {
  engine.scene.background = skyTex;
  engine.scene.backgroundIntensity = 1.0;
} else {
  engine.scene.background = new THREE.Color('#090d16');
}
// ---------- S00 authored courtyard ----------
const s00Group = new THREE.Group();
const gltfLoader = new GLTFLoader();
let brazierModelPromise: Promise<THREE.Group | null> | null = null;
function loadBrazierModel(): Promise<THREE.Group | null> {
  if (!brazierModelPromise) {
    brazierModelPromise = gltfLoader
      .loadAsync('assets/models/kit/PRP_Brazier.glb')
      .then((g) => g.scene)
      .catch(() => null);
  }
  return brazierModelPromise;
}

const cachedGlbPromises = new Map<string, Promise<THREE.Group | null>>();
function loadCachedGlb(relPath: string): Promise<THREE.Group | null> {
  const key = relPath.replace(/^\//, '');
  let p = cachedGlbPromises.get(key);
  if (!p) {
    p = gltfLoader
      .loadAsync(key)
      .then((g) => preBatchPropPrototype(g.scene))
      .catch((err) => {
        console.warn(`[veilkeep] Optional GLB "${key}" failed to load:`, err);
        return null;
      });
    cachedGlbPromises.set(key, p);
  }
  return p;
}

interface MountedLootChest {
  spec: LootChestSpec;
  group: THREE.Group;
  lid: THREE.Object3D | null;
  revealLight: THREE.PointLight | null;
}

const mountedChestsByScene = new Map<string, MountedLootChest[]>();
const mountedChestsById = new Map<string, MountedLootChest>();

function spawnLootChestsForScene(sceneId: SceneId, roomGroup: THREE.Group): void {
  if (roomGroup.userData.hasLootChests) return;
  roomGroup.userData.hasLootChests = true;
  const specs = lootSystem.getChestsInScene(sceneId);
  if (specs.length === 0) return;

  const list: MountedLootChest[] = [];
  mountedChestsByScene.set(sceneId, list);

  for (const spec of specs) {
    const anchor = new THREE.Group();
    anchor.name = `LootChest_${spec.id}`;
    anchor.userData.dynamic = true;
    anchor.userData.interactive = true;
    anchor.userData.chestId = spec.id;
    anchor.position.set(spec.position[0], 0, spec.position[2]);

    const opened = lootSystem.isChestOpened(spec.id);
    const hidden = spec.hiddenUntilLens && !opened;
    anchor.visible = !hidden;

    let revealLight: THREE.PointLight | null = null;
    if (spec.hiddenUntilLens) {
      revealLight = new THREE.PointLight(0x38bdf8, 1.8, 5.5);
      revealLight.position.set(0, 1.1, 0);
      revealLight.visible = false;
      anchor.add(revealLight);
    }

    roomGroup.add(anchor);
    const entry: MountedLootChest = { spec, group: anchor, lid: null, revealLight };
    list.push(entry);
    mountedChestsById.set(spec.id, entry);

    void loadCachedGlb('assets/models/props/treasure_chest.glb').then((template) => {
      if (!template) return;
      const instance = SkeletonUtils.clone(template) as THREE.Group;
      instance.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(instance);
      if (Number.isFinite(box.min.y)) {
        instance.position.y -= box.min.y;
      }
      instance.traverse((node) => {
        node.userData.dynamic = true;
        node.userData.interactive = true;
        if (node instanceof THREE.Mesh) {
          node.castShadow = false;
          node.receiveShadow = true;
        }
      });
      const lid = instance.getObjectByName('Chest_Lid') ?? null;
      if (lid && lootSystem.isChestOpened(spec.id)) {
        lid.rotation.x = -1.1;
      }
      entry.lid = lid;
      anchor.add(instance);
    });
  }
}

function updateHiddenChestsVisibility(): void {
  const list = mountedChestsByScene.get(currentSceneId);
  if (!list) return;
  const lensRadius = getTruthLensRadius();
  for (const entry of list) {
    const opened = lootSystem.isChestOpened(entry.spec.id);
    if (entry.spec.hiddenUntilLens && !opened) {
      const dist = Math.hypot(entry.spec.position[0] - playerState.x, entry.spec.position[2] - playerState.z);
      const revealed = truthLensActive && dist <= lensRadius;
      entry.group.visible = revealed;
      if (entry.revealLight) entry.revealLight.visible = revealed;
    } else {
      entry.group.visible = true;
      if (entry.revealLight) entry.revealLight.visible = false;
    }
  }
}

function findNearbyUnopenedChest(
  sceneId: SceneId,
  x: number,
  z: number,
  radius = 2.6,
  enforceLos = true,
): MountedLootChest | null {
  const list = mountedChestsByScene.get(sceneId);
  if (!list) return null;
  let best: { entry: MountedLootChest; d: number } | null = null;
  const obs = enforceLos ? autoObstacles() : [];
  for (const entry of list) {
    if (lootSystem.isChestOpened(entry.spec.id)) continue;
    if (!entry.group.visible) continue;
    const tx = entry.spec.position[0];
    const tz = entry.spec.position[2];
    const d = Math.hypot(tx - x, tz - z);
    if (d > radius) continue;
    if (enforceLos) {
      const los = canInteractLineOfSight({
        playerX: x,
        playerZ: z,
        targetX: tx,
        targetZ: tz,
        maxDist: radius,
        obstacles: obs,
        exitCooldown,
        targetClearanceRadius: 0.75,
      });
      if (!los.allowed) continue;
    }
    if (!best || d < best.d) {
      best = { entry, d };
    }
  }
  return best ? best.entry : null;
}

function triggerChestOpen(chestId: string): OpenChestResult {
  const res = lootSystem.openChest(chestId);
  if (!res.ok) {
    if (res.alreadyOpened) showToast('Chest has already been looted.');
    return res;
  }

  const mounted = mountedChestsById.get(chestId);
  if (mounted) {
    mounted.group.visible = true;
    if (mounted.lid) mounted.lid.rotation.x = -1.1;
    if (mounted.revealLight) mounted.revealLight.visible = false;
  }

  for (const itemId of res.itemIds) {
    inventory.add(itemId);
    if (itemId.startsWith('SHARD_')) {
      questRuntime.collectShard(itemId);
      worldState.setShardCount(questRuntime.memoryShardCount);
    }
    tutorialDirector.notifyEvent('item_acquired', itemId);
  }
  for (const gear of res.gearUnlocked) {
    if (gear.linkedItemId) inventory.add(gear.linkedItemId);
    lootSystem.equipItem(gear.id);
  }
  syncActiveRoomLocks();

  const moons = scaleMoonBounty(res.moonsReward);
  if (moons > 0) {
    townEconomy.setMoons(townEconomy.moons + moons);
    updateMoonsHud();
  }
  if (res.xpReward > 0) {
    awardPlayerXp(res.xpReward, `chest:${chestId}`);
  }

  questRuntime.recordChestOpened();
  checkAchievements();
  tutorialDirector.notifyEvent('chest_opened', chestId);
  syncTutorialUi();
  handleQuestCompletions(questChainManager.notifyChestOpened(chestId, res.chest?.sceneId ?? currentSceneId));

  SoundFX.playPickup();
  const gearSuffix = res.gearUnlocked.length > 0 ? ` · Gear: ${res.gearUnlocked.map((g) => g.label).join(', ')}` : '';
  const itemSuffix = res.itemIds.length > 0 ? ` · Items: ${res.itemIds.map((id) => humanizeId(id)).join(', ')}` : '';
  showToast(`Opened ${res.chest?.label ?? chestId}: +${res.xpReward} XP, +${moons} moons${gearSuffix}${itemSuffix}`);
  if (isCharFolioOpen) renderCharacterFolio();
  saveCheckpoint();
  return res;
}

const WR1_RESIDENT_SPOTS: Record<string, { x: number; z: number; label: string }> = {
  orin: { x: -1.8, z: 2.8, label: 'Gatekeeper Orin' },
  maren: { x: 2.2, z: 2.8, label: 'Librarian Maren' },
  hazel: { x: -4.8, z: 1.8, label: 'Mother Hazel' },
  watcher: { x: 5.4, z: 1.8, label: 'Planetary Watcher' },
};
const spawnedWr1Residents = new Set<string>();

function syncWr1Residents(wr1Group: THREE.Group): void {
  for (const residentId of worldState.getTownResidents()) {
    if (spawnedWr1Residents.has(residentId)) continue;
    const spot = WR1_RESIDENT_SPOTS[residentId];
    if (!spot) continue;
    spawnedWr1Residents.add(residentId);
    void NpcFactory.spawn(residentId, { x: spot.x, y: 0, z: spot.z })
      .then((n) => {
        n.group.userData.dynamic = true;
        n.group.userData.interactive = true;
        wr1Group.add(n.group);
      })
      .catch(() => { });
  }
}
/**

 * Emissive ceilings for authored prop materials. The GLBs ship 3.0–3.5, which
 * tone-maps to flat white and hides the material's colour; these caps keep a
 * readable fire/lamp glow at the exposure set in Engine.setupLighting.
 */
const EMISSIVE_CAP: Record<string, number> = {
  Boiler_FireGlow: 1.25,
  Desk_LampGlow: 1.3,
  Lectern_StarlightOrb: 1.2,
  Alch_VolatileSulfur: 1.5,

  Alch_GreenReagent: 1.4,
};
let kaelenAnimations: THREE.AnimationClip[] = [];
let brambleAnimations: THREE.AnimationClip[] = [];
let guardAnimations: THREE.AnimationClip[] = [];
let vaelorAnimations: THREE.AnimationClip[] = [];
let ravenAnimations: THREE.AnimationClip[] = [];
let wraithAnimations: THREE.AnimationClip[] = [];
let hazelAnimations: THREE.AnimationClip[] = [];
let orinAnimations: THREE.AnimationClip[] = [];

let ravenMixer: THREE.AnimationMixer | null = null;

let ravenActions: Record<string, THREE.AnimationAction> = {};

let orinMixer: THREE.AnimationMixer | null = null;

let orinActions: Record<string, THREE.AnimationAction> = {};

let hazelMixer: THREE.AnimationMixer | null = null;

let hazelActions: Record<string, THREE.AnimationAction> = {};

const [

  courtyardScene,

  kaelenModel,

  guardModel,

  roomShellModel,

  gateArchModel,

  mirrorLockModel,

  bq1FeastModel,

  ag1TreeModel,

  mh1HearthModel,
  san1SanctumModel,
  brambleModel,
  vaelorModel,
  ravenModel,
  wraithModel,
  hazelModel,
  orinModel,
  archivalLecternModel,
  patrolDeskModel,
  ventGrateModel,
  servantHearthModel,
  barracksArmoryModel,
  escherAnchorModel,
  chronomanticAstrolabeModel,
  glassArmonicaModel,
  wardenDeskModel,
  rooftopAnemometerModel,
  celestialTelescopeModel,
  starmapPedestalModel,
  alchemistBenchModel,
  mimicChestModel,
  monkSarcophagusModel,
  aeolianBelfryModel,
  voidRiftAnchorModel,
  crystalTheaterMirrorModel,
  steampunkBoilerModel,
  starlightPlanterModel,
] = await Promise.all([
  gltfLoader.loadAsync('assets/models/s00_courtyard.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/kaelen.glb').then((g) => { kaelenAnimations = g.animations || []; return g.scene; }),
  gltfLoader.loadAsync('assets/models/keep_guard.glb').then((g) => { guardAnimations = g.animations || []; return g.scene; }),
  gltfLoader.loadAsync('assets/models/room_shell.glb').then((g) => g.scene),

  gltfLoader.loadAsync('assets/models/gate_arch.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/mirror_lock.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/bq1_feast.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/ag1_tree.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/mh1_hearth.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/san1_sanctum.glb').then((g) => g.scene),

  gltfLoader.loadAsync('assets/models/veil_bramble.glb').then((g) => { brambleAnimations = g.animations || []; return g.scene; }),
  gltfLoader.loadAsync('assets/models/vaelor.glb').then((g) => { vaelorAnimations = g.animations || []; return g.scene; }),
  gltfLoader.loadAsync('assets/models/starlight_raven.glb').then((g) => { ravenAnimations = g.animations || []; return g.scene; }),
  gltfLoader.loadAsync('assets/models/mirror_wraith.glb').then((g) => { wraithAnimations = g.animations || []; return g.scene; }),
  gltfLoader.loadAsync('assets/models/mother_hazel.glb').then((g) => { hazelAnimations = g.animations || []; return g.scene; }),
  gltfLoader.loadAsync('assets/models/gatekeeper_orin.glb').then((g) => { orinAnimations = g.animations || []; return g.scene; }),
  gltfLoader.loadAsync('assets/models/archival_lectern.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/patrol_desk.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/vent_grate.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/servant_hearth.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/barracks_armory.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/escher_anchor.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/chronomantic_astrolabe.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/glass_armonica.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/warden_desk.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/rooftop_anemometer.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/celestial_telescope.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/starmap_pedestal.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/alchemist_bench.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/mimic_chest.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/monk_sarcophagus.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/aeolian_belfry.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/void_rift_anchor.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/crystal_theater_mirror.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/steampunk_boiler.glb').then((g) => g.scene),
  gltfLoader.loadAsync('assets/models/starlight_planter.glb').then((g) => g.scene),
]);
void gateArchModel;
// Mark all preloaded prototype GLB geometries and materials as shared so
// room-level static mesh batching never disposes a cached prototype resource.
[
  courtyardScene,
  kaelenModel,
  guardModel,
  roomShellModel,
  gateArchModel,
  mirrorLockModel,
  bq1FeastModel,
  ag1TreeModel,
  mh1HearthModel,
  san1SanctumModel,
  brambleModel,
  vaelorModel,
  ravenModel,
  wraithModel,
  hazelModel,
  orinModel,
  archivalLecternModel,
  patrolDeskModel,
  ventGrateModel,
  servantHearthModel,
  barracksArmoryModel,
  escherAnchorModel,
  chronomanticAstrolabeModel,
  glassArmonicaModel,
  wardenDeskModel,
  rooftopAnemometerModel,
  celestialTelescopeModel,
  starmapPedestalModel,
  alchemistBenchModel,
  mimicChestModel,
  monkSarcophagusModel,
  aeolianBelfryModel,
  voidRiftAnchorModel,
  crystalTheaterMirrorModel,
  steampunkBoilerModel,
  starlightPlanterModel,
].forEach((proto) => {
  proto.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    if (node.geometry) node.geometry.userData.sharedResource = true;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (mat) mat.userData.sharedResource = true;
    }
  });
});
// The mirror-lock glass shipped as a hot magenta emissive oval. Retune it to
// dark violet glass with a readable violet rune glow; the HM1 frame tint loop
// below now only touches this named glass material, not the bronze frame.
mirrorLockModel.traverse((node) => {
  if (!(node instanceof THREE.Mesh)) return;
  const mats = Array.isArray(node.material) ? node.material : [node.material];
  for (const mat of mats) {
    const std = mat as THREE.MeshStandardMaterial;
    if (std.name === 'VK_Mirror_Violet_Surface') {
      std.color.set(0x1b2333);
      std.emissive.set(0x2a1540);
      std.emissiveIntensity = 0.35;
      std.metalness = 0.82;
      std.roughness = 0.08;
    } else if (std.name === 'VK_Veil_Amethyst') {
      std.color.set(0x7c4bb0);
      std.emissive.set(0x9a5ce0);
      std.emissiveIntensity = 1.1;
    }
  }
});
[
  archivalLecternModel,
  patrolDeskModel,
  ventGrateModel,
  servantHearthModel,
  barracksArmoryModel,
  escherAnchorModel,
  chronomanticAstrolabeModel,
  glassArmonicaModel,
  wardenDeskModel,
  rooftopAnemometerModel,
  celestialTelescopeModel,
  starmapPedestalModel,
  alchemistBenchModel,
  mimicChestModel,
  monkSarcophagusModel,
  aeolianBelfryModel,
  voidRiftAnchorModel,
  crystalTheaterMirrorModel,
  steampunkBoilerModel,
  starlightPlanterModel,
].forEach((m) => {
  m.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = true;
      node.receiveShadow = true;
      // Authored GLB emissives (3.0–3.5) sit past the ACES clipping point, so
      // fireboxes and desk lamps rendered as blank white paper. Cap them where
      // the hue survives and the prop still reads as a light source.
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial | undefined;
        const cap = std ? EMISSIVE_CAP[std.name] : undefined;
        if (std && cap !== undefined && std.emissiveIntensity > cap) std.emissiveIntensity = cap;
      }
    }
  });
});
courtyardScene.traverse((node) => {
  // The GLB contains decorative thorn/veil meshes; hide those and keep the
  // interactive photophobic bushes below as the single source of truth.
  if (node.name.includes('Thorn') || node.name.includes('Veil')) node.visible = false;
  if (node instanceof THREE.Mesh) {
    node.castShadow = true;
    node.receiveShadow = true;
  }
});
// The courtyard GLB streams in asynchronously, so the vine batching is

// retried from the update loop until the clusters exist (see onUpdate).
s00Group.add(courtyardScene);
/**
 * Merge the static meshes under every node matching `pattern` into one
 * BufferGeometry per material. The courtyard GLB ships five vine clusters at
 * 30 meshes each (150 draw calls) that never animate, so batching them is the
 * cheapest large win in S00.
 */
let s00VinesMerged = false;
let s00VineMergeAttempts = 0;
let s00VineMergeTimer = 0;

/** GLB primitive splitting can yield a node and a same-named child mesh; make
 * the child unique so name lookups and lookups-by-name target the animated node. */
function disambiguatePrimitiveNames(root: THREE.Object3D): void {
  // GLB primitive splitting can produce several objects with the same name
  // (cousins as well as parent/child). Keep the first canonical so name
  // lookups resolve to one animated object, and suffix the rest.
  const seen = new Set<string>();
  root.traverse((node) => {
    if (!node.name) return;
    if (seen.has(node.name)) {
      node.name = `${node.name}_prim`;
    } else {
      seen.add(node.name);
    }
  });
}

function createMagicalBush(x: number, z: number, scaleMultiplier = 1.0): void {

  const bushInstance = SkeletonUtils.clone(brambleModel) as THREE.Group;
  bushInstance.userData.dynamic = true;

  bushInstance.position.set(x, 0.05, z);

  bushInstance.scale.setScalar(scaleMultiplier);

  const veilMats: THREE.MeshStandardMaterial[] = [];

  bushInstance.traverse((node) => {

    if (node instanceof THREE.Mesh) {

      node.castShadow = true;

      node.receiveShadow = true;

      // The authored core is a low-poly icosphere with a very hot emissive:

      // at first-person distance it reads as a flat violet slab. Keep the

      // small vine buds, hide the slab core, and add a soft additive halo

      // below so the puzzle remains legible.

      if (node.name === 'BrambleCore' || node.name.startsWith('CoreShard')) {

        node.visible = false;
      }
      if (node.material) {
        node.material = (node.material as THREE.Material).clone();
        const matName = node.material.name;
        if (matName === 'VK_Bramble_Bark' && 'color' in node.material) {
          (node.material as THREE.MeshStandardMaterial).color.set(0x6a5680);
        } else if (matName === 'VK_Bramble_Thorns' && 'color' in node.material) {
          (node.material as THREE.MeshStandardMaterial).color.set(0x8a6fa6);
        }
        if (matName === 'VK_Veil_Core' || matName === 'VK_Veil_Amethyst') {
          const veilMat = node.material as THREE.MeshStandardMaterial;
          const isCore = veilMat.name === 'VK_Veil_Core';
          // Authored emissive (2.8–3.6) clipped the blossoms to flat white. Keep a
          // violet glow that still reads as a lit flower at night.
          veilMat.color.set(isCore ? 0xb98ad6 : 0x7c3fb0);
          veilMat.emissive.set(isCore ? 0x9a5ce0 : 0x8b4bc4);
          veilMat.emissiveIntensity = isCore ? 0.7 : 0.85;
          veilMat.userData.baseEmissive = veilMat.emissiveIntensity;
          veilMats.push(veilMat);
        }
      }
    }
  });

  const halo = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.115, 1),
    new THREE.MeshBasicMaterial({
      color: 0xb58bea,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),

  );

  halo.name = 'BrambleHalo';
  halo.position.set(0, 0.55, 0);
  bushInstance.add(halo);
  let mixer: THREE.AnimationMixer | undefined;

  let idleAction: THREE.AnimationAction | undefined;
  let retractAction: THREE.AnimationAction | undefined;
  if (brambleAnimations.length > 0) {
    mixer = new THREE.AnimationMixer(bushInstance);
    const idleClip = THREE.AnimationClip.findByName(brambleAnimations, 'Idle');
    const retractClip = THREE.AnimationClip.findByName(brambleAnimations, 'Retract');
    if (idleClip) {
      idleAction = mixer.clipAction(idleClip);
      idleAction.play();
    }
    if (retractClip) {
      retractAction = mixer.clipAction(retractClip);
      retractAction.setLoop(THREE.LoopOnce, 1);
      retractAction.clampWhenFinished = true;
    }
  }
  s00Group.add(bushInstance);
  // The veil bramble GLB is authored with its root above the lowest leaves;
  // drop the clone so its lowest vertex sits on the courtyard floor.
  bushInstance.updateMatrixWorld(true);
  const bushBox = new THREE.Box3().setFromObject(bushInstance);
  if (Number.isFinite(bushBox.min.y)) bushInstance.position.y -= bushBox.min.y;
  const origScale = new THREE.Vector3(scaleMultiplier, scaleMultiplier, scaleMultiplier);
  magicalBushes.push({
    mesh: bushInstance,
    mats: veilMats,
    mixer,
    idleAction,
    retractAction,
    isRetracted: false,
    originalScale: origScale,
    targetScale: origScale.clone(),
  });
}
createMagicalBush(-4.0, -1.6, 0.9);
createMagicalBush(4.0, -1.6, 0.9);
createMagicalBush(-3.6, 0.6, 0.75);
createMagicalBush(3.6, 0.6, 0.75);
createMagicalBush(-4.4, 2.6, 0.55);
createMagicalBush(4.4, 2.6, 0.55);
function addS00Colliders(): void {
  addGenericColliders();
  for (const propSpec of getRoomPropColliders('S00')) {
    physics.addStaticBox(propSpec.hx, (propSpec.height ?? 1.6) * 0.5, propSpec.hz, propSpec.x, (propSpec.height ?? 1.6) * 0.5, propSpec.z);
  }
}
// ---------- Interactive NPC Entities ----------
let ravenMesh: THREE.Group | null = null;
let orinMesh: THREE.Group | null = null;
function createStarlightRaven(): THREE.Group {

  const group = SkeletonUtils.clone(ravenModel) as THREE.Group;
  group.userData.dynamic = true;
  group.position.set(-2.4, 0.9, -2.8);
  group.scale.setScalar(1.2);

  group.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = true;
      node.receiveShadow = true;
    }
  });
  if (ravenAnimations.length > 0) {
    ravenMixer = new THREE.AnimationMixer(group);
    for (const clip of ravenAnimations) {
      ravenActions[clip.name] = ravenMixer.clipAction(clip);
    }
    if (ravenActions['Idle']) {
      ravenActions['Idle'].play();
    }
  }
  const ravenLight = new THREE.PointLight(0x38bdf8, 1.4, 4);
  ravenLight.position.set(0, 0.35, 0.2);
  group.add(ravenLight);
  return group;

}

ravenMesh = createStarlightRaven();
s00Group.add(ravenMesh);
// ---------- Generic manifest rooms ----------
const sceneGroups = new Map<SceneId, THREE.Group>([['S00', s00Group]]);
const batchedScenes = new Set<SceneId>();
/** Rooms with name-animated authored props skip static batching. */
const NO_BATCH_SCENES = new Set<SceneId>(['OW9', 'JC1', 'RC9', 'MZ1', 'WR1']);
const asyncBatchedScenes = new Set<SceneId>();
let pendingAsyncBatchTimer = 0;
let activeGroup: THREE.Group = s00Group;
let ironNailMesh: THREE.Group | null = null;
let mirrorMesh: THREE.Group | null = null;
let trueMirrorMesh: THREE.Group | null = null;
let starlightPortalMesh: THREE.Mesh | null = null;
let guard: Guard | null = null;
let captain: Guard | null = null;
let wraith: Guard | null = null;

function shootMirrorBolt(origin: THREE.Vector3, target: THREE.Vector3): void {

  SoundFX.playMirrorBolt();

  const geom = new THREE.SphereGeometry(0.18, 8, 8);

  const mat = new THREE.MeshStandardMaterial({

    color: 0xc084fc,

    emissive: 0x9333ea,

    emissiveIntensity: 1.8,
    roughness: 0.1
  });

  const mesh = new THREE.Mesh(geom, mat);

  mesh.position.copy(origin);

  engine.scene.add(mesh);

  const dir = new THREE.Vector3(target.x - origin.x, 0, target.z - origin.z).normalize();
  enemyProjectiles.push({
    mesh,
    dir,
    distTraveled: 0,
    maxDist: 14.0
  });
}
function createLoreOrb(obj: LoreObject): THREE.Group {
  const g = new THREE.Group();
  g.userData.dynamic = true;

  g.position.set(obj.pos.x, 0, obj.pos.z);
  const lectern = archivalLecternModel.clone();
  lectern.position.set(0, 0, 0);
  g.add(lectern);
  const orbGroup = new THREE.Group();
  orbGroup.name = 'LoreOrbMesh';
  orbGroup.position.set(0, 1.25, 0);
  const orbMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,

    emissive: 0xd4af37,
    emissiveIntensity: 1.2,
    roughness: 0.2,

  });
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), orbMat);

  orb.castShadow = true;

  orbGroup.add(orb);

  const light = new THREE.PointLight(0xd4af37, 1.2, 3.0);

  light.position.set(0, 0.1, 0);

  orbGroup.add(light);

  g.add(orbGroup);

  obj.mesh = g;

  return g;

}

// Add S00 Cynthia's Glass Rose Lore Orb

s00Group.add(createLoreOrb(loreObjects[0]));

function makeGuardMesh(color: number): THREE.Group {

  const mesh = SkeletonUtils.clone(guardModel) as THREE.Group;
  mesh.userData.dynamic = true;

  mesh.traverse((node) => {

    if (node instanceof THREE.Mesh) {

      node.castShadow = true;

      node.receiveShadow = true;

      if (node.material) {

        node.material = (node.material as THREE.Material).clone();

        if ('color' in node.material) {

          (node.material as THREE.MeshStandardMaterial).color.setHex(color);

        }

      }

    }

  });

  return mesh;

}

function playGuardAnim(g: Guard, name: string): void {

  if (!g.mixer || !g.actions || !g.actions[name]) return;

  if (g.currentAction === name) return;

  const nextAction = g.actions[name];

  if (g.currentAction && g.actions[g.currentAction]) {

    g.actions[g.currentAction].fadeOut(0.2);

  }

  nextAction.reset().fadeIn(0.2).play();

  g.currentAction = name;
}
function mapArchetypeToCombatKind(
  archetype?: string,
  captainFlag = false,
  isWraithFlag = false,
  sceneId?: SceneId | string,
): EnemyCombatKind {
  if (sceneId === 'SAN1') return 'vaelor';
  if (sceneId === 'AG1') return 'tree_guardian';
  if (captainFlag && sceneId === 'GH3') return 'captain';
  if (isWraithFlag || archetype === 'mirror_wraith') return 'wraith';
  if (archetype === 'lantern_archer') return 'archer';
  if (archetype === 'iron_stalker') return 'stalker';
  if (archetype === 'heavy_executioner' || captainFlag) return 'executioner';
  return 'sentinel';
}

function wrapAsGuard(handle: unknown, sceneId: SceneId, x: number, z: number, captainFlag = false, hp?: number): Guard {

  const h = handle as {
    group: THREE.Group;
    mesh?: THREE.Group;
    mixer?: THREE.AnimationMixer | null;
    actions?: Record<string, THREE.AnimationAction>;
    update?: (dt: number) => void;
    maxHp?: number;
    maxPoise?: number;
    xpReward?: number;
    moonReward?: number;
    archetype?: string;
  };
  const mesh = (h.mesh ?? h.group) as THREE.Group;
  mesh.userData.dynamic = true;

  mesh.traverse((node) => {

    if (node instanceof THREE.Mesh) {

      node.castShadow = true;

      node.receiveShadow = true;

      if (node.material) {
        node.material = Array.isArray(node.material)
          ? node.material.map((m) => m.clone())
          : (node.material as THREE.Material).clone();
      }

    }

  });

  const zoneDepth = Math.max(0, Math.floor(CAMPAIGN_ORDER.indexOf(sceneId) / 4));
  const combatKind = mapArchetypeToCombatKind(h.archetype, captainFlag, h.archetype === 'mirror_wraith', sceneId);
  mesh.position.set(x, 0, z);
  snapObjectToFloor(mesh, 0, combatKind === 'wraith', combatKind === 'wraith' ? 0.65 : 0);
  const profile = getEnemyCombatProfile(combatKind, zoneDepth);
  const resolvedHp = Math.max(hp ?? 0, h.maxHp ?? 0, profile.maxHp);
  const resolvedPoise = Math.max(h.maxPoise ?? 0, profile.maxPoise);

  const barEl = document.createElement('div');
  barEl.className = 'enemy-hp-bar';
  const fillEl = document.createElement('div');
  fillEl.className = 'enemy-hp-fill';
  barEl.appendChild(fillEl);
  const poiseEl = document.createElement('div');
  poiseEl.className = 'enemy-poise-fill';
  barEl.appendChild(poiseEl);
  damageContainer?.appendChild(barEl);

  const alertEl = document.createElement('div');
  alertEl.textContent = '?';
  alertEl.style.cssText = 'position:absolute;font-size:18px;font-weight:900;color:#f59e0b;text-shadow:0 0 6px rgba(0,0,0,0.9);pointer-events:none;opacity:0;transition:opacity 0.15s ease;z-index:96;white-space:nowrap;';
  damageContainer?.appendChild(alertEl);

  const guard: Guard = {

    sceneId,

    mesh,

    hp: resolvedHp,

    maxHp: resolvedHp,

    patrol: [new THREE.Vector3(Math.max(-13, x - 2.2), mesh.position.y, z), new THREE.Vector3(Math.min(13, x + 2.2), mesh.position.y, z)],

    patrolIndex: 0,

    state: 'patrol',

    cooldown: 0,

    speed: profile.speed,

    captain: captainFlag,

    poise: resolvedPoise,

    maxPoise: resolvedPoise,
    poiseRegenTimer: 0,
    stunTimer: 0,
    windupTimer: 0,
    detection: 0,
    hpBarEl: barEl,
    hpFillEl: fillEl,
    poiseFillEl: poiseEl,
    hpBarTimer: 0,
    alertEl,
    mixer: h.mixer ?? undefined,
    actions: h.actions ?? undefined,
    xpReward: h.xpReward,
    moonReward: h.moonReward,
    archetype: h.archetype,
    awareness: 'unaware',
    combatKind,
    isGuarding: false,
    guardTimer: 0,
    consecutiveLightHits: 0,
    attackCount: 0,
  };
  wrapperHandles.set(guard, h);
  return guard;
}
const wrapperHandles = new Map<Guard, unknown>();
function createGuard(sceneId: SceneId, x: number, z: number, captainFlag = false): Guard {
  const mesh = makeGuardMesh(captainFlag ? 0xb91c1c : 0x7f1d1d);
  const guardBox = new THREE.Box3().setFromObject(mesh);
  mesh.position.set(x, -guardBox.min.y, z);

  const zoneDepth = Math.max(0, Math.floor(CAMPAIGN_ORDER.indexOf(sceneId) / 4));
  const combatKind = mapArchetypeToCombatKind(undefined, captainFlag, false, sceneId);
  const profile = getEnemyCombatProfile(combatKind, zoneDepth);
  const hp = profile.maxHp;
  let mixer: THREE.AnimationMixer | undefined;
  const actions: Record<string, THREE.AnimationAction> = {};
  if (guardAnimations.length > 0) {
    mixer = new THREE.AnimationMixer(mesh);
    for (const clip of guardAnimations) {
      actions[clip.name] = mixer.clipAction(clip);
    }
    if (actions['Idle']) {
      actions['Idle'].play();

    }

  }

  // Floating enemy HP bar DOM elements

  const barEl = document.createElement('div');

  barEl.className = 'enemy-hp-bar';

  const fillEl = document.createElement('div');

  fillEl.className = 'enemy-hp-fill';

  barEl.appendChild(fillEl);

  const poiseEl = document.createElement('div');

  poiseEl.className = 'enemy-poise-fill';

  barEl.appendChild(poiseEl);

  damageContainer?.appendChild(barEl);

  const guard: Guard = {

    sceneId,

    mesh,

    hp,

    maxHp: hp,

    patrol: [new THREE.Vector3(Math.max(-13, x - 2.0), 0.6, z), new THREE.Vector3(Math.min(13, x + 2.0), 0.6, z)],

    patrolIndex: 0,

    state: 'patrol',

    cooldown: 0,

    speed: profile.speed,

    captain: captainFlag,

    hpBarEl: barEl,

    hpFillEl: fillEl,

    hpBarTimer: 0,

    detection: 0,

    poise: profile.maxPoise,

    maxPoise: profile.maxPoise,

    poiseRegenTimer: 0,

    isStunned: false,

    stunTimer: 0,

    windupTimer: 0,

    poiseFillEl: poiseEl,

    mixer,
    actions,
    currentAction: 'Idle',
    awareness: 'unaware',
    combatKind,
    isGuarding: false,
    guardTimer: 0,
    consecutiveLightHits: 0,
    attackCount: 0,
    alertEl: (() => {
      const el = document.createElement('div');

      el.textContent = '?';
      el.style.cssText = 'position:absolute;font-size:18px;font-weight:900;color:#f59e0b;text-shadow:0 0 6px rgba(0,0,0,0.9);pointer-events:none;opacity:0;transition:opacity 0.15s ease;z-index:96;white-space:nowrap;';
      damageContainer?.appendChild(el);
      return el;
    })(),
  };
  activeGuards.push(guard);
  return guard;
}
function createMirrorWraith(sceneId: SceneId, x: number, z: number): Guard {
  const mesh = SkeletonUtils.clone(wraithModel) as THREE.Group;
  mesh.userData.dynamic = true;

  mesh.position.set(x, 1.1, z);
  mesh.scale.setScalar(1.15);
  mesh.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = true;
      node.receiveShadow = true;
      if (node.material) {
        node.material = Array.isArray(node.material)
          ? node.material.map((m) => m.clone())
          : (node.material as THREE.Material).clone();
      }
    }
  });
  let mixer: THREE.AnimationMixer | undefined;
  const actions: Record<string, THREE.AnimationAction> = {};

  if (wraithAnimations.length > 0) {
    mixer = new THREE.AnimationMixer(mesh);
    for (const clip of wraithAnimations) {
      actions[clip.name] = mixer.clipAction(clip);
    }
    if (actions['Idle']) {
      actions['Idle'].play();
    }
  }
  const wraithLight = new THREE.PointLight(0xa855f7, 1.8, 6);
  wraithLight.position.set(0, 0.8, 0);
  mesh.add(wraithLight);
  const barEl = document.createElement('div');
  barEl.className = 'enemy-hp-bar';
  const fillEl = document.createElement('div');
  fillEl.className = 'enemy-hp-fill';
  fillEl.style.background = 'linear-gradient(90deg, #a855f7, #6366f1)';
  barEl.appendChild(fillEl);
  damageContainer?.appendChild(barEl);
  const zoneDepth = Math.max(0, Math.floor(CAMPAIGN_ORDER.indexOf(sceneId) / 4));
  const wraithProfile = getEnemyCombatProfile('wraith', zoneDepth);
  const wraithGuard: Guard = {
    sceneId,
    mesh,
    hp: wraithProfile.maxHp,
    maxHp: wraithProfile.maxHp,
    poise: wraithProfile.maxPoise,
    maxPoise: wraithProfile.maxPoise,
    patrol: [new THREE.Vector3(x - 2, 1.1, z), new THREE.Vector3(x + 2, 1.1, z)],
    patrolIndex: 0,
    state: 'patrol',
    cooldown: 1.0,
    speed: wraithProfile.speed,
    captain: false,
    isWraith: true,
    hpBarEl: barEl,
    hpFillEl: fillEl,

    hpBarTimer: 0,
    detection: 0,
    mixer,

    actions,
    currentAction: 'Idle',
    awareness: 'unaware',
    combatKind: 'wraith',
    isGuarding: false,
    guardTimer: 0,
    consecutiveLightHits: 0,
    attackCount: 0,
    alertEl: (() => {
      const el = document.createElement('div');
      el.textContent = '?';
      el.style.cssText = 'position:absolute;font-size:18px;font-weight:900;color:#f59e0b;text-shadow:0 0 6px rgba(0,0,0,0.9);pointer-events:none;opacity:0;transition:opacity 0.15s ease;z-index:96;white-space:nowrap;';
      damageContainer?.appendChild(el);
      return el;
    })(),
  };

  activeGuards.push(wraithGuard);
  return wraithGuard;
}
function createBossVaelor(sceneId: SceneId, x: number, z: number): Guard {
  const mesh = SkeletonUtils.clone(vaelorModel) as THREE.Group;
  mesh.userData.dynamic = true;
  mesh.position.set(x, 1.2, z);
  mesh.scale.setScalar(1.25);
  mesh.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = true;
      node.receiveShadow = true;
      if (node.material) {
        node.material = Array.isArray(node.material)
          ? node.material.map((m) => m.clone())
          : (node.material as THREE.Material).clone();
      }
    }
  });
  let mixer: THREE.AnimationMixer | undefined;

  const actions: Record<string, THREE.AnimationAction> = {};
  if (vaelorAnimations.length > 0) {
    mixer = new THREE.AnimationMixer(mesh);
    for (const clip of vaelorAnimations) {
      actions[clip.name] = mixer.clipAction(clip);
    }
    if (actions['Idle']) {

      actions['Idle'].play();
    }
  }
  const bossLight = new THREE.PointLight(0x818cf8, 2.5, 8);
  bossLight.position.set(0, 1.0, 0);
  mesh.add(bossLight);
  const barEl = document.createElement('div');
  barEl.className = 'enemy-hp-bar boss-hp-bar';
  const fillEl = document.createElement('div');
  fillEl.className = 'enemy-hp-fill';
  fillEl.style.background = 'linear-gradient(90deg, #f59e0b, #ef4444)';
  barEl.appendChild(fillEl);
  damageContainer?.appendChild(barEl);
  const zoneDepth = Math.max(0, Math.floor(CAMPAIGN_ORDER.indexOf(sceneId) / 4));
  const vaelorProfile = getEnemyCombatProfile('vaelor', zoneDepth);
  const bossGuard: Guard = {
    sceneId,
    mesh,
    hp: vaelorProfile.maxHp,
    maxHp: vaelorProfile.maxHp,
    poise: vaelorProfile.maxPoise,
    maxPoise: vaelorProfile.maxPoise,
    patrol: [new THREE.Vector3(x - 3, 1.2, z), new THREE.Vector3(x + 3, 1.2, z)],
    patrolIndex: 0,
    state: 'patrol',
    cooldown: 0.8,
    speed: vaelorProfile.speed,
    captain: true,
    isWraith: true,
    hpBarEl: barEl,
    hpFillEl: fillEl,

    hpBarTimer: 0,
    detection: 0,
    mixer,

    actions,
    currentAction: 'Idle',
    awareness: 'unaware',
    combatKind: 'vaelor',
    isGuarding: false,
    guardTimer: 0,
    consecutiveLightHits: 0,
    attackCount: 0,
    alertEl: (() => {
      const el = document.createElement('div');
      el.textContent = '?';
      el.style.cssText = 'position:absolute;font-size:18px;font-weight:900;color:#f59e0b;text-shadow:0 0 6px rgba(0,0,0,0.9);pointer-events:none;opacity:0;transition:opacity 0.15s ease;z-index:96;white-space:nowrap;';
      damageContainer?.appendChild(el);
      return el;
    })(),
  };

  activeGuards.push(bossGuard);
  return bossGuard;
}
function buildModularFloor(gridX = 3, gridZ = 3, tintColor?: number, roomExits?: ExitTrigger[]): THREE.Group {
  const floorGroup = new THREE.Group();
  floorGroup.name = 'ModularTiledFloor';
  const totalW = gridX * 12.0;
  const totalD = gridZ * 12.0;
  // Single foundation base slab below the entire arena
  const slabGeo = new THREE.BoxGeometry(totalW + 0.35, 0.56, totalD + 0.35);
  const slabMat = new THREE.MeshStandardMaterial({

    color: 0x090d16,
    roughness: 0.9,
    metalness: 0.1,

  });
  const slab = new THREE.Mesh(slabGeo, slabMat);
  slab.position.set(0, -0.28, 0);
  slab.receiveShadow = true;
  floorGroup.add(slab);
  // Batch the visible floor submeshes into one InstancedMesh per submesh:
  // 9 identical tiles become 1 draw call each instead of 9 clones with 10

  // meshes apiece (the single biggest draw-call cost in every room).
  const prototype = roomShellModel.clone();
  prototype.updateMatrixWorld(true);
  const batchSources: THREE.Mesh[] = [];
  prototype.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    if (
      node.name.includes('BlueBlack') ||
      node.name.includes('Pale_Edges') ||
      node.name.includes('Slate_Worn') ||
      node.name.includes('Rim') ||
      node.name.includes('Wall')
    ) {
      return;
    }
    batchSources.push(node);
  });
  const tilePositions: Array<{ x: number; z: number }> = [];
  for (let gx = 0; gx < gridX; gx++) {
    for (let gz = 0; gz < gridZ; gz++) {
      tilePositions.push({ x: (gx - (gridX - 1) / 2) * 12.0, z: (gz - (gridZ - 1) / 2) * 12.0 });
    }
  }
  const tileMatrix = new THREE.Matrix4();
  const instanceMatrix = new THREE.Matrix4();
  for (const src of batchSources) {
    const material = (src.material as THREE.Material).clone();

    if (tintColor !== undefined && 'color' in material) {
      const mat = material as THREE.MeshStandardMaterial;
      // `new THREE.Color(hex)` already converts sRGB to linear, so multiplying

      // the material by it darkened every floor to near-black. Keep the
      // authored stone lightness and borrow only the room hue/saturation.
      const tint = new THREE.Color(tintColor);

      const tintHsl = { h: 0, s: 0, l: 0 };
      tint.getHSL(tintHsl);

      const baseHsl = { h: 0, s: 0, l: 0 };

      mat.color.getHSL(baseHsl);

      mat.color.setHSL(

        tintHsl.h,

        THREE.MathUtils.lerp(baseHsl.s, tintHsl.s, 0.55),

        Math.min(0.5, baseHsl.l * 1.15),

      );

    }

    const inst = new THREE.InstancedMesh(src.geometry, material, tilePositions.length);

    inst.name = `FloorBatch_${src.name || src.uuid}`;

    inst.castShadow = true;

    inst.receiveShadow = true;

    src.updateMatrix();

    for (let i = 0; i < tilePositions.length; i++) {

      tileMatrix.makeTranslation(tilePositions[i].x, 0, tilePositions[i].z);

      instanceMatrix.multiplyMatrices(tileMatrix, src.matrix);

      inst.setMatrixAt(i, instanceMatrix);

    }

    inst.instanceMatrix.needsUpdate = true;

    inst.computeBoundingSphere();

    floorGroup.add(inst);

  }

  prototype.traverse((node) => {

    if (node instanceof THREE.Mesh) node.geometry = node.geometry;

  });

  const halfW = totalW / 2;

  const halfD = totalD / 2;

  const rimColor = tintColor ? new THREE.Color(tintColor).multiplyScalar(0.65).getHex() : 0x1e293b;

  const copingColor = tintColor ? new THREE.Color(tintColor).multiplyScalar(0.85).getHex() : 0x334155;

  const rimMat = new THREE.MeshStandardMaterial({

    color: rimColor,

    roughness: 0.8,

    metalness: 0.2,

  });

  const copingMat = new THREE.MeshStandardMaterial({

    color: copingColor,

    roughness: 0.65,

    metalness: 0.25,

  });

  const activeExits = roomExits ?? (currentBuildingSceneId ? exits[currentBuildingSceneId] : undefined);

  const hasNorthGate = activeExits ? activeExits.some((e) => e.z <= -4.0) : true;

  const hasSouthGate = activeExits ? activeExits.some((e) => e.z >= 4.0) : true;

  const hasEastGate = activeExits ? activeExits.some((e) => e.x >= 4.0) : false;

  const hasWestGate = activeExits ? activeExits.some((e) => e.x <= -4.0) : false;

  const gateOpeningHalf = 2.0;

  // West outer boundary kerbs

  if (hasWestGate) {

    const westSegLen = halfD - gateOpeningHalf;

    if (westSegLen > 0) {

      const westGeo = new THREE.BoxGeometry(0.36, 0.45, westSegLen);

      const westCopingGeo = new THREE.BoxGeometry(0.44, 0.12, westSegLen);

      const westOffset = gateOpeningHalf + westSegLen / 2;

      const wNorthRim = new THREE.Mesh(westGeo, rimMat);

      wNorthRim.position.set(-halfW + 0.18, 0.15, -westOffset);

      wNorthRim.castShadow = true;

      wNorthRim.receiveShadow = true;

      floorGroup.add(wNorthRim);

      const wNorthCoping = new THREE.Mesh(westCopingGeo, copingMat);

      wNorthCoping.position.set(-halfW + 0.18, 0.42, -westOffset);

      wNorthCoping.castShadow = true;

      floorGroup.add(wNorthCoping);
      const wSouthRim = new THREE.Mesh(westGeo, rimMat);
      wSouthRim.position.set(-halfW + 0.18, 0.15, westOffset);
      wSouthRim.castShadow = true;
      wSouthRim.receiveShadow = true;
      floorGroup.add(wSouthRim);
      const wSouthCoping = new THREE.Mesh(westCopingGeo, copingMat);
      wSouthCoping.position.set(-halfW + 0.18, 0.42, westOffset);
      wSouthCoping.castShadow = true;

      floorGroup.add(wSouthCoping);
    }
  } else {

    const sideGeo = new THREE.BoxGeometry(0.36, 0.45, totalD);
    const sideCopingGeo = new THREE.BoxGeometry(0.44, 0.12, totalD);
    const westRim = new THREE.Mesh(sideGeo, rimMat);

    westRim.position.set(-halfW + 0.18, 0.15, 0);
    westRim.castShadow = true;

    westRim.receiveShadow = true;
    floorGroup.add(westRim);
    const westCoping = new THREE.Mesh(sideCopingGeo, copingMat);
    westCoping.position.set(-halfW + 0.18, 0.42, 0);
    westCoping.castShadow = true;
    westCoping.receiveShadow = true;
    floorGroup.add(westCoping);
  }
  // East outer boundary kerbs
  if (hasEastGate) {

    const eastSegLen = halfD - gateOpeningHalf;
    if (eastSegLen > 0) {
      const eastGeo = new THREE.BoxGeometry(0.36, 0.45, eastSegLen);
      const eastCopingGeo = new THREE.BoxGeometry(0.44, 0.12, eastSegLen);
      const eastOffset = gateOpeningHalf + eastSegLen / 2;

      const eNorthRim = new THREE.Mesh(eastGeo, rimMat);

      eNorthRim.position.set(halfW - 0.18, 0.15, -eastOffset);
      eNorthRim.castShadow = true;
      eNorthRim.receiveShadow = true;
      floorGroup.add(eNorthRim);
      const eNorthCoping = new THREE.Mesh(eastCopingGeo, copingMat);
      eNorthCoping.position.set(halfW - 0.18, 0.42, -eastOffset);
      eNorthCoping.castShadow = true;

      floorGroup.add(eNorthCoping);
      const eSouthRim = new THREE.Mesh(eastGeo, rimMat);
      eSouthRim.position.set(halfW - 0.18, 0.15, eastOffset);
      eSouthRim.castShadow = true;
      eSouthRim.receiveShadow = true;

      floorGroup.add(eSouthRim);
      const eSouthCoping = new THREE.Mesh(eastCopingGeo, copingMat);
      eSouthCoping.position.set(halfW - 0.18, 0.42, eastOffset);
      eSouthCoping.castShadow = true;

      floorGroup.add(eSouthCoping);
    }
  } else {
    const sideGeo = new THREE.BoxGeometry(0.36, 0.45, totalD);
    const sideCopingGeo = new THREE.BoxGeometry(0.44, 0.12, totalD);

    const eastRim = new THREE.Mesh(sideGeo, rimMat);
    eastRim.position.set(halfW - 0.18, 0.15, 0);
    eastRim.castShadow = true;
    eastRim.receiveShadow = true;
    floorGroup.add(eastRim);
    const eastCoping = new THREE.Mesh(sideCopingGeo, copingMat);
    eastCoping.position.set(halfW - 0.18, 0.42, 0);
    eastCoping.castShadow = true;
    eastCoping.receiveShadow = true;
    floorGroup.add(eastCoping);
  }
  // North outer boundary kerbs
  if (hasNorthGate) {

    const segLength = halfW - gateOpeningHalf;
    if (segLength > 0) {
      const northSouthGeo = new THREE.BoxGeometry(segLength, 0.45, 0.36);
      const northSouthCopingGeo = new THREE.BoxGeometry(segLength, 0.12, 0.44);
      const segOffset = gateOpeningHalf + segLength / 2;
      const nwRim = new THREE.Mesh(northSouthGeo, rimMat);

      nwRim.position.set(-segOffset, 0.15, -halfD + 0.18);
      nwRim.castShadow = true;
      nwRim.receiveShadow = true;
      floorGroup.add(nwRim);
      const nwCoping = new THREE.Mesh(northSouthCopingGeo, copingMat);
      nwCoping.position.set(-segOffset, 0.42, -halfD + 0.18);
      nwCoping.castShadow = true;

      floorGroup.add(nwCoping);
      const neRim = new THREE.Mesh(northSouthGeo, rimMat);
      neRim.position.set(segOffset, 0.15, -halfD + 0.18);
      neRim.castShadow = true;
      neRim.receiveShadow = true;

      floorGroup.add(neRim);
      const neCoping = new THREE.Mesh(northSouthCopingGeo, copingMat);
      neCoping.position.set(segOffset, 0.42, -halfD + 0.18);
      neCoping.castShadow = true;

      floorGroup.add(neCoping);
    }
  } else {
    const fullGeo = new THREE.BoxGeometry(totalW, 0.45, 0.36);
    const fullCopingGeo = new THREE.BoxGeometry(totalW, 0.12, 0.44);

    const nRim = new THREE.Mesh(fullGeo, rimMat);
    nRim.position.set(0, 0.15, -halfD + 0.18);
    nRim.castShadow = true;
    nRim.receiveShadow = true;
    floorGroup.add(nRim);
    const nCoping = new THREE.Mesh(fullCopingGeo, copingMat);
    nCoping.position.set(0, 0.42, -halfD + 0.18);
    nCoping.castShadow = true;
    floorGroup.add(nCoping);
  }
  // South outer boundary kerbs
  if (hasSouthGate) {
    const segLength = halfW - gateOpeningHalf;

    if (segLength > 0) {
      const northSouthGeo = new THREE.BoxGeometry(segLength, 0.45, 0.36);
      const northSouthCopingGeo = new THREE.BoxGeometry(segLength, 0.12, 0.44);
      const segOffset = gateOpeningHalf + segLength / 2;
      const swRim = new THREE.Mesh(northSouthGeo, rimMat);
      swRim.position.set(-segOffset, 0.15, halfD - 0.18);

      swRim.castShadow = true;
      swRim.receiveShadow = true;
      floorGroup.add(swRim);
      const swCoping = new THREE.Mesh(northSouthCopingGeo, copingMat);
      swCoping.position.set(-segOffset, 0.42, halfD - 0.18);
      swCoping.castShadow = true;
      floorGroup.add(swCoping);

      const seRim = new THREE.Mesh(northSouthGeo, rimMat);
      seRim.position.set(segOffset, 0.15, halfD - 0.18);
      seRim.castShadow = true;
      seRim.receiveShadow = true;
      floorGroup.add(seRim);

      const seCoping = new THREE.Mesh(northSouthCopingGeo, copingMat);
      seCoping.position.set(segOffset, 0.42, halfD - 0.18);
      seCoping.castShadow = true;
      floorGroup.add(seCoping);

    }
  } else {
    const fullGeo = new THREE.BoxGeometry(totalW, 0.45, 0.36);
    const fullCopingGeo = new THREE.BoxGeometry(totalW, 0.12, 0.44);
    const sRim = new THREE.Mesh(fullGeo, rimMat);

    sRim.position.set(0, 0.15, halfD - 0.18);
    sRim.castShadow = true;
    sRim.receiveShadow = true;
    floorGroup.add(sRim);
    const sCoping = new THREE.Mesh(fullCopingGeo, copingMat);
    sCoping.position.set(0, 0.42, halfD - 0.18);
    sCoping.castShadow = true;
    floorGroup.add(sCoping);

  }
  // 4 Corner Buttress Plinths
  const pillarGeo = new THREE.BoxGeometry(0.72, 0.9, 0.72);
  const pillarCapGeo = new THREE.BoxGeometry(0.82, 0.18, 0.82);
  const corners = [

    [-halfW + 0.36, -halfD + 0.36],
    [halfW - 0.36, -halfD + 0.36],
    [-halfW + 0.36, halfD - 0.36],
    [halfW - 0.36, halfD - 0.36],
  ];

  for (const [cx, cz] of corners) {
    const pillar = new THREE.Mesh(pillarGeo, rimMat);
    pillar.position.set(cx, 0.45, cz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    floorGroup.add(pillar);
    const cap = new THREE.Mesh(pillarCapGeo, copingMat);

    cap.position.set(cx, 0.95, cz);
    cap.castShadow = true;
    floorGroup.add(cap);
  }
  return floorGroup;

}
// Expand S00 Courtyard into a full 36x36m modular arena with perimeter walls & north gate
const s00Floor = buildModularFloor(3, 3, 0x1e293b, exits['S00']);
s00Group.add(s00Floor);

void DoorFactory.spawn('gate', { x: 0, y: 0, z: -17.5 }).then((h) => {
  const s00NorthGate = h.group;
  s00NorthGate.userData.dynamic = true;
  s00NorthGate.scale.setScalar(1.2);
  s00NorthGate.traverse((node) => { if (node instanceof THREE.Mesh) node.castShadow = true; });
  s00Group.add(s00NorthGate);

  void h.open();
});
let currentBuildingSceneId: SceneId | null = null;
let stoneWallTexture: THREE.CanvasTexture | null = null;
function getStoneWallTexture(): THREE.CanvasTexture {
  if (stoneWallTexture) return stoneWallTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 256;

  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#242a33';
    ctx.fillRect(0, 0, 256, 256);

    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const cols = 4;
    const rows = 5;
    const bw = 256 / cols;
    const bh = 256 / rows;
    for (let row = 0; row < rows; row++) {
      const offset = row % 2 === 0 ? 0 : bw * 0.5;
      for (let col = -1; col < cols + 1; col++) {
        const x = col * bw + offset;
        const y = row * bh;
        const shade = 62 + Math.floor(rand() * 34);
        ctx.fillStyle = `rgb(${shade},${shade + 8},${shade + 18})`;
        ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
        ctx.fillStyle = `rgba(255,255,255,${0.03 + rand() * 0.04})`;
        ctx.fillRect(x + 4, y + 3, bw - 8, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.16)';

        ctx.fillRect(x + 3, y + bh - 5, bw - 6, 2);
      }
    }
    for (let i = 0; i < 420; i++) {
      const a = rand() * 0.09;

      ctx.fillStyle = `rgba(${rand() > 0.5 ? '255,255,255' : '0,0,0'},${a})`;
      ctx.fillRect(rand() * 256, rand() * 256, 1 + rand() * 2, 1 + rand() * 2);

    }
  }
  stoneWallTexture = new THREE.CanvasTexture(canvas);

  stoneWallTexture.wrapS = THREE.RepeatWrapping;
  stoneWallTexture.wrapT = THREE.RepeatWrapping;
  stoneWallTexture.repeat.set(9, 3.4);
  stoneWallTexture.colorSpace = THREE.SRGBColorSpace;
  stoneWallTexture.anisotropy = 4;
  return stoneWallTexture;
}
const torchFlames: { mesh: THREE.Mesh; phase: number }[] = [];
let torchFlameTime = 0;
/**
 * Rooms used to end at an invisible collider wall: the player saw a tiled
 * floor floating in the painted sky. Build a real perimeter from merged
 * BoxGeometry so an entire room's stonework costs three draw calls:
 * wall mass, dark trim (skirting + cornice) and lighter corner pilasters.
 * Exit gaps line up with the room's door triggers.
 */
function syncFrontWallVisibility(group: THREE.Object3D | null | undefined, isFp: boolean): void {
  if (!group) return;
  group.traverse((node) => {
    if (!node.name) return;
    if (node.name.startsWith('PerimeterWalls_FrontFull_')) {
      node.visible = isFp;
    } else if (node.name.startsWith('PerimeterWalls_FrontCutaway_')) {
      node.visible = !isFp;
    }
  });
}

function addRoomPerimeterArchitecture(group: THREE.Group, id: SceneId): void {
  const { hw, hh } = getRoomHalfExtents(id);
  const backWalls: THREE.BufferGeometry[] = [];
  const frontFullWalls: THREE.BufferGeometry[] = [];
  const frontCutawayWalls: THREE.BufferGeometry[] = [];
  const backTrims: THREE.BufferGeometry[] = [];
  const frontFullTrims: THREE.BufferGeometry[] = [];
  const frontCutawayTrims: THREE.BufferGeometry[] = [];
  const backPilasters: THREE.BufferGeometry[] = [];
  const frontFullPilasters: THREE.BufferGeometry[] = [];
  const frontCutawayPilasters: THREE.BufferGeometry[] = [];
  const wallH = 5.2;
  const wallY = wallH * 0.5;
  const cutH = 0.95;
  const cutY = cutH * 0.5;
  const t = 0.6;
  const gap = 4.2;
  const halfGap = gap * 0.5;
  const pushBox = (
    list: THREE.BufferGeometry[],
    w: number, h: number, d: number,
    x: number, y: number, z: number,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(x, y, z);
    list.push(geo);
  };
  const roomExits = exits[id] ?? [];
  const hasNorth = roomExits.some((e) => e.z <= -4);
  const hasSouth = roomExits.some((e) => e.z >= 4);
  const hasEast = roomExits.some((e) => e.x >= 4);
  const hasWest = roomExits.some((e) => e.x <= -4);
  const side = (hasGap: boolean, axis: 'x' | 'z', sign: 1 | -1, isFrontCameraSide: boolean) => {
    const span = axis === 'x' ? hw : hh;
    const length = span * 2 + t;
    const at = (span + t * 0.5) * sign;
    const targetWallList = isFrontCameraSide ? frontFullWalls : backWalls;
    const targetTrimList = isFrontCameraSide ? frontFullTrims : backTrims;
    const mk = (list: THREE.BufferGeometry[], w: number, h: number, d: number, along: number, y: number) => {
      if (axis === 'x') pushBox(list, w, h, d, along, y, at);
      else pushBox(list, d, h, w, at, y, along);
    };
    if (!hasGap) {
      mk(targetWallList, length, wallH, t, 0, wallY);
      if (isFrontCameraSide) mk(frontCutawayWalls, length, cutH, t, 0, cutY);
    } else {
      const seg = (length - gap) * 0.5;
      const off = halfGap + seg * 0.5;
      mk(targetWallList, seg, wallH, t, -off, wallY);
      mk(targetWallList, seg, wallH, t, off, wallY);
      // Lintel over the exit (full wall height only, never floating above cutaway).
      mk(targetWallList, gap, 1.0, t, 0, wallH - 0.5);
      if (isFrontCameraSide) {
        mk(frontCutawayWalls, seg, cutH, t, -off, cutY);
        mk(frontCutawayWalls, seg, cutH, t, off, cutY);
      }
    }
    if (axis === 'x') {
      pushBox(targetTrimList, length, 0.26, 0.9, 0, wallH - 0.13, at - t * 0.55 * sign);
      pushBox(targetTrimList, length, 0.42, 0.22, 0, 0.21, at - t * 0.62 * sign);
      if (isFrontCameraSide) {
        pushBox(frontCutawayTrims, length, 0.16, 0.86, 0, cutH + 0.04, at);
        pushBox(frontCutawayTrims, length, 0.28, 0.22, 0, 0.14, at - t * 0.62 * sign);
      }
    } else {
      pushBox(targetTrimList, 0.9, 0.26, length, at - t * 0.55 * sign, wallH - 0.13, 0);
      pushBox(targetTrimList, 0.22, 0.42, length, at - t * 0.62 * sign, 0.21, 0);
      if (isFrontCameraSide) {
        pushBox(frontCutawayTrims, 0.86, 0.16, length, at, cutH + 0.04, 0);
        pushBox(frontCutawayTrims, 0.22, 0.28, length, at - t * 0.62 * sign, 0.14, 0);
      }
    }
  };

  side(hasNorth, 'x', -1, false);
  side(hasWest, 'z', -1, false);
  side(hasSouth, 'x', 1, true);
  side(hasEast, 'z', 1, true);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const isFrontCorner = sx > 0 || sz > 0;
      const pilList = isFrontCorner ? frontFullPilasters : backPilasters;
      pushBox(pilList, 0.95, wallH + 0.2, 0.95, sx * (hw - 0.32), (wallH + 0.2) * 0.5, sz * (hh - 0.32));
      if (isFrontCorner) {
        pushBox(frontCutawayPilasters, 0.95, cutH + 0.18, 0.95, sx * (hw - 0.32), (cutH + 0.18) * 0.5, sz * (hh - 0.32));
      }
    }
  }
  for (const off of [-12, -6, 6, 12]) {
    if (Math.abs(off) < hw - 1.2) {
      pushBox(backPilasters, 0.72, wallH, 0.78, off, wallY, -(hh - 0.22));
      pushBox(frontFullPilasters, 0.72, wallH, 0.78, off, wallY, hh - 0.22);
      pushBox(frontCutawayPilasters, 0.72, cutH + 0.08, 0.78, off, (cutH + 0.08) * 0.5, hh - 0.22);
    }
    if (Math.abs(off) < hh - 1.2) {
      pushBox(backPilasters, 0.78, wallH, 0.72, -(hw - 0.22), wallY, off);
      pushBox(frontFullPilasters, 0.78, wallH, 0.72, hw - 0.22, wallY, off);
      pushBox(frontCutawayPilasters, 0.78, cutH + 0.08, 0.72, hw - 0.22, (cutH + 0.08) * 0.5, off);
    }
  }
  // String course along back North & West walls (plus full-height South/East)
  pushBox(backTrims, hw * 2 + t, 0.14, 0.16, 0, 3.4, -(hh + t * 0.5) + t * 0.72);
  pushBox(frontFullTrims, hw * 2 + t, 0.14, 0.16, 0, 3.4, (hh + t * 0.5) - t * 0.72);
  pushBox(backTrims, 0.16, 0.14, hh * 2 + t, -(hw + t * 0.5) + t * 0.72, 3.4, 0);
  pushBox(frontFullTrims, 0.16, 0.14, hh * 2 + t, (hw + t * 0.5) - t * 0.72, 3.4, 0);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: getStoneWallTexture(),
    roughness: 0.94,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.9, metalness: 0.08 });
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x5a6878, roughness: 0.86, metalness: 0.06 });
  const addMerged = (geos: THREE.BufferGeometry[], mat: THREE.Material, name: string, dynamicVisibility = false, initialVisible = true) => {
    if (geos.length === 0) return;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.castShadow = !dynamicVisibility;
    mesh.visible = initialVisible;
    if (dynamicVisibility) mesh.userData.dynamic = true;
    group.add(mesh);
  };
  addMerged(backWalls, wallMat, `PerimeterWalls_Back_${id}`);
  addMerged(backTrims, trimMat, `PerimeterTrim_Back_${id}`);
  addMerged(backPilasters, pierMat, `PerimeterPiers_Back_${id}`);

  addMerged(frontFullWalls, wallMat, `PerimeterWalls_FrontFull_${id}`, true, firstPersonMode);
  addMerged(frontFullTrims, trimMat, `PerimeterWalls_FrontFull_Trim_${id}`, true, firstPersonMode);
  addMerged(frontFullPilasters, pierMat, `PerimeterWalls_FrontFull_Piers_${id}`, true, firstPersonMode);

  addMerged(frontCutawayWalls, wallMat, `PerimeterWalls_FrontCutaway_${id}`, true, !firstPersonMode);
  addMerged(frontCutawayTrims, trimMat, `PerimeterWalls_FrontCutaway_Trim_${id}`, true, !firstPersonMode);
  addMerged(frontCutawayPilasters, pierMat, `PerimeterWalls_FrontCutaway_Piers_${id}`, true, !firstPersonMode);
  // Warm gate braziers: two practical lights plus four stock props. They give
  // the door a focal point and keep the new stonework from going flat navy.
  const torchHost = new THREE.Group();
  torchHost.name = `TorchHost_${id}`;
  torchHost.userData.dynamic = true;
  group.add(torchHost);
  void loadBrazierModel().then((template) => {
    if (!template) return;
    for (const [bx, bz] of [[-5.2, -hh + 1.5], [5.2, -hh + 1.5], [-5.2, hh - 1.5], [5.2, hh - 1.5]]) {
      const brazier = template.clone(true);
      brazier.position.set(bx, 0, bz);
      brazier.scale.setScalar(1.15);
      brazier.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = false;
          node.receiveShadow = true;
        }
      });
      group.add(brazier);
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.095, 0.34, 6),
        new THREE.MeshBasicMaterial({
          color: 0xffa14a,
          transparent: true,
          opacity: 0.9,

          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      flame.name = 'BrazierFlame';
      flame.position.set(bx, 1.2, bz);
      torchHost.add(flame);
      torchFlames.push({ mesh: flame, phase: Math.random() * Math.PI * 2 });

    }
    for (const [lz, lx] of [[-hh + 2.6, 0], [hh - 2.6, 0]]) {
      const light = new THREE.PointLight(0xff9a4d, 26, 16, 2);
      light.position.set(lx, 2.55, lz);
      torchHost.add(light);
    }
  });
}
/**
 * Every exit gets a carved arch frame plus a portcullis that retracts into the
 * floor slot when unlocked. The old code raised the bare portcullis into the

 * air, leaving a floating wooden slab across the doorway.
 */
interface ExitGateEntry {
  exit: ExitTrigger;
  open: () => void;
}
const activeRoomExitGates: ExitGateEntry[] = [];

function spawnExitPortal(

  group: THREE.Group,
  exit: ExitTrigger,
  x: number,
  z: number,
  rotY: number,
  scale: number,
  withArch: boolean,
): void {
  if (withArch) {
    void DoorFactory.spawn('gatearch', { x, y: 0, z }).then((h) => {
      const arch = h.group;
      arch.scale.setScalar(scale);
      arch.rotation.y = rotY;
      arch.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = false;
          node.receiveShadow = true;
        }
      });
      group.add(arch);
    }).catch(() => { });
  }
  void DoorFactory.spawn('gate', { x, y: 0, z }).then((h) => {
    const gate = h.group;
    gate.userData.dynamic = true;
    gate.scale.setScalar(scale);
    gate.rotation.y = rotY;
    gate.traverse((node) => { if (node instanceof THREE.Mesh) node.castShadow = true; });
    group.add(gate);
    const gateEntry: ExitGateEntry = {
      exit,
      open: () => { void h.open(); },
    };
    const exitGates = (group.userData.exitGates as ExitGateEntry[] | undefined) ?? [];
    exitGates.push(gateEntry);
    group.userData.exitGates = exitGates;
    if (group === activeGroup) {
      activeRoomExitGates.push(gateEntry);
    }
    if (requirementsMet(exit.requires)) void h.open();
  }).catch(() => { });
}
function tuneMirrorGlass(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial;
      if (std.name === 'VK_Mirror_Violet_Surface') {
        std.color.set(0x1b2333);
        std.emissive.set(0x2a1540);

        std.emissiveIntensity = 0.35;
        std.metalness = 0.82;
        std.roughness = 0.08;
      } else if (std.name === 'VK_Veil_Amethyst') {
        std.color.set(0x7c4bb0);
        std.emissive.set(0x9a5ce0);
        std.emissiveIntensity = 1.1;
      }
    }
  });
}
/** OW9 orrery rings + starlight beam, driven by the orrery puzzle state. */
let ow9Rings: THREE.Mesh[] = [];
let ow9Planets: THREE.Object3D[] = [];
/** JC1 glyph plates, lit when the juggling glyph puzzle is solved. */
let jc1Glyphs: THREE.Mesh[] = [];
/** Authored MZ1 waystone props (Blender GLB), lit when the maze is solved. */
let mz1Waystones: THREE.Group[] = [];
/** Indices of waystones the player has physically attuned. */
const mz1Attuned = new Set<number>();
/** Wizard-trail footprints revealed only under the Truth Lens. */
let mz1Trail: THREE.Mesh[] = [];
/** RC9 gravity anchor + eased tilt driven by the rotation puzzle. */
let rc9Anchor: THREE.Object3D | null = null;
let rc9Tilt = 0;
/** JC1 juggling orbs, animated in a cascade. */
let jc1Orbs: THREE.Object3D[] = [];
let ow9Beam: THREE.Mesh | null = null;
function buildGenericScene(id: SceneId): THREE.Group {
  currentBuildingSceneId = id;
  const sceneZoneDepth = Math.max(0, Math.floor(CAMPAIGN_ORDER.indexOf(id) / 4));
  const group = new THREE.Group();

  const isCustomCompound = id === 'MH1' || id === 'SAN1' || id === 'BQ1' || id === 'AG1';

  const isExtendedHall = id === 'CO1' || id === 'CO3';

  const gateZ = isCustomCompound ? 5.5 : (isExtendedHall ? 23.5 : 17.5);
  const gateX = isCustomCompound ? 5.5 : 17.5;
  const gateScale = isCustomCompound ? 0.95 : 0.88;
  const roomExits = exits[id] ?? [];

  const northExit = roomExits.find((e) => e.z <= -4.0);

  const southExit = roomExits.find((e) => e.z >= 4.0);

  const eastExit = roomExits.find((e) => e.x >= 4.0);
  const westExit = roomExits.find((e) => e.x <= -4.0);
  if (northExit) spawnExitPortal(group, northExit, 0, -gateZ, 0, gateScale, !isCustomCompound);
  if (southExit) spawnExitPortal(group, southExit, 0, gateZ, Math.PI, gateScale, !isCustomCompound);
  if (eastExit) spawnExitPortal(group, eastExit, gateX, 0, -Math.PI / 2, gateScale, !isCustomCompound);
  if (westExit) spawnExitPortal(group, westExit, -gateX, 0, Math.PI / 2, gateScale, !isCustomCompound);

  if (id === 'OW1') {
    const shell = buildModularFloor(3, 3, 0x89a0aa);
    group.add(shell);

    questPickupMeshes.length = 0;

    // ItemPickupFactory-driven pickups (GLB models instead of whitebox primitives).
    void ItemPickupFactory.spawn('ITEM_IRON_NAIL', { x: 2, y: 0.5, z: -1 }).then((h) => {
      h.group.userData.dynamic = true;
      ironNailMesh = h.group;
      group.add(h.group);
      questPickupMeshes.push({ id: 'ITEM_IRON_NAIL', mesh: h.group });
    });

    void ItemPickupFactory.spawn('ITEM_BRASS_COG', { x: 3, y: 0.5, z: 2 }).then((h) => {

      h.group.userData.dynamic = true;
      h.group.rotation.x = Math.PI / 2;
      group.add(h.group);

      questPickupMeshes.push({ id: 'ITEM_BRASS_COG', mesh: h.group });

    });
    void ItemPickupFactory.spawn('SHARD_01_GATE', { x: 6, y: 0.7, z: -4 }).then((h) => {
      h.group.userData.dynamic = true;
      group.add(h.group);
      questPickupMeshes.push({ id: 'SHARD_01_GATE', mesh: h.group });
    });

    // Gatekeeper Orin (GLB via NpcFactory, fallback to primitive clone)

    void NpcFactory.spawn('orin', { x: -2.2, y: 0, z: -1.8 }).then((h) => {

      orinMesh = h.group;
      orinMesh.userData.dynamic = true;
      orinMesh.scale.setScalar(1.05);
      orinMesh.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = false;
          node.receiveShadow = true;
        }
      });

      orinMixer = h.mixer;

      orinActions = h.actions;

      if (orinActions['Idle']) {
        orinActions['Idle'].play();
      }

      const orinLight = new THREE.PointLight(0x38bdf8, 1.0, 3.5);
      orinLight.position.set(0, 1.2, 0);
      orinMesh.add(orinLight);
      group.add(orinMesh);
    }).catch(() => {

      orinMesh = SkeletonUtils.clone(orinModel) as THREE.Group;
      orinMesh.userData.dynamic = true;
      orinMesh.position.set(-2.2, 0, -1.8);
      orinMesh.scale.setScalar(1.05);
      orinMesh.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = false;
          node.receiveShadow = true;
        }
      });
      snapObjectToFloor(orinMesh, 0);

      if (orinAnimations.length > 0) {
        orinMixer = new THREE.AnimationMixer(orinMesh);
        for (const clip of orinAnimations) {

          orinActions[clip.name] = orinMixer.clipAction(clip);

        }
        if (orinActions['Idle']) {
          orinActions['Idle'].play();
        }
      }
      const orinLight = new THREE.PointLight(0x38bdf8, 1.0, 3.5);

      orinLight.position.set(0, 1.2, 0);
      orinMesh.add(orinLight);
      group.add(orinMesh);
    });
    // OW1 Duke Vaelor's Despatch Lore Orb

    group.add(createLoreOrb(loreObjects[1]));
    const boilerOW1 = steampunkBoilerModel.clone();
    boilerOW1.position.set(-6, 0, -4);
    group.add(boilerOW1);

    try {
      const ow1Prof = getEnemyCombatProfile('stalker', sceneZoneDepth);
      const ow1Handle = EnemyFactory.spawnSync('ENC_OW1_SENTRY', 'OW1', { x: 4.2, y: 0, z: -3.5 }, {
        archetype: 'iron_stalker',
        isBoss: false,
        level: 1,
        baseHp: ow1Prof.maxHp,
        basePoise: ow1Prof.maxPoise,
        name: 'Outer Wards Stalker',
      });
      guard = wrapAsGuard(ow1Handle, 'OW1', 4.2, -3.5, false, ow1Prof.maxHp);
      group.add(ow1Handle.group);
      activeGuards.push(guard);
    } catch {
      guard = createGuard('OW1', 4.2, -3.5);
      group.add(guard.mesh);
    }
  } else if (id === 'GH2') {
    const shell = buildModularFloor(3, 3, 0x7f96b5);
    group.add(shell);
    // Mirror puzzle (GLB via PuzzleFactory, fallback to primitive clone)
    void PuzzleFactory.spawn('mirror_lock', { x: 3.4, y: 0.1, z: -3.0 }).then((h) => {
      mirrorMesh = h.group;
      mirrorMesh.userData.dynamic = true;
      tuneMirrorGlass(mirrorMesh);
      mirrorMesh.traverse((node) => { if (node instanceof THREE.Mesh) node.castShadow = true; });
      group.add(mirrorMesh);
    }).catch(() => {
      mirrorMesh = mirrorLockModel.clone();
      mirrorMesh.userData.dynamic = true;
      tuneMirrorGlass(mirrorMesh);
      mirrorMesh.position.set(3.4, 0.1, -3.0);
      mirrorMesh.traverse((node) => { if (node instanceof THREE.Mesh) node.castShadow = true; });
      group.add(mirrorMesh);
    });
    const boilerGH2 = steampunkBoilerModel.clone();
    boilerGH2.position.set(6, 0, -4);
    group.add(boilerGH2);
    // GH2 Garrison Daguerreotype Lore Orb
    group.add(createLoreOrb(loreObjects[2]));
  } else if (id === 'GH3') {
    const shell = buildModularFloor(3, 3, 0x9a86aa);
    group.add(shell);
    const deskGH3 = patrolDeskModel.clone();
    deskGH3.position.set(-4.2, 0, -3.3);
    group.add(deskGH3);
    const boilerGH3 = steampunkBoilerModel.clone();
    boilerGH3.position.set(6, 0, -4);
    group.add(boilerGH3);
    // Captain: registered synchronously so the first tick of a freshly built
    // room already sees him. A one-microtask delay here let the autoplay mark
    // GH3 cleared before the captain existed, skipping the key and wall leap.
    try {
      const capProf = getEnemyCombatProfile('captain', sceneZoneDepth);
      const captainHandle = EnemyFactory.spawnSync('ENC_GH3_CAPTAIN', 'GH3', { x: 2.8, y: 0, z: -4.2 }, {
        baseHp: capProf.maxHp,
        basePoise: capProf.maxPoise,
      });
      captain = wrapAsGuard(captainHandle, 'GH3', 2.8, -4.2, true, capProf.maxHp);
      group.add(captainHandle.group);
      activeGuards.push(captain);
    } catch {
      captain = createGuard('GH3', 2.8, -4.2, true);
      group.add(captain.mesh);

    }

    const gh3Lore = loreObjects.find((l) => l.sceneId === 'GH3');

    if (gh3Lore) group.add(createLoreOrb(gh3Lore));
  } else if (id === 'HM1') {
    const shell = buildModularFloor(3, 3, 0x6d28d9);

    group.add(shell);

    const mirrorL = mirrorLockModel.clone();

    tuneMirrorGlass(mirrorL);
    mirrorL.position.set(-4.5, 0.1, 0);
    mirrorL.rotation.y = Math.PI / 2;

    group.add(mirrorL);
    const mirrorR = mirrorLockModel.clone();
    tuneMirrorGlass(mirrorR);
    mirrorR.position.set(4.5, 0.1, 0);
    mirrorR.rotation.y = -Math.PI / 2;
    group.add(mirrorR);
    trueMirrorMesh = mirrorLockModel.clone();
    trueMirrorMesh.userData.dynamic = true;
    tuneMirrorGlass(trueMirrorMesh);
    trueMirrorMesh.position.set(0, 0.1, -4.8);
    trueMirrorMesh.traverse((node) => { if (node instanceof THREE.Mesh) node.castShadow = true; });
    group.add(trueMirrorMesh);
    const portalGeom = new THREE.TorusGeometry(1.2, 0.08, 16, 48);
    const portalMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true });

    starlightPortalMesh = new THREE.Mesh(portalGeom, portalMat);
    starlightPortalMesh.userData.dynamic = true;
    starlightPortalMesh.position.set(0, 1.5, -4.8);
    starlightPortalMesh.visible = solvedPuzzles.has('PUZZLE_TRUE_MIRROR');

    group.add(starlightPortalMesh);
    if (solvedPuzzles.has('PUZZLE_TRUE_MIRROR')) {

      trueMirrorMesh.visible = false;
    }
    wraith = createMirrorWraith('HM1', 0, -2.0);

    group.add(wraith.mesh);
  } else if (id === 'BQ1') {
    // The Cenacle of Eternal Satiety: Blender-sculpted Mahogany Feast, Silver Platter & Themis Scale

    const feastScene = bq1FeastModel.clone();
    feastScene.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    group.add(feastScene);
    // Warm Victorian candlelight along table
    const candleLightN = new THREE.PointLight(0xf59e0b, 1.2, 5.0);
    candleLightN.position.set(0, 1.4, -1.4);
    group.add(candleLightN);
    const candleLightS = new THREE.PointLight(0xf59e0b, 1.2, 5.0);

    candleLightS.position.set(0, 1.4, 1.4);
    group.add(candleLightS);

    // Roast Boar illusion center-piece
    const isFeastDispelled = solvedPuzzles.has('PUZZLE_FEAST_SATIETY');

    const boarNode = feastScene.getObjectByName('RoastBoarBody') as THREE.Mesh | undefined;
    if (boarNode) {
      if (boarNode.material) boarNode.material = (boarNode.material as THREE.Material).clone();
      banquetBoarMesh = boarNode;
      banquetBoarMesh.userData.dynamic = true;

      if (boarNode.material && 'color' in boarNode.material) {

        const mat = boarNode.material as THREE.MeshStandardMaterial;

        mat.color.setHex(isFeastDispelled ? 0x374151 : 0xb45309);
        mat.emissive.setHex(isFeastDispelled ? 0x111827 : 0xd97706);

        mat.emissiveIntensity = isFeastDispelled ? 0.2 : 0.8;

      }

    } else {

      banquetBoarMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.45, 1.2, 8),

        new THREE.MeshStandardMaterial({

          color: isFeastDispelled ? 0x374151 : 0xb45309,

          emissive: isFeastDispelled ? 0x111827 : 0xd97706,

          emissiveIntensity: 0.8,

        })

      );

      banquetBoarMesh.position.set(0, 0.95, 0);
      banquetBoarMesh.userData.dynamic = true;

      group.add(banquetBoarMesh);

    }

    // Themis balance scale

    themisScaleMesh = (feastScene.getObjectByName('ThemisScaleBase') as THREE.Group) || new THREE.Group();
    themisScaleMesh.userData.dynamic = true;

    themisScaleMesh.position.set(0, 0.81, -2.5);

    // Lord Morvath NPC

    morvathMesh = makeGuardMesh(0x7e22ce);

    morvathMesh.position.set(1.6, 0, -1.8);
    snapObjectToFloor(morvathMesh, 0);

    const morvathLight = new THREE.PointLight(0xca8a04, 1.2, 4);

    morvathLight.position.set(0, 1.2, 0);

    morvathMesh.add(morvathLight);

    group.add(morvathMesh);

    group.add(createLoreOrb(loreObjects[3]));

  } else if (id === 'AG1') {

    // The Ancient Bough: Blender-sculpted Gnarled Ancient Heartwood Tree & Thorny Root Wall

    const treeScene = ag1TreeModel.clone();

    treeScene.traverse((node) => {

      if (node instanceof THREE.Mesh) {

        node.castShadow = true;

        node.receiveShadow = true;

      }

    });

    group.add(treeScene);

    // Sacred Starlight Eye pulsating light

    const treeLight = new THREE.PointLight(0x06b6d4, 2.5, 7.5);

    treeLight.position.set(0, 2.4, -1.8);

    group.add(treeLight);

    // Yggdra interaction anchor at ancient trunk center

    yggdraMesh = new THREE.Group();
    yggdraMesh.userData.dynamic = true;

    yggdraMesh.position.set(0, 0, -2.8);

    const eyeNode = treeScene.getObjectByName('EyeCoreStarlight');

    if (eyeNode) yggdraMesh.add(eyeNode);

    group.add(yggdraMesh);

    // Thorny root wall barrier blocking north exit at z = -5.0

    const rootWallGroup = new THREE.Group();

    for (let bi = 0; bi < 8; bi++) {

      const bar = treeScene.getObjectByName(`RootWallBar_${bi}`);

      if (bar) rootWallGroup.add(bar);

    }

    rootWallMesh = new THREE.Mesh(

      new THREE.BoxGeometry(4.2, 2.4, 0.6),

      new THREE.MeshStandardMaterial({ visible: false })

    );
    rootWallMesh.userData.dynamic = true;

    rootWallMesh.position.set(0, 1.2, -5.0);

    rootWallMesh.add(rootWallGroup);

    rootWallMesh.visible = !solvedPuzzles.has('PUZZLE_ARBOREAL_WEAVE');

    group.add(rootWallMesh);

    treeGuardian = createGuard('AG1', 0, 0, true);

    treeGuardian.mesh.traverse((node) => {

      if (node instanceof THREE.Mesh && node.material && 'color' in node.material) {

        (node.material as THREE.MeshStandardMaterial).color.setHex(0x15803d);

      }

    });

    group.add(treeGuardian.mesh);

    group.add(createLoreOrb(loreObjects[4]));

  } else if (id === 'MH1') {

    // Mother Hazel's Hearth & Witch Compound (Cottage, hearth, sunken cellar, outdoor herb garden, combat glade)

    const hearthScene = mh1HearthModel.clone();

    hearthScene.traverse((node) => {

      if (node instanceof THREE.Mesh) {

        node.castShadow = true;

        node.receiveShadow = true;

      }

    });

    group.add(hearthScene);

    // Firebox warm glowing illumination inside cottage hearth

    const hearthLight = new THREE.PointLight(0xf97316, 3.5, 12);

    hearthLight.position.set(0, 1.2, -20.4);

    group.add(hearthLight);

    // Aetheric green illumination from sunken root cellar / basement

    const cellarLight = new THREE.PointLight(0x22c55e, 2.5, 14);

    cellarLight.position.set(-11.5, 1.2, -16.0);

    group.add(cellarLight);

    // Violet botanical aura over enchanted herb garden

    const gardenLight = new THREE.PointLight(0xa855f7, 2.2, 16);

    gardenLight.position.set(16.0, 1.5, -16.0);

    group.add(gardenLight);

    // Interactive hanging cast-iron kettle

    const kettleNode = hearthScene.getObjectByName('KettlePotBelly') as THREE.Mesh | undefined;

    if (kettleNode) {

      kettleMesh = kettleNode;
      kettleMesh.userData.dynamic = true;

      kettleMesh.position.set(0, 0.62, -4.4);

    } else {

      kettleMesh = new THREE.Mesh(

        new THREE.SphereGeometry(0.32, 8, 8),

        new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.8, roughness: 0.4 })

      );
      kettleMesh.userData.dynamic = true;

      kettleMesh.position.set(0, 0.6, -4.4);

      group.add(kettleMesh);

    }

    hazelMesh = SkeletonUtils.clone(hazelModel) as THREE.Group;
    hazelMesh.userData.dynamic = true;

    hazelMesh.position.set(1.8, 0, -1.8);

    hazelMesh.scale.setScalar(1.0);
    snapObjectToFloor(hazelMesh, 0);

    hazelMesh.traverse((node) => {

      if (node instanceof THREE.Mesh) {

        node.castShadow = true;

        node.receiveShadow = true;

      }

    });

    if (hazelAnimations.length > 0) {

      hazelMixer = new THREE.AnimationMixer(hazelMesh);

      for (const clip of hazelAnimations) {

        hazelActions[clip.name] = hazelMixer.clipAction(clip);

      }
      if (hazelActions['Idle']) {
        hazelActions['Idle'].play();
      }
    }
    const hazelLight = new THREE.PointLight(0xf59e0b, 1.2, 4);
    hazelLight.position.set(0, 1.2, 0);
    hazelMesh.add(hazelLight);
    group.add(hazelMesh);
    group.add(createLoreOrb(loreObjects[5]));
  } else if (id === 'SAN1') {
    // The Sanctum of the Glass Heart: Blender-sculpted Crystalline Throne & Multifaceted Glass Heart
    const sanctumScene = san1SanctumModel.clone();
    sanctumScene.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    group.add(sanctumScene);
    // Multifaceted Glass Heart Dodecahedron & Cynthia Soul Crystal
    cynthiaCrystal = new THREE.Group();
    cynthiaCrystal.userData.dynamic = true;
    cynthiaCrystal.position.set(0, 1.8, -1.0);
    const cageNode = sanctumScene.getObjectByName('GlassHeartOuterCage');
    const soulNode = sanctumScene.getObjectByName('CynthiaSoulCrystal');
    const ring1Node = sanctumScene.getObjectByName('StarlightGimbalRing1');
    const ring2Node = sanctumScene.getObjectByName('StarlightGimbalRing2');
    if (cageNode) {
      cageNode.position.set(0, 0, 0);
      cynthiaCrystal.add(cageNode);
    }
    if (soulNode) {
      soulNode.position.set(0, 0, 0);
      cynthiaCrystal.add(soulNode);
    }
    if (ring1Node) {
      ring1Node.position.set(0, 0, 0);
      cynthiaCrystal.add(ring1Node);
    }
    if (ring2Node) {
      ring2Node.position.set(0, 0, 0);
      cynthiaCrystal.add(ring2Node);
    }
    const crystalLight = new THREE.PointLight(0xec4899, 2.5, 9);
    crystalLight.position.set(0, 0, 0);
    cynthiaCrystal.add(crystalLight);
    group.add(cynthiaCrystal);
    // Starlight Victory Portal unsealed upon Vaelor's defeat
    const portalGeom = new THREE.TorusGeometry(1.6, 0.1, 16, 64);
    const portalMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true });
    starlightPortalMesh = new THREE.Mesh(portalGeom, portalMat);
    starlightPortalMesh.userData.dynamic = true;
    starlightPortalMesh.position.set(0, 1.8, -4.8);
    starlightPortalMesh.visible = solvedPuzzles.has('PUZZLE_HOLLOW_GLASS');
    group.add(starlightPortalMesh);
    // Vaelor: same synchronous registration contract as the GH3 captain, so
    // the first tick of a freshly built arena already sees the boss.
    try {
      const vaelorProf = getEnemyCombatProfile('vaelor', sceneZoneDepth);
      const vaelorHandle = EnemyFactory.spawnSync('ENC_SAN1_VAELOR', 'SAN1', { x: 0, y: 0, z: -3.6 }, {
        baseHp: vaelorProf.maxHp,
        basePoise: vaelorProf.maxPoise,
      });

      vaelorBoss = wrapAsGuard(vaelorHandle, 'SAN1', 0, -3.6, true, vaelorProf.maxHp);

      group.add(vaelorHandle.group);

      activeGuards.push(vaelorBoss);

    } catch {

      vaelorBoss = createBossVaelor('SAN1', 0, -3.6);

      group.add(vaelorBoss.mesh);

    }

    group.add(createLoreOrb(loreObjects[6]));

  } else if (id === 'CO1') {

    const shell = buildModularFloor(3, 4, 0x6b3f2a);

    group.add(shell);

    try {
      const execProf = getEnemyCombatProfile('executioner', sceneZoneDepth);
      const co1Handle = EnemyFactory.spawnSync('ENC_CO1_EXECUTIONER', 'CO1', { x: 3.6, y: 0, z: -2.5 }, {
        archetype: 'heavy_executioner',
        isBoss: false,
        level: 4,
        baseHp: execProf.maxHp,
        basePoise: execProf.maxPoise,
        name: 'Veil Executioner',
      });
      const co1Guard = wrapAsGuard(co1Handle, 'CO1', 3.6, -2.5, true, execProf.maxHp);
      group.add(co1Handle.group);
      activeGuards.push(co1Guard);
    } catch {
      const captain = createGuard('CO1', 3.6, -2.5, true);
      group.add(captain.mesh);
    }

    group.add(createLoreOrb(loreObjects[7] ?? loreObjects[0]));

  } else if (id === 'CO3') {

    const shell = buildModularFloor(3, 4, 0x7c3aed);

    group.add(shell);

    const mirror = crystalTheaterMirrorModel.clone();

    mirror.position.set(3.6, 0, -3.0);

    group.add(mirror);

    const co3Lore = loreObjects.find((l) => l.sceneId === 'CO3');

    if (co3Lore) group.add(createLoreOrb(co3Lore));

  } else if (id === 'GH1') {

    const shell = buildModularFloor(3, 3, 0x8b5a2b);

    group.add(shell);

    const desk = patrolDeskModel.clone();

    desk.position.set(2, 0, -1);

    group.add(desk);

    void PuzzleFactory.spawn('alchemist_bench', { x: -3.4, y: 0, z: 3.2 }).then((p) => group.add(p.group)).catch(() => { });

    const boiler = steampunkBoilerModel.clone();

    boiler.position.set(-6, 0, -4);

    group.add(boiler);

    void PuzzleFactory.spawn('portcullis_gears', { x: 3.2, y: 0, z: -3.2 }).then((p) => group.add(p.group)).catch(() => { });

    const gh1Lore = loreObjects.find((l) => l.sceneId === 'GH1');

    if (gh1Lore) group.add(createLoreOrb(gh1Lore));

  } else if (id === 'GH4') {

    const shell = buildModularFloor(3, 3, 0x4a4a4a);

    group.add(shell);

    const vent = ventGrateModel.clone();

    vent.position.set(3.4, 0, 3.3);

    group.add(vent);

    const boiler = steampunkBoilerModel.clone();

    boiler.position.set(-6, 0, -4);
    group.add(boiler);
    const gh4Lore = loreObjects.find((l) => l.sceneId === 'GH4') ?? loreObjects.find((l) => l.sceneId === 'GH2');
    if (gh4Lore) group.add(createLoreOrb(gh4Lore));
  } else if (id === 'SQ1') {
    const shell = buildModularFloor(3, 3, 0xc9a227);
    group.add(shell);
    const hearth = servantHearthModel.clone();
    hearth.position.set(-3.4, 0, 3.4);
    group.add(hearth);
    void NpcFactory.spawn('bartholomew', { x: -3.2, y: 0, z: -2.0 }).then((n) => {
      n.group.userData.dynamic = true;
      n.group.userData.interactive = true;
      group.add(n.group);
    }).catch(() => { });

    const sq1Lore = loreObjects.find((l) => l.sceneId === 'SQ1');
    if (sq1Lore) group.add(createLoreOrb(sq1Lore));

  } else if (id === 'B1') {

    const shell = buildModularFloor(3, 3, 0x7a2e2e);

    group.add(shell);

    const armory = barracksArmoryModel.clone();

    armory.position.set(-3.8, 0, 3.3);

    group.add(armory);

    const b1Lore = loreObjects.find((l) => l.sceneId === 'B1');

    if (b1Lore) group.add(createLoreOrb(b1Lore));

  } else if (id === 'RC1') {

    const shell = buildModularFloor(3, 3, 0x2e5a7a);

    group.add(shell);
    const escher = escherAnchorModel.clone();
    escher.position.set(-3.6, 0, -3.4);

    group.add(escher);
    const rc1Lore = loreObjects.find((l) => l.sceneId === 'RC1');

    if (rc1Lore) group.add(createLoreOrb(rc1Lore));

  } else if (id === 'CR1') {

    const shell = buildModularFloor(3, 3, 0x2e7a6a);

    group.add(shell);

    const astrolabe = chronomanticAstrolabeModel.clone();
    astrolabe.position.set(-3.6, 0, -3.4);

    group.add(astrolabe);

    const cr1Lore = loreObjects.find((l) => l.sceneId === 'CR1');

    if (cr1Lore) group.add(createLoreOrb(cr1Lore));

  } else if (id === 'MS3') {

    const shell = buildModularFloor(3, 3, 0xc9a227);

    group.add(shell);
    const armonica = glassArmonicaModel.clone();

    armonica.position.set(3.6, 0, -3.3);
    group.add(armonica);
    const ms3Lore = loreObjects.find((l) => l.sceneId === 'MS3');

    if (ms3Lore) group.add(createLoreOrb(ms3Lore));
  } else if (id === 'BT1') {
    const shell = buildModularFloor(3, 3, 0x4a4a5a);

    group.add(shell);
    const belfry = aeolianBelfryModel.clone();
    belfry.position.set(-3.8, 0, -3.5);

    group.add(belfry);
    const bt1Lore = loreObjects.find((l) => l.sceneId === 'BT1');

    if (bt1Lore) group.add(createLoreOrb(bt1Lore));
  } else if (id === 'U1' || id === 'U2' || id === 'U3' || id === 'U4') {

    const shell = buildModularFloor(3, 3, 0x2b2b3a);

    group.add(shell);

    if (id === 'U3') {
      mirrorMesh = mirrorLockModel.clone();
      mirrorMesh.userData.dynamic = true;
      tuneMirrorGlass(mirrorMesh);

      mirrorMesh.position.set(3.4, 0.1, -3.0);
      mirrorMesh.traverse((node) => { if (node instanceof THREE.Mesh) node.castShadow = true; });

      group.add(mirrorMesh);
    } else {
      const sarcophagus = monkSarcophagusModel.clone();

      sarcophagus.position.set(-3.6, 0, -2.2);
      group.add(sarcophagus);
    }

    if (id === 'U2' || id === 'U4') {
      try {
        const uProf = getEnemyCombatProfile(id === 'U4' ? 'wraith' : 'executioner', sceneZoneDepth);
        const uHandle = EnemyFactory.spawnSync(`ENC_${id}_GUARD`, id, { x: 4.5, y: 0, z: -3.0 }, {
          archetype: id === 'U4' ? 'mirror_wraith' : 'heavy_executioner',
          isBoss: false,
          level: id === 'U4' ? 5 : 3,
          baseHp: uProf.maxHp,
          basePoise: uProf.maxPoise,
          name: id === 'U4' ? 'Crypt Mirror Wraith' : 'Ossuary Executioner',
        });
        const uGuard = wrapAsGuard(uHandle, id, 4.5, -3.0, false, uProf.maxHp);
        if (id === 'U4') uGuard.isWraith = true;
        group.add(uHandle.group);
        activeGuards.push(uGuard);
      } catch {
        const guard = createGuard(id, 4.5, -3.0, false);
        group.add(guard.mesh);
      }
    }
    void loadCachedGlb('assets/models/kit/cave_rock_arch.glb').then((template) => {
      if (!template) return;
      const archPlacements: Array<{ show: boolean; x: number; z: number; rot: number }> = [
        { show: !!northExit, x: 0, z: -gateZ + 1.1, rot: 0 },
        { show: !!southExit, x: 0, z: gateZ - 1.1, rot: Math.PI },
        { show: !!eastExit, x: gateX - 1.1, z: 0, rot: -Math.PI / 2 },
        { show: !!westExit, x: -gateX + 1.1, z: 0, rot: Math.PI / 2 },
      ];
      for (const ap of archPlacements) {
        if (!ap.show) continue;
        const arch = SkeletonUtils.clone(template) as THREE.Group;
        arch.position.set(ap.x, 0, ap.z);
        arch.rotation.y = ap.rot;
        arch.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            node.castShadow = false;
            node.receiveShadow = true;
          }
        });
        group.add(arch);
      }
    });
    const uLore = loreObjects.find((l) => l.sceneId === id) ?? (id === 'U4' ? loreObjects[8] : undefined);

    if (uLore) {
      group.add(createLoreOrb(uLore));
    }

  } else if (id === 'TR1' || id === 'TR2' || id === 'TR3' || id === 'TR4') {
    const shell = buildModularFloor(3, 3, 0x5a4a3a);

    group.add(shell);
    const chest = mimicChestModel.clone();
    chest.position.set(-3.6, 0, -2.0);

    group.add(chest);
    try {
      const trProf = getEnemyCombatProfile(id === 'TR4' ? 'executioner' : 'archer', sceneZoneDepth);
      const trHandle = EnemyFactory.spawnSync(`ENC_${id}_CURATOR`, id, { x: 4.5, y: 0, z: -3.0 }, {
        archetype: id === 'TR4' ? 'heavy_executioner' : 'lantern_archer',
        isBoss: false,
        level: id === 'TR4' ? 4 : 3,
        baseHp: trProf.maxHp,
        basePoise: trProf.maxPoise,
        name: id === 'TR4' ? 'Curator Executioner' : 'Gallery Lantern Archer',
      });
      const curator = wrapAsGuard(trHandle, id, 4.5, -3.0, id === 'TR4', trProf.maxHp);
      group.add(trHandle.group);
      activeGuards.push(curator);
    } catch {
      const curator = createGuard(id, 4.5, -3.0, false);
      group.add(curator.mesh);
    }

    const trLore = loreObjects.find((l) => l.sceneId === id) ?? loreObjects[9];
    if (trLore) group.add(createLoreOrb(trLore));

  } else if (id === 'AT1' || id === 'AT2' || id === 'AT3') {
    const shell = buildModularFloor(3, 3, 0x1e2a4a);
    group.add(shell);

    if (id === 'AT3') {
      const starmap = starmapPedestalModel.clone();
      starmap.position.set(3.6, 0, -2.0);

      group.add(starmap);
    } else {

      const telescope = celestialTelescopeModel.clone();
      telescope.position.set(id === 'AT2' ? -3.6 : 3.6, 0, -2.0);
      group.add(telescope);

    }
    if (id === 'AT1') {
      void NpcFactory.spawn('maren', { x: -3.2, y: 0, z: -2.0 }).then((n) => {
        n.group.userData.dynamic = true;
        n.group.userData.interactive = true;
        group.add(n.group);
      }).catch(() => { });
    } else if (id === 'AT2') {
      void NpcFactory.spawn('eldrin', { x: 3.2, y: 0, z: -2.0 }).then((n) => {
        n.group.userData.dynamic = true;
        n.group.userData.interactive = true;
        group.add(n.group);
      }).catch(() => { });
    }
    const atLore = loreObjects.find((l) => l.sceneId === id) ?? loreObjects[10];
    if (atLore) group.add(createLoreOrb(atLore));

  } else if (id === 'AL1' || id === 'AL2' || id === 'AL3') {
    const shell = buildModularFloor(3, 3, 0x3a5a2b);

    group.add(shell);
    const bench = alchemistBenchModel.clone();
    bench.position.set(3.6, 0, -2.0);
    group.add(bench);
    const alLore = loreObjects.find((l) => l.sceneId === id) ?? loreObjects[11];
    if (alLore) group.add(createLoreOrb(alLore));
  } else if (id === 'RG1' || id === 'RG2' || id === 'RG3' || id === 'RG4') {
    const shell = buildModularFloor(3, 3, 0x3a5a2b);
    group.add(shell);
    const anemometer = rooftopAnemometerModel.clone();
    anemometer.position.set(3.6, 0, -2.0);
    group.add(anemometer);
    const planterL = starlightPlanterModel.clone();
    planterL.position.set(-6, 0, -4);
    group.add(planterL);
    const planterR = starlightPlanterModel.clone();

    planterR.position.set(6, 0, -4);

    group.add(planterR);

    const rgLore = loreObjects.find((l) => l.sceneId === id) ?? loreObjects[13];
    if (rgLore) group.add(createLoreOrb(rgLore));

  } else if (id === 'VR1' || id === 'VR2' || id === 'VR3') {

    const shell = buildModularFloor(3, 3, 0x1e1b4b);

    group.add(shell);

    const rift = voidRiftAnchorModel.clone();

    rift.position.set(-3.6, 0, -2.0);

    group.add(rift);
    const vrLore = loreObjects.find((l) => l.sceneId === id) ?? loreObjects[14];
    if (vrLore) group.add(createLoreOrb(vrLore));

  } else if (id === 'RS1' || id === 'RS2' || id === 'RS3' || id === 'RS4' || id === 'RS5' || id === 'RS6') {

    const shell = buildModularFloor(3, 3, 0x4a3a5a);

    group.add(shell);
    const escher = escherAnchorModel.clone();

    escher.position.set(3.6, 0, -2.0);

    group.add(escher);

    const rsLore = loreObjects.find((l) => l.sceneId === id) ?? loreObjects[15];

    if (rsLore) group.add(createLoreOrb(rsLore));
  } else if (id === 'PB1' || id === 'PB2' || id === 'PB3' || id === 'PB4') {
    const shell = buildModularFloor(3, 3, 0x3a3a3a);
    group.add(shell);
    const wardenDesk = wardenDeskModel.clone();
    wardenDesk.position.set(-3.8, 0, -2.0);
    group.add(wardenDesk);
    try {
      const pbProf = getEnemyCombatProfile(id === 'PB4' ? 'executioner' : 'stalker', sceneZoneDepth);
      const pbHandle = EnemyFactory.spawnSync(`ENC_${id}_JAILER`, id, { x: 4.2, y: 0, z: -3.0 }, {
        archetype: id === 'PB4' ? 'heavy_executioner' : 'iron_stalker',
        isBoss: false,
        level: id === 'PB4' ? 5 : 4,
        baseHp: pbProf.maxHp,
        basePoise: pbProf.maxPoise,
        name: id === 'PB4' ? 'Abyssal Executioner' : 'Cellblock Stalker',
      });
      const pbGuard = wrapAsGuard(pbHandle, id, 4.2, -3.0, id === 'PB4', pbProf.maxHp);
      group.add(pbHandle.group);
      activeGuards.push(pbGuard);
    } catch {
      const guard = createGuard(id, 4.2, -3.0, false);
      group.add(guard.mesh);
    }

    const pbLore = loreObjects.find((l) => l.sceneId === id) ?? loreObjects[12];
    if (pbLore) group.add(createLoreOrb(pbLore));

  } else if (id === 'OW9') {

    const shell = buildModularFloor(3, 3, 0x1e293b);

    group.add(shell);

    const orrery = celestialTelescopeModel.clone();
    orrery.position.set(-6, 0, -4);
    orrery.traverse((node) => { if (node instanceof THREE.Mesh) node.castShadow = true; });

    group.add(orrery);
    ow9Rings = [];

    ow9Planets = [];

    void gltfLoader.loadAsync('assets/models/props/orrery_armillary.glb').then((gltf) => {

      group.children
        .filter((child) => child.userData.Orrery_DuplicateGuard || child.name === 'Orrery_Root')
        .forEach((child) => group.remove(child));
      const armillary = SkeletonUtils.clone(gltf.scene) as THREE.Group;
      disambiguatePrimitiveNames(armillary);
      armillary.name = 'Orrery_Root';
      armillary.userData.Orrery_DuplicateGuard = true;
      armillary.userData.dynamic = true;

      armillary.position.set(0, 0, -3);
      armillary.scale.setScalar(1.18);
      armillary.traverse((node) => {

        if (!(node instanceof THREE.Mesh)) return;
        node.castShadow = true;
        node.receiveShadow = true;

        if (/^Orrery_Ring_\d+$/.test(node.name)) ow9Rings.push(node);
        if (/^Orrery_Planet_\d+$/.test(node.name)) ow9Planets.push(node);
      });

      group.add(armillary);
    }).catch(() => { });

    ow9Beam = new THREE.Mesh(

      new THREE.CylinderGeometry(0.22, 0.55, 7.5, 12, 1, true),

      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),

    );

    ow9Beam.name = 'OW9Beam';
    ow9Beam.userData.dynamic = true;

    ow9Beam.position.set(0, 4.0, -3);

    ow9Beam.visible = false;

    group.add(ow9Beam);

    void NpcFactory.spawn('npc_astromancer_zephyra', { x: -2.8, y: 0, z: -1.2 }).then((n) => { n.group.userData.dynamic = true; n.group.rotation.y = Math.PI * 0.5; group.add(n.group); }).catch(() => { });

    const ow9Lore = loreObjects.find((l) => l.sceneId === id);

    if (ow9Lore) group.add(createLoreOrb(ow9Lore));

  } else if (id === 'JC1') {

    const shell = buildModularFloor(3, 3, 0x4c1d95);

    group.add(shell);

    void gltfLoader.loadAsync('assets/models/props/jester_plinth.glb').then((gltf) => {

      // Remove a previously streamed copy so a rebuild cannot stack plinths.
      group.children
        .filter((child) => child.userData.Jester_Plinth_DuplicateGuard || child.name === 'Jester_PlinthRoot')
        .forEach((child) => group.remove(child));
      const plinth = SkeletonUtils.clone(gltf.scene) as THREE.Group;
      disambiguatePrimitiveNames(plinth);
      plinth.name = 'Jester_PlinthRoot';
      plinth.userData.Jester_Plinth_DuplicateGuard = true;
      plinth.userData.dynamic = true;

      plinth.position.set(0, 0, -1.5);

      plinth.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;

        node.castShadow = true;

        node.receiveShadow = true;

        if (/^Jester_Orb_\d+$/.test(node.name)) jc1Orbs.push(node);

      });

      group.add(plinth);

      // Theatre seating: three four-seat rows facing the plinth.

      void gltfLoader.loadAsync('assets/models/props/theatre_seat_row.glb').then((gltf) => {

        const rows: Array<[number, number]> = [[0, 7.2], [0, 9.0], [0, 10.8]];

        for (const [rx, rz] of rows) {

          const row = SkeletonUtils.clone(gltf.scene) as THREE.Group;

          row.position.set(rx, 0, rz);

          row.rotation.y = Math.PI;

          row.traverse((node) => {

            if (!(node instanceof THREE.Mesh)) return;
            node.castShadow = true;

            node.receiveShadow = true;

          });

          group.add(row);

        }

      }).catch(() => { });

    }).catch(() => { });

    jc1Glyphs = [];

    for (let i = 0; i < 3; i++) {

      const plate = new THREE.Mesh(

        new THREE.CylinderGeometry(0.34, 0.38, 0.08, 16),

        new THREE.MeshStandardMaterial({ color: 0x312e81, emissive: 0x1e1b4b, emissiveIntensity: 0.5, metalness: 0.6, roughness: 0.4 }),

      );

      plate.name = `JC1Glyph${i}`;
      plate.userData.dynamic = true;

      plate.position.set((i - 1) * 1.6, 0.08, -1.5);

      plate.castShadow = true;

      plate.receiveShadow = true;

      group.add(plate);

      jc1Glyphs.push(plate);

    }

    void NpcFactory.spawn('npc_ringmaster_valenti', { x: 0, y: 0, z: -3 }).then((n) => { n.group.userData.dynamic = true; group.add(n.group); }).catch(() => { });

    const jcLight = new THREE.PointLight(0xfbbf24, 1.6, 14);

    jcLight.position.set(0, 3.2, 0);

    group.add(jcLight);

  } else if (id === 'MZ1') {

    const shell = buildModularFloor(3, 3, 0x14532d);

    group.add(shell);

    for (const mzLore of loreObjects.filter((l) => l.sceneId === id)) group.add(createLoreOrb(mzLore));

    // Perimeter hedge rows with a clear north-south corridor so the room

    // stays navigable (player and autoplay bot both enter from the north

    // door and must reach the south exit).

    // Authored modular hedge kit (Blender GLB). Colliders are registered

    // synchronously; the meshes stream in right after the room builds.

    const hedgeSlots: Array<{ x: number; z: number }> = [];

    for (let i = 0; i < 8; i++) {

      const hx = i < 4 ? -5.5 : 5.5;
      const hz = -9 + (i % 4) * 6;

      hedgeSlots.push({ x: hx, z: hz });

    }

    void gltfLoader.loadAsync('assets/models/kit/hedge_module_4m.glb').then((gltf) => {

      for (const slot of hedgeSlots) {

        const hedge = SkeletonUtils.clone(gltf.scene) as THREE.Group;

        hedge.position.set(slot.x, 0, slot.z);

        hedge.rotation.y = Math.PI / 2;

        hedge.traverse((node) => {

          if (!(node instanceof THREE.Mesh)) return;

          node.castShadow = true;

          node.receiveShadow = true;

        });

        group.add(hedge);

      }

    }).catch((err) => console.warn('[veilkeep] hedge module failed', err));

    // Authored hedge archway frames the north gate threshold cleanly.

    void gltfLoader.loadAsync('assets/models/kit/hedge_arch_gate.glb').then((gltf) => {

      const archGate = SkeletonUtils.clone(gltf.scene) as THREE.Group;

      archGate.position.set(0, 0, -16.4);
      archGate.updateMatrixWorld(true);
      const archBox = new THREE.Box3().setFromObject(archGate);
      if (Number.isFinite(archBox.min.y)) {
        archGate.position.y -= archBox.min.y;
      }

      archGate.traverse((node) => {

        if (!(node instanceof THREE.Mesh)) return;

        node.castShadow = true;

        node.receiveShadow = true;

      });

      group.add(archGate);

    }).catch(() => { });

    void PuzzleFactory.spawn('starmap_pedestal', { x: 3.4, y: 0, z: 0 }).then((p) => { p.group.userData.dynamic = true; group.add(p.group); }).catch(() => { });

    // Authored Waystone props (Blender GLB) mark the three dead-end pockets.

    mz1Waystones = [];

    void gltfLoader.loadAsync('assets/models/props/waystone_runic.glb').then((gltf) => {

      const placements: Array<[number, number]> = [[-8, -8], [8, -8], [0, 10]];

      for (const [wx, wz] of placements) {

        const stone = SkeletonUtils.clone(gltf.scene) as THREE.Group;
        stone.userData.dynamic = true;

        stone.position.set(wx, 0, wz);

        stone.name = `MZ1Waystone_${wx}_${wz}`;

        stone.traverse((node) => {

          if (!(node instanceof THREE.Mesh)) return;

          node.castShadow = true;

          node.receiveShadow = true;

        });

        group.add(stone);

        mz1Waystones.push(stone);

      }

    }).catch(() => { });

    // Wizard-trail footprints: invisible until the Truth Lens is active, then

    // they glow blue along the corridor order the Seeker plaque describes.

    mz1Trail = [];

    for (let i = 0; i < 8; i++) {

      const mark = new THREE.Mesh(

        new THREE.CircleGeometry(0.26, 14),

        new THREE.MeshBasicMaterial({ color: 0x4fd1f5, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),

      );

      mark.name = `MZ1Trail_${i}`;
      mark.userData.dynamic = true;

      mark.rotation.x = -Math.PI / 2;

      mark.position.set(Math.sin(i * 1.1) * 1.6, 0.03, 6.5 - i * 1.9);

      mark.visible = false;

      group.add(mark);

      mz1Trail.push(mark);

    }

    // Ambush pods: hedge stalkers wait in the dead-end pockets either side of

    // the corridor, matching the GDD maze encounter-pod design.

    const hedgeStalkerA = createGuard('MZ1', -7.5, -3.0, false);

    group.add(hedgeStalkerA.mesh);

    const hedgeStalkerB = createGuard('MZ1', 7.5, 4.0, false);

    group.add(hedgeStalkerB.mesh);

  } else if (id === 'RC9') {

    const shell = buildModularFloor(3, 3, 0x312e81);

    group.add(shell);

    const anchor = escherAnchorModel.clone();
    anchor.userData.dynamic = true;

    anchor.position.set(3.6, 0, -2.0);

    group.add(anchor);

    anchor.name = 'RC9_GravityAnchor';

    rc9Anchor = anchor;

    rc9Tilt = 0;

    // Four gravity levers, one per wall, per the Tumbling Chamber spec.

    void gltfLoader.loadAsync('assets/models/props/gravity_lever.glb').then((gltf) => {

      const spots: Array<[number, number, number]> = [[-7, 0, 0], [7, 0, Math.PI], [-3.2, -7, Math.PI / 2], [3.2, 7, -Math.PI / 2]].map(

        ([x, z, rot]) => [x, z, rot] as [number, number, number],

      );

      for (const [lx, lz, rot] of spots) {

        const lever = SkeletonUtils.clone(gltf.scene) as THREE.Group;

        lever.position.set(lx, 0, lz);

        lever.rotation.y = rot;

        lever.traverse((node) => {

          if (!(node instanceof THREE.Mesh)) return;

          node.castShadow = true;

          node.receiveShadow = true;

        });

        group.add(lever);

      }

    }).catch(() => { });

  } else if (id === 'WR1') {

    const shell = buildModularFloor(4, 4, 0x3f2a1a);
    group.add(shell);

    const hearth = servantHearthModel.clone();
    hearth.position.set(-4.8, 0, -2.4);
    hearth.traverse((node) => { if (node instanceof THREE.Mesh) node.castShadow = true; });
    group.add(hearth);

    void NpcFactory.spawn('steward', { x: -3.2, y: 0, z: -2.0 }).then((n) => {
      n.group.userData.dynamic = true;
      n.group.userData.interactive = true;
      group.add(n.group);
    }).catch(() => { });

    void NpcFactory.spawn('kord', { x: 3.3, y: 0, z: -1.8 }).then((n) => {
      n.group.userData.dynamic = true;
      n.group.userData.interactive = true;
      group.add(n.group);
    }).catch(() => { });

    void NpcFactory.spawn('venn', { x: -6.2, y: 0, z: -2.4 }).then((n) => {
      n.group.userData.dynamic = true;
      n.group.userData.interactive = true;
      group.add(n.group);
    }).catch(() => { });

    void loadCachedGlb('assets/models/kit/town_market_stall.glb').then((template) => {
      if (!template) return;
      for (const [sx, sz, rot] of [[-6.8, -4.5, 0.25], [6.8, -4.5, -0.25]] as const) {
        const stall = SkeletonUtils.clone(template) as THREE.Group;
        stall.position.set(sx, 0, sz);
        stall.rotation.y = rot;
        stall.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(stall);
        if (Number.isFinite(box.min.y)) stall.position.y -= box.min.y;
        stall.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            node.castShadow = false;
            node.receiveShadow = true;
          }
        });
        group.add(stall);
      }
    });

    void loadCachedGlb('assets/models/props/town_forge_anvil.glb').then((template) => {
      if (!template) return;
      const anvil = SkeletonUtils.clone(template) as THREE.Group;
      anvil.userData.dynamic = true;
      anvil.position.set(4.8, 0, -2.2);
      anvil.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(anvil);
      if (Number.isFinite(box.min.y)) anvil.position.y -= box.min.y;
      anvil.traverse((node) => {
        node.userData.dynamic = true;
        if (node instanceof THREE.Mesh) {
          node.castShadow = false;
          node.receiveShadow = true;
        }
      });
      group.add(anvil);
    });

    void loadCachedGlb('assets/models/props/town_notice_board.glb').then((template) => {
      if (!template) return;
      const board = SkeletonUtils.clone(template) as THREE.Group;
      board.name = 'WR1_NoticeBoard';
      board.userData.dynamic = true;
      board.userData.interactive = true;
      board.position.set(-4.0, 0, -4.6);
      board.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(board);
      if (Number.isFinite(box.min.y)) board.position.y -= box.min.y;
      board.traverse((node) => {
        node.userData.dynamic = true;
        node.userData.interactive = true;
        if (node instanceof THREE.Mesh) {
          node.castShadow = false;
          node.receiveShadow = true;
        }
      });
      group.add(board);
    });

    // Warm golden sanctuary lights at Hearth, Forge, and Notice Board
    for (const [lx, lz, intensity] of [[-3.5, -2.0, 22], [4.8, -2.2, 20], [-4.0, -4.6, 18]] as const) {
      const warmLight = new THREE.PointLight(0xffb347, intensity, 14, 1.8);
      warmLight.position.set(lx, 2.5, lz);
      group.add(warmLight);
    }

  } else {

    const shell = buildModularFloor(3, 3);

    group.add(shell);

    const genericLore = loreObjects.find((l) => l.sceneId === id);

    if (genericLore) group.add(createLoreOrb(genericLore));

  }

  // Gothic Arch Pillar colonnades in key Grand Halls
  if (
    id === 'GH2' || id === 'GH3' || id === 'B1' || id === 'SQ1' ||
    id === 'CO1' || id.startsWith('TR') || id.startsWith('PB')
  ) {
    void loadCachedGlb('assets/models/kit/gothic_arch_pillar.glb').then((template) => {
      if (!template) return;
      for (const px of [-5.8, 5.8]) {
        const pillar = SkeletonUtils.clone(template) as THREE.Group;
        pillar.position.set(px, 0, -5.2);
        pillar.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(pillar);
        if (Number.isFinite(box.min.y)) pillar.position.y -= box.min.y;
        pillar.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            node.castShadow = false;
            node.receiveShadow = true;
          }
        });
        group.add(pillar);
      }
    });
  }

  // MZ1 is an open hedge courtyard: the 5.2 m perimeter walls sealed the maze

  // into a brick box and hid the hedge rows and skyline, so it opts out.

  if (id !== 'S00' && id !== 'MZ1' && !isCustomCompound) addRoomPerimeterArchitecture(group, id);

  return group;

}

function getRoomHalfExtents(sceneId: SceneId | string): { hw: number; hh: number; isExpanded: boolean } {

  const isCustomCompound = sceneId === 'MH1' || sceneId === 'SAN1' || sceneId === 'BQ1' || sceneId === 'AG1';

  const isExtendedHall = sceneId === 'CO1' || sceneId === 'CO3';

  if (isCustomCompound) {

    const b = sceneById.get(sceneId as SceneId)?.bounds ?? { width: 12, height: 12 };

    return { hw: b.width / 2, hh: b.height / 2, isExpanded: false };

  }

  return { hw: 18.0, hh: isExtendedHall ? 24.0 : 18.0, isExpanded: true };

}

function getEffectiveDoorPos(sceneId: SceneId | string, door: { x: number; z: number }): { x: number; z: number } {

  const { hw, hh, isExpanded } = getRoomHalfExtents(sceneId);

  if (!isExpanded) {

    // S00 is an authored 36 m courtyard, not a compact 12 m room: the old

    // ±5 triggers fired in the middle of the plaza, 12 m short of the visible

    // gate. Anchor them to the gatehouse wall instead.

    if (sceneId === 'S00' && Math.abs(door.z) >= 4.0) {

      return { x: door.x, z: door.z < 0 ? -16.5 : 16.5 };

    }

    return { x: door.x, z: door.z };

  }

  if (sceneId === 'GH1' && Math.abs(door.z) >= 4.0) {
    return { x: door.x, z: door.z <= -4.0 ? -hh + 1.0 : hh - 1.0 };
  }

  let effX = door.x;

  let effZ = door.z;

  if (door.z <= -4.0) effZ = -hh + 1.0;

  else if (door.z >= 4.0) effZ = hh - 1.0;

  if (door.x >= 4.0) effX = hw - 1.0;

  else if (door.x <= -4.0) effX = -hw + 1.0;

  return { x: effX, z: effZ };

}

function getTransitionFacingYaw(fromSceneId: SceneId | string, toSceneId: SceneId | string): number {
  if (toSceneId === 'S00' && fromSceneId === 'OW1') return 0; // Entering S00 from north gate -> face south (+Z)
  const reverseDoor = (FORTRESS_EXITS[toSceneId] ?? []).find((d) => d.to === fromSceneId);
  if (reverseDoor) {
    if (reverseDoor.z >= 4.0) return Math.PI; // Entered from south door -> face north (-Z)
    if (reverseDoor.z <= -4.0) return 0; // Entered from north door -> face south (+Z)
    if (reverseDoor.x >= 4.0) return -Math.PI / 2; // Entered from east door -> face west (-X)
    if (reverseDoor.x <= -4.0) return Math.PI / 2; // Entered from west door -> face east (+X)
  }
  return Math.PI;
}

function getTransitionSpawn(
  fromSceneId: SceneId | string,
  toSceneId: SceneId | string,
  explicitSpawn?: Partial<Spawn>,
): Partial<Spawn> {
  // A door that declares an explicit spawn knows where it wants the player to
  // arrive.
  if (
    explicitSpawn &&
    Number.isFinite(explicitSpawn.x as number) &&
    Number.isFinite(explicitSpawn.z as number)
  ) {
    return { x: explicitSpawn.x, y: PLAYER_CAPSULE_Y, z: explicitSpawn.z };
  }

  // Otherwise land on the destination room's authored spawn. This is the same
  // point the level suite asserts against, keeps arrivals clear of reciprocal
  // door triggers, and is stable regardless of which side the player entered.
  const base = sceneSpawn(toSceneId as SceneId);
  void fromSceneId;
  return { x: base.x, y: PLAYER_CAPSULE_Y, z: base.z };
}

function addGenericColliders(): void {
  const { hw, hh, isExpanded } = getRoomHalfExtents(currentSceneId);
  const wallHalfThick = 0.65;
  // Floor static box
  physics.addStaticBox(hw, 0.2, hh, 0, -0.2, 0);
  if (!isExpanded) {
    physics.addStaticBox(wallHalfThick, 3, hh + wallHalfThick * 2, -hw - wallHalfThick, 3, 0);
    physics.addStaticBox(wallHalfThick, 3, hh + wallHalfThick * 2, hw + wallHalfThick, 3, 0);
    physics.addStaticBox(hw + wallHalfThick * 2, 3, wallHalfThick, 0, 3, hh + wallHalfThick);
    physics.addStaticBox(hw + wallHalfThick * 2, 3, wallHalfThick, 0, 3, -hh - wallHalfThick);
  } else {
    const roomExits = exits[currentSceneId] ?? [];
    const northExit = roomExits.find((e) => e.z <= -4.0);
    const southExit = roomExits.find((e) => e.z >= 4.0);
    const eastExit = roomExits.find((e) => e.x >= 4.0);
    const westExit = roomExits.find((e) => e.x <= -4.0);
    const northPassable = !!northExit && requirementsMet(northExit.requires);
    const southPassable = !!southExit && requirementsMet(southExit.requires);
    const eastPassable = !!eastExit && requirementsMet(eastExit.requires);
    const westPassable = !!westExit && requirementsMet(westExit.requires);
    const gateOpeningHalf = 2.0;
    // North wall
    if (northExit && northPassable) {
      const segW = (hw + wallHalfThick * 2 - gateOpeningHalf) / 2;
      const segCenter = gateOpeningHalf + segW;
      physics.addStaticBox(segW, 3, wallHalfThick, -segCenter, 3, -hh - wallHalfThick);
      physics.addStaticBox(segW, 3, wallHalfThick, segCenter, 3, -hh - wallHalfThick);
      physics.addStaticBox(gateOpeningHalf + wallHalfThick * 2, 3, wallHalfThick, 0, 3, -hh - 1.4);
      // Enclose sides and floor of the door alcove so player cannot walk off the edge
      physics.addStaticBox(wallHalfThick, 3, 0.75, -gateOpeningHalf - wallHalfThick, 3, -hh - 0.75);
      physics.addStaticBox(wallHalfThick, 3, 0.75, gateOpeningHalf + wallHalfThick, 3, -hh - 0.75);
      physics.addStaticBox(gateOpeningHalf + 0.5, 0.2, 1.5, 0, -0.2, -hh - 1.5);
    } else {
      physics.addStaticBox(hw + wallHalfThick * 2, 3, wallHalfThick, 0, 3, -hh - wallHalfThick);
      if (northExit) {
        const eff = getEffectiveDoorPos(currentSceneId, northExit);
        physics.addStaticBox(gateOpeningHalf + 0.5, 3, 0.35, eff.x, 3, eff.z);
      }
    }
    // South wall
    if (southExit && southPassable) {
      const segW = (hw + wallHalfThick * 2 - gateOpeningHalf) / 2;
      const segCenter = gateOpeningHalf + segW;
      physics.addStaticBox(segW, 3, wallHalfThick, -segCenter, 3, hh + wallHalfThick);
      physics.addStaticBox(segW, 3, wallHalfThick, segCenter, 3, hh + wallHalfThick);
      physics.addStaticBox(gateOpeningHalf + wallHalfThick * 2, 3, wallHalfThick, 0, 3, hh + 1.4);
      physics.addStaticBox(wallHalfThick, 3, 0.75, -gateOpeningHalf - wallHalfThick, 3, hh + 0.75);
      physics.addStaticBox(wallHalfThick, 3, 0.75, gateOpeningHalf + wallHalfThick, 3, hh + 0.75);
      physics.addStaticBox(gateOpeningHalf + 0.5, 0.2, 1.5, 0, -0.2, hh + 1.5);
    } else {
      physics.addStaticBox(hw + wallHalfThick * 2, 3, wallHalfThick, 0, 3, hh + wallHalfThick);
      if (southExit) {
        const eff = getEffectiveDoorPos(currentSceneId, southExit);
        physics.addStaticBox(gateOpeningHalf + 0.5, 3, 0.35, eff.x, 3, eff.z);
      }
    }
    // East wall
    if (eastExit && eastPassable) {
      const segH = (hh + wallHalfThick * 2 - gateOpeningHalf) / 2;
      const segCenter = gateOpeningHalf + segH;
      physics.addStaticBox(wallHalfThick, 3, segH, hw + wallHalfThick, 3, -segCenter);
      physics.addStaticBox(wallHalfThick, 3, segH, hw + wallHalfThick, 3, segCenter);
      physics.addStaticBox(wallHalfThick, 3, gateOpeningHalf + wallHalfThick * 2, hw + 1.4, 3, 0);
      physics.addStaticBox(0.75, 3, wallHalfThick, hw + 0.75, 3, -gateOpeningHalf - wallHalfThick);
      physics.addStaticBox(0.75, 3, wallHalfThick, hw + 0.75, 3, gateOpeningHalf + wallHalfThick);
      physics.addStaticBox(1.5, 0.2, gateOpeningHalf + 0.5, hw + 1.5, -0.2, 0);
    } else {
      physics.addStaticBox(wallHalfThick, 3, hh + wallHalfThick * 2, hw + wallHalfThick, 3, 0);
      if (eastExit) {
        const eff = getEffectiveDoorPos(currentSceneId, eastExit);
        physics.addStaticBox(0.35, 3, gateOpeningHalf + 0.5, eff.x, 3, eff.z);
      }
    }
    // West wall
    if (westExit && westPassable) {
      const segH = (hh + wallHalfThick * 2 - gateOpeningHalf) / 2;
      const segCenter = gateOpeningHalf + segH;
      physics.addStaticBox(wallHalfThick, 3, segH, -hw - wallHalfThick, 3, -segCenter);
      physics.addStaticBox(wallHalfThick, 3, segH, -hw - wallHalfThick, 3, segCenter);
      physics.addStaticBox(wallHalfThick, 3, gateOpeningHalf + wallHalfThick * 2, -hw - 1.4, 3, 0);
      physics.addStaticBox(0.75, 3, wallHalfThick, -hw - 0.75, 3, -gateOpeningHalf - wallHalfThick);
      physics.addStaticBox(0.75, 3, wallHalfThick, -hw - 0.75, 3, gateOpeningHalf + wallHalfThick);
      physics.addStaticBox(1.5, 0.2, gateOpeningHalf + 0.5, -hw - 1.5, -0.2, 0);
    } else {
      physics.addStaticBox(wallHalfThick, 3, hh + wallHalfThick * 2, -hw - wallHalfThick, 3, 0);
      if (westExit) {
        const eff = getEffectiveDoorPos(currentSceneId, westExit);
        physics.addStaticBox(0.35, 3, gateOpeningHalf + 0.5, eff.x, 3, eff.z);
      }
    }
  }
  // Register solid interior prop colliders for ALL rooms (including compound rooms)
  // so both Rapier physics and autoObstacles() prevent ghosting/clipping through furniture & plinths.
  if (currentSceneId !== 'S00') {
    for (const propSpec of getRoomPropColliders(currentSceneId)) {
      physics.addStaticBox(propSpec.hx, (propSpec.height ?? 1.6) * 0.5, propSpec.hz, propSpec.x, (propSpec.height ?? 1.6) * 0.5, propSpec.z);
    }
  }
}
function refreshRoomColliders(): void {
  physics.clearStatic();
  if (currentSceneId === 'S00') {
    addS00Colliders();
  } else {
    addGenericColliders();
  }
}
function syncActiveRoomLocks(): void {
  refreshRoomColliders();
  const gates = (activeGroup.userData.exitGates as ExitGateEntry[] | undefined) ?? activeRoomExitGates;
  for (const gateEntry of gates) {
    if (requirementsMet(gateEntry.exit.requires)) {
      gateEntry.open();
    }
  }
}
function requirementsMet(requires: string[]): boolean {
  return requires.every((req) => {
    if (req.startsWith('ITEM_')) return inventory.has(req);
    if (req.startsWith('PUZZLE_')) return solvedPuzzles.has(req);
    if (req.startsWith('ABILITY_')) return abilities.has(req);
    return false;

  });
}
function updateHUD(): void {
  const scene = sceneById.get(currentSceneId)!;
  if (hudZone) hudZone.textContent = scene.name;

  const summary = progressionSystem.getSummary();
  const levelEl = document.getElementById('hud-player-level');
  if (levelEl) levelEl.textContent = `Kaelen (Lv. ${summary.level})`;
  const xpFillEl = document.getElementById('hud-xp-fill');
  if (xpFillEl) {
    const pct = summary.xpToNext > 0 ? Math.min(100, Math.round((summary.xp / summary.xpToNext) * 100)) : 100;
    xpFillEl.style.width = `${pct}%`;
  }
  const lvlBadgeEl = document.getElementById('hud-levelup-badge');
  if (lvlBadgeEl) {
    const hasPts = summary.attributePoints > 0 || summary.talentPoints > 0;
    lvlBadgeEl.classList.toggle('visible', hasPts);
    if (hasPts) lvlBadgeEl.textContent = `+${summary.attributePoints + summary.talentPoints} Points`;
  }

  const hudQuestSub = document.getElementById('hud-active-quest-sub');
  const completedRuntimeIds = new Set(questRuntime.completedQuestIds);
  const activeContracts = questChainManager.getActiveQuests().filter(
    (q) => !completedRuntimeIds.has(q.id) && !(q.id === 'Q1' && completedRuntimeIds.has('Q_GATEKEEPER_DOUBT')),
  );
  if (hudQuest) {
    if (currentSceneId === 'GH3') hudQuest.textContent = 'Q0 — Defeat the Barbican Captain';
    else if (currentSceneId === 'HM1') hudQuest.textContent = 'Q1 — Banish the Mirror Wraith';
    else if (currentSceneId === 'BQ1') hudQuest.textContent = 'S38 — The Cenacle of Eternal Satiety';
    else if (currentSceneId === 'AG1') hudQuest.textContent = 'Q2 — Commune with the Ancient Bough';
    else if (currentSceneId === 'MH1') hudQuest.textContent = 'Q3 — Mother Hazel\'s Hearth';
    else if (currentSceneId === 'SAN1') hudQuest.textContent = 'Q4 — Shatter the Glass Heart of Vaelor';
    else if (currentSceneId === 'CO1') hudQuest.textContent = 'S7 — Trial of the Veil';
    else if (currentSceneId === 'CO3') hudQuest.textContent = 'S14 - The Crystal Theater';
    else if (currentSceneId === 'CR1') hudQuest.textContent = 'S24 - The Hourglass Turned Backwards';
    else if (currentSceneId === 'MS3') hudQuest.textContent = 'S25 - The Maestros Devilish Caprice';
    else if (currentSceneId === 'GH1') hudQuest.textContent = 'Q1 - Clear the Gatehouse Exterior';
    else if (currentSceneId === 'GH4') hudQuest.textContent = 'Q1 - Ascend the Vent Passage';
    else if (currentSceneId === 'SQ1') hudQuest.textContent = 'Q2 - Uncover the Servant Secret';
    else if (currentSceneId === 'B1') hudQuest.textContent = 'Q3 - Raid the Barracks Armory';
    else if (currentSceneId === 'RC1') hudQuest.textContent = 'S6 - Anchor the Relativity Cloister';
    else if (currentSceneId === 'U1' || currentSceneId === 'U2' || currentSceneId === 'U3' || currentSceneId === 'U4') hudQuest.textContent = 'S3 — Rest for the Weary';
    else if (currentSceneId === 'TR1' || currentSceneId === 'TR2' || currentSceneId === 'TR3' || currentSceneId === 'TR4') hudQuest.textContent = 'S8 — The Hunter\'s Lie';
    else if (currentSceneId === 'AT1' || currentSceneId === 'AT2' || currentSceneId === 'AT3') hudQuest.textContent = 'S9 — The Star That Lies';
    else if (currentSceneId === 'AL1' || currentSceneId === 'AL2' || currentSceneId === 'AL3') hudQuest.textContent = 'S10 — The Unstable Formula';
    else if (currentSceneId === 'RG1' || currentSceneId === 'RG2' || currentSceneId === 'RG3' || currentSceneId === 'RG4') hudQuest.textContent = 'S12 — The Wind\'s Secret';
    else if (currentSceneId === 'VR1' || currentSceneId === 'VR2' || currentSceneId === 'VR3') hudQuest.textContent = 'S13 — The Dreamer\'s Descent';
    else if (currentSceneId === 'RS1' || currentSceneId === 'RS2' || currentSceneId === 'RS3' || currentSceneId === 'RS4' || currentSceneId === 'RS5' || currentSceneId === 'RS6') hudQuest.textContent = 'S6 — The Stair That Remembers';
    else if (currentSceneId === 'PB1' || currentSceneId === 'PB2' || currentSceneId === 'PB3' || currentSceneId === 'PB4') hudQuest.textContent = 'S11 — Free the Forgotten';
    else if (activeContracts.length > 0) hudQuest.textContent = `${activeContracts[0].id} — ${activeContracts[0].title}`;
    else hudQuest.textContent = 'Q0 — Infiltrate Fortress Barbican';
  }
  if (hudQuestSub) {
    const firstActive = activeContracts[0];
    const nextObj = firstActive?.objectives.find((o) => !o.completed);
    const roomGoal =
      currentSceneId !== 'S00' && currentSceneId !== 'OW1'
        ? (SCENE_PLANS[currentSceneId]?.tasks[0]?.label ?? SCENE_DOSSIER[currentSceneId]?.desc)
        : undefined;
    if (roomGoal) {
      hudQuestSub.textContent = `Objective: ${roomGoal}`;
    } else {
      hudQuestSub.textContent = nextObj ? `Objective: ${nextObj.description}` : 'Objective: Explore the Shadowhand Keep';
    }
  }

  const maxHp = getPlayerMaxHp();
  if (hpFill) hpFill.style.width = `${Math.max(0, Math.min(100, (playerHP / maxHp) * 100))}%`;
  if (lowHpOverlay) lowHpOverlay.style.opacity = playerHP < maxHp * 0.3 ? '1' : '0';
  if (hudMapSubtitle) hudMapSubtitle.textContent = `${discoveredScenes.size} / ${CAMPAIGN_ORDER.length} Explored`;

  if (mapDiscoveryBadge) mapDiscoveryBadge.textContent = `${discoveredScenes.size} / ${CAMPAIGN_ORDER.length} Explored`;
  syncModalOpenClass();
}
function drawMinimap(): void {
  if (!minimapCtx || !minimapCanvas) return;
  const ctx = minimapCtx;
  const size = minimapCanvas.width;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(9, 13, 22, 0.9)';

  ctx.fillRect(0, 0, size, size);

  // Room bounds (assume 14x14 world units centered at origin)

  const half = 7;

  const scale = size / (half * 2);

  const cx = size / 2;

  const cz = size / 2;

  ctx.strokeStyle = 'rgba(212, 175, 55, 0.5)';

  ctx.lineWidth = 1;

  ctx.strokeRect(cx - half * scale, cz - half * scale, half * 2 * scale, half * 2 * scale);

  // Exits

  const sceneExits = exits[currentSceneId] || [];

  for (const ex of sceneExits) {

    const exX = cx + ex.x * scale;

    const exZ = cz + ex.z * scale;

    ctx.fillStyle = requirementsMet(ex.requires) ? '#10b981' : '#f59e0b';

    ctx.beginPath();

    ctx.arc(exX, exZ, 3, 0, Math.PI * 2);

    ctx.fill();

  }

  // Enemy dots

  const enemyList = [guard, captain, wraith, treeGuardian, vaelorBoss].filter((g): g is Guard => !!g && g.state !== 'dead' && g.sceneId === currentSceneId);

  for (const g of enemyList) {

    const gx = cx + g.mesh.position.x * scale;

    const gz = cz + g.mesh.position.z * scale;

    ctx.fillStyle = '#ef4444';

    ctx.beginPath();

    ctx.arc(gx, gz, 3, 0, Math.PI * 2);

    ctx.fill();

  }

  // Player dot
  const px = cx + playerState.x * scale;
  const pz = cz + playerState.z * scale;
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(px, pz, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1;

  ctx.stroke();

}

function showAutoSaveIndicator(): void {

  const el = document.getElementById('hud-autosave');

  if (!el) return;

  el.style.opacity = '1';

  window.setTimeout(() => { el.style.opacity = '0'; }, 1200);

}

function saveCheckpoint(): void {

  const data = {

    scene: currentSceneId,

    pos: [playerState.x, 0.6, playerState.z],

    inventory: [...inventory],

    puzzles: [...solvedPuzzles],

    abilities: [...abilities],

    discovered: [...discoveredScenes],

    convictions: { ...convictions },

    convictionAwards: [...convictionAwards],

    moons: townEconomy.moons,

    economy: townEconomy.serialize(),

    origin: playerOrigin.id,

    originTraits: [...playerOrigin.traits],

    stats: { ...stats },

    flags: { ...playerOrigin.flags },

    quests: questLog.completed,

    questRuntime: questRuntime.serialize(),

    storyChronicle: storyDirector.serialize(),

    tutorial: tutorialDirector.serialize(),

    progression: progressionSystem.serialize(),

    loot: lootSystem.serialize(),

    questChains: questChainManager.serialize(),

    worldState: worldState.serialize(),

  };

  localStorage.setItem('veilkeep.save.v1', JSON.stringify(data));

  updateHUD();

  showAutoSaveIndicator();

}

/**

 * Teleport into a scene. Returns false for unknown ids so QA harnesses get a

 * clean failure instead of a half-loaded room. `spawn` may be partial: any

 * missing axis falls back to the manifest spawn.

 */

function loadScene(id: SceneId, spawn?: Partial<Spawn>, facingYaw?: number): boolean {

  if (!sceneById.has(id)) {

    console.warn(`[veilkeep] loadScene: unknown scene "${id}"`);

    return false;

  }

  const target: Spawn = { ...sceneSpawn(id), ...(spawn ?? {}) };

  // Never place the capsule below its 0.77 m rest height: the saved/transition

  // spawns predate the taller capsule and would bury it in the floor.

  target.y = Math.max(target.y, PLAYER_CAPSULE_Y);

  autoInput = { x: 0, z: 0 };
  autoPath = [];
  autoPathTarget = null;
  autoExitTarget = null;

  roomEntryGraceTimer = ROOM_ENTRY_GRACE_SECONDS;
  smoothMoveX = 0;
  smoothMoveZ = 0;

  engine.scene.remove(activeGroup);

  physics.clearStatic();

  currentSceneId = id;

  activeRoomExitGates.length = 0;

  activeGroup = sceneGroups.get(id) ?? buildGenericScene(id);

  sceneGroups.set(id, activeGroup);

  const cachedExitGates = activeGroup.userData.exitGates as ExitGateEntry[] | undefined;
  if (cachedExitGates) {
    activeRoomExitGates.push(...cachedExitGates);
  }

  engine.scene.add(activeGroup);

  for (const g of activeGuards) {
    if (g.sceneId !== id || g.state === 'dead') continue;
    g.detection = 0;
    g.awareness = 'unaware';
    g.state = 'patrol';
    g.isGuarding = false;
    g.guardTimer = 0;
    g.consecutiveLightHits = 0;
    g.windupTimer = 0;
    g.isStunned = false;
    g.stunTimer = 0;
    if (g.alertEl) g.alertEl.style.opacity = '0';
  }

  if (!activeGroup.userData.hasBiomeDressing) {
    activeGroup.userData.hasBiomeDressing = true;
    const { hw, hh } = getRoomHalfExtents(id);
    activeGroup.add(buildBiomeDressing(id, hw, hh));
  }
  spawnLootChestsForScene(id, activeGroup);
  if (id === 'WR1') syncWr1Residents(activeGroup);

  // Small props never read as shadow casters at this camera distance, but each

  // one costs a shadow-pass draw. Cull casters under a 0.45 m bounding radius.

  activeGroup.traverse((node) => {

    if (!(node instanceof THREE.Mesh) || !node.castShadow) return;

    if (!node.geometry.boundingSphere) node.geometry.computeBoundingSphere();

    const radius = node.geometry.boundingSphere?.radius ?? 0;

    if (radius < 0.45) node.castShadow = false;

  });

  if (!batchedScenes.has(id) && !NO_BATCH_SCENES.has(id)) {
    batchedScenes.add(id);
    if (id === 'S00' && !s00VinesMerged) {
      if (mergeStaticSubtrees(s00Group, /^Vine_\d+$/).createdMeshes > 0) s00VinesMerged = true;
    }
    batchStaticRoomMeshes(activeGroup);
    void applyBiomePbrMaterials(activeGroup, id);
  }
  pendingAsyncBatchTimer = asyncBatchedScenes.has(id) ? 0 : 0.95;

  atmosphereFX.setBiome(getBiomeForScene(id));
  closeStoryFocalModal();
  hideStoryBanner();
  ensureRoomStoryFocalProp(id, activeGroup);
  applyRoomStoryMood(id);
  const { immediateBeats } = storyDirector.enterRoom(id);
  for (const beat of immediateBeats) {
    dispatchStoryBeat(beat);
  }
  tutorialDirector.notifyEvent('scene_entered', id);
  syncTutorialUi();
  handleQuestCompletions(questChainManager.notifySceneVisited(id));

  if (id === 'S00') addS00Colliders(); else addGenericColliders();

  for (const gateEntry of activeRoomExitGates) {
    if (requirementsMet(gateEntry.exit.requires)) {
      gateEntry.open();
    }
  }

  discoveredScenes.add(id);

  selectedMapSceneId = id;

  // A checkpoint saved while standing inside geometry would restore the

  // kinematic capsule inside a wall/hedge, where it cannot depenetrate.

  // Fall back to the room spawn in that case.

  // A slight negative margin means only a genuinely buried point triggers the
  // fallback; door spawns sit next to walls and must not be rejected.
  if (physics.isInsideStatic(target.x, target.y, target.z, -0.08)) {

    const safe = sceneSpawn(id);

    target.x = safe.x;

    target.y = Math.max(safe.y, PLAYER_CAPSULE_Y);

    target.z = safe.z;

  }

  physics.teleportPlayer(target);

  playerState.x = target.x;

  playerState.z = target.z;

  playerMesh.position.set(target.x, PLAYER_VISUAL_Y, target.z);

  const resolvedYaw = facingYaw ?? (id === 'WR1' || id === 'S00' ? Math.PI : undefined);
  if (resolvedYaw !== undefined) {
    playerMesh.rotation.y = resolvedYaw;
    targetPlayerYaw = resolvedYaw;
    if (firstPersonMode || id === 'WR1' || id === 'S00') {
      fpYaw = resolvedYaw;
      fpPitch = -0.04;
    }
  }

  engine.cameraRig.setTarget(target.x, 0, target.z);
  syncFrontWallVisibility(activeGroup, firstPersonMode);
  showZoneTransitionEffects(id, id === 'S00' && facingYaw === undefined);

  updateHUD();
  autoUpdateHud();

  audioManager.playZoneMusic(currentSceneId);

  if (isMapOpen) renderMap();

  saveCheckpoint();

  if (autoEnabled) autoOnSceneEnter(id);

  return true;

}

function respawn(): void {

  playerHP = getPlayerMaxHp();

  loadScene(currentSceneId, sceneSpawn(currentSceneId));

}

/** Ground telegraph ring shown under an enemy during its attack windup. */

let telegraphRing: THREE.Mesh | null = null;

let telegraphOwner: Guard | null = null;

function ensureTelegraphRing(): THREE.Mesh {

  if (telegraphRing) return telegraphRing;

  const geo = new THREE.RingGeometry(0.82, 1.02, 40);

  const mat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });

  const ring = new THREE.Mesh(geo, mat);

  ring.rotation.x = -Math.PI / 2;

  ring.position.y = 0.06;

  ring.renderOrder = 5;

  ring.visible = false;

  ring.name = 'EnemyTelegraphRing';

  engine.scene.add(ring);

  telegraphRing = ring;

  return ring;

}

function showTelegraph(
  g: Guard,
  remaining: number,
  total: number,
  kind: 'amber_parriable' | 'red_unblockable' = 'amber_parriable',
): void {
  telegraphOwner = g;
  const ring = ensureTelegraphRing();
  const progress = Math.max(0, Math.min(1, 1 - remaining / Math.max(0.01, total)));

  ring.visible = true;

  ring.position.set(g.mesh.position.x, 0.06, g.mesh.position.z);

  const shrink = (kind === 'red_unblockable' ? 1.55 : 1.35) - 0.35 * progress;

  ring.scale.setScalar(shrink);

  const mat = ring.material as THREE.MeshBasicMaterial;

  mat.color.setHex(kind === 'red_unblockable' ? 0xef4444 : 0xf59e0b);

  mat.opacity = 0.34 + 0.44 * progress;

}

function hideTelegraph(owner?: Guard): void {

  if (owner && telegraphOwner && telegraphOwner !== owner) return;

  telegraphOwner = null;

  if (telegraphRing) telegraphRing.visible = false;

}

function hasCombatLineOfSight(ax: number, az: number, bx: number, bz: number): boolean {
  const wallsAndObstacles = autoObstacles().filter((o) => {
    if (Math.max(o.hx, o.hz) > 1.35) return true;
    const da = Math.hypot(o.x - ax, o.z - az);
    const db = Math.hypot(o.x - bx, o.z - bz);
    return da > 0.85 && db > 0.85;
  });
  return hasLineOfSight({ x: ax, z: az }, { x: bx, z: bz }, wallsAndObstacles, 0.06);
}

function clampEnemyToRoom(g: Guard): void {
  const { hw, hh } = getRoomHalfExtents(g.sceneId);
  const minX = -hw + 0.9;
  const maxX = hw - 0.9;
  const minZ = -hh + 0.9;
  const maxZ = hh - 0.9;
  if (minX <= maxX) g.mesh.position.x = THREE.MathUtils.clamp(g.mesh.position.x, minX, maxX);
  if (minZ <= maxZ) g.mesh.position.z = THREE.MathUtils.clamp(g.mesh.position.z, minZ, maxZ);
}

function applyGuardKnockback(g: Guard, dx: number, dz: number): void {
  const nx = g.mesh.position.x + dx;
  const nz = g.mesh.position.z + dz;
  if (!physics.isInsideStatic(nx, 0.7, nz, 0.34)) {
    g.mesh.position.x = nx;
    g.mesh.position.z = nz;
  } else if (!physics.isInsideStatic(nx, 0.7, g.mesh.position.z, 0.34)) {
    g.mesh.position.x = nx;
  } else if (!physics.isInsideStatic(g.mesh.position.x, 0.7, nz, 0.34)) {
    g.mesh.position.z = nz;
  }
  clampEnemyToRoom(g);
}

function pickSafeWraithSpot(spots: THREE.Vector3[]): THREE.Vector3 {
  const farSpots = spots.filter(
    (s) => Math.hypot(s.x - playerState.x, s.z - playerState.z) >= 2.0,
  );
  if (farSpots.length > 0) {
    return farSpots[Math.floor(Math.random() * farSpots.length)];
  }
  const validSpots = spots.filter(
    (s) => Math.hypot(s.x - playerState.x, s.z - playerState.z) >= 1.8,
  );
  const pool = validSpots.length > 0 ? validSpots : spots;
  let best = pool[0];
  let bestDist = -1;
  for (const s of pool) {
    const d = Math.hypot(s.x - playerState.x, s.z - playerState.z);
    if (d > bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

function updateGuard(g: Guard, dt: number): void {

  if (g.mixer) {

    g.mixer.update(dt);

  }

  if (g.guardTimer && g.guardTimer > 0) {
    g.guardTimer -= dt;
    if (g.guardTimer <= 0) {
      g.isGuarding = false;
      g.guardTimer = 0;
    }
  }

  if (g.windupTimer && g.windupTimer > 0 && g.sceneId === currentSceneId && g.state === 'chase') {

    showTelegraph(
      g,
      g.windupTimer,
      g.telegraphTotal ?? (g.captain ? 0.6 : 0.55),
      g.telegraphKind ?? 'amber_parriable',
    );

  } else if (g.sceneId === currentSceneId) {

    hideTelegraph(g);

  }

  if (g.state === 'dead' || g.sceneId !== currentSceneId) {

    if (g.hpBarEl) g.hpBarEl.classList.remove('visible');

    if (g.alertEl) g.alertEl.style.opacity = '0';

    return;

  }

  // Stun / Guard Break state: stooped in place, cannot chase or attack

  if (g.isStunned) {

    playGuardAnim(g, 'Hit');

    g.stunTimer = (g.stunTimer || 0) - dt;

    g.mesh.rotation.x = 0.35;

    if (g.alertEl) { g.alertEl.textContent = '💫'; g.alertEl.style.color = '#fbbf24'; g.alertEl.style.opacity = '1'; }

    if (g.hpBarEl) g.hpBarEl.classList.add('visible');

    if (g.stunTimer <= 0) {

      g.isStunned = false;

      g.poise = g.maxPoise || 45;

      g.mesh.rotation.x = 0;

      if (g.alertEl) { g.alertEl.textContent = '!'; g.alertEl.style.color = '#f59e0b'; }

      playGuardAnim(g, 'Idle');

    }

    return;

  }

  // Posture / Poise recovery

  if (g.poiseRegenTimer && g.poiseRegenTimer > 0) {

    g.poiseRegenTimer -= dt;

  } else if ((g.poise || 0) < (g.maxPoise || 45)) {

    g.poise = Math.min(g.maxPoise || 45, (g.poise || 0) + 18 * dt);

  }

  if (g.poiseFillEl) {

    g.poiseFillEl.style.width = Math.max(0, ((g.poise || 0) / (g.maxPoise || 45)) * 100) + '%';

  }

  // Update floating HP bar position over guard head

  if (g.hpBarEl && g.hpFillEl) {

    if (g.hpBarTimer && g.hpBarTimer > 0) {

      g.hpBarTimer -= dt;

      g.hpBarEl.classList.add('visible');

      const tempPos = new THREE.Vector3(g.mesh.position.x, g.mesh.position.y + 1.7, g.mesh.position.z);

      tempPos.project(engine.activeCamera);

      // Projecting with the isometric camera while in first person (or vice

      // versa) puts bars from off-screen/behind guards at bogus HUD spots.

      const sx = (tempPos.x * 0.5 + 0.5) * window.innerWidth;

      const sy = (-(tempPos.y * 0.5) + 0.5) * window.innerHeight;

      const onScreen =
        tempPos.z > -1 &&
        tempPos.z < 1 &&
        Math.abs(tempPos.x) < 1.05 &&
        Math.abs(tempPos.y) < 1.05 &&
        sy >= 120;

      g.hpBarEl.classList.toggle('visible', onScreen);

      g.hpBarEl.style.left = `${Math.round(sx)}px`;

      g.hpBarEl.style.top = `${Math.round(sy)}px`;
      g.hpFillEl.style.width = `${Math.max(0, (g.hp / g.maxHp) * 100)}%`;
    } else {
      g.hpBarEl.classList.remove('visible');

    }
  }
  if (g.cooldown > 0) g.cooldown -= dt;

  // Target Decoy if active, otherwise player
  const targetX = activeDecoy ? activeDecoy.mesh.position.x : playerState.x;
  const targetZ = activeDecoy ? activeDecoy.mesh.position.z : playerState.z;
  const tdx = targetX - g.mesh.position.x;
  const tdz = targetZ - g.mesh.position.z;
  const targetDist = Math.hypot(tdx, tdz);
  const clearLOS = hasCombatLineOfSight(g.mesh.position.x, g.mesh.position.z, targetX, targetZ);
  const alertRange = activeDecoy ? 8.5 : (playerState.isSneaking ? 3.2 : 6.2);

  // 3-Stage RPG Awareness & Room-Entry Grace window (occluded walls block visual detection beyond 1.6m)
  const effectiveTargetDist = !clearLOS && !activeDecoy && targetDist > 1.6 ? alertRange + 2.0 : targetDist;
  const aw = updateEnemyAwareness({
    detection: g.detection ?? 0,
    prevStage: g.awareness ?? (g.state === 'chase' ? 'hostile' : 'unaware'),
    targetDist: effectiveTargetDist,
    alertRange,
    isSneaking: playerState.isSneaking,
    isDecoy: !!activeDecoy,
    entryGraceRemaining: roomEntryGraceTimer,
    dt,
    barkSeed: g.sceneId.charCodeAt(0) + activeGuards.indexOf(g),
  });
  g.detection = aw.detection;
  g.awareness = aw.stage;

  if (aw.newlySuspicious && aw.bark) {
    showToast(aw.bark, 2600);
    SoundFX.playDialogueNext();
  }
  if (aw.newlyHostile) {
    g.state = 'chase';
  }

  if (aw.stage === 'hostile' || (g.detection || 0) >= 1.0) g.state = 'chase';
  else if (aw.stage === 'unaware') g.state = 'patrol';

  // Alert indicator above guard for suspicious (?), guarding (shield), or chase (!)
  if (g.alertEl) {
    const showAlert = g.state === 'chase' || g.awareness === 'suspicious' || !!g.isGuarding;
    if (showAlert) {
      if (g.state === 'chase' && g.windupTimer && g.windupTimer > 0) {
        if (g.telegraphKind === 'red_unblockable') {
          g.alertEl.textContent = '⚠ DODGE!';
          g.alertEl.style.color = '#ef4444';
        } else {
          g.alertEl.textContent = '⚡ PARRY [X]';
          g.alertEl.style.color = '#f59e0b';
        }
      } else if (g.isGuarding) {
        g.alertEl.textContent = '🛡️ GUARD';
        g.alertEl.style.color = '#38bdf8';
      } else if (g.state === 'chase') {
        g.alertEl.textContent = '!';
        g.alertEl.style.color = '#ef4444';
      } else {
        g.alertEl.textContent = '?';
        g.alertEl.style.color = '#fbbf24';
      }
      g.alertEl.style.opacity = '1';
      const tempPos = new THREE.Vector3(g.mesh.position.x, g.mesh.position.y + 2.0, g.mesh.position.z);
      tempPos.project(engine.activeCamera);
      const sx = (tempPos.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-(tempPos.y * 0.5) + 0.5) * window.innerHeight;
      g.alertEl.style.left = `${Math.round(sx - 8)}px`;
      g.alertEl.style.top = `${Math.round(sy - 14)}px`;
    } else {
      g.alertEl.style.opacity = '0';
    }
  }

  if (g.isWraith) {

    g.mesh.position.y = 1.1 + Math.sin(Date.now() * 0.0035) * 0.18;

    if (g.state === 'chase' && targetDist < 9.0 && g.cooldown <= 0 && clearLOS) {
      if (g.actions?.['Attack']) g.actions['Attack'].reset().play();
      shootMirrorBolt(new THREE.Vector3(g.mesh.position.x, 1.0, g.mesh.position.z), new THREE.Vector3(targetX, 0.8, targetZ));
      g.cooldown = 3.2;
    }

  }

  const zoneDepth = Math.max(0, Math.floor(CAMPAIGN_ORDER.indexOf(g.sceneId) / 4));
  const profile = getEnemyCombatProfile(g.combatKind ?? (g.captain ? 'captain' : 'sentinel'), zoneDepth);
  const isHeavyArch =
    g.combatKind === 'executioner' ||
    g.combatKind === 'captain' ||
    g.combatKind === 'vaelor' ||
    g.combatKind === 'tree_guardian';

  const stopDist = (g.captain || isHeavyArch) ? 1.58 : 1.44;
  const attackRange = 1.98;
  if (g.state === 'chase') {

    if (targetDist > attackRange || !clearLOS) {
      g.windupTimer = 0;
    }

    if ((targetDist > stopDist && (!g.windupTimer || g.windupTimer <= 0)) || !clearLOS) {

      playGuardAnim(g, g.actions?.['Walk'] ? 'Walk' : 'Idle');

      const moveSpeed = g.isGuarding ? profile.speed * 0.55 : profile.speed;
      const stepX = (tdx / Math.max(0.01, targetDist)) * moveSpeed * dt;
      const stepZ = (tdz / Math.max(0.01, targetDist)) * moveSpeed * dt;
      const nextX = g.mesh.position.x + stepX;
      const nextZ = g.mesh.position.z + stepZ;
      if (!physics.isInsideStatic(nextX, 0.7, nextZ, 0.34)) {
        g.mesh.position.x = nextX;
        g.mesh.position.z = nextZ;
      } else if (!physics.isInsideStatic(nextX, 0.7, g.mesh.position.z, 0.34)) {
        g.mesh.position.x = nextX;
      } else if (!physics.isInsideStatic(g.mesh.position.x, 0.7, nextZ, 0.34)) {
        g.mesh.position.z = nextZ;
      }
      clampEnemyToRoom(g);
      g.mesh.rotation.y = stepSmoothYaw(g.mesh.rotation.y, Math.atan2(tdx, tdz), dt, 10);

    } else if ((g.cooldown <= 0 || (g.windupTimer ?? 0) > 0) && !activeDecoy && clearLOS && targetDist <= attackRange) {

      if (!g.windupTimer || g.windupTimer <= 0) {

        g.isGuarding = false;
        g.guardTimer = 0;
        g.attackCount = (g.attackCount ?? 0) + 1;
        const tele = chooseEnemyTelegraph(g.attackCount, isHeavyArch);
        g.telegraphKind = tele.kind;
        g.telegraphTotal = tele.duration;
        g.windupTimer = tele.duration;

        playGuardAnim(g, g === vaelorBoss ? (g.actions?.['Cast'] ? 'Cast' : 'Attack') : 'Attack');

        flashMesh(g.mesh, tele.kind === 'red_unblockable' ? 0xef4444 : 0xf59e0b, 120);

        SoundFX.playMenuClick();

      } else {

        g.windupTimer -= dt;

        g.mesh.rotation.y = Math.atan2(tdx, tdz);

        if (g.windupTimer <= 0) {

          const isUnblockable = g.telegraphKind === 'red_unblockable';
          const rawDmg = isUnblockable ? profile.heavyDamage : profile.baseDamage;

          const outcome = mainChar ? mainChar.combat.receiveHit({ damage: rawDmg, kind: 'melee' }) : (parryTimer > 0 ? 'parried' : 'hit');

          if (outcome === 'evaded') {

            questRuntime.recordDodge();
            qaDodgesTriggered++;
            spawnDamagePopup(playerMesh.position, 'EVADED!', true);

            g.cooldown = 0.9;

          } else if (!isUnblockable && (outcome === 'parried' || parryTimer > 0)) {

            questRuntime.recordParry();
            qaParriesLanded++;
            SoundFX.playParry();

            const perfectParry = parryTimer > 0.12 || outcome === 'parried';

            g.cooldown = perfectParry ? 3.4 : 2.6;

            cameraShake = perfectParry ? 0.4 : 0.28;

            playerState.stamina = Math.min(playerState.maxStamina, playerState.stamina + STAMINA_COSTS.perfectParryRefund);

            g.poise = Math.max(0, (g.poise || profile.maxPoise) - (perfectParry ? 50 : 35));

            if (g.poise <= 0) {

              questRuntime.recordGuardBreak();
              qaGuardBreaks++;
              g.isStunned = true;

              g.stunTimer = 2.5;

              g.windupTimer = 0;
              SoundFX.playGlassShatter();
              cameraShake = 0.3;
              spawnDamagePopup(g.mesh.position, 'GUARD BROKEN!', true);
              flashMesh(g.mesh, 0xfacc15, 120);

              showToast('Enemy Guard Broken! Strike now for Execution (+2x DMG)!');

              mainChar?.combatParticles?.spawnParryBurst(g.mesh.position, true);

            } else if (perfectParry) {
              const riposteDmg = Math.round(52 * progressionSystem.getDerivedBonuses().parryCounterMult);
              g.hp -= riposteDmg;
              g.hpBarTimer = 3.5;
              spawnDamagePopup(g.mesh.position, `-${riposteDmg} HP (RIPOSTE!)`, true);
              flashMesh(g.mesh, 0xfbbf24, 120);
              showToast('PERFECT PARRY! Riposte Staggered Enemy (+25 Stamina)');
              if (g.hp <= 0) handleEnemyDeath(g);
            } else {
              spawnDamagePopup(playerMesh.position, 'PARRIED!', true);
              flashMesh(g.mesh, 0xf59e0b, 110);
              showToast('Harmonic Parry! Enemy Staggered');
            }
            const kx = (tdx / Math.max(0.25, targetDist)) * (perfectParry ? 1.5 : 1.1);
            const kz = (tdz / Math.max(0.25, targetDist)) * (perfectParry ? 1.5 : 1.1);
            applyGuardKnockback(g, -kx, -kz);
            parryTimer = 0;
            mainChar?.combat.setBlock(false);
            parryBadge?.classList.remove('active');
          } else if (!isUnblockable && outcome === 'blocked') {
            const blockedDmg = Math.round(rawDmg * 0.25);
            playerHP -= blockedDmg;
            SoundFX.playShieldBlock();
            cameraShake = 0.12;
            spawnDamagePopup(playerMesh.position, '-' + blockedDmg + ' HP (BLOCKED)');
            flashMesh(playerMesh, 0x38bdf8, 110);
            g.cooldown = 1.4;
            updateHUD();
            if (playerHP <= 0) respawn();
          } else {
            playerHP -= rawDmg;
            comboCount = 0;
            comboTimer = 0;
            g.cooldown = 1.15;
            parryTimer = 0;
            mainChar?.combat.setBlock(false);
            parryBadge?.classList.remove('active');
            SoundFX.playPlayerHurt();
            cameraShake = isUnblockable ? 0.34 : 0.22;
            spawnDamagePopup(playerMesh.position, isUnblockable ? `UNBLOCKABLE! -${rawDmg} HP` : `-${rawDmg} HP`, isUnblockable);
            if (isUnblockable) showToast('Unblockable Red Cleave! Use Shadow Step [C] or step clear!');
            flashMesh(playerMesh, 0xef4444, 120);
            updateHUD();
            if (playerHP <= 0) respawn();
          }
        }
      }
    }
  } else if (g.awareness === 'suspicious') {
    // Stage 2 RPG Build-Up: enemy halts patrol and peers toward the sound/shadow
    playGuardAnim(g, 'Idle');
    g.mesh.rotation.y = stepSmoothYaw(g.mesh.rotation.y, Math.atan2(tdx, tdz), dt, 5);
  } else {
    const target = g.patrol[g.patrolIndex];
    const pdx = target.x - g.mesh.position.x;
    const pdz = target.z - g.mesh.position.z;
    const pd = Math.hypot(pdx, pdz);
    if (pd < 0.15) {
      g.patrolIndex = (g.patrolIndex + 1) % g.patrol.length;
      playGuardAnim(g, 'Idle');
    } else {
      playGuardAnim(g, g.actions?.['Walk'] ? 'Walk' : 'Idle');
      g.mesh.position.x += (pdx / pd) * g.speed * 0.55 * dt;
      g.mesh.position.z += (pdz / pd) * g.speed * 0.55 * dt;
      g.mesh.rotation.y = stepSmoothYaw(g.mesh.rotation.y, Math.atan2(pdx, pdz), dt, 6);
    }
  }
  clampEnemyToRoom(g);
}
function tryAttack(): void {
  const isAutomated = autoEnabled || autoplayController.running;
  const cState = mainChar?.combat.state ?? 'Idle';
  const nextCost = cState === 'Light_Attack_2' ? STAMINA_COSTS.heavyFinisher : STAMINA_COSTS.lightAttack;
  if (!isAutomated) {
    if (playerState.stamina < 6) {
      SoundFX.playLocked();
      showToast('Low Stamina — Recover or Parry [X]!');
      return;
    }
    playerState.stamina = Math.max(0, playerState.stamina - nextCost);
  }
  // Swing animation is driven by the combat controller; damage resolves when its hitbox window opens.
  mainChar.combat.setAimYaw(playerMesh.rotation.y);
  mainChar.combat.pressAttack();
}
function handleEnemyDeath(g: Guard, viaDart = false): void {
  if (g.state === 'dead') return;
  g.state = 'dead';
  playGuardAnim(g, 'Death');
  g.mesh.parent?.remove(g.mesh);

  const xp = g.xpReward ?? (g.captain ? 80 : 25);
  awardPlayerXp(xp, `enemy:${g.sceneId}`);
  tutorialDirector.notifyEvent('enemy_defeated', g.sceneId);
  syncTutorialUi();
  handleQuestCompletions(questChainManager.notifyEnemyDefeated(g.sceneId));

  if (g === vaelorBoss) {
    questRuntime.recordBossKill('vaelor');
    solvedPuzzles.add('PUZZLE_HOLLOW_GLASS');
    abilities.add('ABILITY_GRAVITON_INVERSION');
    worldState.recordWingCleared('sanctum');
    SoundFX.playPuzzleSolved();
    cameraShake = 0.5;
    showToast('VICTORY: Archillusionist Vaelor Defeated! Cynthia Liberated!');
    if (starlightPortalMesh) starlightPortalMesh.visible = true;
    syncActiveRoomLocks();
    checkAchievements();
    saveCheckpoint();
    openDialogue('cynthia', 'CYNTHIA_01');
  } else if (g === treeGuardian) {
    questRuntime.recordBossKill('tree_guardian');
    solvedPuzzles.add('PUZZLE_ARBOREAL_WEAVE');
    abilities.add('ABILITY_STARLIGHT_DASH');
    worldState.recordWingCleared('ancient_bough');
    if (rootWallMesh) rootWallMesh.visible = false;
    SoundFX.playTreeGroan();
    SoundFX.playPuzzleSolved();
    showToast('Tree Guardian Uprooted: Starlight Dash Claimed!');
    syncActiveRoomLocks();
    checkAchievements();
    saveCheckpoint();
  } else if (g.isWraith) {
    questRuntime.recordBossKill('wraith');
    worldState.recordWingCleared('mirror_hall');
    showToast('Mirror Wraith Banished: Halls of Mirrors Cleansed!');
    SoundFX.playPuzzleSolved();
    syncActiveRoomLocks();
    checkAchievements();
  } else if (g.captain) {
    questRuntime.recordBossKill(g.sceneId === 'GH3' ? 'captain' : (g.combatKind ?? 'captain'));
    questRuntime.resolve('ENC_GH3_CAPTAIN', 'lethal');
    abilities.add('ABILITY_WALL_LEAP');
    inventory.add('ITEM_GATEHOUSE_KEY');
    questRuntime.completeQuest('Q_GATEKEEPER_DOUBT');
    worldState.recordWingCleared('gatehouse');
    tutorialDirector.notifyEvent('orin_resolved');
    syncTutorialUi();
    SoundFX.playPuzzleSolved();
    cameraShake = 0.35;
    const capBounty = townEconomy.awardCaptainBounty();
    const extraCapMoons = Math.max(0, scaleMoonBounty(capBounty.moons) - capBounty.moons);
    if (extraCapMoons > 0) townEconomy.setMoons(townEconomy.moons + extraCapMoons);
    updateMoonsHud();
    showToast(`Victory: Captain Defeated — Wall Leap, Gatehouse Key, +${capBounty.moons + extraCapMoons} moons & +${xp} XP!`);
    syncActiveRoomLocks();
    checkAchievements();
    saveCheckpoint();
  } else {
    questRuntime.recordKill(true);
    const guardBounty = townEconomy.awardGuardBounty();
    const baseMoons = g.moonReward ?? guardBounty.moons;
    const scaledMoons = scaleMoonBounty(baseMoons);
    const deltaMoons = scaledMoons - guardBounty.moons;
    if (deltaMoons !== 0) townEconomy.setMoons(Math.max(0, townEconomy.moons + deltaMoons));
    updateMoonsHud();
    showToast(
      viaDart
        ? `Enemy Neutralized with Glass Dart (+${scaledMoons} moons, +${xp} XP)`
        : `Guard Neutralized (+${scaledMoons} moons, +${guardBounty.curios} curio, +${xp} XP)`
    );

    if (
      g.sceneId === 'OW1' &&
      !activeGuards.some((other) => other.sceneId === 'OW1' && other.state !== 'dead') &&
      !solvedPuzzles.has('PUZZLE_PANOPTICON_GAZE')
    ) {
      solvedPuzzles.add('PUZZLE_PANOPTICON_GAZE');
      const gazeBounty = awardPuzzleEconomy('PUZZLE_PANOPTICON_GAZE');
      SoundFX.playPuzzleSolved();
      showToast(`Puzzle Solved: The Panopticon Gaze Is Blinded${gazeBounty}`);
      saveCheckpoint();
    }
  }
}

let pendingMeleeMult = 1;
function resolveMeleeHits(): void {
  SoundFX.playSlash();
  attackLungeOffset = 0.28;
  const derived = progressionSystem.getDerivedBonuses();
  const gearBonuses = lootSystem.getEquipmentBonuses();
  const targets = activeGuards.filter((g) => g.state !== 'dead' && g.sceneId === currentSceneId);
  for (const g of targets) {
    const dist = Math.hypot(g.mesh.position.x - playerState.x, g.mesh.position.z - playerState.z);
    if (
      dist < 2.05 &&
      hasCombatLineOfSight(playerState.x, playerState.z, g.mesh.position.x, g.mesh.position.z)
    ) {
      // Striking any enemy immediately cancels room entry grace and engages combat
      roomEntryGraceTimer = 0;
      g.detection = 1.0;
      g.awareness = 'hostile';
      g.state = 'chase';

      const dx = playerState.x - g.mesh.position.x;
      const dz = playerState.z - g.mesh.position.z;
      const guardFacingZ = g.patrol.length > 1 ? (g.patrol[g.patrolIndex].z - g.mesh.position.z) : 1;
      const isBehind = (dz * guardFacingZ) < 0 && Math.abs(dx) < 1.25;
      const isBackstab = playerState.isSneaking && isBehind;

      comboCount++;
      comboTimer = 2.2;
      const comboMult = Math.min(1.5, 1.0 + (comboCount - 1) * 0.06);
      const critChance = 0.08 + stats.LCK * 0.008 + derived.critChanceBonus + gearBonuses.critBonus;
      const isCrit = Math.random() < critChance;

      const weaponColor = mainChar?.equippedWeapon?.def.trailColor ?? 0x38bdf8;
      const attackDir = { x: Math.sin(playerMesh.rotation.y), y: 0, z: Math.cos(playerMesh.rotation.y) };
      const cState = mainChar?.combat.state ?? 'Light_Attack_1';
      const tier: 1 | 2 | 3 = cState === 'Heavy_Combo_Finisher' ? 3 : (cState === 'Light_Attack_2' ? 2 : 1);
      const isFinisher = tier === 3 || isCrit || isBackstab;

      if (tier === 3 && derived.finisherHeal > 0) {
        playerHP = Math.min(getPlayerMaxHp(), playerHP + derived.finisherHeal);
        updateHUD();
      }

      const zoneDepth = Math.max(0, Math.floor(CAMPAIGN_ORDER.indexOf(g.sceneId) / 4));
      const profile = getEnemyCombatProfile(g.combatKind ?? (g.captain ? 'captain' : 'sentinel'), zoneDepth);
      const wasStunned = !!g.isStunned;
      const strike = resolvePlayerStrike({
        baseAttackTier: tier,
        isBackstab,
        isStunned: wasStunned,
        enemyGuarding: !!g.isGuarding,
        consecutiveLightHits: g.consecutiveLightHits ?? 0,
        enemyCanGuard: profile.canGuard,
        isCrit,
        multipliers: pendingMeleeMult * townEconomy.damageMultiplier * derived.damageMult * comboMult * (isBackstab ? derived.backstabMult : 1),
        gearBonus: gearBonuses.damageBonus,
        poiseMult: derived.poiseMult,
      });

      g.hp -= strike.damage;
      g.consecutiveLightHits = strike.nextConsecutiveLightHits;
      if (strike.brokeGuard) {
        questRuntime.recordGuardBreak();
        qaGuardBreaks++;
        g.isGuarding = false;
        g.guardTimer = 0;
      } else if (strike.triggerGuardStance) {
        g.isGuarding = true;
        g.guardTimer = 2.4;
      }

      if (wasStunned) {
        hitstopTimer = 0.09;
        SoundFX.playCriticalHit();
        cameraShake = 0.35;
        spawnDamagePopup(g.mesh.position, `EXECUTION! -${strike.damage} HP`, true);
        flashMesh(g.mesh, 0xfbbf24, 120);
        mainChar?.combatParticles?.spawnHitSparks(g.mesh.position, attackDir, true, 0xfbbf24);
        g.isStunned = false;
        g.poise = g.maxPoise || profile.maxPoise;
        g.mesh.rotation.x = 0;
        if (g.alertEl) { g.alertEl.textContent = '!'; g.alertEl.style.color = '#ef4444'; }
      } else {
        hitstopTimer = isCrit || isBackstab || strike.brokeGuard ? 0.08 : 0.045;
        g.poise = Math.max(0, (g.poise || (g.maxPoise || profile.maxPoise)) - strike.poiseDamage);
        g.poiseRegenTimer = 2.8;

        if (strike.wasBlocked) {
          SoundFX.playShieldBlock();
          spawnDamagePopup(g.mesh.position, `-${strike.damage} HP (GUARDED)`);
          flashMesh(g.mesh, 0x38bdf8, 100);
          cameraShake = 0.08;
          showToast('Enemy Guard Raised! Break with Heavy 3rd Hit, Parry [X], or Echo Bell [F]');
        } else if (strike.brokeGuard) {
          SoundFX.playGlassShatter();
          spawnDamagePopup(g.mesh.position, `GUARD SHATTERED! -${strike.damage}`, true);
          flashMesh(g.mesh, 0xfacc15, 120);
          cameraShake = 0.25;
        } else if (isBackstab) {
          SoundFX.playCriticalHit();
          spawnDamagePopup(g.mesh.position, `BACKSTAB! -${strike.damage} HP`, true);
          flashMesh(g.mesh, 0xf59e0b, 110);
          cameraShake = 0.28;
          showToast('Shadowhand: Stealth Backstab!');
        } else if (isCrit) {
          SoundFX.playCriticalHit();
          spawnDamagePopup(g.mesh.position, `-${strike.damage} HP (CRIT!)`, true);
          flashMesh(g.mesh, 0xfbbf24, 110);
          cameraShake = 0.2;
        } else {
          SoundFX.playHit();
          spawnDamagePopup(g.mesh.position, `-${strike.damage} HP${tier === 3 ? ' (HEAVY)' : ''}`);
          flashMesh(g.mesh, 0xef4444, 100);
          cameraShake = tier === 3 ? 0.18 : 0.12;
        }

        if (strike.triggerGuardStance) {
          flashMesh(g.mesh, 0x38bdf8, 100);
          showToast('Enemy Raised Guard Stance — Finish combo (3rd hit) or Echo Bell [F]!');
        }

        mainChar?.combatParticles?.spawnHitSparks(g.mesh.position, attackDir, isFinisher, weaponColor);

        if (g.poise <= 0) {
          questRuntime.recordGuardBreak();
          qaGuardBreaks++;
          g.isStunned = true;
          g.isGuarding = false;
          g.guardTimer = 0;
          g.stunTimer = 2.6;
          g.windupTimer = 0;
          SoundFX.playGlassShatter();
          cameraShake = 0.28;
          spawnDamagePopup(g.mesh.position, 'GUARD BROKEN!', true);
          flashMesh(g.mesh, 0xfacc15, 120);
          showToast('Enemy Staggered! Strike now for 2x Execution!');
          mainChar?.combatParticles?.spawnParryBurst(g.mesh.position, true);
          checkAchievements();
        } else if ((g.windupTimer || 0) > 0 && !strike.wasBlocked) {
          g.windupTimer = 0;
          spawnDamagePopup(g.mesh.position, 'COUNTER HIT!', true);
          g.cooldown = 0.9;
        }
      }

      // Stagger knockback away from player
      const kx = Math.sin(playerMesh.rotation.y) * (strike.wasBlocked ? 0.14 : 0.34);
      const kz = Math.cos(playerMesh.rotation.y) * (strike.wasBlocked ? 0.14 : 0.34);
      applyGuardKnockback(g, kx, kz);
      g.hpBarTimer = 4.0;
      if (g.hp > 0) playGuardAnim(g, 'Hit');
      // Boss Vaelor Phase 2 Shift at 50% HP
      if (g === vaelorBoss && g.hp <= Math.round(g.maxHp * 0.5) && !vaelorPhase2Triggered && g.hp > 0) {
        vaelorPhase2Triggered = true;
        if (vaelorBoss.actions?.['Phase2_Invert']) {

          vaelorBoss.actions['Phase2_Invert'].reset().play();

        }
        SoundFX.playBossPhaseShift();
        cameraShake = 0.45;
        showToast('Archillusionist Vaelor: Phase 2 Inversion — The Mirror Shatters!');
        g.speed = 3.2;
        g.mesh.position.set(0, 1.2, -3.2);
        flashMesh(g.mesh, 0xf59e0b, 120);

      }
      // Mirror Wraith / Boss Dimensional Teleport on Hit
      if (g.isWraith && g.hp > 0) {
        const spots = [
          new THREE.Vector3(-3.5, 1.1, -1.0),
          new THREE.Vector3(3.5, 1.1, -1.0),
          new THREE.Vector3(-2.5, 1.1, 2.5),
          new THREE.Vector3(2.5, 1.1, 2.5),
        ];
        const spot = pickSafeWraithSpot(spots);
        g.mesh.position.x = spot.x;

        g.mesh.position.z = spot.z;

        clampEnemyToRoom(g);

        SoundFX.playWraithTeleport();
        flashMesh(g.mesh, 0xc084fc, 120);
        spawnDamagePopup(g.mesh.position, 'TELEPORT!', true);
      }
      if (g.hp <= 0) {
        handleEnemyDeath(g, false);
      }
      return;

    }
  }
}
let puzzlePanel: HTMLDivElement | null = null;

function closePuzzlePanel(): void {

  if (puzzlePanel) {

    puzzlePanel.remove();

    puzzlePanel = null;

  }

}

/**

 * Autoplay helper: operate whichever puzzle panel is open, strongest path first

 * (dial puzzles aligned to their furthest turn, then any available method).

 * Returns true when the panel accepted an action; success closes it.

 */

function autoSolveOpenPuzzle(): boolean {

  const panel = document.getElementById('puzzle-solution-panel');

  if (!panel) return false;

  const dialButtons = [...panel.querySelectorAll<HTMLButtonElement>('.mirror-rotate-btn')];

  if (dialButtons.length > 0) {

    const furthest = dialButtons.reduce((best, button) =>

      Number(button.dataset.angle ?? 0) > Number(best.dataset.angle ?? 0) ? button : best);

    furthest.click();

    if (!document.getElementById('puzzle-solution-panel')) {
      syncActiveRoomLocks();
      return true;
    }

  }

  const methods = [...panel.querySelectorAll<HTMLButtonElement>('.puzzle-solution-btn')];

  const target = methods.find((button) => button.dataset.available === 'true');

  if (!target) {

    // Nothing documented is unlocked yet: close so the bot can leave and return later.

    closePuzzlePanel();

    return false;

  }

  target.click();

  // A failed attempt leaves the panel open; close it so the bot never re-clicks in a loop.

  if (document.getElementById('puzzle-solution-panel')) {
    closePuzzlePanel();
    return false;
  }
  syncActiveRoomLocks();
  return true;
}
function humanizeId(id: string): string {
  return id.replace(/^PUZ_/, '').replace(/^ITEM_/, '').replace(/_/g, ' ');
}

/**

 * Multi-solution puzzle panel. Every documented method is listed with its

 * prerequisites; locked methods stay clickable so the player gets an explicit

 * "requires X" message instead of a dead end.

 */

function openPuzzlePanel(puzzleId: string): void {

  const puzzle = questRuntime.puzzle(puzzleId);

  if (!puzzle) return;

  closePuzzlePanel();

  const panel = document.createElement('div');

  panel.id = 'puzzle-solution-panel';

  panel.dataset.puzzleId = puzzleId;

  panel.style.cssText =

    'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,7,18,0.72);z-index:60;';
  const card = document.createElement('div');
  card.style.cssText =
    'position:relative;width:min(560px,92vw);background:#0b1220;border:1px solid #334155;border-radius:12px;padding:20px 22px;color:#e2e8f0;box-shadow:0 24px 60px rgba(0,0,0,0.6);';
  card.innerHTML =
    `<button class="inv-close-btn modal-corner-close" id="puzzle-close-btn" type="button" aria-label="Close puzzle">&times;</button>` +
    `<div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#7dd3fc">${puzzle.sceneId} &middot; Multi-Solution Puzzle</div>` +

    `<h2 style="margin:6px 0 4px;font-size:20px">${humanizeId(puzzle.id)}</h2>` +

    `<p style="margin:0 0 14px;color:#94a3b8;font-size:13px">Choose any documented path. A locked path never consumes the attempt.</p>`;
  card.querySelector('#puzzle-close-btn')?.addEventListener('click', closePuzzlePanel);

  if (puzzleId === 'PUZ_GH2_MIRROR_LOCK') {

    const dial = document.createElement('div');

    dial.id = 'mirror-dial';
    dial.style.cssText = 'display:flex;gap:8px;margin:0 0 12px;';

    for (const angle of [45, 90, 135]) {

      const button = document.createElement('button');

      button.type = 'button';

      button.dataset.angle = String(angle);

      button.className = 'mirror-rotate-btn';

      button.textContent = `Rotate ${angle}\u00b0`;

      button.style.cssText =
        'flex:1;padding:9px 10px;border-radius:8px;border:1px solid #7c3aed;background:#2e1065;color:#ede9fe;cursor:pointer;font-size:13px;';

      button.addEventListener('click', () => {

        const rotation = questRuntime.rotateMirror(angle);

        if (!rotation.accepted) {

          showToast('The mirror rig only accepts 45, 90 or 135 degree turns.');
          return;

        }

        showToast(`Mirror rig at ${rotation.angle}\u00b0${rotation.solved ? ' \u2014 beam aligned!' : '.'}`);

        if (rotation.solved) {

          const bountyText = awardPuzzleEconomy(puzzleId);
          syncActiveRoomLocks();
          SoundFX.playPuzzleSolved();

          cameraShake = 0.25;

          if (bountyText) showToast(`Mirror beam aligned!${bountyText}`);

          closePuzzlePanel();

          saveCheckpoint();

        }

      });

      dial.appendChild(button);

    }

    card.appendChild(dial);

  }

  const list = document.createElement('div');

  list.style.cssText = 'display:flex;flex-direction:column;gap:8px;';

  for (const solution of puzzle.solutions) {

    const button = document.createElement('button');

    button.type = 'button';

    button.dataset.method = solution.method;

    button.dataset.available = solution.available ? 'true' : 'false';

    button.className = 'puzzle-solution-btn';

    const prerequisite = solution.requires.length

      ? ` \u2014 requires ${solution.requires.join(', ')}`

      : ' \u2014 no prerequisite';

    button.textContent = `${humanizeId(solution.method)}${prerequisite}`;

    button.style.cssText =

      `text-align:left;padding:10px 12px;border-radius:8px;border:1px solid ${solution.available ? '#0ea5e9' : '#475569'};` +

      `background:${solution.available ? '#0c4a6e' : '#111827'};color:${solution.available ? '#e0f2fe' : '#94a3b8'};` +

      'cursor:pointer;font-size:13px;';

    button.addEventListener('click', () => {

      const result = questRuntime.attempt(puzzleId, solution.method);

      if (result.ok) {

        const bountyText = awardPuzzleEconomy(puzzleId);
        syncActiveRoomLocks();
        SoundFX.playPuzzleSolved();

        cameraShake = 0.25;

        showToast(`Puzzle Solved: ${humanizeId(puzzleId)} (${humanizeId(solution.method)})${bountyText}`);

        closePuzzlePanel();

        saveCheckpoint();

      } else {

        SoundFX.playLocked();

        showToast(`Locked: requires ${result.missing.join(', ') || result.outcome}`);

      }

    });

    list.appendChild(button);

  }

  const leave = document.createElement('button');

  leave.type = 'button';

  leave.id = 'puzzle-panel-close';

  leave.textContent = 'Leave it for now';

  leave.style.cssText =

    'margin-top:14px;padding:8px 14px;border-radius:8px;border:1px solid #475569;background:#1e293b;color:#cbd5e1;cursor:pointer;font-size:13px;';

  leave.addEventListener('click', closePuzzlePanel);

  card.appendChild(list);

  card.appendChild(leave);

  panel.appendChild(card);

  panel.addEventListener('click', (event) => {

    if (event.target === panel) closePuzzlePanel();

  });

  document.body.appendChild(panel);

  puzzlePanel = panel;

}

/**

 * Per-frame proximity prompt for manifest puzzles, pickups and the GH3

 * counterweight-cage sabotage. Returns true when it claimed the prompt.

 */

function updateQuestRuntimePrompt(): boolean {
  // Waystone attunement takes precedence over the puzzle panel prompt so the
  // player is told exactly which physical object to interact with.
  if (currentSceneId === 'MZ1' && mz1Waystones.length > 0) {
    for (let i = 0; i < mz1Waystones.length; i++) {
      const stone = mz1Waystones[i];
      if (Math.hypot(stone.position.x - playerState.x, stone.position.z - playerState.z) > 2.4) continue;
      showInteractPrompt(mz1Attuned.has(i) ? 'Waystone (attuned)' : 'Attune Waystone');
      return true;
    }
  }

  if (activeDialogue) return false;

  const puzzle = questRuntime.puzzleAt(currentSceneId, playerState.x, playerState.z, 2.2);

  if (puzzle && !puzzle.solved && checkNpcTalkAccess(puzzle.anchor[0], puzzle.anchor[1], 2.2).allowed) {

    const available = puzzle.solutions.filter((solution) => solution.available).length;

    showInteractPrompt(`${humanizeId(puzzle.id)} (${available}/${puzzle.solutions.length} methods)`);

    return true;

  }

  const sabotage = questRuntime.encounterAt(currentSceneId, playerState.x, playerState.z, 2.0);

  if (
    sabotage &&
    sabotage.id === 'ENC_GH3_CAPTAIN' &&
    !questRuntime.encounterResult(sabotage.id) &&
    checkNpcTalkAccess(sabotage.anchor[0], sabotage.anchor[1], 2.0).allowed
  ) {

    showInteractPrompt('Sabotage the counterweight cage (non-lethal)');

    return true;

  }

  const pickup = questRuntime.pickupAt(currentSceneId, playerState.x, playerState.z, 1.9);

  if (
    pickup &&
    !questRuntime.pickupCollected(pickup.id) &&
    checkNpcTalkAccess(pickup.position[0], pickup.position[2], 1.9).allowed
  ) {

    const missing = questRuntime.missingRequirements(pickup.requires);

    showInteractPrompt(

      missing.length ? `Pickup locked (${missing.join(', ')})` : `Pick up ${humanizeId(pickup.id)}`,

    );

    return true;

  }

  return false;

}

/** Interact hook for the quest runtime. Returns true when it handled the press. */

function interactQuestRuntime(): boolean {

  if (activeDialogue) return false;

  const sabotage = questRuntime.encounterAt(currentSceneId, playerState.x, playerState.z, 2.0);

  if (
    sabotage &&
    sabotage.id === 'ENC_GH3_CAPTAIN' &&
    !questRuntime.encounterResult(sabotage.id) &&
    checkNpcTalkAccess(sabotage.anchor[0], sabotage.anchor[1], 2.0).allowed
  ) {

    const sabotageMethod = sabotage.nonLethal.find(

      (entry) => questRuntime.missingRequirements(entry.requires).length === 0,

    )?.method;

    const resolution = questRuntime.resolve(sabotage.id, 'non-lethal', sabotageMethod);

    if (resolution.ok) {

      if (captain && captain.state !== 'dead') {

        captain.hp = 0;

        captain.state = 'dead';

        captain.mesh.parent?.remove(captain.mesh);

      }

      questRuntime.completeQuest('Q_GATEKEEPER_DOUBT');
      worldState.recordWingCleared('gatehouse');
      tutorialDirector.notifyEvent('orin_resolved');
      syncTutorialUi();
      awardPlayerXp(80, 'sabotage:ENC_GH3_CAPTAIN');

      SoundFX.playPuzzleSolved();

      cameraShake = 0.35;

      showToast('Shadowhand: the counterweight cage drops — Wall Leap and Gatehouse Key claimed.');

      syncActiveRoomLocks();

      saveCheckpoint();

    } else {

      SoundFX.playLocked();

      showToast(`Sabotage unavailable: ${resolution.missing.join(', ') || resolution.outcome}`);

    }
    return true;

  }

  const puzzle = questRuntime.puzzleAt(currentSceneId, playerState.x, playerState.z, 2.2);

  if (puzzle && !puzzle.solved && checkNpcTalkAccess(puzzle.anchor[0], puzzle.anchor[1], 2.2).allowed) {

    if (autoEnabled || autoplayController.running) {

      const solution = puzzle.solutions.find((s) => s.available);

      if (solution) {

        const result = questRuntime.attempt(puzzle.id, solution.method);

        if (result.ok) {

          if (result.runtimePuzzleId) solvedPuzzles.add(result.runtimePuzzleId);

          solvedPuzzles.add(puzzle.id);

          const bountyText = awardPuzzleEconomy(puzzle.id);
          SoundFX.playPuzzleSolved();

          cameraShake = 0.25;

          showToast(`Puzzle Solved: ${humanizeId(puzzle.id)}${bountyText}`);

          closePuzzlePanel();

          syncActiveRoomLocks();

          saveCheckpoint();

          return true;

        }

      }

    }

    openPuzzlePanel(puzzle.id);

    return true;

  }

  const pickup = questRuntime.pickupAt(currentSceneId, playerState.x, playerState.z, 1.9);

  if (
    pickup &&
    !questRuntime.pickupCollected(pickup.id) &&
    checkNpcTalkAccess(pickup.position[0], pickup.position[2], 1.9).allowed
  ) {

    const collected = questRuntime.collectPickup(pickup.id);

    if (collected.ok) {
      if (pickup.id.startsWith('SHARD_')) {
        worldState.setShardCount(questRuntime.memoryShardCount);
      }
      tutorialDirector.notifyEvent('item_acquired', pickup.id);
      syncTutorialUi();
      SoundFX.playPickup();

      showToast(

        pickup.id === 'SHARD_01_GATE'

          ? 'Memory Shard I: The Shard of the Gate'

          : `Acquired: ${humanizeId(pickup.id)}`,

      );

      syncActiveRoomLocks();

      saveCheckpoint();

    } else {

      SoundFX.playLocked();

      showToast(`Locked: requires ${collected.missing.join(', ')}`);

    }

    return true;

  }

  return false;

}

function checkNpcTalkAccess(
  targetX: number,
  targetZ: number,
  maxDist: number,
): { allowed: boolean; reason: 'ok' | 'too_far' | 'in_transition' | 'blocked_by_wall' } {
  return canInteractLineOfSight({
    playerX: playerState.x,
    playerZ: playerState.z,
    targetX,
    targetZ,
    maxDist,
    obstacles: autoObstacles(),
    exitCooldown,
  });
}

function interact(skipLore = false): void {

  if (isStoryModalOpen) return;

  const nearbyChest = findNearbyUnopenedChest(currentSceneId, playerState.x, playerState.z, 2.3);
  if (nearbyChest) {
    triggerChestOpen(nearbyChest.spec.id);
    return;
  }

  if (interactQuestRuntime()) return;

  // Inspectable Lore Objects (the auto-battler skips these so a nearby orb

  // cannot swallow a puzzle interaction).

  for (const lore of skipLore ? [] : loreObjects) {

    if (lore.sceneId === currentSceneId) {

      if (checkNpcTalkAccess(lore.pos.x, lore.pos.z, 2.0).allowed) {

        if (isLoreOpen) closeLore();

        else openLore(lore);
        return;
      }
    }
  }
  // S00 Starlight Raven
  if (currentSceneId === 'S00' && ravenMesh) {
    const access = checkNpcTalkAccess(ravenMesh.position.x, ravenMesh.position.z, 2.5);
    if (access.allowed) {
      if (activeDialogue) {
        closeDialogue();
      } else {
        if (ravenActions['Flap_Caw']) ravenActions['Flap_Caw'].reset().play();
        openDialogue('sable', 'SABLE_01', { x: ravenMesh.position.x, z: ravenMesh.position.z });
      }
      return;
    }
  }
  // MZ1 waystones: physically attune each one before the orrery puzzle.
  if (currentSceneId === 'MZ1' && mz1Waystones.length > 0) {
    for (let i = 0; i < mz1Waystones.length; i++) {
      const stone = mz1Waystones[i];
      if (!checkNpcTalkAccess(stone.position.x, stone.position.z, 2.4).allowed) continue;
      if (mz1Attuned.has(i)) {
        showToast('This waystone is already attuned.');
        return;
      }
      mz1Attuned.add(i);
      SoundFX.playPickup();
      cameraShake = 0.08;
      showToast(`Waystone attuned (${mz1Attuned.size}/3)`);
      if (mz1Attuned.size === mz1Waystones.length) {
        const result = questRuntime.attempt('PUZ_MZ1_WAYSTONES', 'WAYSTONE_TRILATERATION');
        if (result.ok) {
          SoundFX.playPuzzleSolved();
          cameraShake = 0.25;
          showToast('All three waystones sing — the maze opens.');
          syncActiveRoomLocks();
        }
      }
      return;
    }
  }

  // OW9 Planetary Watcher
  if (currentSceneId === 'OW9' && checkNpcTalkAccess(0, -2, 2.5).allowed) {

    if (activeDialogue) closeDialogue();

    else openDialogue('watcher', 'WATCHER_01', { x: 0, z: -2 });

    return;

  }

  // WR1 Wayfarer's Rest Hub Town NPCs & Contract Board

  if (currentSceneId === 'WR1') {
    if (checkNpcTalkAccess(-3.2, -2.0, 2.6).allowed) {
      if (activeDialogue) closeDialogue();
      else openDialogue('steward', 'STEWARD_01', { x: -3.2, z: -2.0 });
      return;
    }
    if (checkNpcTalkAccess(3.3, -1.8, 2.5).allowed) {
      if (activeDialogue) closeDialogue();
      else openDialogue('kord', 'KORD_01', { x: 3.3, z: -1.8 });
      return;
    }
    if (checkNpcTalkAccess(-6.2, -2.4, 2.5).allowed) {
      if (activeDialogue) closeDialogue();
      else openDialogue('venn', 'VENN_01', { x: -6.2, z: -2.4 });
      return;
    }
    if (checkNpcTalkAccess(-4.0, -4.6, 2.6).allowed) {
      if (activeDialogue) closeDialogue();
      else openDialogue('board', 'BOARD_01', { x: -4.0, z: -4.6 });
      return;
    }
    for (const resId of worldState.getTownResidents()) {
      const spot = WR1_RESIDENT_SPOTS[resId];
      if (spot && checkNpcTalkAccess(spot.x, spot.z, 2.4).allowed) {
        if (activeDialogue) closeDialogue();
        else openDialogue(resId, undefined, { x: spot.x, z: spot.z });
        return;
      }
    }
  }

  if (currentSceneId === 'SQ1' && checkNpcTalkAccess(-3.2, -2.0, 2.6).allowed) {
    if (activeDialogue) closeDialogue();
    else openDialogue('bartholomew', undefined, { x: -3.2, z: -2.0 });
    return;
  }

  if (currentSceneId === 'AT1' && checkNpcTalkAccess(-3.0, -2.0, 2.6).allowed) {
    if (activeDialogue) closeDialogue();
    else openDialogue('maren', undefined, { x: -3.0, z: -2.0 });
    return;
  }

  if (currentSceneId === 'AT2' && checkNpcTalkAccess(3.0, -2.0, 2.6).allowed) {
    if (activeDialogue) closeDialogue();
    else openDialogue('eldrin', undefined, { x: 3.0, z: -2.0 });
    return;
  }

  if (currentSceneId === 'JC1' && checkNpcTalkAccess(0, -3, 2.5).allowed) {

    if (activeDialogue) closeDialogue();

    else openDialogue('jester', 'JESTER_01', { x: 0, z: -3 });

    return;

  }

  // OW1 Gatekeeper Orin

  if (currentSceneId === 'OW1' && orinMesh) {

    if (checkNpcTalkAccess(orinMesh.position.x, orinMesh.position.z, 2.5).allowed) {

      if (activeDialogue) {

        closeDialogue();

      } else {

        if (orinActions['Talk']) orinActions['Talk'].reset().play();

        openDialogue('orin', 'ORIN_01', { x: orinMesh.position.x, z: orinMesh.position.z });

      }

      return;

    }

  }

  // OW1 Iron Nail

  if (currentSceneId === 'OW1' && !inventory.has('ITEM_IRON_NAIL')) {

    if (checkNpcTalkAccess(2, -1, 2.5).allowed) {

      inventory.add('ITEM_IRON_NAIL');

      if (ironNailMesh) {

        ironNailMesh.parent?.remove(ironNailMesh);

        ironNailMesh = null;

      }

      SoundFX.playPickup();

      tutorialDirector.notifyEvent('item_acquired', 'ITEM_IRON_NAIL');
      syncTutorialUi();
      showToast('Acquired: Cold-Iron Nail Relic');
      syncActiveRoomLocks();
      saveCheckpoint();
      return;
    }
  }
  // GH2 Mirror Lock
  if (currentSceneId === 'GH2' && mirrorMesh && mirrorMesh.visible) {
    if (checkNpcTalkAccess(mirrorMesh.position.x, mirrorMesh.position.z, 2.5).allowed) {

      if (inventory.has('ITEM_IRON_NAIL')) {

        solvedPuzzles.add('PUZZLE_MIRROR_LOCK');

        mirrorMesh.visible = false;

        const mirrorBounty = awardPuzzleEconomy('PUZZLE_MIRROR_LOCK');
        SoundFX.playPuzzleSolved();

        cameraShake = 0.28;

        showToast(`Puzzle Solved: Mirror Lock Shattered!${mirrorBounty}`);

        syncActiveRoomLocks();

        saveCheckpoint();

      } else {

        SoundFX.playLocked();

        showToast('Locked: The mirror lock requires an Iron Nail');

      }

      return;

    }
  }
  // U3 Echo Chamber
  if (currentSceneId === 'U3' && mirrorMesh && mirrorMesh.visible) {

    if (checkNpcTalkAccess(mirrorMesh.position.x, mirrorMesh.position.z, 2.5).allowed) {
      solvedPuzzles.add('PUZZLE_ECHO_CHAMBER');
      mirrorMesh.visible = false;
      const echoBounty = awardPuzzleEconomy('PUZZLE_ECHO_CHAMBER');
      SoundFX.playEchoBell();
      showToast(`Puzzle Solved: Echo Chamber Resonates!${echoBounty}`);
      saveCheckpoint();
      return;
    }
  }
  // RS Relativity Cloister - Anchor Escher Stairs
  if (currentSceneId.startsWith('RS') && !solvedPuzzles.has('PUZZLE_RELATIVITY_STAIRS')) {
    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {
      if (inventory.has('ITEM_IRON_NAIL') || inventory.has('ITEM_COLD_IRON_KEY')) {
        solvedPuzzles.add('PUZZLE_RELATIVITY_STAIRS');
        const rsBounty = awardPuzzleEconomy('PUZZLE_RELATIVITY_STAIRS');
        SoundFX.playPuzzleSolved();
        cameraShake = 0.25;
        showToast(`Puzzle Solved: Escher Stairs Anchored!${rsBounty}`);
        saveCheckpoint();
      } else {
        SoundFX.playLocked();
        showToast('Locked: Requires Iron Nail or Cold-Iron Key to anchor the stairs');
      }
      return;
    }
  }
  // PB1 Prison Block - Warden's Keyring pickup

  if (currentSceneId === 'PB1' && !inventory.has('ITEM_WARDEN_KEYRING')) {

    if (checkNpcTalkAccess(3, -2, 1.8).allowed) {

      inventory.add('ITEM_WARDEN_KEYRING');

      SoundFX.playPickup();

      showToast("Acquired: Warden's Abyssal Keyring");

      syncActiveRoomLocks();

      saveCheckpoint();

      return;

    }

  }

  // PB4 Warden Office - Solve prison escape

  if (currentSceneId === 'PB4' && !solvedPuzzles.has('PUZZLE_PRISON_ESCAPE')) {

    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {

      if (inventory.has('ITEM_WARDEN_KEYRING')) {

        solvedPuzzles.add('PUZZLE_PRISON_ESCAPE');

        SoundFX.playPuzzleSolved();

        cameraShake = 0.25;

        showToast('Puzzle Solved: Prison Block Liberated!');

        syncActiveRoomLocks();

        saveCheckpoint();

      } else {

        SoundFX.playLocked();

        showToast("Locked: Requires Warden's Keyring");

      }

      return;

    }

  }

  // RG2 Rooftop Gardens - Wind Vane pickup

  if (currentSceneId === 'RG2' && !inventory.has('ITEM_WIND_VANE')) {

    if (checkNpcTalkAccess(2, -1, 1.8).allowed) {

      inventory.add('ITEM_WIND_VANE');

      SoundFX.playPickup();

      showToast("Acquired: Wind Vane (Glider Shortcut)");

      syncActiveRoomLocks();

      saveCheckpoint();

      return;

    }

  }

  // RG4 Rooftop Gardens - Vista Point wind secret

  if (currentSceneId === 'RG4' && !solvedPuzzles.has('PUZZLE_WIND_SECRET')) {

    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {

      if (inventory.has('ITEM_WIND_VANE')) {

        solvedPuzzles.add('PUZZLE_WIND_SECRET');

        SoundFX.playPuzzleSolved();

        cameraShake = 0.2;

        showToast('Puzzle Solved: The Wind\'s Secret Revealed!');

        syncActiveRoomLocks();

        saveCheckpoint();

      } else {

        SoundFX.playLocked();

        showToast("Locked: Requires Wind Vane");

      }

      return;

    }

  }

  // VR2 Void Realm - Dream Core pickup

  if (currentSceneId === 'VR2' && !inventory.has('ITEM_DREAM_CORE')) {

    if (checkNpcTalkAccess(0, 0, 1.8).allowed) {

      inventory.add('ITEM_DREAM_CORE');

      SoundFX.playPickup();

      showToast("Acquired: Dream Core (Void Anchor)");

      syncActiveRoomLocks();

      saveCheckpoint();

      return;

    }

  }

  // VR3 Void Realm - Core Return dream descent

  if (currentSceneId === 'VR3' && !solvedPuzzles.has('PUZZLE_DREAM_DESCENT')) {

    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {

      if (inventory.has('ITEM_DREAM_CORE')) {

        solvedPuzzles.add('PUZZLE_DREAM_DESCENT');

        SoundFX.playPuzzleSolved();

        cameraShake = 0.25;

        showToast('Puzzle Solved: Dream Descent Complete!');

        syncActiveRoomLocks();

        saveCheckpoint();

      } else {

        SoundFX.playLocked();

        showToast("Locked: Requires Dream Core");

      }

      return;

    }

  }

  // TR2 Trophy Hall - Curator's Trophy pickup (mimic chest)

  if (currentSceneId === 'TR2' && !inventory.has('ITEM_CURATOR_TROPHY')) {

    if (checkNpcTalkAccess(0, 0, 1.8).allowed) {

      inventory.add('ITEM_CURATOR_TROPHY');

      SoundFX.playPickup();

      showToast("Acquired: Curator's Trophy (Mimic Chest)");

      syncActiveRoomLocks();

      saveCheckpoint();

      return;

    }

  }

  // TR4 Trophy Hall - Solve the Hunter's Lie

  if (currentSceneId === 'TR4' && !solvedPuzzles.has('PUZZLE_HUNTERS_LIE')) {

    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {

      if (inventory.has('ITEM_CURATOR_TROPHY')) {

        solvedPuzzles.add('PUZZLE_HUNTERS_LIE');

        SoundFX.playPuzzleSolved();

        cameraShake = 0.2;

        showToast("Puzzle Solved: The Hunter's Lie Exposed!");

        syncActiveRoomLocks();

        saveCheckpoint();

      } else {

        SoundFX.playLocked();

        showToast("Locked: Requires Curator's Trophy");

      }

      return;

    }

  }

  // U1 Undercrypt - Prayer Beads pickup

  if (currentSceneId === 'U1' && !inventory.has('ITEM_PRAYER_BEADS')) {

    if (checkNpcTalkAccess(0, 0, 1.8).allowed) {

      inventory.add('ITEM_PRAYER_BEADS');

      SoundFX.playPickup();

      showToast("Acquired: Monk's Prayer Beads");

      syncActiveRoomLocks();

      saveCheckpoint();

      return;

    }

  }

  // U2 Undercrypt - Lay monk spirits to rest

  if (currentSceneId === 'U2' && !solvedPuzzles.has('PUZZLE_MONK_TOMBS')) {

    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {

      if (inventory.has('ITEM_PRAYER_BEADS')) {

        solvedPuzzles.add('PUZZLE_MONK_TOMBS');

        SoundFX.playEchoBell();

        SoundFX.playPuzzleSolved();

        cameraShake = 0.2;

        showToast('Puzzle Solved: Monk Spirits Laid to Rest!');

        syncActiveRoomLocks();

        saveCheckpoint();

      } else {

        SoundFX.playLocked();

        showToast("Locked: Requires Prayer Beads");

      }

      return;

    }

  }

  // AT1 Astronomy Tower - Astromancer's Lens pickup

  if (currentSceneId === 'AT1' && !inventory.has('ITEM_ASTROMANCERS_LENS')) {

    if (checkNpcTalkAccess(0, 0, 1.8).allowed) {

      inventory.add('ITEM_ASTROMANCERS_LENS');

      SoundFX.playPickup();

      showToast("Acquired: Astromancer's Lens");

      syncActiveRoomLocks();

      saveCheckpoint();

      return;

    }

  }

  // AT3 Astronomy Tower - Star Map reward

  if (currentSceneId === 'AT3' && !solvedPuzzles.has('PUZZLE_STAR_MAP')) {

    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {

      if (inventory.has('ITEM_ASTROMANCERS_LENS')) {

        solvedPuzzles.add('PUZZLE_STAR_MAP');

        SoundFX.playChimeTune();

        SoundFX.playPuzzleSolved();

        cameraShake = 0.2;

        showToast('Puzzle Solved: Star Map Aligned!');

        syncActiveRoomLocks();

        saveCheckpoint();

      } else {

        SoundFX.playLocked();

        showToast("Locked: Requires Astromancer's Lens");

      }

      return;

    }

  }

  // BT1 Bell Tower - Tune Aeolian Baffles

  if (currentSceneId === 'BT1' && !solvedPuzzles.has('PUZZLE_AEOLIAN_CHIME')) {

    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {

      solvedPuzzles.add('PUZZLE_AEOLIAN_CHIME');

      SoundFX.playChimeTune();

      SoundFX.playPuzzleSolved();

      cameraShake = 0.2;

      showToast('Puzzle Solved: Aeolian Baffles Tuned!');

      syncActiveRoomLocks();

      saveCheckpoint();

      return;

    }

  }

  // AL1 Alchemist's Lab - Volatile Sulfur pickup

  if (currentSceneId === 'AL1' && !inventory.has('ITEM_VOLATILE_SULFUR')) {

    if (checkNpcTalkAccess(0, 0, 1.8).allowed) {

      inventory.add('ITEM_VOLATILE_SULFUR');

      SoundFX.playPickup();

      showToast("Acquired: Volatile Sulfur");

      syncActiveRoomLocks();

      saveCheckpoint();

      return;

    }

  }

  // AL3 Alchemist's Lab - Solve Unstable Formula

  if (currentSceneId === 'AL3' && !solvedPuzzles.has('PUZZLE_UNSTABLE_FORMULA')) {

    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {

      if (inventory.has('ITEM_VOLATILE_SULFUR')) {

        solvedPuzzles.add('PUZZLE_UNSTABLE_FORMULA');

        SoundFX.playPuzzleSolved();

        cameraShake = 0.2;

        showToast('Puzzle Solved: Unstable Formula Stabilized!');

        syncActiveRoomLocks();

        saveCheckpoint();

      } else {

        SoundFX.playLocked();

        showToast("Locked: Requires Volatile Sulfur");

      }

      return;

    }

  }

  // U4 Undercrypt - Mirror Phase through sealed vault

  if (currentSceneId === 'U4' && !solvedPuzzles.has('PUZZLE_MIRROR_VAULT')) {

    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {

      if (abilities.has('ABILITY_MIRROR_PHASE')) {

        solvedPuzzles.add('PUZZLE_MIRROR_VAULT');

        SoundFX.playGlassShatter();

        SoundFX.playPuzzleSolved();

        cameraShake = 0.25;

        showToast('Puzzle Solved: Phased Through Sealed Vault!');

        syncActiveRoomLocks();

        saveCheckpoint();

      } else {

        SoundFX.playLocked();

        showToast("Locked: Requires Mirror Phase (Shatter True Mirror in HM1)");

      }

      return;

    }

  }

  // CO3 Crystal Theater - Duchess Seraphina's Mirror

  if (currentSceneId === 'CO3' && !solvedPuzzles.has('PUZZLE_CRYSTAL_THEATER')) {

    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {

      if (abilities.has('ABILITY_MIRROR_PHASE')) {

        solvedPuzzles.add('PUZZLE_CRYSTAL_THEATER');

        SoundFX.playGlassShatter();

        SoundFX.playPuzzleSolved();

        cameraShake = 0.3;

        showToast('Puzzle Solved: Crystal Theater Unveiled!');

        syncActiveRoomLocks();

        saveCheckpoint();

      } else {

        SoundFX.playLocked();

        showToast('Locked: Requires Mirror Phase');

      }

      return;

    }

  }

  // AT2 Constellation Telescope

  if (currentSceneId === 'AT2') {

    if (checkNpcTalkAccess(0, -2.0, 2.5).allowed) {

      solvedPuzzles.add('PUZZLE_CONSTELLATION');

      SoundFX.playChimeTune();

      showToast('Puzzle Solved: Constellation Aligned!');

      syncActiveRoomLocks();

      saveCheckpoint();

      return;

    }

  }

  // HM1 True Mirror

  if (currentSceneId === 'HM1' && trueMirrorMesh && trueMirrorMesh.visible) {

    if (checkNpcTalkAccess(trueMirrorMesh.position.x, trueMirrorMesh.position.z, 2.5).allowed) {

      solvedPuzzles.add('PUZZLE_TRUE_MIRROR');

      abilities.add('ABILITY_MIRROR_PHASE');

      trueMirrorMesh.visible = false;

      if (starlightPortalMesh) starlightPortalMesh.visible = true;

      SoundFX.playGlassShatter();

      SoundFX.playPuzzleSolved();

      cameraShake = 0.35;

      showToast('Puzzle Solved: True Mirror Shattered — Starlight Portal Unsealed!');

      syncActiveRoomLocks();

      saveCheckpoint();

      return;

    }

  }

  // BQ1 Lord Morvath & Phantom Feast

  if (currentSceneId === 'BQ1') {

    if (morvathMesh) {

      if (checkNpcTalkAccess(morvathMesh.position.x, morvathMesh.position.z, 2.5).allowed) {

        if (activeDialogue) closeDialogue();

        else openDialogue('morvath', 'MORVATH_01', { x: morvathMesh.position.x, z: morvathMesh.position.z });

        return;

      }

    }

    if (banquetBoarMesh && !solvedPuzzles.has('PUZZLE_FEAST_SATIETY')) {

      if (checkNpcTalkAccess(banquetBoarMesh.position.x, banquetBoarMesh.position.z, 2.8).allowed) {

        if (inventory.has('ITEM_TANTALUS_GOBLET') || truthLensActive) {

          solvedPuzzles.add('PUZZLE_FEAST_SATIETY');
          (banquetBoarMesh.material as THREE.MeshStandardMaterial).color.setHex(0x374151);
          (banquetBoarMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x111827);
          SoundFX.playFeastWaltz();
          SoundFX.playPuzzleSolved();
          cameraShake = 0.28;
          showToast('Puzzle Solved: The Feast Dissolves to Cold Ash!');
          syncActiveRoomLocks();
          saveCheckpoint();
        } else {
          SoundFX.playLocked();
          showToast('Phantom Satiety: Requires Truth Lens or the Tantalus Goblet');
        }
        return;
      }
    }
  }
  // AG1 Yggdra the Ancient Bough & Root Wall
  if (currentSceneId === 'AG1') {

    if (yggdraMesh) {

      if (checkNpcTalkAccess(yggdraMesh.position.x, yggdraMesh.position.z, 3.2).allowed) {

        if (activeDialogue) closeDialogue();

        else openDialogue('yggdra', 'YGGDRA_01', { x: yggdraMesh.position.x, z: yggdraMesh.position.z });

        return;

      }

    }

    if (rootWallMesh && rootWallMesh.visible) {

      if (checkNpcTalkAccess(rootWallMesh.position.x, rootWallMesh.position.z, 2.5).allowed) {

        if (abilities.has('ABILITY_STARLIGHT_DASH')) {

          solvedPuzzles.add('PUZZLE_ARBOREAL_WEAVE');

          rootWallMesh.visible = false;

          SoundFX.playTreeGroan();

          SoundFX.playPuzzleSolved();

          showToast('Arboreal Roots Parted with Starlight Dash!');

          syncActiveRoomLocks();

          saveCheckpoint();

        } else {

          SoundFX.playLocked();

          showToast('Thorny Root Wall: Commune with Yggdra or claim Starlight Dash');

        }

        return;

      }

    }

  }

  // MH1 Mother Hazel & Confectionery Kettle

  if (currentSceneId === 'MH1') {

    if (hazelMesh) {

      if (checkNpcTalkAccess(hazelMesh.position.x, hazelMesh.position.z, 2.5).allowed) {

        if (activeDialogue) {

          closeDialogue();

        } else {

          if (hazelActions['Talk']) hazelActions['Talk'].reset().play();

          openDialogue('hazel', 'HAZEL_01', { x: hazelMesh.position.x, z: hazelMesh.position.z });

        }

        return;

      }

    }

    if (kettleMesh && !solvedPuzzles.has('PUZZLE_HOSPITALITY_GAMBIT')) {

      if (checkNpcTalkAccess(kettleMesh.position.x, kettleMesh.position.z, 2.5).allowed) {

        if (inventory.has('ITEM_SUGAR_SPOON')) {

          solvedPuzzles.add('PUZZLE_HOSPITALITY_GAMBIT');

          SoundFX.playWitchGiggle();

          SoundFX.playPuzzleSolved();

          cameraShake = 0.25;

          showToast('Puzzle Solved: Flue Unlocked with Sugar Spoon!');

          syncActiveRoomLocks();

          saveCheckpoint();

        } else {

          SoundFX.playLocked();

          showToast('Boiling Confectionery Kettle: Requires Witch\'s Sugar Spoon');

        }

        return;

      }

    }

  }

  // GH1 Gatehouse Exterior - Captain's Patrol Ledger pickup

  if (currentSceneId === 'GH1' && !inventory.has('ITEM_CAPTAIN_LEDGER')) {

    if (checkNpcTalkAccess(2, -1, 1.8).allowed) {

      inventory.add('ITEM_CAPTAIN_LEDGER');

      SoundFX.playPickup();

      showToast("Acquired: Captain's Patrol Ledger");

      syncActiveRoomLocks();

      saveCheckpoint();

      return;

    }

  }

  // GH1 Gatehouse Exterior - Clear the gatehouse

  if (currentSceneId === 'GH1' && !solvedPuzzles.has('PUZZLE_GATEHOUSE_EXTERIOR')) {

    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {

      if (inventory.has('ITEM_CAPTAIN_LEDGER')) {

        solvedPuzzles.add('PUZZLE_GATEHOUSE_EXTERIOR');

        SoundFX.playPuzzleSolved();

        cameraShake = 0.25;

        showToast('Puzzle Solved: Gatehouse Exterior Cleared!');

        syncActiveRoomLocks();

        saveCheckpoint();
      } else {
        SoundFX.playLocked();
        showToast("Locked: Requires Captain's Patrol Ledger");
      }
      return;
    }
  }
  // GH4 Vent Passage - Vent Grate Key pickup

  if (currentSceneId === 'GH4' && !inventory.has('ITEM_VENT_KEY')) {

    if (checkNpcTalkAccess(1, 0, 1.8).allowed) {

      inventory.add('ITEM_VENT_KEY');

      SoundFX.playPickup();

      showToast("Acquired: Vent Grate Key");

      syncActiveRoomLocks();

      saveCheckpoint();

      return;

    }

  }

  // GH4 Vent Passage - Ascend the vent

  if (currentSceneId === 'GH4' && !solvedPuzzles.has('PUZZLE_VENT_ASCENT')) {

    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {

      if (inventory.has('ITEM_VENT_KEY')) {

        solvedPuzzles.add('PUZZLE_VENT_ASCENT');

        SoundFX.playPuzzleSolved();

        cameraShake = 0.25;

        showToast('Puzzle Solved: Vent Ascent Cleared!');

        syncActiveRoomLocks();

        saveCheckpoint();

      } else {

        SoundFX.playLocked();

        showToast("Locked: Requires Vent Grate Key");

      }

      return;

    }

  }

  // SQ1 Servants Quarters - Servant's Diary pickup

  if (currentSceneId === 'SQ1' && !inventory.has('ITEM_SERVANT_DIARY')) {

    if (checkNpcTalkAccess(-2, 1, 1.8).allowed) {
      inventory.add('ITEM_SERVANT_DIARY');
      SoundFX.playPickup();
      showToast("Acquired: Servant's Diary");
      syncActiveRoomLocks();
      saveCheckpoint();
      return;
    }
  }
  // SQ1 Servants Quarters - Uncover the servant's secret
  if (currentSceneId === 'SQ1' && !solvedPuzzles.has('PUZZLE_SERVANT_SECRET')) {
    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {
      if (inventory.has('ITEM_SERVANT_DIARY')) {
        solvedPuzzles.add('PUZZLE_SERVANT_SECRET');
        SoundFX.playPuzzleSolved();
        cameraShake = 0.25;
        showToast('Puzzle Solved: Servant Secret Uncovered!');
        syncActiveRoomLocks();
        saveCheckpoint();
      } else {
        SoundFX.playLocked();
        showToast("Locked: Requires Servant's Diary");
      }
      return;
    }
  }
  // B1 Barracks Hall - Barracks Armory Key pickup
  if (currentSceneId === 'B1' && !inventory.has('ITEM_ARMORY_KEY')) {
    if (checkNpcTalkAccess(0, 2, 1.8).allowed) {
      inventory.add('ITEM_ARMORY_KEY');
      SoundFX.playPickup();
      showToast("Acquired: Barracks Armory Key");
      syncActiveRoomLocks();
      saveCheckpoint();
      return;
    }
  }
  // B1 Barracks Hall - Raid the barracks armory
  if (currentSceneId === 'B1' && !solvedPuzzles.has('PUZZLE_BARRACKS_RAID')) {
    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {
      if (inventory.has('ITEM_ARMORY_KEY')) {
        solvedPuzzles.add('PUZZLE_BARRACKS_RAID');
        SoundFX.playPuzzleSolved();
        cameraShake = 0.25;
        showToast('Puzzle Solved: Barracks Armory Raided!');
        syncActiveRoomLocks();
        saveCheckpoint();
      } else {
        SoundFX.playLocked();
        showToast("Locked: Requires Barracks Armory Key");
      }
      return;
    }
  }
  // RC1 Relativity Cloister - Iron Nail Bundle pickup
  if (currentSceneId === 'RC1' && !inventory.has('ITEM_IRON_NAILS')) {
    if (checkNpcTalkAccess(0, -2, 1.8).allowed) {
      inventory.add('ITEM_IRON_NAILS');
      SoundFX.playPickup();
      showToast("Acquired: Iron Nail Bundle");
      syncActiveRoomLocks();
      saveCheckpoint();
      return;
    }
  }
  // RC1 Relativity Cloister - Anchor the cloister
  if (currentSceneId === 'RC1' && !solvedPuzzles.has('PUZZLE_RELATIVITY_ANCHOR')) {
    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {
      if (inventory.has('ITEM_IRON_NAILS')) {
        solvedPuzzles.add('PUZZLE_RELATIVITY_ANCHOR');
        SoundFX.playPuzzleSolved();
        cameraShake = 0.25;
        showToast('Puzzle Solved: Relativity Cloister Anchored!');
        syncActiveRoomLocks();
        saveCheckpoint();
      } else {
        SoundFX.playLocked();
        showToast("Locked: Requires Iron Nail Bundle");
      }
      return;
    }
  }
  // CR1 Chronomantic Scriptorium - Tachyon Phial pickup
  if (currentSceneId === 'CR1' && !inventory.has('ITEM_TACHYON_PHIAL')) {
    if (checkNpcTalkAccess(2, -1, 1.8).allowed) {
      inventory.add('ITEM_TACHYON_PHIAL');
      SoundFX.playPickup();
      showToast("Acquired: Tachyon Phial");
      syncActiveRoomLocks();
      saveCheckpoint();
      return;
    }
  }
  // CR1 Chronomantic Scriptorium - Solve retrocausal portcullis
  if (currentSceneId === 'CR1' && !solvedPuzzles.has('PUZZLE_RETROCAUSAL_PORTCULLIS')) {
    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {
      if (inventory.has('ITEM_TACHYON_PHIAL')) {
        solvedPuzzles.add('PUZZLE_RETROCAUSAL_PORTCULLIS');
        inventory.add('ITEM_RETROGRADE_OUROBOROS');
        SoundFX.playPuzzleSolved();
        cameraShake = 0.3;
        showToast('Puzzle Solved: Retrocausal Portcullis Unlocked!');
        showToast('Acquired: Retrograde Ouroboros');
        syncActiveRoomLocks();
        saveCheckpoint();
      } else {
        SoundFX.playLocked();
        showToast("Locked: Requires Tachyon Phial");
      }
      return;
    }
  }
  // MS3 Music Salon - Glass-Armonica Mallet pickup

  if (currentSceneId === 'MS3' && !inventory.has('ITEM_GLASS_MALLET')) {
    if (checkNpcTalkAccess(2, -1, 1.8).allowed) {
      inventory.add('ITEM_GLASS_MALLET');
      SoundFX.playPickup();
      showToast("Acquired: Glass-Armonica Mallet");
      syncActiveRoomLocks();
      saveCheckpoint();
      return;
    }
  }
  // MS3 Music Salon - Cadence of Resonant Harmonies

  if (currentSceneId === 'MS3' && !solvedPuzzles.has('PUZZLE_RESONANT_HARMONIES')) {
    if (checkNpcTalkAccess(0, 0, 2.5).allowed) {
      if (inventory.has('ITEM_GLASS_MALLET')) {
        solvedPuzzles.add('PUZZLE_RESONANT_HARMONIES');
        inventory.add('ITEM_UNBROKEN_CHORD_SCORE');
        SoundFX.playPuzzleSolved();
        cameraShake = 0.3;
        showToast('Puzzle Solved: Resonant Harmonies Restored!');
        showToast('Acquired: Score of the Unbroken Chord');
        syncActiveRoomLocks();
        saveCheckpoint();
      } else {
        SoundFX.playLocked();
        showToast("Locked: Requires Glass-Armonica Mallet");
      }
      return;
    }

  }
  // SAN1 Liberated Cynthia & Archillusionist Vaelor
  if (currentSceneId === 'SAN1') {
    if (cynthiaCrystal) {
      if (checkNpcTalkAccess(cynthiaCrystal.position.x, cynthiaCrystal.position.z, 2.8).allowed) {
        if (solvedPuzzles.has('PUZZLE_HOLLOW_GLASS')) {
          if (activeDialogue) closeDialogue();
          else openDialogue('cynthia', 'CYNTHIA_01', { x: cynthiaCrystal.position.x, z: cynthiaCrystal.position.z });
        } else {
          showToast('Cynthia Trapped in the Glass Heart! Defeat Archillusionist Vaelor!');

        }
        return;
      }
    }
    if (vaelorBoss && vaelorBoss.hp > 0) {
      if (checkNpcTalkAccess(vaelorBoss.mesh.position.x, vaelorBoss.mesh.position.z, 2.8).allowed) {
        if (activeDialogue) closeDialogue();
        else openDialogue('vaelor', 'VAELOR_01', { x: vaelorBoss.mesh.position.x, z: vaelorBoss.mesh.position.z });
        return;
      }
    }
  }
  // Bespoke Room Story Focal Centerpiece Interaction
  const focalEntry = roomStoryFocalProps.get(currentSceneId);
  const storyScript = storyDirector.getScript(currentSceneId);
  if (focalEntry && storyScript) {
    if (checkNpcTalkAccess(focalEntry.prop.position[0], focalEntry.prop.position[2], 2.6).allowed) {
      if (autoEnabled || autoplayController.running) {
        if (!storyDirector.isRoomResolved(currentSceneId)) {
          resolveRoomStoryChoice(currentSceneId, 'A');
        }
        return;
      }
      openStoryFocalModal(currentSceneId);
      return;
    }
  }
}
function showOriginSelector(): Promise<string> {
  return new Promise((resolve) => {
    const modal = document.createElement('div');
    modal.id = 'origin-selector';
    modal.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.78);z-index:9999;';
    const panel = document.createElement('div');

    panel.style.cssText = 'background:rgba(15,23,42,.96);border:1px solid rgba(212,175,55,.4);border-radius:12px;padding:24px;max-width:460px;width:90%;color:#e2e8f0;font-family:system-ui,sans-serif;';
    panel.innerHTML = '<h2 style="font-family:Cinzel,serif;color:#d4af37;margin-bottom:12px">Choose Your Origin</h2><p style="font-size:13px;color:#94a3b8;margin-bottom:16px">Your past shapes your first steps in the Veilkeep.</p>';
    const list = document.createElement('div');
    list.style.cssText = 'display:flex;flex-direction:column;gap:10px;';
    const origins = [
      { id: 'ORIGIN_ALCHEMIST', label: 'Gutter-Alchemist of Greyport', desc: '+2 INT, +1 LCK, -1 STR; volatile sulfur pouch' },
      { id: 'ORIGIN_CHARLATAN', label: 'Velvet-Tongued Confidence Man', desc: '+2 CHA, +1 AGI, -1 VIT; social disguise' },
      { id: 'ORIGIN_ENFORCER', label: 'Dockside Pit-Cutthroat', desc: '+2 STR, +1 VIT, -1 CHA; stagger bonus' },
      { id: 'ORIGIN_ANTIQUARIAN', label: 'Occult Reliquary Fence', desc: '+2 LCK, +1 INT, -1 AGI; curse penalty reduction' },
    ];
    origins.forEach((o) => {

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.origin = o.id;
      btn.style.cssText = 'padding:10px 12px;border-radius:8px;border:1px solid rgba(212,175,55,.3);background:rgba(30,41,59,.8);color:#e2e8f0;cursor:pointer;text-align:left;';
      btn.innerHTML = `<strong>${o.label}</strong><br><span style="font-size:11px;color:#94a3b8">${o.desc}</span>`;
      btn.addEventListener('click', () => { modal.remove(); resolve(o.id); });
      list.appendChild(btn);
    });
    panel.appendChild(list);
    modal.appendChild(panel);
    document.body.appendChild(modal);
  });
}
function resetStats(): void {
  Object.assign(stats, questRuntime.baseStats);
}
/**
 * Apply a Shadow Past origin (GDD 5b.1). `applyLoadout` is false on the boot
 * path when a checkpoint already restored stats and inventory, so a reload
 * cannot double-apply stat modifiers or duplicate starting items.
 */

function applyOrigin(id: string, applyLoadout = true): void {

  const origin = questRuntime.origin(id);

  const loadout = {

    statMods: origin?.statMods ?? {},

    startingItems: origin?.startingItems ?? [],

    flags: origin?.flags ?? {},

    tag: origin?.tag ?? '',

  };

  if (applyLoadout) {

    resetStats();

    for (const [key, value] of Object.entries(loadout.statMods)) {

      if (key in stats) stats[key as keyof typeof stats] += Number(value ?? 0);

    }

    for (const item of loadout.startingItems) inventory.add(item);

    playerOrigin.flags = { ...loadout.flags };

    playerOrigin.traits = [];

    questRuntime.setTraits([]);

  }

  playerOrigin.id = id;

  playerOrigin.tag = loadout.tag;

  playerOrigin.staggerBonus = Number(loadout.flags.staggerBonus ?? 0);

  playerOrigin.socialDisguise = Boolean(loadout.flags.socialDisguise);

  playerOrigin.cursePenaltyReduction = Number(loadout.flags.cursePenaltyReduction ?? 0);

  questRuntime.setOrigin(id);

  localStorage.setItem('veilkeep.origin.v1', id);

  // Phase 2 GLB integration: load origin-aware player model (async, non-blocking).

  void loadPlayerCharacter(id)

    .then((pc) => { (window as any).__playerCharacter = pc; })

    .catch((err) => console.warn('[PlayerCharacter] load failed', err));

}

/** Apply up to `maxTraits` Kleptomaniac Quirks (GDD 5b.1). */

function applyTraits(ids: string[]): string[] {

  const accepted = questRuntime.setTraits(ids);

  playerOrigin.traits = [...accepted];

  for (const id of accepted) {

    const trait = questRuntime.trait(id);

    if (trait) Object.assign(playerOrigin.flags, trait.flags);

  }

  return accepted;

}

function throwDistraction(): void {

  if (isPaused || activeDialogue || isInventoryOpen || isQuestLogOpen || isLoreOpen || isMapOpen || isStoryModalOpen) return;

  const coin = new THREE.Mesh(

    new THREE.SphereGeometry(0.12, 8, 8),

    new THREE.MeshStandardMaterial({ color: 0xd4af37, emissive: 0xd4af37, emissiveIntensity: 1.2 }),

  );

  coin.position.set(playerState.x, 0.6, playerState.z - 2.0);

  engine.scene.add(coin);

  SoundFX.playPickup();

  const distractTarget = activeGuards

    .filter((g) => g.sceneId === currentSceneId && g.state !== 'dead')

    .sort((a, b) => Math.hypot(a.mesh.position.x - playerState.x, a.mesh.position.z - playerState.z) - Math.hypot(b.mesh.position.x - playerState.x, b.mesh.position.z - playerState.z))[0];

  if (distractTarget) {

    distractTarget.patrol = [new THREE.Vector3(coin.position.x, 0.6, coin.position.z)];

    distractTarget.patrolIndex = 0;

    distractTarget.state = 'patrol';

  }

  setTimeout(() => engine.scene.remove(coin), 4000);

}

function checkExits(): void {

  if (exitCooldown > 0) return;

  const sceneExits = exits[currentSceneId] ?? [];
  const isSingleExitRoom = sceneExits.length === 1;

  for (const exit of sceneExits) {

    if (!isSingleExitRoom && lastExitBlockTimer > 0 && exit.to === lastExitFrom) continue;

    // The automaton only commits to the door its route chose; otherwise it
    // would be yanked through any side door it happens to walk past.
    if ((autoEnabled || autoplayController.running) && autoExitTarget && autoExitTarget !== exit.to) continue;

    const doorPos = getEffectiveDoorPos(currentSceneId, exit);

    const d = Math.hypot(doorPos.x - playerState.x, doorPos.z - playerState.z);

    if (d < 1.8) {

      if (requirementsMet(exit.requires)) {

        exitCooldown = 1.5;

        lastExitFrom = currentSceneId;

        lastExitBlockTimer = 1.5;

        // doorGraph is authoritative for connections; the manifest carries the
        // authored arrival points, so fall back to it when the door has none.
        const manifestExit = (sceneById.get(currentSceneId)?.exits as Array<{ to: SceneId; spawn?: number[] }> | undefined)
          ?.find((candidate) => candidate.to === exit.to);
        const authoredSpawn = exit.spawn
          ?? (manifestExit?.spawn
            ? { x: manifestExit.spawn[0], y: manifestExit.spawn[1], z: manifestExit.spawn[2] }
            : undefined);
        const spawn = getTransitionSpawn(currentSceneId, exit.to, authoredSpawn);
        const inwardYaw = getTransitionFacingYaw(currentSceneId, exit.to);
        loadScene(exit.to, spawn, inwardYaw);
        return;
      } else {

        // Enforce physical boundary clamping when pressing against a barred gate

        let clamped = false;

        if (exit.z <= -4.0 && playerState.z < doorPos.z + 0.25) {

          playerState.z = doorPos.z + 0.3;

          clamped = true;

        } else if (exit.z >= 4.0 && playerState.z > doorPos.z - 0.25) {

          playerState.z = doorPos.z - 0.3;

          clamped = true;

        } else if (exit.x <= -4.0 && playerState.x < doorPos.x + 0.25) {

          playerState.x = doorPos.x + 0.3;

          clamped = true;

        } else if (exit.x >= 4.0 && playerState.x > doorPos.x - 0.25) {

          playerState.x = doorPos.x - 0.3;

          clamped = true;

        }

        if (clamped) {

          physics.teleportPlayer({ x: playerState.x, y: PLAYER_CAPSULE_Y, z: playerState.z });

          playerMesh.position.set(playerState.x, PLAYER_VISUAL_Y, playerState.z);

        }

        if (lockedMessageCooldown <= 0) {

          const reqLabels = exit.requires.map(r =>

            r === 'ITEM_IRON_NAIL' ? 'Iron Nail'

              : r === 'PUZZLE_MIRROR_LOCK' ? 'Mirror Lock'

                : r === 'PUZZLE_TRUE_MIRROR' ? 'True Mirror Cleansed'

                  : r === 'PUZZLE_FEAST_SATIETY' ? 'Feast Satiety Dispelled'

                    : r === 'PUZZLE_ARBOREAL_WEAVE' ? 'Arboreal Root Weave'

                      : r === 'PUZZLE_HOSPITALITY_GAMBIT' ? 'Hospitality Gambit Solved'

                        : r === 'PUZZLE_HOLLOW_GLASS' ? 'Glass Heart Shattered'

                          : r

          );

          showToast(`Barred Gate: Requires ${reqLabels.join(', ')}`);

          lockedMessageCooldown = 2.2;
        }

        return;

      }

    }
  }
}
// ---------- Auto-battler runtime ----------

function autoProgress(): AutoProgressState {
  return {

    inventory,
    solvedPuzzles,
    abilities,
    visited: autoVisited,
    cleared: autoCleared,
    flags: autoFlags,
  };
}
/** Static colliders that overlap the capsule's walking band. */
function autoObstacles(): ObstacleRect[] {
  const out: ObstacleRect[] = [];
  for (const box of physics.getStaticBoxes()) {
    if (box.y + box.hy <= 0.35 || box.y - box.hy >= 1.6) continue;
    out.push({ x: box.x, z: box.z, hx: box.hx, hz: box.hz });
  }
  return out;
}
function autoNearestGuard(): Guard | null {
  let best: Guard | null = null;
  let bestDist = Infinity;
  for (const g of activeGuards) {
    if (g.sceneId !== currentSceneId || g.state === 'dead' || g.hp <= 0) continue;
    const d = Math.hypot(g.mesh.position.x - playerState.x, g.mesh.position.z - playerState.z);
    if (d < 4.0 && (qaMinEngageDist === null || d < qaMinEngageDist)) {
      qaMinEngageDist = d;
    }
    if (d < bestDist) {
      bestDist = d;
      best = g;

    }
  }
  return best;
}
/** Grid-navigates to a point using string-pulled waypoints and smooth pure-pursuit steering. Returns true once inside `arriveRadius`. */
function autoNavigate(tx: number, tz: number, arriveRadius: number, dt: number): boolean {
  const distance = Math.hypot(tx - playerState.x, tz - playerState.z);
  if (distance <= arriveRadius) {
    autoInput.x = 0;
    autoInput.z = 0;
    return true;
  }
  const obstacles = autoObstacles();
  const { hw, hh } = getRoomHalfExtents(currentSceneId);
  const canDirectDoorPush =
    distance <= 0.9 ||
    hasLineOfSight({ x: playerState.x, z: playerState.z }, { x: tx, z: tz }, obstacles, 0.25);
  const nearBoundaryDoorway = Math.abs(tx) > hw - 1.2 || Math.abs(tz) > hh - 1.2;
  const isDoorPush =
    canDirectDoorPush &&
    nearBoundaryDoorway &&
    (arriveRadius <= 0.15 || distance <= 1.6);
  if (isDoorPush) {
    const dirLen = Math.max(1e-4, distance);
    const dx = (tx - playerState.x) / dirLen;
    const dz = (tz - playerState.z) / dirLen;
    const smoothed = stepSmoothVelocity(autoInput.x, autoInput.z, dx, dz, dt, 16, 18);
    autoInput.x = smoothed.x;
    autoInput.z = smoothed.z;
    return false;
  }
  autoRepathTimer -= dt;
  const targetChanged = !autoPathTarget || Math.hypot(autoPathTarget.x - tx, autoPathTarget.z - tz) > 0.35;
  if (autoRepathTimer <= 0 || targetChanged) {
    const bounds = { minX: -hw + 0.15, maxX: hw - 0.15, minZ: -hh + 0.15, maxZ: hh - 0.15 };

    autoPath = findPath(
      { x: playerState.x, z: playerState.z },
      { x: tx, z: tz },
      obstacles,
      bounds,
    );

    autoPathTarget = { x: tx, z: tz };
    autoRepathTimer = 0.45;
  }

  while (autoPath.length > 0) {
    const head = autoPath[0];
    if (Math.hypot(head.x - playerState.x, head.z - playerState.z) > 0.28) break;
    autoPath.shift();
  }

  if (autoPath.length === 0 && isBlockedAt(playerState.x, playerState.z, obstacles, 0.34)) {
    const toCenterDist = Math.hypot(-playerState.x, -playerState.z);
    if (toCenterDist > 1e-4) {
      const cdx = -playerState.x / toCenterDist;
      const cdz = -playerState.z / toCenterDist;
      const smoothed = stepSmoothVelocity(autoInput.x, autoInput.z, cdx, cdz, dt, 14, 16);
      autoInput.x = smoothed.x;
      autoInput.z = smoothed.z;
      return false;
    }
  }

  const steerDt = dt * Math.max(1, autoplaySpeedScale);
  const waypoints = autoPath.length > 0 ? autoPath : [{ x: tx, z: tz }];
  const steer = computeSmoothSteering(
    { x: playerState.x, z: playerState.z },
    waypoints,
    autoInput,
    obstacles,
    steerDt,
    { lookahead: 1.4, turnRate: 14, avoidRadius: 0.72, arriveThreshold: 0.28 },
  );

  let dx = steer.x;
  let dz = steer.z;

  if (Math.hypot(dx, dz) < 1e-4) {
    autoInput.x = 0;
    autoInput.z = 0;
    return false;
  }

  if (performance.now() < autoNudgeUntil) {
    // When nudging near a perimeter wall, steer inward rather than sliding into corners.
    const nearEdge = Math.abs(playerState.x) > hw - 1.4 || Math.abs(playerState.z) > hh - 1.4;
    if (nearEdge) {
      const toCenterLen = Math.max(1e-4, Math.hypot(-playerState.x, -playerState.z));
      dx = -playerState.x / toCenterLen;
      dz = -playerState.z / toCenterLen;
    } else {
      const px = dx;
      dx = -dz;
      dz = px;
    }
  }

  // Smoothly brake as we approach tight targets so high-speed runs don't orbit past pickups.
  const approachGain = distance < arriveRadius + 1.4 ? Math.max(0.35, Math.min(1.0, (distance - arriveRadius + 0.35) / 1.4)) : 1.0;
  const smoothed = stepSmoothVelocity(autoInput.x, autoInput.z, dx * approachGain, dz * approachGain, steerDt, 16, 18);
  autoInput.x = smoothed.x;
  autoInput.z = smoothed.z;

  return false;
}

function autoTrackStuck(dt: number): void {

  autoStuckTimer += dt;

  if (autoStuckTimer < 1.1) return;

  const moved = Math.hypot(playerState.x - autoStuckAnchor.x, playerState.z - autoStuckAnchor.z);

  const trying = Math.abs(autoInput.x) + Math.abs(autoInput.z) > 0.01;

  if (trying && moved < 0.1) {

    autoNudgeUntil = performance.now() + 500;

    autoPath = [];

    autoRepathTimer = 0;

    // Sliding along a wall is ordinary pathfinding traffic, not a failure;

    // the HUD watchdog only reports conditions that need a human.
    autoNudges++;
  }
  autoStuckAnchor = { x: playerState.x, z: playerState.z };
  autoStuckTimer = 0;
}
function autoDialogueChoices(npcKey: string, nodeId: string): DialogueChoice[] {
  const npcData = (dialogueData as Record<string, any>)[npcKey];
  const node: DialogueNode | undefined = npcData?.nodes?.[nodeId];

  if (!node) return [];

  return node.choices.filter((choice) => {
    if (choice.requiredItemId) {

      const hasItem = inventory.has(choice.requiredItemId) ||

        (choice.requiredItemId === 'relic_iron_nails' && inventory.has('ITEM_IRON_NAIL'));

      if (!hasItem) return false;

    }

    if (choice.requiredStat) {

      const value = (stats as Record<string, number>)[choice.requiredStat.stat] ?? 0;

      if (value < choice.requiredStat.minVal) return false;

    }

    return choice.actionTrigger !== 'START_COMBAT' && choice.actionTrigger !== 'ORIN_BLUFF';

  });

}

/**

 * First step of the shortest dialogue branch that ends in a GIVE_ITEM reward

 * (Tantalus Goblet, Sugar Spoon, Starlight Dash...). Falls back to a closing

 * branch for conversations that are pure flavour.

 */

function autoPickDialogueChoice(npcKey: string, nodeId: string): DialogueChoice | null {

  const rootChoices = autoDialogueChoices(npcKey, nodeId);

  if (rootChoices.length === 0) return null;

  const visited = new Set<string>([nodeId]);

  const queue: { nodeId: string; first: DialogueChoice }[] = [];

  let fallback: DialogueChoice | null = null;

  for (const choice of rootChoices) {

    if (choice.actionTrigger === 'GIVE_ITEM') return choice;

    if (!choice.nextDialogueNodeId) {

      if (!fallback) fallback = choice;

      continue;

    }

    queue.push({ nodeId: choice.nextDialogueNodeId, first: choice });

  }

  while (queue.length > 0) {

    const current = queue.shift() as { nodeId: string; first: DialogueChoice };

    if (visited.has(current.nodeId)) continue;

    visited.add(current.nodeId);

    const choices = autoDialogueChoices(npcKey, current.nodeId);

    for (const choice of choices) {

      if (choice.actionTrigger === 'GIVE_ITEM') return current.first;

      if (!choice.nextDialogueNodeId && !fallback) fallback = current.first;

      if (choice.nextDialogueNodeId) queue.push({ nodeId: choice.nextDialogueNodeId, first: current.first });

    }

  }

  return fallback ?? rootChoices[0];

}

function autoDialogueTick(dt: number): void {

  autoInput.x = 0;

  autoInput.z = 0;

  if (!activeDialogue) {

    autoDialogueTurns = 0;

    autoDialogueNpc = '';

    autoDialogueDelay = 0;

    return;

  }

  if (autoDialogueNpc !== activeDialogue.npcKey) {

    autoDialogueNpc = activeDialogue.npcKey;

    autoDialogueTurns = 0;

    autoDialogueDelay = 0;

  }

  // Merely opening a conversation counts as talking for quest flags.

  autoFlags.add(`talk:${activeDialogue.npcKey}`);

  autoDialogueTurns++;

  if (autoDialogueTurns > 40) {

    closeDialogue();

    return;

  }

  autoDialogueDelay -= dt;

  if (autoDialogueDelay > 0) return;

  autoDialogueDelay = 0.16;

  const choice = autoPickDialogueChoice(activeDialogue.npcKey, activeDialogue.currentNodeId);

  if (!choice) {

    closeDialogue();

    return;

  }

  chooseDialogueOption(choice);

}

function autoUpdateHud(): void {

  const panel = document.getElementById('hud-autobattler');

  if (!panel) return;

  const isRunning = autoEnabled || isAutoplayControllerRunning;

  panel.classList.toggle('active', isRunning);

  const stateEl = document.getElementById('auto-state-label');

  const sceneEl = document.getElementById('auto-scene-label');

  const taskEl = document.getElementById('auto-task-label');

  const fillEl = document.getElementById('auto-bar-fill');

  const done = completedTaskCount(autoProgress());
  const apStatus = isAutoplayControllerRunning ? autoplayController.getStatus() : null;
  const visitedCount = apStatus ? apStatus.visitedScenes.length : autoVisited.size;

  if (stateEl) {
    stateEl.textContent = isAutoplayControllerRunning
      ? `ONLINE · ${autoplayController.speed}x`
      : autoEnabled
        ? autoStatus.toUpperCase()
        : 'OFFLINE';
  }

  if (sceneEl) sceneEl.textContent = `${currentSceneId} · ${ Math.max(1, visitedCount) }/${CAMPAIGN_ORDER.length}`;

  if (fillEl) fillEl.style.width = `${Math.round((done / Math.max(1, TOTAL_TASKS)) * 100)}%`;

  if (taskEl) {

    if (!isRunning) taskEl.textContent = 'Press P to engage the automaton.';

    else if (isAutoplayControllerRunning) {
      const goal = apStatus?.currentGoal;
      const pending = nextPendingTask(currentSceneId, autoProgress());
      if (pending && goal === pending.id) {
        taskEl.textContent = pending.label;
      } else if (goal?.startsWith('guard:')) {
        taskEl.textContent = 'Tactical Combat: Parry & Strike';
      } else if (goal?.startsWith('chest:')) {
        taskEl.textContent = 'Looting Fortress Relic Chest';
      } else if (goal) {
        taskEl.textContent = `Route: ${currentSceneId} → ${goal}`;
      } else {
        taskEl.textContent = 'Exploring Veilkeep...';
      }
    }

    else if (autoStatus === 'done') taskEl.textContent = 'Expedition complete.';

    else {

      const pending = nextPendingTask(currentSceneId, autoProgress());

      taskEl.textContent = pending

        ? pending.label

        : autoGoalId

          ? `Route: ${currentSceneId} → ${autoGoalId}`

          : 'Finale: return to the courtyard.';

    }

  }

}

function toggleAutoBattler(force?: boolean): void {

  const next = force !== undefined ? force : !autoEnabled;

  if (next === autoEnabled) return;

  autoEnabled = next;

  autoRoute = [];

  autoPath = [];

  autoPathTarget = null;

  autoExitTarget = null;

  autoInput = { x: 0, z: 0 };

  autoStuckAnchor = { x: playerState.x, z: playerState.z };

  autoStuckTimer = 0;

  autoActionTimer = 0;

  autoAttackTimer = 0;

  autoDialogueTurns = 0;

  autoDialogueNpc = '';

  autoDialogueDelay = 0;

  autoTaskSince = 0;

  autoTaskWatch = '';

  autoLastError = '';

  if (autoEnabled) {

    autoStatus = 'travel';

    autoVisited.add(currentSceneId);

    autoEndingShown = false;

    showToast('Auto-Battler Engaged — the automaton takes the wheel.');

  } else {

    autoStatus = 'off';

    playerState.keys = { w: false, a: false, s: false, d: false, shift: false, ctrl: false };

    showToast('Auto-Battler Disengaged — manual control restored.');

  }
  syncTutorialUi();

  autoUpdateHud();

}

(window as any).toggleAutoBattler = toggleAutoBattler;

function autoOnSceneEnter(id: SceneId): void {

  autoVisited.add(id);

  autoRoute = [];

  autoPath = [];

  autoPathTarget = null;

  autoExitTarget = null;

  autoRepathTimer = 0;

  autoStuckTimer = 0;

  autoStuckAnchor = { x: playerState.x, z: playerState.z };

  autoNudgeUntil = 0;

  autoActionTimer = 0;

  autoAttackTimer = 0;

  autoDialogueTurns = 0;

  autoDialogueNpc = '';

  autoDialogueDelay = 0;

  autoTaskSince = 0;

  autoTaskWatch = '';

  autoLastError = '';

  autoNudges = 0;

  autoUpdateHud();

}

function autoTick(dt: number): void {

  if (!autoEnabled) return;

  autoHudTimer -= dt;

  if (autoHudTimer <= 0) {

    autoHudTimer = 0.2;

    autoUpdateHud();

  }

  if (isLoreOpen) closeLore();

  if (isEndingModalOpen) {

    autoInput.x = 0;

    autoInput.z = 0;

    autoStatus = 'done';

    return;

  }

  if (activeDialogue) {

    autoDialogueTick(dt);

    return;

  }

  autoDialogueNpc = '';

  autoDialogueTurns = 0;

  autoVisited.add(currentSceneId);

  const progress = autoProgress();

  const pending = nextPendingTask(currentSceneId, progress);

  const guard = autoNearestGuard();

  if (!guard) autoCleared.add(currentSceneId);

  // Watchdog: a task that never resolves is a bug worth surfacing on the HUD.
  if (pending && pending.id !== autoTaskWatch) {

    autoTaskWatch = pending.id;

    autoTaskSince = 0;

  }

  autoTaskSince += dt;

  if (autoTaskSince > 30) autoLastError = `timeout:${autoTaskWatch}`;

  // Combat takes priority over everything else.

  const guardDistance = guard

    ? Math.hypot(guard.mesh.position.x - playerState.x, guard.mesh.position.z - playerState.z)

    : Infinity;

  if (guard && (pending?.kind === 'clear' || guardDistance < 3.4)) {

    autoStatus = 'combat';

    autoTaskId = pending?.kind === 'clear' ? pending.id : null;

    autoCombatTimer = 3;

    autoTrackStuck(dt);

    if (guardDistance > 1.48) {

      autoNavigate(guard.mesh.position.x, guard.mesh.position.z, 1.45, dt);

    } else {

      autoInput.x = 0;

      autoInput.z = 0;

    }

    autoAttackTimer -= dt;

    if (guardDistance <= 1.75 && autoAttackTimer <= 0) {
      tryAttack();

      autoAttackTimer = 0.42;

    }

    return;

  }

  // Out-of-combat regeneration keeps a long expedition from soft-locking.

  autoCombatTimer = Math.max(0, autoCombatTimer - dt);

  if (autoCombatTimer <= 0 && playerHP < getPlayerMaxHp()) {

    const maxHp = getPlayerMaxHp();
    playerHP = Math.min(maxHp, playerHP + 9 * dt);

    if (hpFill) hpFill.style.width = `${Math.round((playerHP / maxHp) * 100)}%`;

  }

  if (pending) {

    autoTaskId = pending.id;

    if (!taskReady(pending, progress)) {

      autoStatus = 'task';

      autoInput.x = 0;

      autoInput.z = 0;

      autoLastError = `blocked:${pending.id}`;

      return;

    }

    if (pending.kind === 'clear') {

      // The room's guard is gone but the clear flag was not recorded yet.

      autoCleared.add(currentSceneId);

      return;

    }

    if (typeof pending.x !== 'number' || typeof pending.z !== 'number') {

      autoLastError = `no-position:${pending.id}`;

      return;

    }

    autoStatus = 'task';

    autoTrackStuck(dt);

    const arrived = autoNavigate(pending.x, pending.z, 0.6, dt);

    if (arrived) {

      autoInput.x = 0;

      autoInput.z = 0;

      autoActionTimer -= dt;

      if (autoActionTimer <= 0) {

        autoActionTimer = 0.55;

        interact(true);

      }

    }

    return;

  }

  autoTaskId = null;

  const goal = nextGoal(progress);

  autoGoalId = (goal ?? null) as SceneId | null;

  const destination = (goal ?? 'S00') as SceneId;

  if (destination === currentSceneId) {

    // All campaign work is done and we are standing in the courtyard.

    autoStatus = 'done';

    autoInput.x = 0;

    autoInput.z = 0;

    autoExitTarget = null;

    if (!autoEndingShown) {

      autoEndingShown = true;

      openEndingModal();

    }

    autoUpdateHud();

    return;

  }

  autoStatus = 'travel';

  autoTrackStuck(dt);

  if (

    autoRoute.length === 0 ||

    autoRoute[0] !== currentSceneId ||

    autoRoute[autoRoute.length - 1] !== destination

  ) {

    const route = planRoute(currentSceneId, destination, FORTRESS_EXITS, (door) =>

      doorRequirementsMet(door.requires ?? [], inventory, solvedPuzzles, abilities),

    );

    if (!route) {

      autoLastError = `no-route:${currentSceneId}->${destination}`;

      autoInput.x = 0;

      autoInput.z = 0;

      return;

    }

    autoRoute = route as SceneId[];

  }

  const nextScene = autoRoute[1];

  if (!nextScene) {

    autoLastError = `empty-route:${currentSceneId}->${destination}`;

    return;

  }

  const door = (FORTRESS_EXITS[currentSceneId] ?? []).find((d) => d.to === nextScene);

  if (!door) {

    autoLastError = `no-door:${currentSceneId}->${nextScene}`;

    autoInput.x = 0;

    autoInput.z = 0;

    return;

  }

  autoExitTarget = nextScene;

  const effDoor = getEffectiveDoorPos(currentSceneId, door);

  const approach = doorApproachPoint(effDoor, { x: 0, z: 0 }, 0.8);

  const arrived = autoNavigate(approach.x, approach.z, 0.22, dt);

  if (arrived) {

    // Trigger radius is 1.8, but the door point itself sits near or inside the wall

    // collider; nudge straight at it for the final centimetres.

    autoNavigate(effDoor.x, effDoor.z, 0.1, dt);

  }

}

// Player hero

// Main character: Blender-authored rigged + animated GLB (procedural fallback if missing).

const mainChar = await spawnMainCharacter({

  scene: engine.scene,

  urls: ['assets/models/main_character.glb'],

  callbacks: {

    onHitboxOpen: (_state) => {

      const weaponMult = mainChar?.equippedWeapon?.def.damageMultiplier ?? 1;

      pendingMeleeMult = weaponMult;

      resolveMeleeHits();

    },

    onSpell: (e) => {

      SoundFX.playGlassDart();

      spawnGlassDartProjectile(e.origin, e.direction);

    },

  },

});

const playerMesh = mainChar.rig.group;
const playerContactShadow = createContactShadow(0.55);
playerContactShadow.position.y = -PLAYER_VISUAL_Y + 0.025;
playerMesh.add(playerContactShadow);

const WEAPON_CYCLE: WeaponId[] = ['hunter_blade', 'glass_cleaver', 'void_rapier', 'sun_staff'];

let currentWeaponIdx = 0;

// ---------- First-person Shadowhand viewmodel ----------

// The third-person rig is culled in first person, which used to leave the

// player holding nothing. This rig is a camera child so it inherits look and

// bob, and is drawn after the world (depthTest off) so it never clips walls.

let fpViewmodel: THREE.Group | null = null;

let fpViewmodelSwing: THREE.Group | null = null;

let fpViewmodelTime = 0;

const FP_VIEWMODEL_POS = new THREE.Vector3(0.30, -0.26, -0.68);

const FP_VIEWMODEL_ROT = new THREE.Euler(0.27, 0.34, -0.08);

const fpSwingRot = new THREE.Vector3();

const fpSwingPos = new THREE.Vector3();

void gltfLoader.loadAsync('assets/models/fp_shadowhand.glb').then((gltf) => {

  const root = new THREE.Group();

  root.name = 'FP_Viewmodel';

  root.position.copy(FP_VIEWMODEL_POS);

  root.rotation.copy(FP_VIEWMODEL_ROT);

  const swing = new THREE.Group();

  swing.name = 'FP_ViewmodelSwing';

  root.add(swing);

  const model = gltf.scene;

  model.name = 'FP_Shadowhand';

  // glTF export maps Blender +Y to -Z, so the authored blade ends up pointing

  // behind the camera. Spin the rig 180° about Y: blade forward, arm toward the

  // viewer, back of the hand still up.
  model.rotation.y = Math.PI;

  model.scale.setScalar(1.05);

  model.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;

    node.castShadow = false;

    node.receiveShadow = false;
    node.frustumCulled = false;
    node.renderOrder = 999;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial;
      std.depthTest = false;
      std.depthWrite = false;
      std.envMapIntensity = 0.6;
    }
  });
  swing.add(model);
  // A tiny hero fill just for the viewmodel: the courtyard key comes from
  // behind the camera, so the glove would otherwise read as a black blob.
  const heroFill = new THREE.PointLight(0xaec4e8, 0.45, 1.1, 2);
  heroFill.position.set(0.12, 0.08, 0.18);
  root.add(heroFill);

  engine.perspectiveCamera.add(root);
  // Camera children only render when the camera is part of the scene graph.
  if (!engine.scene.children.includes(engine.perspectiveCamera)) {
    engine.scene.add(engine.perspectiveCamera);
  }
  fpViewmodel = root;
  fpViewmodelSwing = swing;
}).catch((err) => {
  console.warn('[veilkeep] first-person viewmodel failed to load', err);
});
function updateFpViewmodel(dt: number): void {

  if (!fpViewmodel || !fpViewmodelSwing) return;
  // The third-person sword-trail ribbon follows the hidden rig and can fill
  // the whole screen when a swing happens in first person. Hide it there.
  const trail = engine.scene.getObjectByName('WeaponTrailRibbon');
  if (trail) trail.visible = !firstPersonMode;

  const overlayOpen = isPaused || isInventoryOpen || isQuestLogOpen || isMapOpen || isLoreOpen || isCharFolioOpen || !!activeDialogue || isStoryModalOpen;
  fpViewmodel.visible = firstPersonMode && !overlayOpen;
  if (!fpViewmodel.visible) return;

  fpViewmodelTime += dt;
  const moving = playerState.keys.w || playerState.keys.a || playerState.keys.s || playerState.keys.d;
  const stride = playerState.isSprinting ? 13.5 : 9.2;
  const bobX = moving ? Math.sin(fpViewmodelTime * stride) * 0.010 : Math.sin(fpViewmodelTime * 1.3) * 0.0015;
  const bobY = moving ? Math.abs(Math.sin(fpViewmodelTime * stride)) * 0.013 : Math.sin(fpViewmodelTime * 1.7) * 0.0022;
  const breathe = Math.sin(fpViewmodelTime * 1.55) * 0.0035;
  fpViewmodel.position.set(
    FP_VIEWMODEL_POS.x + bobX,
    FP_VIEWMODEL_POS.y - bobY + breathe,
    FP_VIEWMODEL_POS.z,
  );
  fpViewmodel.rotation.set(
    FP_VIEWMODEL_ROT.x + bobY * 0.9,
    FP_VIEWMODEL_ROT.y + bobX * 2.2,
    FP_VIEWMODEL_ROT.z + bobX * 1.4,
  );
  // Attack / defense poses driven by the same combat state machine as the rig.
  let rx = 0, ry = 0, rz = 0, px = 0, py = 0, pz = 0;
  const combat = mainChar?.combat;
  if (combat) {
    const state = combat.state;
    const p = combat.normalizedTime;

    if (state === 'Light_Attack_1' || state === 'Light_Attack_2') {
      const k = Math.sin(Math.min(1, p / 0.58) * Math.PI);
      rz = 0.72 * k;
      rx = -0.42 * k;
      ry = -0.22 * k;

      px = -0.055 * k;
      pz = 0.05 * k;
    } else if (state === 'Heavy_Combo_Finisher') {
      const wind = Math.min(1, p / 0.34);
      const strike = Math.max(0, Math.min(1, (p - 0.34) / 0.30));
      const k = p < 0.34 ? -0.55 * wind : -0.55 + 1.25 * Math.sin(strike * Math.PI * 0.5);
      rz = k;
      rx = p < 0.34 ? 0.55 * wind : 0.55 - 1.15 * Math.sin(strike * Math.PI * 0.5);
      px = p < 0.34 ? 0.03 * wind : -0.11 * Math.sin(strike * Math.PI * 0.5);
      py = p < 0.34 ? 0.02 * wind : -0.03 * Math.sin(strike * Math.PI * 0.5);

    } else if (state === 'Block_Parry') {
      const k = Math.sin(Math.min(1, p / 0.3) * Math.PI * 0.5);
      rx = 0.42 * k;
      rz = -0.30 * k;
      px = -0.035 * k;
      py = 0.03 * k;
    } else if (state === 'Cast_Illusion' || state === 'Arcane_Cast') {
      const k = Math.sin(Math.min(1, p / 0.7) * Math.PI);
      rx = -0.35 * k;

      ry = 0.35 * k;
      py = 0.05 * k;
    } else if (state === 'Dodge_Roll') {
      const k = Math.sin(Math.min(1, p / 0.6) * Math.PI);
      py = -0.12 * k;
      rx = 0.55 * k;
    } else if (state === 'Hit_Stagger') {
      const k = Math.sin(Math.min(1, p / 0.4) * Math.PI);
      rx = 0.30 * k;
      pz = 0.06 * k;
    }
  }
  const blend = 1 - Math.exp(-24 * dt);
  fpSwingRot.set(rx, ry, rz);
  fpSwingPos.set(px, py, pz);
  fpViewmodelSwing.rotation.x += (fpSwingRot.x - fpViewmodelSwing.rotation.x) * blend;

  fpViewmodelSwing.rotation.y += (fpSwingRot.y - fpViewmodelSwing.rotation.y) * blend;
  fpViewmodelSwing.rotation.z += (fpSwingRot.z - fpViewmodelSwing.rotation.z) * blend;
  fpViewmodelSwing.position.x += (fpSwingPos.x - fpViewmodelSwing.position.x) * blend;
  fpViewmodelSwing.position.y += (fpSwingPos.y - fpViewmodelSwing.position.y) * blend;
  fpViewmodelSwing.position.z += (fpSwingPos.z - fpViewmodelSwing.position.z) * blend;
}
function cycleNextWeapon(): void {
  if (!mainChar) return;
  currentWeaponIdx = (currentWeaponIdx + 1) % WEAPON_CYCLE.length;
  const nextId = WEAPON_CYCLE[currentWeaponIdx];
  const equipped = mainChar.equipWeapon(nextId);
  SoundFX.playEchoBell();
  flashMesh(playerMesh, equipped.def.trailColor, 110);
  showToast('Equipped: ' + equipped.def.name + ' (' + equipped.def.damageMultiplier + 'x Dmg)');
}
// Animation mixer for Kaelen (rigged GLB)
const playerMixer = new THREE.AnimationMixer(playerMesh);
let playerCurrentAnim = 'Idle';
let playerCurrentAction: THREE.AnimationAction | null = null;
function playPlayerAnim(name: string): void {
  if (mainChar) return; // CombatController owns the player's animation now
  if (playerCurrentAnim === name) return;
  const clip = (kaelenAnimations || []).find((c) => c.name === name);
  if (!clip) return;
  const action = playerMixer.clipAction(clip);
  if (playerCurrentAction) playerCurrentAction.fadeOut(0.15);
  action.reset().fadeIn(0.15).play();
  playerCurrentAction = action;
  playerCurrentAnim = name;
}
const idleClip = (kaelenAnimations || []).find((c) => c.name === 'Idle');
if (idleClip && !mainChar) playerMixer.clipAction(idleClip).play();
playerMesh.traverse((node) => {
  if (node instanceof THREE.Mesh) node.castShadow = true;
});
playerMesh.position.set(initialSpawn.x, PLAYER_VISUAL_Y, initialSpawn.z);
engine.scene.add(playerMesh);
firstPersonMode = true;
engine.activeCamera = engine.perspectiveCamera;
playerMesh.visible = false;
document.body.classList.add('first-person');
updateCrosshairVisibility();
const playerLight = new THREE.PointLight(0xffd7a1, 1.5, 9);
playerLight.position.set(0, 0.6, 0);
playerMesh.add(playerLight);
// Controls
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  tryParry();
});
canvas.addEventListener('mousedown', (e) => {
  SoundFX.ensureInit();

  SoundFX.startAmbientMusic();
  audioManager.ensureStarted();
  if (e.button === 2) {
    tryParry();
  } else if (e.button === 0) {
    tryAttack();
  } else if (e.button === 1) {
    toggleFirstPerson();
  }
});
// First-person mouse look: click the canvas to capture the pointer.

canvas.addEventListener('click', () => {

  if (!firstPersonMode) return;

  if (document.pointerLockElement === canvas) return;

  try {

    const request = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;

    if (request && typeof request.catch === 'function') request.catch(() => { });
  } catch {

    // Pointer lock is unavailable (headless browsers, embedded frames).

  }

});

document.addEventListener('mousemove', (e) => {

  if (!firstPersonMode || document.pointerLockElement !== canvas) return;

  fpYaw = applyMouseLookYaw(fpYaw, e.movementX, 0.0022);
  fpPitch = THREE.MathUtils.clamp(fpPitch - e.movementY * 0.0022, -FP_MAX_PITCH, FP_MAX_PITCH);
});
document.addEventListener('pointerlockchange', () => {
  // Leaving pointer lock (Esc) must not leave stale keys held down.
  if (document.pointerLockElement !== canvas) {
    playerState.keys.w = playerState.keys.a = playerState.keys.s = playerState.keys.d = false;
  }
});
window.addEventListener('keydown', (e) => {
  SoundFX.ensureInit();
  SoundFX.startAmbientMusic();
  audioManager.ensureStarted();
  const k = e.key.toLowerCase();
  // If story focal modal is open, handle choice shortcuts 1/2 and Escape
  if (isStoryModalOpen) {
    if (k === 'escape') {
      closeStoryFocalModal();
      return;
    }
    if (activeStoryModalSceneId && !storyDirector.isRoomResolved(activeStoryModalSceneId)) {
      if (k === '1') {
        resolveRoomStoryChoice(activeStoryModalSceneId, 'A');
        return;
      }
      if (k === '2') {
        resolveRoomStoryChoice(activeStoryModalSceneId, 'B');
        return;
      }
    }
    return;
  }

  // If dialogue is open, handle choice numbers and escape
  if (activeDialogue) {
    if (k >= '1' && k <= '6') {
      const idx = parseInt(k, 10) - 1;
      const btns = dialogueChoices?.querySelectorAll('.dialogue-choice-btn');
      if (btns && btns[idx]) (btns[idx] as HTMLButtonElement).click();
      return;

    }

  }

  // Cascading Escape Key: Closes topmost open modal or toggles Pause Menu

  if (k === 'escape') {

    if (puzzlePanel) {

      closePuzzlePanel();

      return;

    }

    if (isEndingModalOpen) {

      closeEndingModal();

      return;

    }

    if (isStoryModalOpen) {

      closeStoryFocalModal();

      return;

    }

    if (activeDialogue) {

      closeDialogue();

      return;

    }

    if (isLoreOpen) {

      closeLore();

      return;

    }

    if (isCraftingOpen) {

      toggleCrafting();

      return;

    }

    if (isLoreCodexOpen) {

      toggleLoreCodex();

      return;

    }

    if (isMapOpen) {
      toggleMap();

      return;

    }

    if (isInventoryOpen) {

      toggleInventory();

      return;

    }

    if (isQuestLogOpen) {
      toggleQuestLog();

      return;

    }

    if (isCharFolioOpen) {

      toggleCharacterFolio();

      return;

    }

    togglePause();

    return;
  }

  // Inventory toggle

  if (k === 'i' || k === 'tab') {

    e.preventDefault();

    toggleInventory();

    return;

  }

  // Drink portable Veil Tonic ([H])
  if (k === 'h' && !activeDialogue && !isPaused && !isInventoryOpen && !isQuestLogOpen && !isMapOpen && !isLoreOpen && !isCharFolioOpen && !isStoryModalOpen) {
    e.preventDefault();
    useVeilTonic();
    return;
  }

  // Lore Codex toggle ([L])

  if (k === 'l') {

    e.preventDefault();

    toggleLoreCodex();

    return;

  }

  // Retrocausal rewind ([B]) - Relativity Cloister

  if (k === 'b' && currentSceneId.startsWith('RS')) {

    e.preventDefault();

    if (rewindCooldown > 0) { showToast('Rewind on cooldown'); return; }

    if (positionHistory.length < 2) { showToast('No rewind point available'); return; }

    // Find position ~3 seconds ago

    const now = performance.now();

    const target = positionHistory.find((p) => now - p.t >= 3000) || positionHistory[0];

    if (target) {

      playerState.x = target.x;

      playerState.z = target.z;

      playerMesh.position.set(target.x, PLAYER_VISUAL_Y, target.z);

      physics.teleportPlayer({ x: target.x, y: PLAYER_CAPSULE_Y, z: target.z });

      engine.cameraRig.setTarget(target.x, 0, target.z);

      rewindCooldown = 10;

      SoundFX.playEchoBell();

      cameraShake = 0.2;

      showToast('Retrocausal Rewind: Position Reverted');

      positionHistory.length = 0;

    }

    return;

  }

  // Cartography Map toggle ([M])

  if (k === 'm') {

    toggleMap();

    return;

  }

  // Auto-battler toggle ([P])

  if (k === 'p') {

    e.preventDefault();

    toggleAutoBattler();

    return;

  }

  // First-person toggle ([Z])

  if (k === 'z') {

    e.preventDefault();

    toggleFirstPerson();

    return;

  }

  if (k === 't') {

    e.preventDefault();

    cycleNextWeapon();

    return;

  }

  // Movement keys

  if (k === 'w' || k === 'arrowup') playerState.keys.w = true;

  if (k === 's' || k === 'arrowdown') playerState.keys.s = true;

  if (k === 'a' || k === 'arrowleft') playerState.keys.a = true;

  if (k === 'd' || k === 'arrowright') playerState.keys.d = true;

  if (e.key === 'Shift') playerState.keys.shift = true;

  // Actions

  if (e.repeat) return;

  if (k === ' ') tryAttack();

  if (k === 'x') tryParry();

  if (k === 'e') interact();

  // Quality cycling is Shift+Q so plain Q stays the Truth Lens relic.

  if (k === 'q' && e.shiftKey) quality.cycle();

  // Distraction decoy moved off [T] (which cycles weapons) onto [G].

  if (k === 'g') throwDistraction();

  // Crafting in Alchemy Labs ([K]); otherwise toggle Character & Relics Folio ([K]).

  if (k === 'k') {
    e.preventDefault();
    if (currentSceneId === 'AL1' || currentSceneId === 'AL2' || currentSceneId === 'AL3') {
      toggleCrafting();
    } else {
      toggleCharacterFolio();
    }
    return;
  }

  // Relic: Truth Lens ([Q] hold)

  if (k === 'q' && !truthLensActive) {

    truthLensActive = true;

    awardConviction('rationalism', 1, `truth-lens:${currentSceneId}`);

    truthLensOverlay?.classList.add('active');

    SoundFX.startTruthLensHum();

    playerLight.color.setHex(0xa855f7);

    playerLight.intensity = 2.6;
    playerLight.distance = getTruthLensRadius();

    showToast('Truth Lens Activated: Ethereal Resonance');

  }

  // Relic: Echo Bell ([F] tap)

  if (k === 'f') {

    SoundFX.playEchoBell();

    cameraShake = 0.08;

    triggerEchoBellRing(playerMesh.position);
    const echoBonus = progressionSystem.getDerivedBonuses().echoBellStunBonus;
    for (const g of activeGuards) {
      if (g.state === 'dead' || g.sceneId !== currentSceneId) continue;
      const d = Math.hypot(g.mesh.position.x - playerState.x, g.mesh.position.z - playerState.z);
      if (d <= 8.5) {
        if (g.isGuarding) {
          g.isGuarding = false;
          g.guardTimer = 0;
          g.poise = Math.max(0, (g.poise ?? 45) - 35);
          questRuntime.recordGuardBreak();
          qaGuardBreaks++;
          spawnDamagePopup(g.mesh.position, 'ECHO SHATTER!', true);
          flashMesh(g.mesh, 0x38bdf8, 120);
        }
        if (echoBonus > 0) {
          g.hp -= echoBonus;
          g.isStunned = true;
          g.stunTimer = Math.max(g.stunTimer ?? 0, 2.0);
          spawnDamagePopup(g.mesh.position, `-${echoBonus} HP (RESONANCE!)`, true);
          if (g.hp <= 0) handleEnemyDeath(g, true);
        }
      }
    }
    checkAchievements();

    showToast('Echo Bell: Resonance Pulse Dispatched');

  }

  // Spells & Stealth Keys

  if (e.key === 'Control') playerState.keys.ctrl = true;

  if (!e.repeat) {

    if (k === 'r' || k === '1') castMirrorDecoy();

    if (k === 'c') castShadowStep();

    if (k === 'v') castGlassDart();

  }

  // Quest Log / Journal ([J])

  if (k === 'j') {

    toggleQuestLog();
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();

  if (k === 'w' || k === 'arrowup') playerState.keys.w = false;

  if (k === 's' || k === 'arrowdown') playerState.keys.s = false;

  if (k === 'a' || k === 'arrowleft') playerState.keys.a = false;

  if (k === 'd' || k === 'arrowright') playerState.keys.d = false;

  if (e.key === 'Shift') playerState.keys.shift = false;

  if (e.key === 'Control') playerState.keys.ctrl = false;

  // Relic: Truth Lens release

  if (k === 'q' && truthLensActive) {

    truthLensActive = false;

    truthLensOverlay?.classList.remove('active');
    SoundFX.stopTruthLensHum();

    playerLight.color.setHex(0xfef08a);
    playerLight.intensity = 1.8;
    playerLight.distance = 9;

  }
});

window.addEventListener('blur', () => {

  playerState.keys = { w: false, a: false, s: false, d: false, shift: false, ctrl: false };

  if (truthLensActive) {

    truthLensActive = false;

    truthLensOverlay?.classList.remove('active');

    SoundFX.stopTruthLensHum();

    playerLight.color.setHex(0xfef08a);

    playerLight.intensity = 1.8;
    playerLight.distance = 9;

  }

});

GlobalEventBus.on('ZONE_ENTER', (data) => console.log(`Entering zone: ${data.zoneId}`));

GlobalEventBus.emit('ZONE_ENTER', { zoneId: 'outer', spawnTile: [0, 3] });

// Title screen gate. "New Game" reloads with a one-shot session flag so the

// boot below starts a clean run instead of restoring the autosave that the

// previous boot just wrote (which used to make fresh profiles unstartable).

const NEW_RUN_FLAG = 'veilkeep.newrun';

const startingNewRun = sessionStorage.getItem(NEW_RUN_FLAG) === '1';

if (startingNewRun) {

  sessionStorage.removeItem(NEW_RUN_FLAG);

  localStorage.removeItem('veilkeep.save.v1');

  localStorage.removeItem('veilkeep.origin.v1');

}

// ---------- URL-driven autoplay boot (?autoplay=1&speed=4&mode=full_campaign) ----------

const autoplayParams = new URLSearchParams(location.search);

const autoplayQueryValue = (autoplayParams.get('autoplay') ?? '').toLowerCase();

const autoplayRequested = autoplayQueryValue === '1' || autoplayQueryValue === 'true' || autoplayQueryValue === 'yes';

const autobattleQueryValue = (autoplayParams.get('autobattle') ?? '').toLowerCase();

const autobattleRequested = autobattleQueryValue === '1' || autobattleQueryValue === 'true' || autobattleQueryValue === 'yes';

function autoplayQuerySpeed(): number {

  const raw = Number(autoplayParams.get('speed') ?? '1');

  return Number.isFinite(raw) && raw > 0 ? raw : 1;

}

function autoplayQueryMode(): AutoplayMode {

  const raw = (autoplayParams.get('mode') ?? 'full_campaign') as AutoplayMode;

  const allowed: AutoplayMode[] = ['mvp_slice', 'full_campaign', 'pacifist_shadowhand', 'all_quests'];

  return allowed.includes(raw) ? raw : 'full_campaign';

}

const hadSaveAtBoot = !!localStorage.getItem('veilkeep.save.v1') || !!localStorage.getItem('veilkeep.origin.v1');

let dismissTitleScreen: (() => void) | null = null;

const titlePromise = new Promise<void>((resolve) => {

  const screen = document.getElementById('title-screen');

  const newBtn = document.getElementById('title-new-game');

  const contBtn = document.getElementById('title-continue');

  const dismissTitle = (): void => {

    if (screen) screen.style.display = 'none';

    resolve();

  };
  dismissTitleScreen = dismissTitle;

  if (newBtn) newBtn.addEventListener('click', () => {

    sessionStorage.setItem(NEW_RUN_FLAG, '1');

    location.reload();

  });

  if (contBtn) contBtn.addEventListener('click', dismissTitle);

  if (startingNewRun || autoplayRequested || autobattleRequested) dismissTitle();

  else if (!hadSaveAtBoot && contBtn) contBtn.style.display = 'none';

});

// Boot from checkpoint if present, otherwise start at S00.

const saved = localStorage.getItem('veilkeep.save.v1');

let resumed = false;

let restoredFromSave = false;

if (saved) {

  try {

    const data = JSON.parse(saved) as {

      scene: SceneId;

      pos: number[];

      inventory: string[];

      moons?: number;

      economy?: Partial<EconomySnapshot>;

      puzzles: string[];

      abilities: string[];

      discovered?: SceneId[];

      convictions?: Partial<Record<ConvictionAxis, number>>;

      convictionAwards?: string[];

      origin?: string;

      originTraits?: string[];

      stats?: Record<string, number>;

      flags?: Record<string, boolean | number>;

      quests?: string[];
      questRuntime?: ReturnType<typeof questRuntime.serialize>;
      storyChronicle?: Partial<StoryDirectorSnapshot>;
      tutorial?: Partial<TutorialSnapshot>;
      progression?: Partial<ProgressionSnapshot>;
      loot?: Partial<LootSnapshot>;
      questChains?: Partial<QuestChainSnapshot>;
      worldState?: Partial<WorldStateSnapshot>;
    };

    data.inventory.forEach((i) => inventory.add(i));

    data.puzzles.forEach((p) => solvedPuzzles.add(p));

    data.abilities.forEach((a) => abilities.add(a));

    if (data.convictions) Object.assign(convictions, data.convictions);

    if (data.convictionAwards) data.convictionAwards.forEach((reason) => convictionAwards.add(reason));

    if (data.discovered) data.discovered.forEach((d) => discoveredScenes.add(d));

    if (data.stats) Object.assign(stats, data.stats);

    if (data.tutorial) tutorialDirector.restore(data.tutorial);
    if (data.progression) progressionSystem.restore(data.progression);
    if (data.loot) lootSystem.restore(data.loot);
    if (data.questChains) questChainManager.restore(data.questChains);
    if (data.worldState) worldState.restore(data.worldState);

    if (data.economy || typeof data.moons === 'number') {

      townEconomy.restore(data.economy, data.moons);

      playerHP = Math.min(playerHP, getPlayerMaxHp());

      updateMoonsHud();
      updateHUD();

    }

    if (data.flags) playerOrigin.flags = { ...data.flags };

    if (data.originTraits) playerOrigin.traits = [...data.originTraits];

    if (data.origin) playerOrigin.id = data.origin;

    if (data.questRuntime) questRuntime.restore(data.questRuntime);

    if (data.storyChronicle) storyDirector.restore(data.storyChronicle);

    syncTutorialUi();
    restoredFromSave = true;

    if (sceneById.has(data.scene)) {

      loadScene(data.scene, { x: data.pos[0], y: data.pos[1], z: data.pos[2] });

      resumed = true;

    }

  } catch {

    localStorage.removeItem('veilkeep.save.v1');

  }

}

if (!resumed) loadScene('S00', initialSpawn);

const savedOrigin = localStorage.getItem('veilkeep.origin.v1');

titlePromise.then(() => {

  const bootEngine = (): void => {

    // Face the courtyard gate on a fresh boot/continue. The old default yaw

    // pointed at the south parapet, so the first thing a new player saw was a

    // blank wall instead of the brambles and the objective.

    playerMesh.rotation.y = Math.PI;

    if (firstPersonMode) {

      fpYaw = Math.PI;

      fpPitch = -0.06;

    }

    engine.start();

    console.log('VEILKEEP slice running: WASD move, Space attack, E interact, M cartography map. Progress autosaves on transitions.');

    if (autoplayRequested) startAutoplayFromQuery();

    if (autobattleRequested) toggleAutoBattler(true);

  };

  if (savedOrigin) {

    applyOrigin(savedOrigin, !restoredFromSave);

    bootEngine();

    return;

  }

  if (autoplayRequested || autobattleRequested) {

    // Hands-free boot: no human is present to choose an origin.

    applyOrigin('ORIGIN_ALCHEMIST');

    bootEngine();

    return;

  }

  showOriginSelector().then((origin) => {

    applyOrigin(origin);

    bootEngine();

  });

});

// Touch / mobile controls

function setupTouchControls(): void {

  const joystick = document.getElementById('joystick');

  const knob = document.getElementById('joystick-knob');

  const buttons = document.querySelectorAll<HTMLButtonElement>('#action-buttons button');

  if (!joystick || !knob) return;

  let activeTouchId: number | null = null;

  let center = { x: 0, y: 0 };

  const radius = 55;

  function updateKeysFromVector(dx: number, dy: number): void {

    playerState.keys.w = dy < -0.35;

    playerState.keys.s = dy > 0.35;

    playerState.keys.a = dx < -0.35;

    playerState.keys.d = dx > 0.35;

  }

  joystick.addEventListener('touchstart', (e) => {

    if (activeTouchId !== null) return;

    const t = e.changedTouches[0];
    activeTouchId = t.identifier;
    const rect = joystick.getBoundingClientRect();
    center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    e.preventDefault();
  }, { passive: false });
  joystick.addEventListener('touchmove', (e) => {
    if (activeTouchId === null) return;

    const t = Array.from(e.changedTouches).find((touch) => touch.identifier === activeTouchId);

    if (!t) return;

    let dx = t.clientX - center.x;

    let dy = t.clientY - center.y;

    const len = Math.hypot(dx, dy);
    if (len > radius) { dx = (dx / len) * radius; dy = (dy / len) * radius; }

    knob.style.left = `calc(50% + ${dx}px)`;

    knob.style.top = `calc(50% + ${dy}px)`;

    updateKeysFromVector(dx / radius, dy / radius);

    e.preventDefault();

  }, { passive: false });

  const resetJoystick = (): void => {

    activeTouchId = null;

    knob.style.left = '50%';

    knob.style.top = '50%';

    playerState.keys.w = false;

    playerState.keys.a = false;

    playerState.keys.s = false;

    playerState.keys.d = false;

  };

  joystick.addEventListener('touchend', resetJoystick, { passive: false });

  joystick.addEventListener('touchcancel', resetJoystick, { passive: false });

  buttons.forEach((btn) => {

    const key = btn.dataset.key || '';

    const dispatch = (type: 'keydown' | 'keyup') => {

      const k = key === ' ' ? ' ' : key.toLowerCase();

      window.dispatchEvent(new KeyboardEvent(type, { key: k, code: k === ' ' ? 'Space' : k.toUpperCase() }));

    };

    btn.addEventListener('touchstart', (e) => { dispatch('keydown'); e.preventDefault(); }, { passive: false });

    btn.addEventListener('touchend', () => dispatch('keyup'), { passive: false });

  });

}

setupTouchControls();

// Manual save slots in the pause menu

function createSaveSlots(): void {

  const pauseBody = document.querySelector('.pause-body');

  if (!pauseBody) return;

  const section = document.createElement('div');

  section.style.cssText = 'margin-top:14px;border-top:1px solid rgba(212,175,55,.3);padding-top:12px;';

  section.innerHTML = '<div style="font-size:12px;color:#94a3b8;margin-bottom:8px;">Manual Save Slots</div>';

  for (let i = 1; i <= 3; i++) {

    const row = document.createElement('div');

    row.style.cssText = 'display:flex;gap:8px;margin-bottom:8px;';

    const saveBtn = document.createElement('button');

    saveBtn.className = 'pause-btn';

    saveBtn.textContent = `Save Slot ${i}`;

    saveBtn.addEventListener('click', () => {

      const data = {

        scene: currentSceneId,

        pos: [playerState.x, 0.6, playerState.z],

        inventory: [...inventory],

        puzzles: [...solvedPuzzles],

        abilities: [...abilities],

        origin: playerOrigin.id,

        stats,

      };

      localStorage.setItem(`veilkeep.save.slot${i}`, JSON.stringify(data));

      showToast(`Saved to Slot ${i}`);

    });

    const loadBtn = document.createElement('button');

    loadBtn.className = 'pause-btn';

    loadBtn.textContent = `Load Slot ${i}`;

    loadBtn.addEventListener('click', () => {

      const raw = localStorage.getItem(`veilkeep.save.slot${i}`);

      if (!raw) { showToast(`Slot ${i} empty`); return; }

      try {

        const data = JSON.parse(raw) as { scene: SceneId; pos: number[]; inventory: string[]; puzzles: string[]; abilities: string[]; origin: string; stats: typeof stats };

        inventory.clear();

        data.inventory.forEach((item) => inventory.add(item));

        solvedPuzzles.clear();

        data.puzzles.forEach((puzzle) => solvedPuzzles.add(puzzle));

        abilities.clear();

        data.abilities.forEach((ability) => abilities.add(ability));

        Object.assign(stats, data.stats);

        playerOrigin.id = data.origin;

        loadScene(data.scene, { x: data.pos[0], y: data.pos[1], z: data.pos[2] });

        togglePause(false);

        showToast(`Loaded Slot ${i}`);

      } catch {

        showToast('Load failed');

      }

    });

    row.appendChild(saveBtn);

    row.appendChild(loadBtn);

    section.appendChild(row);

  }

  pauseBody.appendChild(section);

}

createSaveSlots();

document.getElementById('craft-close-btn')?.addEventListener('click', () => toggleCrafting());

// Lightweight debug hook for smoke tests and future MCP inspection.

/** One-call snapshot for automated QA (Playwright, MCP, WebView probes). */

function getDiagnostics(): {

  currentSceneId: SceneId;

  playerPos: { x: number; y: number; z: number };

  fps: number;

  drawCalls: number;

  triangles: number;

  geometries: number;

  textures: number;

  activeQuests: string[];

  completedQuests: string[];

  consoleErrors: string[];

} {

  return {

    currentSceneId,

    playerPos: { x: playerState.x, y: playerMesh.position.y, z: playerState.z },

    fps: quality.currentFps,

    drawCalls: engine.renderer.info.render.calls,

    triangles: engine.renderer.info.render.triangles,

    geometries: engine.renderer.info.memory.geometries,

    textures: engine.renderer.info.memory.textures,

    activeQuests: questLog.active,

    completedQuests: questLog.completed,

    consoleErrors: [...runtimeErrors],

  };

}

(window as unknown as { __veilkeep: unknown }).__veilkeep = {

  // Scene identity + live Three.js objects for visual verification.

  get scene() { return currentSceneId; },

  get sceneId() { return currentSceneId; },

  get sceneName() { return sceneById.get(currentSceneId)?.name ?? ''; },

  threeScene: engine.scene,

  renderer: engine.renderer,

  engine,

  get camera() { return engine.activeCamera; },

  player: playerMesh,

  // Deterministic game state.

  playerState,

  stats,

  playerOrigin,

  inventory,

  solvedPuzzles,

  abilities,

  discoveredScenes,

  questLog,

  convictions,

  questRuntime,

  origins: [],

  traits: [],

  encounters: [],

  // Deterministic controls.

  loadScene,

  getDiagnostics,

  awardConviction,

  toggleMap,

  toggleFirstPerson,

  get firstPersonMode() { return firstPersonMode; },

  get firstPerson() { return firstPersonMode; },

  get isFirstPerson() { return firstPersonMode; },

  setFirstPerson: (v: boolean) => toggleFirstPerson(v),

  /** Live combat + viewmodel state for playtest instrumentation. */

  get combat() {

    const c = mainChar?.combat;

    return c ? { state: c.state, normalizedTime: c.normalizedTime, busy: c.busy, hitboxActive: c.hitboxActive } : null;

  },

  get autoInput() { return { x: autoInput.x, z: autoInput.z }; },

  get autoPath() { return autoPath.map((p) => ({ x: p.x, z: p.z })); },

  get fpViewmodel() { return fpViewmodel; },

  get weaponTrailVisible() { return engine.scene.getObjectByName('WeaponTrailRibbon')?.visible ?? null; },

  spawnDamagePopup,

  quality,

  physics,

  audioManager,

  exits: FORTRESS_EXITS,

  qa: {

    sceneIds: () => [...sceneById.keys()],

    spawnFor: (id: string) => sceneSpawn(id as SceneId),

    boundsFor: (id: string) => sceneById.get(id as SceneId)?.bounds ?? null,

    teleport: (x: number, z: number, y = PLAYER_CAPSULE_Y) => {
      const matchDoor = (exits[currentSceneId] ?? []).find((d) => Math.hypot(d.x - x, d.z - z) < 0.6);

      const target = matchDoor ? getEffectiveDoorPos(currentSceneId, matchDoor) : { x, z };

      physics.teleportPlayer({ x: target.x, y, z: target.z });

      playerState.x = target.x;

      playerState.z = target.z;

      playerMesh.position.set(target.x, y, target.z);

      exitCooldown = 0;

    },

    refreshColliders: () => {

      refreshRoomColliders();

    },

    stepPhysics: (ticks: number) => {

      let pos = physics.movePlayer(0, 0);

      for (let i = 1; i < ticks; i++) pos = physics.movePlayer(0, 0);

      return { x: pos.x, y: pos.y, z: pos.z };

    },

    setHealth: (hp: number) => {

      playerHP = Math.max(0, Math.min(getPlayerMaxHp(), hp));
      updateHUD();

    },

    clearExitCooldown: () => {

      exitCooldown = 0;

    },
    // ---------- Quest, puzzle, origin and encounter verification ----------
    health: () => playerHP,
    maxHealth: () => getPlayerMaxHp(),
    moons: () => townEconomy.moons,
    setMoons: (value: number) => { const next = townEconomy.setMoons(value); updateMoonsHud(); return next; },
    economy: () => townEconomy.summary(),
    useTonic: () => useVeilTonic(),
    getStats: () => ({ ...stats }),

    setStats: (next: Record<string, number>) => {

      Object.assign(stats, next);

      return { ...stats };
    },
    getOrigin: () => ({ ...playerOrigin, traits: [...playerOrigin.traits], flags: { ...playerOrigin.flags } }),
    getFlags: () => ({ ...playerOrigin.flags }),
    applyOrigin: (id: string) => {
      applyOrigin(id);
      return { ...stats };
    },
    applyTraits: (ids: string[]) => applyTraits(ids),

    resetStats: () => {

      resetStats();

      return { ...stats };

    },

    puzzles: () => questRuntime.puzzles(),

    puzzleAt: (sceneId: string, x: number, z: number) => questRuntime.puzzleAt(sceneId, x, z),

    attemptPuzzle: (puzzleId: string, method: string) => {
      const res = questRuntime.attempt(puzzleId, method);
      if (res.ok) awardPuzzleEconomy(puzzleId);
      return res;
    },

    rotateMirror: (degrees: number) => questRuntime.rotateMirror(degrees),

    mirrorAngle: () => questRuntime.mirrorAngle,

    resetMirror: () => questRuntime.resetMirror(),

    interactLever: (puzzleId: string, leverId: string) => questRuntime.interactLever(puzzleId, leverId),

    collectPickup: (id: string) => {
      const res = questRuntime.collectPickup(id);
      if (res.ok) syncActiveRoomLocks();
      return res;
    },
    collectShard: (id: string) => questRuntime.collectShard(id),
    memoryShards: () => questRuntime.memoryShards,
    memoryShardCount: () => questRuntime.memoryShardCount,
    encounters: () => questRuntime.encounters(),
    resolveEncounter: (encounterId: string, approach: 'lethal' | 'non-lethal', method?: string) =>
      questRuntime.resolve(encounterId, approach, method),
    encounterResult: (encounterId: string) => questRuntime.encounterResult(encounterId),
    kills: () => questRuntime.kills,

    humanKills: () => questRuntime.humanKills,
    achievements: () => questRuntime.achievements,
    hasAchievement: (id: string) => questRuntime.hasAchievement(id),

    setSkill: (name: string, level: number) => questRuntime.setSkill(name, level),

    setFlag: (id: string, value: boolean | number) => questRuntime.setFlag(id, value),

    flag: (id: string) => questRuntime.flag(id),

    completeQuest: (id: string) => questRuntime.completeQuest(id),

    getConvictions: () => ({ ...convictions }),

    awardConviction: (axis: 'empathy' | 'rationalism' | 'solipsism', amount = 1, reason = '') => {

      awardConviction(axis, amount, reason);

      return { ...convictions };

    },

    getQuestLog: () => ({ objectives: questLog.objectives, active: questLog.active, completed: questLog.completed }),

    serializeRuntime: () => { },

    restoreRuntime: (data: ReturnType<typeof questRuntime.serialize>) => {

      questRuntime.restore(data);

      return {};

    },

    skillLevel: (name: string) => questRuntime.skillLevel(name),

    triggerSteamJam: (sceneId = 'GH1', x = 0, z = -2) => questRuntime.triggerSteamJam(sceneId, x, z),

    clearSteamJam: () => questRuntime.clearSteamJam(),

    steamJam: () => questRuntime.steamJam,

    hazardDamageAt: (sceneId: string, x: number, z: number) => questRuntime.hazardDamageAt(sceneId, x, z),

    portcullisPassable: () => questRuntime.portcullisPassable,

    completedQuests: () => questLog.completed,

    isQuestComplete: (id: string) => questLog.completed.includes(id),

    openPuzzlePanel: (puzzleId: string) => openPuzzlePanel(puzzleId),

    closePuzzlePanel: () => closePuzzlePanel(),

    saveNow: () => saveCheckpoint(),

    clearSave: () => {

      localStorage.removeItem('veilkeep.save.v1');

      localStorage.removeItem('veilkeep.origin.v1');

    },

    defeatCaptain: () => {

      const resolution = questRuntime.resolve('ENC_GH3_CAPTAIN', 'lethal');

      abilities.add('ABILITY_WALL_LEAP');

      inventory.add('ITEM_GATEHOUSE_KEY');

      questRuntime.completeQuest('Q_GATEKEEPER_DOUBT');

      if (captain && currentSceneId === 'GH3') {

        const px = captain.mesh.position.x;

        const pz = captain.mesh.position.z + 1.0;

        physics.teleportPlayer({ x: px, y: PLAYER_CAPSULE_Y, z: pz });

        playerState.x = px;

        playerState.z = pz;

        playerMesh.position.set(px, PLAYER_VISUAL_Y, pz);

        captain.hp = 0;

        tryAttack();

      }

      syncActiveRoomLocks();

      saveCheckpoint();

      return resolution;

    },

    resetRun: (originId = 'ORIGIN_ALCHEMIST') => {

      qaParriesLanded = 0;
      qaGuardBreaks = 0;
      qaDodgesTriggered = 0;
      qaMinEngageDist = null;

      inventory.clear();

      abilities.clear();

      solvedPuzzles.clear();

      discoveredScenes.clear();

      discoveredScenes.add('S00');

      convictions.empathy = 0;

      convictions.rationalism = 0;

      convictions.solipsism = 0;

      convictionAwards.clear();

      questRuntime.reset();

      storyDirector.reset();

      tutorialDirector.reset();
      progressionSystem.reset();
      lootSystem.reset();
      questChainManager.reset();
      worldState.reset();
      spawnedWr1Residents.clear();
      for (const mounted of mountedChestsById.values()) {
        if (mounted.lid) mounted.lid.rotation.x = 0;
        mounted.group.visible = !mounted.spec.hiddenUntilLens;
        if (mounted.revealLight) mounted.revealLight.visible = false;
      }
      syncTutorialUi();

      closeStoryFocalModal();
      hideStoryBanner();

      for (const entry of roomStoryFocalProps.values()) {
        entry.resolved = false;
        entry.pointLight.intensity = 0.9;
      }

      if (activeDialogue) closeDialogue();

      closePuzzlePanel();

      playerOrigin.id = '';

      playerOrigin.traits = [];

      playerOrigin.flags = {};

      playerOrigin.tag = '';

      playerOrigin.staggerBonus = 0;

      playerOrigin.socialDisguise = false;

      playerOrigin.cursePenaltyReduction = 0;

      townEconomy.reset();

      playerHP = getPlayerMaxHp();

      updateMoonsHud();

      resetStats();

      applyOrigin(originId);

      loadScene('S00', sceneSpawn('S00'));

      saveCheckpoint();

      return { origin: originId, stats: { ...stats } };

    },

    showEnding: (type?: string) => {

      openEndingModal();

      if (type) renderEndingEpilogue(type);

    },

    closeEnding: () => {

      isEndingModalOpen = false;

      if (endingModal) endingModal.style.display = 'none';

    },

    isEndingOpen: () => isEndingModalOpen,

    story: () => storyDirector.getProgress(),

    storyScript: (sceneId?: string) => storyDirector.getScript(sceneId ?? currentSceneId),

    triggerStoryProp: (choice: 'A' | 'B' = 'A') => resolveRoomStoryChoice(currentSceneId, choice),

    advanceStoryTime: (seconds: number) => {
      const fired = storyDirector.tick(seconds);
      for (const beat of fired) dispatchStoryBeat(beat);
      return { fired, progress: storyDirector.getProgress() };
    },

    tutorial: () => tutorialDirector.getProgress(),

    skipTutorial: () => {
      tutorialDirector.skipAll();
      syncTutorialUi();
    },

    progression: () => progressionSystem.getSummary(),

    grantXp: (n: number) => awardPlayerXp(n, 'qa'),

    spendAttribute: (stat: AttributeKey) => {
      const res = progressionSystem.spendAttribute(stat);
      if (res.ok) {
        if (stat in stats) stats[stat as keyof typeof stats] += 1;
        playerHP = Math.min(getPlayerMaxHp(), playerHP + (stat === 'VIT' ? 8 : 0));
        updateHUD();
        if (isCharFolioOpen) renderCharacterFolio();
      }
      return res;
    },

    unlockTalent: (id: TalentId) => {
      const res = progressionSystem.unlockTalent(id);
      if (res.ok) {
        updateHUD();
        if (isCharFolioOpen) renderCharacterFolio();
      }
      return res;
    },

    loot: () => ({
      equipped: lootSystem.getEquipped(),
      owned: lootSystem.getOwnedEquipment(),
      bonuses: lootSystem.getEquipmentBonuses(),
    }),

    openChest: (chestId: string) => triggerChestOpen(chestId),

    questChains: () => ({
      active: questChainManager.getActiveQuests(),
      board: questChainManager.getAvailableBoardQuests(),
      completed: questChainManager.getCompletedQuests(),
    }),

    worldState: () => ({
      act: worldState.getAct(),
      veilFracture: worldState.getVeilFracture(),
      residents: worldState.getTownResidents(),
      skyMood: worldState.getSkyMood(),
    }),

    controlMode: () => movementControlStyle,

    setControlMode: (mode: MovementControlStyle) => {
      movementControlStyle = mode === 'isometric' ? 'isometric' : 'cardinal';
      localStorage.setItem('veilkeep.controlStyle', movementControlStyle);
      syncControlStyleButton();
      return movementControlStyle;
    },

    entryGrace: () => roomEntryGraceTimer,

    clearEntryGrace: () => { roomEntryGraceTimer = 0; },

    enemyStates: () =>
      activeGuards
        .filter((g) => g.sceneId === currentSceneId)
        .map((g) => ({
          sceneId: g.sceneId,
          hp: g.hp,
          maxHp: g.maxHp,
          poise: g.poise ?? 0,
          awareness: g.awareness ?? 'unaware',
          state: g.state,
          isGuarding: !!g.isGuarding,
          x: g.mesh.position.x,
          z: g.mesh.position.z,
        })),

    canTalkTo: (x: number, z: number, maxDist = 2.6) => checkNpcTalkAccess(x, z, maxDist),

    propColliders: () => getRoomPropColliders(currentSceneId),

    frontWallsState: () => {
      let fullVisible = false;
      let cutawayVisible = false;
      activeGroup?.traverse((n) => {
        if (n.name?.startsWith('PerimeterWalls_FrontFull_')) fullVisible = fullVisible || n.visible;
        if (n.name?.startsWith('PerimeterWalls_FrontCutaway_')) cutawayVisible = cutawayVisible || n.visible;
      });
      return { fullVisible, cutawayVisible, firstPersonMode };
    },

    combatMetrics: () => ({
      parriesLanded: qaParriesLanded,
      guardBreaks: qaGuardBreaks,
      dodgesTriggered: qaDodgesTriggered,
      minEngageDist: qaMinEngageDist,
    }),

  },

  auto: {

    get enabled() { return autoEnabled || autoplayController.running; },

    get status() { return autoplayController.running ? (autoplayController.paused ? 'paused' : 'running') : autoStatus; },

    get scene() { return currentSceneId; },

    get goal() { return autoplayController.running ? (autoplayController.getStatus().currentGoal ?? '') : autoGoalId; },

    get task() { return autoTaskId; },

    get visited() { return [...autoVisited]; },

    get visitedCount() { return autoVisited.size; },

    get cleared() { return [...autoCleared]; },

    get tasksDone() { return completedTaskCount(autoProgress()); },

    get totalTasks() { return TOTAL_TASKS; },

    get route() { return [...autoRoute]; },

    get error() { return autoplayController.running ? (autoplayController.getStatus().lastError ?? '') : autoLastError; },

    get nudges() { return autoNudges; },

    get dialogue() { return activeDialogue ? { ...activeDialogue } : null; },

    toggle: (force?: boolean) => {
      if (force === false && autoplayController.running) autoplayController.stop();
      else if (force === undefined && autoplayController.running) { autoplayController.stop(); return; }
      toggleAutoBattler(force);
    },

    enable: () => {
      if (autoplayController.running) autoplayController.stop();
      toggleAutoBattler(true);
    },

    disable: () => {
      if (autoplayController.running) autoplayController.stop();
      toggleAutoBattler(false);
    },

  },

};

// ---------- Phase 2: deterministic full-game autoplay host ----------

/**

 * Adapter that lets `AutoplayController` drive the real game. Everything here

 * is a thin mapping onto systems that already exist, so the controller stays

 * unit-testable and there is exactly one movement authority.

 */

/**

 * Fires a traversal brand. The fortress implements wall-leap / air-dash /

 * gravity-inversion / mirror-phase as gated room interactions, so triggering a

 * brand means performing that interaction from the current position.

 */

function castMovementBrand(brand: string): boolean {

  if (!abilities.has(brand)) return false;

  const entry = ITEM_LORE_DATABASE[brand];

  const label = entry?.name ?? brand.replace(/^ABILITY_/, '').replace(/_/g, ' ').toLowerCase();

  showToast(`Autoplay traversal: ${label}`);

  SoundFX.playShadowStep();

  cameraShake = 0.12;

  interact(true);
  return true;
}
const AUTO_TALENT_PRIORITY: readonly TalentId[] = [
  'riposte_edge',
  'armor_breaker',
  'resonant_bell',
  'crimson_finisher',
  'deep_lens',
  'throat_cutter',
  'phantom_evasion',
  'silent_stride',
  'gilded_hand',
];
const AUTO_STAT_ROTATION: readonly AttributeKey[] = ['STR', 'VIT', 'AGI', 'INT', 'LCK', 'CHA'];
let autoStatIndex = 0;
let autoCombatSkillCooldown = 0;

function autoEnsureOriginSelected(): void {
  const originBtn = document.querySelector<HTMLElement>('#origin-selector [data-origin], [data-origin], #origin-selector button');
  if (originBtn) {
    originBtn.click();
    return;
  }
  const cards = Array.from(document.querySelectorAll<HTMLElement>('div, button')).filter(
    (el) => el.textContent?.includes('Dockside Pit-Cutthroat') || el.textContent?.includes('Gutter-Alchemist'),
  );
  if (cards.length > 0) {
    cards[cards.length - 1].click();
    return;
  }
  if (!playerOrigin.id) {
    applyOrigin('ORIGIN_ALCHEMIST');
  }
}

function autoSpendProgressionPoints(): void {
  const summary = progressionSystem.getSummary();
  let changed = false;
  while (progressionSystem.getSummary().attributePoints > 0) {
    const stat = AUTO_STAT_ROTATION[autoStatIndex % AUTO_STAT_ROTATION.length];
    autoStatIndex++;
    const res = progressionSystem.spendAttribute(stat);
    if (!res.ok) break;
    stats[stat] = (stats[stat] ?? 10) + 1;
    changed = true;
  }
  if (progressionSystem.getSummary().talentPoints > 0) {
    for (const talentId of AUTO_TALENT_PRIORITY) {
      if (progressionSystem.getSummary().talentPoints <= 0) break;
      if (progressionSystem.hasTalent(talentId)) continue;
      const res = progressionSystem.unlockTalent(talentId);
      if (res.ok) changed = true;
    }
  }
  if (changed) {
    playerHP = Math.min(getPlayerMaxHp(), playerHP + 12);
    updateHUD();
    if (isCharFolioOpen) renderCharacterFolio();
  }
  void summary;
}

const autoplayHost: AutoplayHost = {

  getSceneId: () => currentSceneId,
  getPosition: () => ({ x: playerState.x, y: playerMesh.position.y, z: playerState.z }),
  getState: () => autoProgress(),
  getObstacles: () => autoObstacles(),

  planRoute: (from, to) =>

    planRoute(from, to, FORTRESS_EXITS, (door) =>

      doorRequirementsMet(door.requires ?? [], inventory, solvedPuzzles, abilities)),

  doorAt: (sceneId, to) => {

    const door = (FORTRESS_EXITS[sceneId] ?? []).find((d) => d.to === to);
    if (door) autoExitTarget = to as SceneId;

    return door ? getEffectiveDoorPos(sceneId, door) : null;

  },

  getBounds: () => {

    const { hw, hh } = getRoomHalfExtents(currentSceneId);

    return { minX: -hw + 0.15, maxX: hw - 0.15, minZ: -hh + 0.15, maxZ: hh - 0.15 };

  },

  sceneExists: (id) => sceneById.has(id as SceneId),

  setInput: (x, z) => { autoInput = { x, z }; },

  getInput: () => ({ x: autoInput.x, z: autoInput.z }),

  navigate: (x, z, radius, dt) => autoNavigate(x, z, radius, dt),

  interact: () => interact(true),

  solveOpenPuzzle: () => autoSolveOpenPuzzle(),

  dismissBlockingModal: () => {
    let dismissed = false;
    const titleScreen = document.getElementById('title-screen');
    if (titleScreen && titleScreen.style.display !== 'none') {
      dismissTitleScreen?.();
      titleScreen.style.display = 'none';
      dismissed = true;
    }
    if (
      isPaused ||
      isMapOpen ||
      isQuestLogOpen ||
      isCharFolioOpen ||
      isInventoryOpen ||
      isLoreOpen ||
      isStoryModalOpen ||
      isCraftingOpen ||
      isLoreCodexOpen ||
      isEndingModalOpen
    ) {
      closeAllModals();
      dismissed = true;
    }
    return dismissed;
  },

  isExitCooldownActive: () => exitCooldown > 0,

  attack: () => tryAttack(),

  parry: () => {
    if (parryTimer > 0) return false;
    tryParry();
    return parryTimer > 0;
  },

  dodge: () => {
    if (!mainChar || mainChar.combat.isDodging || mainChar.combat.dodgeCooldownTimer > 0) return false;
    // Dodge toward room center / away from walls so the 3.4m roll never wedges in a perimeter corner.
    const toCenterLen = Math.hypot(-playerState.x, -playerState.z) || 1;
    const dodgeX = -playerState.x / toCenterLen;
    const dodgeZ = -playerState.z / toCenterLen;
    const started = mainChar.combat.pressDodge(dodgeX, dodgeZ);
    if (started) {
      qaDodgesTriggered++;
      SoundFX.playShadowStep();
      SoundFX.playDodgeRoll();
      mainChar.combatParticles?.spawnDodgeDust(playerMesh.position, { x: dodgeX, y: 0, z: dodgeZ });
    }
    return started;
  },

  breakGuard: () => {
    const now = performance.now();
    if (now < autoCombatSkillCooldown) return false;
    autoCombatSkillCooldown = now + 900;
    SoundFX.playEchoBell();
    cameraShake = 0.08;
    triggerEchoBellRing(playerMesh.position);
    const echoBonus = Math.max(15, progressionSystem.getDerivedBonuses().echoBellStunBonus);
    let brokeAny = false;
    for (const g of activeGuards) {
      if (g.state === 'dead' || g.sceneId !== currentSceneId) continue;
      const d = Math.hypot(g.mesh.position.x - playerState.x, g.mesh.position.z - playerState.z);
      if (d <= 6.5) {
        if (g.isGuarding) {
          g.isGuarding = false;
          g.guardTimer = 0;
          g.poise = Math.max(0, (g.poise ?? 45) - 40);
          questRuntime.recordGuardBreak();
          qaGuardBreaks++;
          spawnDamagePopup(g.mesh.position, 'ECHO SHATTER!', true);
          flashMesh(g.mesh, 0x38bdf8, 120);
          brokeAny = true;
        }
        g.hp -= echoBonus;
        g.isStunned = true;
        g.stunTimer = Math.max(g.stunTimer ?? 0, 1.8);
        if (g.hp <= 0) handleEnemyDeath(g, true);
      }
    }
    checkAchievements();
    return brokeAny;
  },

  castCombatSkill: () => {
    if (playerHP < getPlayerMaxHp() * 0.55 && townEconomy.tonics > 0) {
      if (useVeilTonic()) return true;
    }
    const now = performance.now();
    if (now < autoCombatSkillCooldown) return false;
    autoCombatSkillCooldown = now + 1400;
    if (mainChar && !mainChar.combat.busy) {
      mainChar.combat.setAimYaw(playerMesh.rotation.y);
      mainChar.combat.pressAttack('heavy');
      return true;
    }
    return false;
  },

  faceTarget: (tx, tz, dt) => {
    const dx = tx - playerState.x;
    const dz = tz - playerState.z;
    if (Math.hypot(dx, dz) < 0.05) return;
    const targetYaw = Math.atan2(dx, dz);
    playerMesh.rotation.y = stepSmoothYaw(playerMesh.rotation.y, targetYaw, dt, 14);
    if (firstPersonMode) {
      fpYaw = stepSmoothYaw(fpYaw, targetYaw, dt, 14);
      fpPitch = stepSmoothYaw(fpPitch, -0.06, dt, 10);
    }
  },

  spendProgression: () => {
    autoEnsureOriginSelected();
    autoSpendProgressionPoints();
    checkAchievements();
  },

  findUnopenedChest: () => {
    const entry = findNearbyUnopenedChest(currentSceneId, playerState.x, playerState.z, 3.2, false);
    if (!entry) return null;
    const cx = entry.spec.position[0];
    const cz = entry.spec.position[2];
    return {
      x: cx,
      z: cz,
      distance: Math.hypot(cx - playerState.x, cz - playerState.z),
    };
  },

  nearestGuard: () => {

    const guard = autoNearestGuard();

    if (!guard) return null;

    return {

      x: guard.mesh.position.x,

      z: guard.mesh.position.z,

      distance: Math.hypot(guard.mesh.position.x - playerState.x, guard.mesh.position.z - playerState.z),
      hp: guard.hp,
      maxHp: guard.maxHp,
      isGuarding: !!guard.isGuarding,
      isStunned: !!guard.isStunned,
      telegraphKind: guard.telegraphKind ?? null,
      windupTimer: guard.windupTimer ?? 0,
      isBossOrElite:
        !!guard.captain ||
        !!guard.isWraith ||
        guard.combatKind === 'vaelor' ||
        guard.combatKind === 'tree_guardian' ||
        guard.combatKind === 'executioner',
    };

  },

  hasDialogue: () => !!activeDialogue,

  isInputBlocked: () => isPaused || isInventoryOpen || isQuestLogOpen || isMapOpen || isLoreOpen || isCharFolioOpen || isStoryModalOpen || !!activeDialogue || !!(mainChar && mainChar.combat && mainChar.combat.busy),

  advanceDialogue: (dt) => autoDialogueTick(dt),

  castMovementBrand: (brand) => castMovementBrand(brand),

  isEndingOpen: () => isEndingModalOpen,

  showEnding: () => openEndingModal(),

  closeEnding: () => {

    isEndingModalOpen = false;

    if (endingModal) endingModal.style.display = 'none';

  },

  markCleared: (sceneId) => autoCleared.add(sceneId as SceneId),

  markVisited: (sceneId) => { autoVisited.add(sceneId as SceneId); },

  probeClearance: (from, to) => physics.probeClearance(from, to),

  nudge: () => {
    const durationMs = Math.max(70, Math.round(450 / Math.max(1, autoplaySpeedScale)));
    autoNudgeUntil = performance.now() + durationMs;

    autoPath = [];

    autoPathTarget = null;

    autoRepathTimer = 0;

  },

  setSpeedMultiplier: (multiplier) => { autoplaySpeedScale = multiplier; },

  onLifecycleChange: (running) => {
    isAutoplayControllerRunning = running;
    if (running) {
      autoEnsureOriginSelected();
      autoSpendProgressionPoints();
      if (autoEnabled) toggleAutoBattler(false);
    } else {
      autoExitTarget = null;
      autoInput = { x: 0, z: 0 };
    }
    syncAutoplayButton();
    syncTutorialUi();
    autoUpdateHud();
  },

  toast: (message) => showToast(message),

  questState: () => ({ active: questLog.active, completed: questLog.completed, total: questObjectives().length }),

};

const autoplayController = new AutoplayController(autoplayHost);

(window as unknown as { __veilkeep: { autoplay: AutoplayController } }).__veilkeep.autoplay = autoplayController;

// ---------- HUD toggle (🤖 Autoplay) ----------

const autoplayButton = document.getElementById('autoplay-toggle');

function syncAutoplayButton(): void {

  if (!autoplayButton) return;
  const running = autoplayController.running;
  autoplayButton.classList.toggle('active', running);
  autoplayButton.textContent = running ? '⏹ Autoplay' : '🤖 Autoplay';

  autoplayButton.title = running

    ? `Autoplay ${autoplayController.modeName} @ ${autoplayController.speed}x — click to stop`

    : 'Play the game hands-free';

}

autoplayButton?.addEventListener('click', () => {

  if (autoplayController.running) autoplayController.stop();

  else autoplayController.start({ mode: autoplayQueryMode(), speedMultiplier: autoplayQuerySpeed() });

  syncAutoplayButton();

});

setInterval(syncAutoplayButton, 500);

/** Boot path for `?autoplay=1&speed=4&mode=full_campaign`. */

function startAutoplayFromQuery(): void {

  const started = autoplayController.start({

    mode: autoplayQueryMode(),

    speedMultiplier: autoplayQuerySpeed(),
  });

  if (!started) console.warn('[autoplay] could not start from URL query');

  syncAutoplayButton();

}

syncAutoplayButton();
