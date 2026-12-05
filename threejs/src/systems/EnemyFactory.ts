import * as THREE from 'three';

/**
 * Grounding & Y-Offset Utility (`snapObjectToFloor`)
 * Fixes the bug where `box.min.y` was subtracted blindly or sampled after keyframe transforms:
 * 1. Resets any skinned mesh skeleton to rest pose before sampling bounds.
 * 2. Computes accurate world-space bounding box (`Box3.setFromObject`).
 * 3. Aligns the bottom-most vertex strictly to `floorY` (0.0m by default),
 *    adding `hoverHeight` ONLY when `floating === true`.
 */
export function snapObjectToFloor(
  object: THREE.Object3D,
  floorY: number = 0,
  floating: boolean = false,
  hoverHeight: number = 0
): number {
  const safeFloorY = Number.isFinite(floorY) ? floorY : 0;
  const safeHover = floating && Number.isFinite(hoverHeight) ? hoverHeight : 0;

  object.traverse((child) => {
    const skinned = child as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh && skinned.skeleton) {
      skinned.skeleton.pose();
    }
  });

  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const targetMinY = safeFloorY + safeHover;
  if (box.isEmpty() || !Number.isFinite(box.min.y) || !Number.isFinite(object.position.y)) {
    object.position.y = targetMinY;
    object.updateMatrixWorld(true);
    return object.position.y;
  }

  const bottomOffsetFromOrigin = box.min.y - object.position.y;
  const nextY = targetMinY - bottomOffsetFromOrigin;
  object.position.y = Number.isFinite(nextY) ? nextY : targetMinY;
  object.updateMatrixWorld(true);
  return object.position.y;
}

let sharedContactShadowTexture: THREE.CanvasTexture | null = null;
let sharedContactShadowMaterial: THREE.MeshBasicMaterial | null = null;
const sharedContactShadowGeometries = new Map<number, THREE.CircleGeometry>();

function getSharedContactShadowTexture(): THREE.CanvasTexture | null {
  if (sharedContactShadowTexture) return sharedContactShadowTexture;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(5, 8, 16, 0.58)');
  gradient.addColorStop(0.55, 'rgba(5, 8, 16, 0.28)');
  gradient.addColorStop(1, 'rgba(5, 8, 16, 0.0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.userData.sharedResource = true;
  texture.needsUpdate = true;
  sharedContactShadowTexture = texture;
  return texture;
}

function getSharedContactShadowMaterial(): THREE.MeshBasicMaterial {
  if (sharedContactShadowMaterial) return sharedContactShadowMaterial;

  const texture = getSharedContactShadowTexture();
  const material = texture
    ? new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
      })
    : new THREE.MeshBasicMaterial({
        color: 0x050810,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });

  material.userData.sharedResource = true;
  sharedContactShadowMaterial = material;
  return material;
}

function getSharedContactShadowGeometry(radius: number): THREE.CircleGeometry {
  const key = Math.round(radius * 1000) / 1000;
  const cached = sharedContactShadowGeometries.get(key);
  if (cached) return cached;

  const geometry = new THREE.CircleGeometry(radius, 24);
  geometry.rotateX(-Math.PI / 2);
  geometry.userData.sharedResource = true;
  sharedContactShadowGeometries.set(key, geometry);
  return geometry;
}

/**
 * Creates a grounded radial contact shadow disc for characters and NPCs.
 * Shares cached texture, material, and geometry tagged with `sharedResource = true`
 * so `MeshBatcher` never merges or disposes them.
 */
export function createContactShadow(radius = 0.55): THREE.Mesh {
  const geometry = getSharedContactShadowGeometry(radius);
  const material = getSharedContactShadowMaterial();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'CharacterContactShadow';
  mesh.position.set(0, 0.028, 0);
  mesh.renderOrder = 2;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData.dynamic = true;
  mesh.userData.sharedResource = true;
  // Exclude the ground-plane shadow disc from Box3.setFromObject character bounds
  // so floating enemies retain their hoverHeight bounds and grounded XZ bounds stay tight.
  (mesh as THREE.Mesh & { boundingBox?: THREE.Box3 }).boundingBox = new THREE.Box3();
  return mesh;
}

export type EnemyArchetype =
  | 'sentinel'
  | 'lantern_archer'
  | 'mirror_wraith'
  | 'iron_stalker'
  | 'heavy_executioner';

export interface EnemySpawnConfig {
  encounterId: string;
  sceneId: string;
  modelId: string;
  name: string;
  position: [number, number, number];
  level: number;
  baseHp: number;
  baseArmor: number;
  baseDamage: number;
  basePoise: number;
  isBoss?: boolean;
  floating?: boolean;
  hoverHeight?: number;
  archetype?: EnemyArchetype;
}

export interface EnemyHandle {
  encounterId: string;
  sceneId: string;
  modelId: string;
  name: string;
  archetype: EnemyArchetype;
  group: THREE.Group;
  level: number;
  hp: number;
  maxHp: number;
  armorRating: number;
  baseDamage: number;
  poise: number;
  maxPoise: number;
  xpReward: number;
  moonReward: number;
  preferredRange: number;
  rangedShotCooldown: number;
  lastRangedShotAt?: number;
  bossPhase: 1 | 2 | 3;
  isBoss: boolean;
  floating: boolean;
  baseGroundY: number;
  hoverHeight: number;
  dead: boolean;
  isStunned: boolean;
  stunTimer: number;
  attackState: 'idle' | 'windup' | 'active_swing' | 'recovery';
  attackType: 'light_parriable' | 'heavy_unblockable' | 'aoe_nova';
  stateTimer: number;
  telegraphRing: THREE.Mesh;
  update: (dt: number, playerPos: THREE.Vector3) => void;
  takeDamage: (rawDamage: number, poiseDamage: number, isCounterHit?: boolean) => {
    finalDamage: number;
    guardBroken: boolean;
    phaseTransitioned: boolean;
    newPhase: 1 | 2 | 3;
  };
  onParried?: () => boolean;
  playDeath: () => void;
}

interface ArchetypeProfile {
  scale: number;
  bodyColor: number;
  accentColor: number;
  trimColor: number;
  telegraphLightColor: number;
  hpMult: number;
  poiseMult: number;
  dmgMult: number;
  armorBonus: number;
  walkSpeed: number;
  lightWindup: number;
  heavyWindup: number;
  heavyChance: number;
  attackRange: number;
  preferredRange: number;
  minRange: number;
  maxRange: number;
  chaseRange: number;
  rangedShotCooldown: number;
  recoveryBase: number;
  xpReward: number;
  moonReward: number;
  defaultFloating: boolean;
}

const ARCHETYPE_PROFILES: Record<EnemyArchetype, ArchetypeProfile> = {
  sentinel: {
    scale: 1.0,
    bodyColor: 0x475569,
    accentColor: 0x94a3b8,
    trimColor: 0xd97706,
    telegraphLightColor: 0xfacc15,
    hpMult: 1.0,
    poiseMult: 1.0,
    dmgMult: 1.0,
    armorBonus: 0,
    walkSpeed: 2.1,
    lightWindup: 0.65,
    heavyWindup: 0.85,
    heavyChance: 0.35,
    attackRange: 3.2,
    preferredRange: 2.2,
    minRange: 0,
    maxRange: 2.4,
    chaseRange: 14.0,
    rangedShotCooldown: 0,
    recoveryBase: 1.35,
    xpReward: 25,
    moonReward: 8,
    defaultFloating: false,
  },
  lantern_archer: {
    scale: 0.98,
    bodyColor: 0x1e3a5f,
    accentColor: 0xb45309,
    trimColor: 0x22d3ee,
    telegraphLightColor: 0x22d3ee,
    hpMult: 0.85,
    poiseMult: 0.75,
    dmgMult: 1.0,
    armorBonus: 0,
    walkSpeed: 2.0,
    lightWindup: 0.75,
    heavyWindup: 0.9,
    heavyChance: 0.15,
    attackRange: 11.0,
    preferredRange: 6.25,
    minRange: 3.5,
    maxRange: 8.5,
    chaseRange: 16.0,
    rangedShotCooldown: 1.8,
    recoveryBase: 1.8,
    xpReward: 30,
    moonReward: 10,
    defaultFloating: false,
  },
  mirror_wraith: {
    scale: 1.04,
    bodyColor: 0x7e22ce,
    accentColor: 0xc084fc,
    trimColor: 0xa855f7,
    telegraphLightColor: 0xc084fc,
    hpMult: 0.95,
    poiseMult: 0.85,
    dmgMult: 1.1,
    armorBonus: 0,
    walkSpeed: 2.85,
    lightWindup: 0.58,
    heavyWindup: 0.82,
    heavyChance: 0.3,
    attackRange: 3.4,
    preferredRange: 2.6,
    minRange: 0,
    maxRange: 2.4,
    chaseRange: 15.0,
    rangedShotCooldown: 0,
    recoveryBase: 1.05,
    xpReward: 40,
    moonReward: 14,
    defaultFloating: true,
  },
  iron_stalker: {
    scale: 0.94,
    bodyColor: 0x334155,
    accentColor: 0xb45309,
    trimColor: 0xf59e0b,
    telegraphLightColor: 0xfacc15,
    hpMult: 0.85,
    poiseMult: 0.8,
    dmgMult: 0.95,
    armorBonus: 4,
    walkSpeed: 3.1,
    lightWindup: 0.45,
    heavyWindup: 0.72,
    heavyChance: 0.25,
    attackRange: 3.0,
    preferredRange: 1.9,
    minRange: 0,
    maxRange: 2.1,
    chaseRange: 15.0,
    rangedShotCooldown: 0,
    recoveryBase: 0.85,
    xpReward: 28,
    moonReward: 9,
    defaultFloating: false,
  },
  heavy_executioner: {
    scale: 1.22,
    bodyColor: 0x1e293b,
    accentColor: 0x78350f,
    trimColor: 0x991b1b,
    telegraphLightColor: 0xfacc15,
    hpMult: 1.45,
    poiseMult: 1.6,
    dmgMult: 1.25,
    armorBonus: 20,
    walkSpeed: 1.75,
    lightWindup: 0.72,
    heavyWindup: 0.95,
    heavyChance: 0.8,
    attackRange: 3.6,
    preferredRange: 2.4,
    minRange: 0,
    maxRange: 2.6,
    chaseRange: 14.0,
    rangedShotCooldown: 0,
    recoveryBase: 1.55,
    xpReward: 55,
    moonReward: 18,
    defaultFloating: false,
  },
};

function attachArchetypeSilhouette(
  group: THREE.Group,
  archetype: EnemyArchetype,
  scale: number,
  bodyMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial,
  isBoss: boolean,
  torsoY: number,
  headY: number
): void {
  if (archetype === 'sentinel' || isBoss) {
    // Brass keep helm crest & sculpted offhand buckler with raised boss
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08 * scale, 0.16 * scale, 0.32 * scale), trimMat);
    crest.position.set(0, (headY + 0.19) * scale, -0.01 * scale);
    crest.castShadow = true;

    const bucklerGroup = new THREE.Group();
    bucklerGroup.position.set(-0.36 * scale, (torsoY + 0.12) * scale, 0.14 * scale);
    const bucklerPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24 * scale, 0.24 * scale, 0.05 * scale, 14),
      trimMat
    );
    bucklerPlate.rotation.z = Math.PI / 2;
    bucklerPlate.castShadow = true;
    const bucklerBoss = new THREE.Mesh(new THREE.SphereGeometry(0.075 * scale, 10, 8), accentMat);
    bucklerBoss.position.set(-0.03 * scale, 0, 0);
    bucklerGroup.add(bucklerPlate, bucklerBoss);
    group.add(crest, bucklerGroup);
  }

  if (archetype === 'lantern_archer') {
    // Pointed marksman hood & glowing cyan starlight lantern on back/offhand
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.21 * scale, 0.32 * scale, 8), bodyMat);
    hood.position.set(0, (headY + 0.21) * scale, -0.03 * scale);
    hood.rotation.x = -0.12;
    hood.castShadow = true;

    const lanternFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * scale, 0.1 * scale, 0.22 * scale, 6), accentMat);
    lanternFrame.position.set(-0.34 * scale, (torsoY + 0.26) * scale, -0.18 * scale);
    lanternFrame.castShadow = true;

    const lanternCoreMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const lanternCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.085 * scale, 0), lanternCoreMat);
    lanternCore.position.set(-0.34 * scale, (torsoY + 0.26) * scale, -0.18 * scale);

    const crossbowBar = new THREE.Mesh(new THREE.BoxGeometry(0.52 * scale, 0.055 * scale, 0.075 * scale), accentMat);
    crossbowBar.position.set(0.36 * scale, (torsoY + 0.22) * scale, 0.42 * scale);
    group.add(hood, lanternFrame, lanternCore, crossbowBar);
  } else if (archetype === 'mirror_wraith') {
    // Amethyst shard crown & spectral floating mantle
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: 0xa855f7,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.5,
    });
    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.16 * scale, 0), crownMat);
    crown.position.set(0, (headY + 0.26) * scale, 0);

    const mantle = new THREE.Mesh(new THREE.ConeGeometry(0.42 * scale, 0.6 * scale, 10), bodyMat);
    mantle.position.set(0, 0.62 * scale, 0);
    group.add(crown, mantle);
  } else if (archetype === 'iron_stalker') {
    // Dorsal clockwork boiler gear & offhand claw
    const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.19 * scale, 0.19 * scale, 0.1 * scale, 12), trimMat);
    gear.rotation.z = Math.PI / 2;
    gear.position.set(0, (torsoY + 0.16) * scale, -0.24 * scale);

    const offhandClaw = new THREE.Mesh(new THREE.ConeGeometry(0.055 * scale, 0.52 * scale, 4), trimMat);
    offhandClaw.position.set(-0.4 * scale, (torsoY + 0.1) * scale, 0.24 * scale);
    offhandClaw.rotation.x = Math.PI / 3;
    group.add(gear, offhandClaw);
  } else if (archetype === 'heavy_executioner') {
    // Broad layered shoulder pauldrons & horned helm crest
    const leftPauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.2 * scale, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      accentMat
    );
    leftPauldron.position.set(-0.4 * scale, (torsoY + 0.28) * scale, 0);
    leftPauldron.castShadow = true;

    const rightPauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.2 * scale, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      accentMat
    );
    rightPauldron.position.set(0.4 * scale, (torsoY + 0.28) * scale, 0);
    rightPauldron.castShadow = true;

    const helmBar = new THREE.Mesh(new THREE.BoxGeometry(0.38 * scale, 0.075 * scale, 0.28 * scale), trimMat);
    helmBar.position.set(0, (headY + 0.14) * scale, 0.02 * scale);
    group.add(leftPauldron, rightPauldron, helmBar);
  }
}

function buildSculptedLeg(
  side: -1 | 1,
  stanceX: number,
  bootHeight: number,
  scale: number,
  bodyMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial
): THREE.Group {
  const leg = new THREE.Group();
  leg.position.set(side * stanceX * scale, bootHeight * scale, 0);

  const soleHeight = 0.075;
  const sole = new THREE.Mesh(
    new THREE.BoxGeometry(0.135 * scale, soleHeight * scale, 0.21 * scale),
    bodyMat
  );
  sole.position.set(0, (-bootHeight + soleHeight * 0.5) * scale, 0.03 * scale);
  sole.castShadow = true;

  const greaveHeight = Math.max(0.14, bootHeight - soleHeight);
  const greave = new THREE.Mesh(
    new THREE.CylinderGeometry(0.066 * scale, 0.08 * scale, greaveHeight * scale, 10),
    accentMat
  );
  greave.position.set(0, (-greaveHeight * 0.5) * scale, 0);
  greave.castShadow = true;

  const cuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09 * scale, 0.078 * scale, 0.07 * scale, 10),
    trimMat
  );
  cuff.position.set(0, (-bootHeight * 0.36) * scale, 0);
  cuff.castShadow = true;

  const kneeGuard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.074 * scale, 0.066 * scale, 0.08 * scale, 8),
    trimMat
  );
  kneeGuard.scale.z = 0.72;
  kneeGuard.position.set(0, -0.045 * scale, 0.045 * scale);
  kneeGuard.castShadow = true;

  leg.add(sole, greave, cuff, kneeGuard);
  return leg;
}

export class EnemyFactory {
  public static spawnEnemy(
    scene: THREE.Scene | null,
    config: EnemySpawnConfig,
    playerLevel: number = 1,
    difficultyScale: { hpMult: number; dmgMult: number } = { hpMult: 1.0, dmgMult: 1.0 }
  ): EnemyHandle {
    const group = new THREE.Group();
    group.name = `enemy_${config.encounterId}`;

    const archetype: EnemyArchetype = config.archetype ?? 'sentinel';
    const profile = ARCHETYPE_PROFILES[archetype];

    // Build articulated Victorian Gothic Steampunk studio rig
    const isBoss = Boolean(config.isBoss);
    const scale = isBoss ? 1.25 : profile.scale;
    const floating = config.floating ?? profile.defaultFloating;

    const bodyColor = isBoss ? 0x5b21b6 : floating && archetype === 'sentinel' ? 0x0284c7 : profile.bodyColor;
    const accentColor = isBoss ? 0xf59e0b : profile.accentColor;

    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: archetype === 'mirror_wraith' ? 0.25 : 0.45,
      metalness: archetype === 'mirror_wraith' ? 0.2 : 0.4,
      transparent: archetype === 'mirror_wraith',
      opacity: archetype === 'mirror_wraith' ? 0.72 : 1.0,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.3,
      metalness: 0.7,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: profile.trimColor,
      roughness: 0.3,
      metalness: 0.75,
      emissive: archetype === 'mirror_wraith' ? 0x7e22ce : 0x000000,
      emissiveIntensity: archetype === 'mirror_wraith' ? 0.45 : 0,
    });
    const visorColor =
      archetype === 'mirror_wraith' || isBoss
        ? 0xc084fc
        : archetype === 'lantern_archer'
          ? 0x22d3ee
          : 0xfbbf24;
    const visorEmissive =
      archetype === 'mirror_wraith' || isBoss
        ? 0xa855f7
        : archetype === 'lantern_archer'
          ? 0x06b6d4
          : 0xf59e0b;
    const visorEyeMat = new THREE.MeshStandardMaterial({
      color: visorColor,
      emissive: visorEmissive,
      emissiveIntensity: 1.8,
      roughness: 0.15,
    });
    const darkFaceMat =
      archetype === 'mirror_wraith'
        ? bodyMat
        : new THREE.MeshStandardMaterial({
            color: 0x111827,
            roughness: 0.6,
            metalness: 0.35,
          });

    const isStalker = archetype === 'iron_stalker';
    const isExecutioner = archetype === 'heavy_executioner';
    const stanceX = isStalker ? 0.22 : 0.15;
    const bootHeight = isStalker ? 0.34 : 0.48;
    const chestTopR = isExecutioner ? 0.29 : isStalker ? 0.27 : 0.24;
    const chestBotR = isExecutioner ? 0.34 : 0.29;
    const torsoHeight = isStalker ? 0.52 : 0.68;
    const torsoY = isStalker ? 0.58 : 0.82;
    const headY = isStalker ? 1.0 : 1.34;
    const baseTorsoY = torsoY * scale;
    const baseHeadY = headY * scale;

    // 1. Boots & Greaves
    const leftBoot = buildSculptedLeg(-1, stanceX, bootHeight, scale, bodyMat, accentMat, trimMat);
    const rightBoot = buildSculptedLeg(1, stanceX, bootHeight, scale, bodyMat, accentMat, trimMat);

    // 2. Torso & Greatcoat
    const torso = new THREE.Group();
    torso.position.set(0, baseTorsoY, 0);

    const coatChest = new THREE.Mesh(
      new THREE.CylinderGeometry(chestTopR * scale, chestBotR * scale, torsoHeight * scale, 12),
      bodyMat
    );
    coatChest.scale.z = 0.72;
    coatChest.castShadow = true;

    const shoulderMantle = new THREE.Mesh(
      new THREE.CylinderGeometry((chestTopR + 0.04) * scale, (chestTopR + 0.085) * scale, 0.13 * scale, 12),
      accentMat
    );
    shoulderMantle.scale.z = 0.76;
    shoulderMantle.position.set(0, (torsoHeight * 0.38) * scale, 0);
    shoulderMantle.castShadow = true;

    const leftLapel = new THREE.Mesh(
      new THREE.BoxGeometry(0.075 * scale, (torsoHeight * 0.54) * scale, 0.04 * scale),
      accentMat
    );
    leftLapel.position.set(-0.095 * scale, (torsoHeight * 0.08) * scale, (chestBotR * 0.66) * scale);
    leftLapel.rotation.z = 0.2;

    const rightLapel = new THREE.Mesh(
      new THREE.BoxGeometry(0.075 * scale, (torsoHeight * 0.54) * scale, 0.04 * scale),
      accentMat
    );
    rightLapel.position.set(0.095 * scale, (torsoHeight * 0.08) * scale, (chestBotR * 0.66) * scale);
    rightLapel.rotation.z = -0.2;

    const waistBelt = new THREE.Mesh(
      new THREE.CylinderGeometry((chestBotR + 0.01) * scale, (chestBotR + 0.015) * scale, 0.075 * scale, 12),
      accentMat
    );
    waistBelt.scale.z = 0.74;
    waistBelt.position.set(0, (-torsoHeight * 0.34) * scale, 0);

    const beltClasp = new THREE.Mesh(
      new THREE.BoxGeometry(0.11 * scale, 0.09 * scale, 0.055 * scale),
      trimMat
    );
    beltClasp.position.set(0, (-torsoHeight * 0.34) * scale, (chestBotR * 0.74 + 0.01) * scale);

    const coatTail = new THREE.Group();
    coatTail.position.set(0, (-torsoHeight * 0.36) * scale, (-chestBotR * 0.52) * scale);
    coatTail.rotation.x = 0.24;
    const coatTailLen = isStalker ? 0.22 : 0.34;
    const leftCoatPanel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1 * scale, 0.15 * scale, coatTailLen * scale, 8),
      bodyMat
    );
    leftCoatPanel.scale.z = 0.22;
    leftCoatPanel.position.set(-0.105 * scale, (-coatTailLen * 0.5) * scale, 0);
    leftCoatPanel.rotation.z = 0.08;
    leftCoatPanel.castShadow = true;

    const rightCoatPanel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1 * scale, 0.15 * scale, coatTailLen * scale, 8),
      bodyMat
    );
    rightCoatPanel.scale.z = 0.22;
    rightCoatPanel.position.set(0.105 * scale, (-coatTailLen * 0.5) * scale, 0);
    rightCoatPanel.rotation.z = -0.08;
    rightCoatPanel.castShadow = true;
    coatTail.add(leftCoatPanel, rightCoatPanel);

    torso.add(coatChest, shoulderMantle, leftLapel, rightLapel, waistBelt, beltClasp, coatTail);

    // 3. Head & Hood / Visored Helm
    const head = new THREE.Group();
    head.position.set(0, baseHeadY, 0);

    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.138 * scale, 14, 12), darkFaceMat);
    headSphere.castShadow = true;

    const cowlCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18 * scale, 0.23 * scale, 0.11 * scale, 12),
      bodyMat
    );
    cowlCollar.position.set(0, -0.095 * scale, -0.01 * scale);
    cowlCollar.rotation.x = 0.16;
    cowlCollar.castShadow = true;

    const helmBrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145 * scale, 0.175 * scale, 0.105 * scale, 12),
      accentMat
    );
    helmBrim.position.set(0, 0.055 * scale, 0.01 * scale);
    helmBrim.rotation.x = 0.14;
    helmBrim.castShadow = true;

    const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.052 * scale, 0.02 * scale, 0.028 * scale), visorEyeMat);
    leftEye.position.set(-0.052 * scale, 0.006 * scale, 0.128 * scale);
    leftEye.rotation.y = -0.22;
    leftEye.rotation.z = 0.16;

    const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.052 * scale, 0.02 * scale, 0.028 * scale), visorEyeMat);
    rightEye.position.set(0.052 * scale, 0.006 * scale, 0.128 * scale);
    rightEye.rotation.y = 0.22;
    rightEye.rotation.z = -0.16;

    head.add(headSphere, cowlCollar, helmBrim, leftEye, rightEye);

    // 4. Articulated Weapon Arm
    const weaponArm = new THREE.Group();
    weaponArm.position.set((chestTopR + 0.11) * scale, (torsoY + 0.24) * scale, 0);

    const pauldronCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.122 * scale, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      accentMat
    );
    pauldronCap.position.set(0, 0.02 * scale, 0);
    pauldronCap.castShadow = true;

    const pauldronRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.124 * scale, 0.128 * scale, 0.028 * scale, 10),
      trimMat
    );
    pauldronRim.position.set(0, 0.015 * scale, 0);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052 * scale, 0.046 * scale, 0.22 * scale, 8),
      bodyMat
    );
    upperArm.position.set(0, -0.11 * scale, 0.03 * scale);
    upperArm.castShadow = true;

    const gauntlet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06 * scale, 0.048 * scale, 0.24 * scale, 8),
      accentMat
    );
    gauntlet.position.set(0, -0.22 * scale, 0.13 * scale);
    gauntlet.rotation.x = -0.68;
    gauntlet.castShadow = true;

    const weaponGroup = new THREE.Group();
    weaponGroup.position.set(0, -0.25 * scale, 0.25 * scale);
    weaponGroup.rotation.x = Math.PI / 4;

    const hilt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022 * scale, 0.026 * scale, 0.2 * scale, 8),
      bodyMat
    );
    hilt.position.set(0, -0.08 * scale, 0);

    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.034 * scale, 8, 6), trimMat);
    pommel.position.set(0, -0.19 * scale, 0);

    const crossguard = new THREE.Mesh(
      new THREE.BoxGeometry(0.22 * scale, 0.034 * scale, 0.062 * scale),
      trimMat
    );
    crossguard.position.set(0, 0.025 * scale, 0);
    weaponGroup.add(hilt, pommel, crossguard);

    if (archetype === 'lantern_archer') {
      const stock = new THREE.Mesh(
        new THREE.BoxGeometry(0.055 * scale, 0.42 * scale, 0.07 * scale),
        bodyMat
      );
      stock.position.set(0, 0.22 * scale, 0);
      stock.castShadow = true;
      const prod = new THREE.Mesh(
        new THREE.BoxGeometry(0.44 * scale, 0.036 * scale, 0.048 * scale),
        trimMat
      );
      prod.position.set(0, 0.39 * scale, 0);
      const boltTip = new THREE.Mesh(new THREE.ConeGeometry(0.034 * scale, 0.14 * scale, 6), visorEyeMat);
      boltTip.position.set(0, 0.49 * scale, 0);
      weaponGroup.add(stock, prod, boltTip);
    } else if (isExecutioner) {
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026 * scale, 0.03 * scale, 1.05 * scale, 8),
        bodyMat
      );
      shaft.position.set(0, 0.48 * scale, 0);
      shaft.castShadow = true;
      const axeHead = new THREE.Mesh(
        new THREE.BoxGeometry(0.042 * scale, 0.34 * scale, 0.26 * scale),
        accentMat
      );
      axeHead.position.set(0, 0.88 * scale, 0.09 * scale);
      axeHead.castShadow = true;
      const halberdSpike = new THREE.Mesh(new THREE.ConeGeometry(0.052 * scale, 0.24 * scale, 4), trimMat);
      halberdSpike.position.set(0, 1.12 * scale, 0);
      weaponGroup.add(shaft, axeHead, halberdSpike);
    } else {
      const bladeLength = 0.78;
      const bladeBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.032 * scale, bladeLength * 0.72 * scale, 0.078 * scale),
        accentMat
      );
      bladeBody.position.set(0, (0.04 + bladeLength * 0.36) * scale, 0);
      bladeBody.castShadow = true;

      const bladeTip = new THREE.Mesh(
        new THREE.ConeGeometry(0.055 * scale, bladeLength * 0.3 * scale, 4),
        accentMat
      );
      bladeTip.scale.x = 0.45;
      bladeTip.position.set(0, (0.04 + bladeLength * 0.87) * scale, 0);
      bladeTip.castShadow = true;
      weaponGroup.add(bladeBody, bladeTip);
    }

    weaponArm.add(pauldronCap, pauldronRim, upperArm, gauntlet, weaponGroup);

    group.add(leftBoot, rightBoot, torso, head, weaponArm);
    attachArchetypeSilhouette(group, archetype, scale, bodyMat, accentMat, trimMat, isBoss, torsoY, headY);

    // Telegraph ring flat on the floor (Y = 0.02)
    const ringGeo = new THREE.RingGeometry(0.65 * scale, 1.45 * scale, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: profile.telegraphLightColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
    });
    const telegraphRing = new THREE.Mesh(ringGeo, ringMat);
    telegraphRing.position.set(0, 0.02, 0);
    group.add(telegraphRing);

    // Set XZ position first, then enforce strict Y=0 floor snapping
    group.position.set(config.position[0], config.position[1], config.position[2]);
    const hoverHeight = floating ? (config.hoverHeight ?? 0.45) : 0.0;
    const baseGroundY = snapObjectToFloor(group, config.position[1], floating, hoverHeight);

    // Attach grounded contact shadow AFTER snapObjectToFloor so floor snapping stays exact
    const contactShadow = createContactShadow(isBoss ? 0.82 : 0.56);
    if (floating) {
      contactShadow.position.y = -hoverHeight + 0.025;
    }
    group.add(contactShadow);

    scene?.add(group);

    // Skyrim-style level & difficulty scaling (prevents 1-2 hit kills)
    const effectiveLevel = Math.max(config.level, Math.round(playerLevel * 0.85 + config.level * 0.3));
    const maxHp = Math.round(
      config.baseHp * profile.hpMult * (1 + 0.18 * (effectiveLevel - 1)) * difficultyScale.hpMult
    );
    const maxPoise = Math.round(config.basePoise * profile.poiseMult * (1 + 0.1 * (effectiveLevel - 1)));
    let elapsed = 0;
    let windupDuration = profile.lightWindup;

    const handle: EnemyHandle = {
      encounterId: config.encounterId,
      sceneId: config.sceneId,
      modelId: config.modelId,
      name: config.name,
      archetype,
      group,
      level: effectiveLevel,
      hp: maxHp,
      maxHp,
      armorRating: config.baseArmor + profile.armorBonus + effectiveLevel * 12,
      baseDamage: Math.round(
        config.baseDamage * profile.dmgMult * (1 + 0.14 * (effectiveLevel - 1)) * difficultyScale.dmgMult
      ),
      poise: maxPoise,
      maxPoise,
      xpReward: profile.xpReward,
      moonReward: profile.moonReward,
      preferredRange: profile.preferredRange,
      rangedShotCooldown: profile.rangedShotCooldown,
      bossPhase: 1,
      isBoss,
      floating,
      baseGroundY,
      hoverHeight,
      dead: false,
      isStunned: false,
      stunTimer: 0,
      attackState: 'idle',
      attackType: 'light_parriable',
      stateTimer: 1.2,
      telegraphRing,

      update(dt: number, playerPos: THREE.Vector3) {
        if (this.dead) return;
        elapsed += dt;

        // Maintain strict grounding or intentional floating oscillation
        if (this.floating) {
          const bobOffset = Math.sin(elapsed * 2.4) * 0.12;
          this.group.position.y = this.baseGroundY + bobOffset;
          contactShadow.position.y = -hoverHeight - bobOffset + 0.025;
        } else {
          this.group.position.y = this.baseGroundY;
        }

        // Subtle idle breathing bob
        torso.position.y = baseTorsoY + Math.sin(elapsed * 2.6) * 0.018 * scale;
        head.position.y = baseHeadY + Math.sin(elapsed * 2.6 - 0.45) * 0.014 * scale;

        if (this.isStunned) {
          this.stunTimer -= dt;
          ringMat.opacity = 0;
          telegraphRing.scale.set(1, 1, 1);
          torso.rotation.z = Math.sin(elapsed * 18) * 0.12;
          if (this.stunTimer <= 0) {
            this.isStunned = false;
            this.poise = this.maxPoise;
            torso.rotation.z = 0;
          }
          return;
        }

        // Face player on XZ plane
        const dx = playerPos.x - this.group.position.x;
        const dz = playerPos.z - this.group.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.1) {
          this.group.rotation.y = Math.atan2(dx, dz);
        }

        // Archetype-aware movement & leg walk animation when idle
        const moveSpeed = (this.isBoss ? 2.6 : profile.walkSpeed) * (1 + (this.bossPhase - 1) * 0.18);
        let moving = false;

        if (this.attackState === 'idle' && dist > 0.05) {
          if (this.archetype === 'lantern_archer' && !this.isBoss) {
            if (dist < profile.minRange) {
              // Back away to maintain 4.5-8.0m standoff
              this.group.position.x -= (dx / dist) * moveSpeed * dt;
              this.group.position.z -= (dz / dist) * moveSpeed * dt;
              moving = true;
            } else if (dist > profile.maxRange && dist < profile.chaseRange) {
              this.group.position.x += (dx / dist) * moveSpeed * dt;
              this.group.position.z += (dz / dist) * moveSpeed * dt;
              moving = true;
            }
          } else if (dist > profile.maxRange && dist < profile.chaseRange) {
            this.group.position.x += (dx / dist) * moveSpeed * dt;
            this.group.position.z += (dz / dist) * moveSpeed * dt;
            if (this.archetype === 'mirror_wraith') {
              // Quick lateral flanking drift while closing
              this.group.position.x += (-dz / dist) * moveSpeed * 0.65 * dt;
              this.group.position.z += (dx / dist) * moveSpeed * 0.65 * dt;
            }
            moving = true;
          } else if (this.archetype === 'mirror_wraith' && dist <= profile.maxRange && dist > 1.8) {
            // Flanking orbit at melee edge
            this.group.position.x += (-dz / dist) * moveSpeed * 0.55 * dt;
            this.group.position.z += (dx / dist) * moveSpeed * 0.55 * dt;
            moving = true;
          }
        }

        if (moving) {
          const stride = Math.sin(elapsed * 8);
          leftBoot.position.z = stride * 0.12 * scale;
          rightBoot.position.z = -stride * 0.12 * scale;
          leftBoot.rotation.x = -stride * 0.28;
          rightBoot.rotation.x = stride * 0.28;
          coatTail.rotation.x = 0.24 + Math.abs(stride) * 0.12;
          if (this.attackState === 'idle') {
            weaponArm.rotation.x = stride * 0.22 - 0.1;
          }
        } else {
          leftBoot.position.z = 0;
          rightBoot.position.z = 0;
          leftBoot.rotation.x = 0;
          rightBoot.rotation.x = 0;
          coatTail.rotation.x = 0.24 + Math.sin(elapsed * 2.2) * 0.04;
          if (this.attackState === 'idle') {
            weaponArm.rotation.x = Math.sin(elapsed * 2.4) * 0.06 - 0.08;
          }
        }

        // Attack state machine with telegraph rings
        this.stateTimer -= dt;
        const effectiveAttackRange = this.isBoss ? 3.2 : profile.attackRange;
        if (this.attackState === 'idle' && dist <= effectiveAttackRange && this.stateTimer <= 0) {
          this.attackState = 'windup';
          // Phase 2 & 3 bosses mix unblockable heavy attacks & AoE novas;
          // non-boss archetypes use their signature attack cadence.
          const roll = Math.random();
          if (this.isBoss && this.bossPhase === 3 && roll < 0.4) {
            this.attackType = 'aoe_nova';
            windupDuration = 1.05;
            this.stateTimer = windupDuration;
            ringMat.color.setHex(0xef4444); // Red = Dodge-Roll required
          } else if (this.isBoss && roll < 0.35 + (this.bossPhase - 1) * 0.15) {
            this.attackType = 'heavy_unblockable';
            windupDuration = 0.85;
            this.stateTimer = windupDuration;
            ringMat.color.setHex(0xef4444); // Red = Unblockable
          } else if (!this.isBoss && roll < profile.heavyChance) {
            this.attackType = 'heavy_unblockable';
            windupDuration = profile.heavyWindup;
            this.stateTimer = windupDuration;
            ringMat.color.setHex(0xef4444); // Red = Unblockable
          } else {
            this.attackType = 'light_parriable';
            windupDuration = this.isBoss ? 0.65 : profile.lightWindup;
            this.stateTimer = windupDuration;
            ringMat.color.setHex(this.isBoss ? 0xfacc15 : profile.telegraphLightColor);
          }
          telegraphRing.scale.set(1.35, 1.35, 1.35);
          ringMat.opacity = 0.25;
        } else if (this.attackState === 'windup') {
          if (this.stateTimer > windupDuration) {
            windupDuration = this.stateTimer;
          }
          const progress = THREE.MathUtils.clamp(
            1 - this.stateTimer / Math.max(windupDuration, 0.001),
            0,
            1
          );
          const ringScale = THREE.MathUtils.lerp(1.35, 0.55, progress);
          telegraphRing.scale.set(ringScale, ringScale, ringScale);
          ringMat.opacity = THREE.MathUtils.lerp(0.25, 0.85, progress);
          weaponArm.rotation.x = THREE.MathUtils.lerp(-0.4, -1.2, progress);
          if (this.stateTimer <= 0) {
            this.attackState = 'active_swing';
            this.stateTimer = 0.22;
            if (this.archetype === 'lantern_archer' && !this.isBoss) {
              this.lastRangedShotAt = elapsed;
            }
            telegraphRing.scale.set(1.0, 1.0, 1.0);
            ringMat.opacity = 0.9;
            weaponArm.rotation.x = 0.85;
          }
        } else if (this.attackState === 'active_swing') {
          ringMat.opacity = 0.85;
          if (this.stateTimer <= 0) {
            this.attackState = 'recovery';
            const recoveryBase = this.isBoss ? 1.35 : profile.recoveryBase;
            this.stateTimer = Math.max(0.55, recoveryBase - (this.bossPhase - 1) * 0.25);
            ringMat.opacity = 0.0;
            telegraphRing.scale.set(1, 1, 1);
            weaponArm.rotation.x = 0;
          }
        } else if (this.attackState === 'recovery' && this.stateTimer <= 0) {
          this.attackState = 'idle';
          this.stateTimer = 0.4;
        }
      },

      takeDamage(rawDamage: number, poiseDamage: number, isCounterHit: boolean = false) {
        if (this.dead) {
          return { finalDamage: 0, guardBroken: false, phaseTransitioned: false, newPhase: this.bossPhase };
        }
        // Skyrim hyperbolic armor mitigation: max 80% damage reduction
        const mitigation = Math.min(0.8, this.armorRating * 0.0012);
        const stunBonus = this.isStunned || isCounterHit ? 1.45 : 1.0;
        const finalDamage = Math.max(2, Math.round(rawDamage * (1 - mitigation) * stunBonus));

        this.hp = Math.max(0, this.hp - finalDamage);
        this.poise = Math.max(0, this.poise - poiseDamage);

        let guardBroken = false;
        if (this.poise <= 0 && !this.isStunned) {
          this.isStunned = true;
          this.stunTimer = 2.5;
          this.attackState = 'idle';
          ringMat.opacity = 0;
          telegraphRing.scale.set(1, 1, 1);
          weaponArm.rotation.x = 0;
          guardBroken = true;
        }

        // Check 3-Phase Boss Transitions (66% -> Phase 2, 33% -> Phase 3)
        let phaseTransitioned = false;
        const hpRatio = this.hp / this.maxHp;
        if (this.isBoss) {
          if (hpRatio <= 0.33 && this.bossPhase < 3) {
            this.bossPhase = 3;
            phaseTransitioned = true;
            bodyMat.emissive.setHex(0x7c3aed);
            bodyMat.emissiveIntensity = 0.6;
          } else if (hpRatio <= 0.66 && this.bossPhase < 2) {
            this.bossPhase = 2;
            phaseTransitioned = true;
            bodyMat.emissive.setHex(0xd97706);
            bodyMat.emissiveIntensity = 0.35;
          }
        }

        if (this.hp <= 0) {
          this.playDeath();
        }

        return { finalDamage, guardBroken, phaseTransitioned, newPhase: this.bossPhase };
      },

      onParried(): boolean {
        if (this.dead || this.isStunned) return false;
        if (
          (this.attackState === 'windup' || this.attackState === 'active_swing') &&
          this.attackType === 'light_parriable'
        ) {
          this.isStunned = true;
          this.stunTimer = 2.0;
          this.attackState = 'idle';
          this.stateTimer = 0.4;
          ringMat.opacity = 0;
          telegraphRing.scale.set(1, 1, 1);
          weaponArm.rotation.x = 0;
          return true;
        }
        return false;
      },

      playDeath() {
        this.dead = true;
        this.isStunned = false;
        this.stunTimer = 0;
        this.attackState = 'idle';
        this.stateTimer = 0;
        ringMat.opacity = 0;
        telegraphRing.scale.set(1, 1, 1);
        weaponArm.rotation.x = 0;
        torso.rotation.z = 0;
        contactShadow.visible = false;
        this.group.rotation.x = -Math.PI / 2;
        this.group.position.y = this.baseGroundY + 0.15;
      },
    };

    return handle;
  }

  /**
   * Synchronous spawn for scene builders. Building a room and registering its
   * enemies must happen in the same tick: systems that infer "room cleared"
   * from an empty guard list would otherwise see a fully built room with no
   * enemy in it (GH3's captain used to appear one microtask too late).
   */
  public static spawnSync(
    encounterId: string,
    sceneId: string,
    position: { x: number; y: number; z: number },
    options: Partial<Omit<EnemySpawnConfig, 'encounterId' | 'sceneId' | 'position'>> = {},
  ): EnemyHandle {
    const config: EnemySpawnConfig = {
      encounterId,
      sceneId,
      modelId: options.modelId ?? 'procedural_rig',
      name: options.name ?? encounterId,
      position: [position.x, position.y, position.z],
      level: options.level ?? 3,
      baseHp: options.baseHp ?? 180,
      baseArmor: options.baseArmor ?? 10,
      baseDamage: options.baseDamage ?? 18,
      basePoise: options.basePoise ?? 120,
      isBoss: options.isBoss ?? true,
      floating: options.floating,
      hoverHeight: options.hoverHeight,
      archetype: options.archetype,
    };
    return EnemyFactory.spawnEnemy(null, config);
  }

  /**
   * Async convenience spawn kept for callers that cannot build synchronously.
   * The handle is detached (callers reparent `handle.group`), so this does not
   * need a live scene.
   */
  public static spawn(
    encounterId: string,
    sceneId: string,
    position: { x: number; y: number; z: number },
    options: Partial<Omit<EnemySpawnConfig, 'encounterId' | 'sceneId' | 'position'>> = {},
  ): Promise<EnemyHandle> {
    return Promise.resolve(EnemyFactory.spawnSync(encounterId, sceneId, position, options));
  }
}
