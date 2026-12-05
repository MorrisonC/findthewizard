export type MovementControlStyle = 'cardinal' | 'isometric';

/**
 * Compute normalized horizontal movement direction from WASD input.
 * In first-person mode, movement is relative to `fpYaw` (Three.js Y-up where
 * `fpYaw = Math.PI` faces North `-Z` and right-hand East is `+X`).
 */
export function computeMovementInput(
  keys: { w: boolean; a: boolean; s: boolean; d: boolean },
  firstPersonMode: boolean,
  fpYaw: number,
  controlStyle: MovementControlStyle = 'cardinal',
): { x: number; z: number } {
  let x = 0;
  let z = 0;

  if (firstPersonMode) {
    const fwdX = Math.sin(fpYaw);
    const fwdZ = Math.cos(fpYaw);
    const rightX = -Math.cos(fpYaw);
    const rightZ = Math.sin(fpYaw);

    if (keys.w) {
      x += fwdX;
      z += fwdZ;
    }
    if (keys.s) {
      x -= fwdX;
      z -= fwdZ;
    }
    if (keys.d) {
      x += rightX;
      z += rightZ;
    }
    if (keys.a) {
      x -= rightX;
      z -= rightZ;
    }
  } else if (controlStyle === 'isometric') {
    if (keys.w) {
      x -= 1;
      z -= 1;
    }
    if (keys.s) {
      x += 1;
      z += 1;
    }
    if (keys.a) {
      x -= 1;
      z += 1;
    }
    if (keys.d) {
      x += 1;
      z -= 1;
    }
  } else {
    if (keys.w) z -= 1;
    if (keys.s) z += 1;
    if (keys.a) x -= 1;
    if (keys.d) x += 1;
  }

  const len = Math.hypot(x, z);
  if (len > 1) {
    x /= len;
    z /= len;
  }

  return {
    x: x === 0 ? 0 : x,
    z: z === 0 ? 0 : z,
  };
}

/**
 * Apply horizontal mouse-look delta to the first-person yaw angle.
 */
export function applyMouseLookYaw(
  fpYaw: number,
  movementX: number,
  sensitivity = 0.0022,
): number {
  return fpYaw - movementX * sensitivity;
}

/**
 * Exponential/lerp velocity smoothing toward `(targetX, targetZ)`.
 * Snaps tiny residuals below `0.001` to `0` when the target component is `0`.
 */
export function stepSmoothVelocity(
  curX: number,
  curZ: number,
  targetX: number,
  targetZ: number,
  dt: number,
  accel = 16,
  decel = 14,
): { x: number; z: number } {
  const rate = Math.hypot(targetX, targetZ) > 0.01 ? accel : decel;
  const alpha = Math.min(1, rate * Math.max(0, dt));

  let x = curX + (targetX - curX) * alpha;
  let z = curZ + (targetZ - curZ) * alpha;

  if (targetX === 0 && Math.abs(x) < 0.001) x = 0;
  if (targetZ === 0 && Math.abs(z) < 0.001) z = 0;

  return { x, z };
}

/**
 * Shortest-arc angular interpolation around `[-PI, PI]`.
 */
export function stepSmoothYaw(
  currentYaw: number,
  targetYaw: number,
  dt: number,
  turnRate = 12,
): number {
  let delta = (targetYaw - currentYaw) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;

  const alpha = Math.min(1, turnRate * Math.max(0, dt));
  return currentYaw + delta * alpha;
}

export const ROOM_ENTRY_GRACE_SECONDS = 4.0;

export type AwarenessStage = 'unaware' | 'suspicious' | 'hostile';

export const GUARD_SUSPICION_BARKS: readonly string[] = [
  'Who walks the flagstones at this hour?',
  'Hold there—show your lantern!',
  'Did the draft stir, or is someone skulking?',
  'By the Watch... a shadow moved by the pillar!',
  'Speak up, intruder! The steel is drawn.',
  'Footsteps on the slate—check the archway!',
  'Halt in the Crown’s name! Who goes there?',
];

/**
 * Advance enemy 3-stage awareness (`unaware` -> `suspicious` -> `hostile`)
 * with room-entry grace protection and hysteresis on suspicion decay.
 */
export function updateEnemyAwareness(params: {
  detection: number;
  prevStage: AwarenessStage;
  targetDist: number;
  alertRange: number;
  isSneaking: boolean;
  isDecoy: boolean;
  entryGraceRemaining: number;
  dt: number;
  barkSeed?: number;
}): {
  detection: number;
  stage: AwarenessStage;
  newlySuspicious: boolean;
  newlyHostile: boolean;
  bark?: string;
} {
  if (params.entryGraceRemaining > 0 && !params.isDecoy && params.targetDist > 2.2) {
    return {
      detection: 0,
      stage: 'unaware',
      newlySuspicious: false,
      newlyHostile: false,
    };
  }

  const safeDt = Math.max(0, params.dt);
  let detection: number;

  if (params.targetDist < params.alertRange) {
    const baseFill = params.isDecoy ? 0.95 : params.isSneaking ? 0.22 : 0.48;
    const proximityBoost = Math.max(
      0.65,
      Math.min(1.6, params.alertRange / Math.max(1.2, params.targetDist)),
    );
    detection = Math.min(1.0, params.detection + baseFill * proximityBoost * safeDt);
  } else {
    detection = Math.max(0, params.detection - 0.25 * safeDt);
  }

  let stage: AwarenessStage;
  if (detection >= 1.0) {
    stage = 'hostile';
  } else if (
    detection >= 0.35 ||
    (params.prevStage === 'suspicious' && detection > 0.15)
  ) {
    stage = 'suspicious';
  } else {
    stage = 'unaware';
  }

  const newlySuspicious = stage === 'suspicious' && params.prevStage === 'unaware';
  const newlyHostile = stage === 'hostile' && params.prevStage !== 'hostile';

  if (newlySuspicious) {
    const idx = Math.abs(Math.trunc(params.barkSeed ?? 0)) % GUARD_SUSPICION_BARKS.length;
    return {
      detection,
      stage,
      newlySuspicious,
      newlyHostile,
      bark: GUARD_SUSPICION_BARKS[idx],
    };
  }

  return {
    detection,
    stage,
    newlySuspicious,
    newlyHostile,
  };
}

export type EnemyCombatKind =
  | 'sentinel'
  | 'archer'
  | 'stalker'
  | 'wraith'
  | 'executioner'
  | 'captain'
  | 'vaelor'
  | 'tree_guardian';

export interface CombatTierProfile {
  kind: EnemyCombatKind;
  maxHp: number;
  maxPoise: number;
  baseDamage: number;
  heavyDamage: number;
  canGuard: boolean;
  windupLight: number;
  windupHeavy: number;
  speed: number;
}

const BASE_COMBAT_PROFILES: Record<EnemyCombatKind, CombatTierProfile> = {
  sentinel: {
    kind: 'sentinel',
    maxHp: 135,
    maxPoise: 65,
    baseDamage: 12,
    heavyDamage: 20,
    canGuard: true,
    windupLight: 0.55,
    windupHeavy: 0.80,
    speed: 2.3,
  },
  archer: {
    kind: 'archer',
    maxHp: 105,
    maxPoise: 45,
    baseDamage: 11,
    heavyDamage: 18,
    canGuard: false,
    windupLight: 0.60,
    windupHeavy: 0.85,
    speed: 2.0,
  },
  stalker: {
    kind: 'stalker',
    maxHp: 115,
    maxPoise: 50,
    baseDamage: 14,
    heavyDamage: 22,
    canGuard: false,
    windupLight: 0.48,
    windupHeavy: 0.72,
    speed: 3.0,
  },
  wraith: {
    kind: 'wraith',
    maxHp: 145,
    maxPoise: 60,
    baseDamage: 15,
    heavyDamage: 24,
    canGuard: false,
    windupLight: 0.58,
    windupHeavy: 0.82,
    speed: 2.5,
  },
  executioner: {
    kind: 'executioner',
    maxHp: 220,
    maxPoise: 95,
    baseDamage: 18,
    heavyDamage: 30,
    canGuard: true,
    windupLight: 0.65,
    windupHeavy: 0.90,
    speed: 1.9,
  },
  captain: {
    kind: 'captain',
    maxHp: 320,
    maxPoise: 120,
    baseDamage: 20,
    heavyDamage: 32,
    canGuard: true,
    windupLight: 0.58,
    windupHeavy: 0.85,
    speed: 2.5,
  },
  tree_guardian: {
    kind: 'tree_guardian',
    maxHp: 340,
    maxPoise: 130,
    baseDamage: 22,
    heavyDamage: 34,
    canGuard: false,
    windupLight: 0.65,
    windupHeavy: 0.92,
    speed: 2.2,
  },
  vaelor: {
    kind: 'vaelor',
    maxHp: 520,
    maxPoise: 150,
    baseDamage: 22,
    heavyDamage: 36,
    canGuard: true,
    windupLight: 0.56,
    windupHeavy: 0.82,
    speed: 2.7,
  },
};

const BOSS_KINDS: ReadonlySet<EnemyCombatKind> = new Set(['vaelor', 'tree_guardian']);

/**
 * Retrieve tactical multi-hit enemy combat stats for an archetype, scaling
 * non-boss HP gently with `zoneDepth` (capped at +40%).
 */
export function getEnemyCombatProfile(
  kind: EnemyCombatKind,
  zoneDepth = 0,
): CombatTierProfile {
  const base = BASE_COMBAT_PROFILES[kind];
  const isBoss = BOSS_KINDS.has(kind);
  const scaledHp =
    !isBoss && zoneDepth > 0
      ? Math.round(base.maxHp * (1 + Math.min(0.4, zoneDepth * 0.08)))
      : base.maxHp;

  return {
    ...base,
    maxHp: scaledHp,
  };
}

export const STAMINA_COSTS = {
  lightAttack: 10,
  heavyFinisher: 18,
  dodgeRoll: 16,
  parryAttempt: 6,
  perfectParryRefund: 25,
} as const;

/**
 * Resolve a player melee strike against guard stance, stun execution windows,
 * critical strikes, and light-spam guard triggers.
 */
export function resolvePlayerStrike(params: {
  baseAttackTier: 1 | 2 | 3;
  isBackstab: boolean;
  isStunned: boolean;
  enemyGuarding: boolean;
  consecutiveLightHits: number;
  enemyCanGuard: boolean;
  isCrit: boolean;
  multipliers: number;
  gearBonus: number;
  poiseMult: number;
}): {
  damage: number;
  poiseDamage: number;
  brokeGuard: boolean;
  wasBlocked: boolean;
  triggerGuardStance: boolean;
  nextConsecutiveLightHits: number;
  label: string;
} {
  const baseDmg = params.isBackstab
    ? 60
    : params.baseAttackTier === 3
      ? 30
      : params.baseAttackTier === 2
        ? 19
        : 16;

  const basePoise = params.isBackstab
    ? 55
    : params.baseAttackTier === 3
      ? 42
      : params.baseAttackTier === 2
        ? 20
        : 14;

  const critMult = params.isCrit && !params.isBackstab ? 1.55 : 1.0;
  const raw = Math.max(1, Math.round(baseDmg * params.multipliers * critMult) + params.gearBonus);

  if (params.isStunned) {
    return {
      damage: Math.round(raw * 2.0),
      poiseDamage: 0,
      brokeGuard: false,
      wasBlocked: false,
      triggerGuardStance: false,
      nextConsecutiveLightHits: 0,
      label: 'EXECUTION!',
    };
  }

  if (params.enemyGuarding) {
    if (params.baseAttackTier === 3 || params.isBackstab) {
      return {
        damage: raw,
        poiseDamage: Math.round((basePoise + 40) * params.poiseMult),
        brokeGuard: true,
        wasBlocked: false,
        triggerGuardStance: false,
        nextConsecutiveLightHits: 0,
        label: 'GUARD SHATTERED!',
      };
    }

    return {
      damage: Math.max(1, Math.round(raw * 0.40)),
      poiseDamage: Math.round(basePoise * 0.5 * params.poiseMult),
      brokeGuard: false,
      wasBlocked: true,
      triggerGuardStance: false,
      nextConsecutiveLightHits: 0,
      label: 'GUARDED! Heavy/Parry Breaks',
    };
  }

  const poiseDamage = Math.round(
    basePoise * (params.isCrit ? 1.35 : 1) * params.poiseMult,
  );
  const nextLights =
    params.baseAttackTier < 3 && !params.isBackstab
      ? params.consecutiveLightHits + 1
      : 0;

  if (params.enemyCanGuard && nextLights >= 2) {
    return {
      damage: raw,
      poiseDamage,
      brokeGuard: false,
      wasBlocked: false,
      triggerGuardStance: true,
      nextConsecutiveLightHits: 0,
      label: params.isCrit ? 'CRIT!' : 'HIT',
    };
  }

  const label = params.isBackstab
    ? 'BACKSTAB!'
    : params.isCrit
      ? 'CRIT!'
      : params.baseAttackTier === 3
        ? 'HEAVY!'
        : 'HIT';

  return {
    damage: raw,
    poiseDamage,
    brokeGuard: false,
    wasBlocked: false,
    triggerGuardStance: false,
    nextConsecutiveLightHits: nextLights,
    label,
  };
}

/**
 * Select the enemy's next attack telegraph cadence (`amber_parriable` vs
 * `red_unblockable`), using a tighter heavy cadence for heavy archetypes.
 */
export function chooseEnemyTelegraph(
  attackCount: number,
  isHeavyArchetype: boolean,
): {
  kind: 'amber_parriable' | 'red_unblockable';
  duration: number;
  damageMult: number;
} {
  const mod = isHeavyArchetype ? 2 : 3;
  if (attackCount % mod === mod - 1) {
    return {
      kind: 'red_unblockable',
      duration: 0.80,
      damageMult: 1.55,
    };
  }

  return {
    kind: 'amber_parriable',
    duration: 0.55,
    damageMult: 1.0,
  };
}
