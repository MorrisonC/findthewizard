import { describe, it, expect } from 'vitest';
import {
  computeMovementInput,
  applyMouseLookYaw,
  stepSmoothVelocity,
  stepSmoothYaw,
  ROOM_ENTRY_GRACE_SECONDS,
  GUARD_SUSPICION_BARKS,
  updateEnemyAwareness,
  getEnemyCombatProfile,
  STAMINA_COSTS,
  resolvePlayerStrike,
  chooseEnemyTelegraph,
  type EnemyCombatKind,
} from '../src/systems/CombatEncounterEngine';

const NO_KEYS = { w: false, a: false, s: false, d: false };

describe('CombatEncounterEngine - Movement & Look', () => {
  it('computes first-person movement vectors aligned with Three.js Y-up right-hand rule', () => {
    // Facing North (-Z): fpYaw = Math.PI
    const northFwd = computeMovementInput({ ...NO_KEYS, w: true }, true, Math.PI);
    expect(northFwd.x).toBeCloseTo(0, 6);
    expect(northFwd.z).toBeCloseTo(-1, 6);

    const northRight = computeMovementInput({ ...NO_KEYS, d: true }, true, Math.PI);
    expect(northRight.x).toBeCloseTo(1, 6);
    expect(northRight.z).toBeCloseTo(0, 6);

    const northLeft = computeMovementInput({ ...NO_KEYS, a: true }, true, Math.PI);
    expect(northLeft.x).toBeCloseTo(-1, 6);
    expect(northLeft.z).toBeCloseTo(0, 6);

    const northBack = computeMovementInput({ ...NO_KEYS, s: true }, true, Math.PI);
    expect(northBack.x).toBeCloseTo(0, 6);
    expect(northBack.z).toBeCloseTo(1, 6);

    // Facing South (+Z): fpYaw = 0 -> right is West (-X)
    const southFwd = computeMovementInput({ ...NO_KEYS, w: true }, true, 0);
    expect(southFwd.x).toBeCloseTo(0, 6);
    expect(southFwd.z).toBeCloseTo(1, 6);

    const southRight = computeMovementInput({ ...NO_KEYS, d: true }, true, 0);
    expect(southRight.x).toBeCloseTo(-1, 6);
    expect(southRight.z).toBeCloseTo(0, 6);

    // Facing East (+X): fpYaw = Math.PI / 2 -> right is South (+Z)
    const eastFwd = computeMovementInput({ ...NO_KEYS, w: true }, true, Math.PI / 2);
    expect(eastFwd.x).toBeCloseTo(1, 6);
    expect(eastFwd.z).toBeCloseTo(0, 6);

    const eastRight = computeMovementInput({ ...NO_KEYS, d: true }, true, Math.PI / 2);
    expect(eastRight.x).toBeCloseTo(0, 6);
    expect(eastRight.z).toBeCloseTo(1, 6);
  });

  it('normalizes diagonal movement and cancels opposing keys', () => {
    const diagFp = computeMovementInput({ ...NO_KEYS, w: true, d: true }, true, Math.PI);
    expect(Math.hypot(diagFp.x, diagFp.z)).toBeCloseTo(1, 6);
    expect(diagFp.x).toBeCloseTo(Math.SQRT1_2, 6);
    expect(diagFp.z).toBeCloseTo(-Math.SQRT1_2, 6);

    const cancelled = computeMovementInput({ w: true, s: true, a: true, d: true }, false, 0);
    expect(cancelled).toEqual({ x: 0, z: 0 });
  });

  it('computes third-person cardinal and isometric movement inputs', () => {
    expect(computeMovementInput({ ...NO_KEYS, w: true }, false, 0, 'cardinal')).toEqual({ x: 0, z: -1 });
    expect(computeMovementInput({ ...NO_KEYS, s: true }, false, 0, 'cardinal')).toEqual({ x: 0, z: 1 });
    expect(computeMovementInput({ ...NO_KEYS, a: true }, false, 0, 'cardinal')).toEqual({ x: -1, z: 0 });
    expect(computeMovementInput({ ...NO_KEYS, d: true }, false, 0, 'cardinal')).toEqual({ x: 1, z: 0 });

    const isoW = computeMovementInput({ ...NO_KEYS, w: true }, false, 0, 'isometric');
    expect(isoW.x).toBeCloseTo(-Math.SQRT1_2, 6);
    expect(isoW.z).toBeCloseTo(-Math.SQRT1_2, 6);

    const isoS = computeMovementInput({ ...NO_KEYS, s: true }, false, 0, 'isometric');
    expect(isoS.x).toBeCloseTo(Math.SQRT1_2, 6);
    expect(isoS.z).toBeCloseTo(Math.SQRT1_2, 6);

    const isoA = computeMovementInput({ ...NO_KEYS, a: true }, false, 0, 'isometric');
    expect(isoA.x).toBeCloseTo(-Math.SQRT1_2, 6);
    expect(isoA.z).toBeCloseTo(Math.SQRT1_2, 6);

    const isoD = computeMovementInput({ ...NO_KEYS, d: true }, false, 0, 'isometric');
    expect(isoD.x).toBeCloseTo(Math.SQRT1_2, 6);
    expect(isoD.z).toBeCloseTo(-Math.SQRT1_2, 6);
  });

  it('applies mouse look yaw so moving mouse right turns right', () => {
    const startYaw = Math.PI;
    const turnedRight = applyMouseLookYaw(startYaw, 100);
    expect(turnedRight).toBeCloseTo(Math.PI - 0.22, 6);
    // Turning right from North (-Z) moves forward X positive (East)
    expect(Math.sin(turnedRight)).toBeGreaterThan(0);

    const custom = applyMouseLookYaw(1.0, -50, 0.01);
    expect(custom).toBeCloseTo(1.5, 6);
  });

  it('smoothly accelerates, decelerates, clamps dt, and snaps tiny zero-target residuals', () => {
    // Accelerating toward (1, 0)
    const accelStep = stepSmoothVelocity(0, 0, 1, 0, 0.025, 16, 14);
    expect(accelStep.x).toBeCloseTo(0.4, 6);
    expect(accelStep.z).toBe(0);

    // Clamps alpha to 1 for large dt
    const clamped = stepSmoothVelocity(0.2, -0.3, 1, 0.5, 5.0);
    expect(clamped).toEqual({ x: 1, z: 0.5 });

    // Clamps negative dt to 0
    const noChange = stepSmoothVelocity(0.5, 0.5, 1, 0, -0.1);
    expect(noChange).toEqual({ x: 0.5, z: 0.5 });

    // Snaps tiny residuals (< 0.001) to 0 when target is 0
    const snapped = stepSmoothVelocity(0.0008, -0.0005, 0, 0, 0.016);
    expect(snapped).toEqual({ x: 0, z: 0 });

    // Non-tiny residual does not prematurely snap
    const decaying = stepSmoothVelocity(0.5, 0, 0, 0, 0.05, 16, 14);
    expect(decaying.x).toBeCloseTo(0.5 * (1 - 0.7), 6);
  });

  it('wraps yaw shortest-arc across +-PI boundary', () => {
    const current = 3.1;
    const target = -3.1; // shortest delta is +(2*PI - 6.2) = +0.0831853
    const next = stepSmoothYaw(current, target, 0.05, 10); // alpha = 0.5
    const expectedDelta = (target - current) + Math.PI * 2;
    expect(next).toBeCloseTo(current + expectedDelta * 0.5, 6);

    // Wrapping from negative to positive across -PI
    const negToPos = stepSmoothYaw(-3.0, 3.0, 0.05, 10);
    const expectedNegDelta = (3.0 - -3.0) - Math.PI * 2;
    expect(negToPos).toBeCloseTo(-3.0 + expectedNegDelta * 0.5, 6);
  });
});

describe('CombatEncounterEngine - Room Entry Grace & 3-Stage Awareness', () => {
  it('defines entry grace duration and 6-8 atmospheric suspicion barks', () => {
    expect(ROOM_ENTRY_GRACE_SECONDS).toBe(4.0);
    expect(GUARD_SUSPICION_BARKS.length).toBeGreaterThanOrEqual(6);
    expect(GUARD_SUSPICION_BARKS.length).toBeLessThanOrEqual(8);
    for (const bark of GUARD_SUSPICION_BARKS) {
      expect(bark.trim().length).toBeGreaterThan(5);
    }
  });

  it('suppresses awareness during room-entry grace unless decoy or point-blank', () => {
    const graced = updateEnemyAwareness({
      detection: 0.5,
      prevStage: 'suspicious',
      targetDist: 4.0,
      alertRange: 10,
      isSneaking: false,
      isDecoy: false,
      entryGraceRemaining: 2.5,
      dt: 0.5,
    });
    expect(graced).toEqual({
      detection: 0,
      stage: 'unaware',
      newlySuspicious: false,
      newlyHostile: false,
    });

    // Point-blank (<= 2.2m) bypasses entry grace
    const pointBlank = updateEnemyAwareness({
      detection: 0,
      prevStage: 'unaware',
      targetDist: 2.0,
      alertRange: 10,
      isSneaking: false,
      isDecoy: false,
      entryGraceRemaining: 2.5,
      dt: 0.6,
      barkSeed: 2,
    });
    expect(pointBlank.detection).toBeGreaterThan(0.35);
    expect(pointBlank.stage).toBe('suspicious');
    expect(pointBlank.newlySuspicious).toBe(true);
    expect(pointBlank.bark).toBe(GUARD_SUSPICION_BARKS[2]);

    // Decoy bypasses entry grace
    const decoy = updateEnemyAwareness({
      detection: 0,
      prevStage: 'unaware',
      targetDist: 6.0,
      alertRange: 10,
      isSneaking: false,
      isDecoy: true,
      entryGraceRemaining: 3.5,
      dt: 0.5,
      barkSeed: 1,
    });
    expect(decoy.stage).toBe('suspicious');
    expect(decoy.newlySuspicious).toBe(true);
  });

  it('progresses unaware -> suspicious -> hostile with sneaking/decoy/proximity modifiers and decay hysteresis', () => {
    // Sneaking fills slower than standing
    const sneak = updateEnemyAwareness({
      detection: 0,
      prevStage: 'unaware',
      targetDist: 5,
      alertRange: 10,
      isSneaking: true,
      isDecoy: false,
      entryGraceRemaining: 0,
      dt: 0.5,
    });
    const stand = updateEnemyAwareness({
      detection: 0,
      prevStage: 'unaware',
      targetDist: 5,
      alertRange: 10,
      isSneaking: false,
      isDecoy: false,
      entryGraceRemaining: 0,
      dt: 0.5,
    });
    expect(sneak.detection).toBeLessThan(stand.detection);
    expect(sneak.stage).toBe('unaware');
    expect(stand.stage).toBe('suspicious');
    expect(stand.newlySuspicious).toBe(true);
    expect(stand.bark).toBe(GUARD_SUSPICION_BARKS[0]);

    // Hysteresis: decaying from suspicious to 0.20 stays suspicious (> 0.15)
    const hysteresisKeep = updateEnemyAwareness({
      detection: 0.30,
      prevStage: 'suspicious',
      targetDist: 15,
      alertRange: 10,
      isSneaking: false,
      isDecoy: false,
      entryGraceRemaining: 0,
      dt: 0.4, // -0.10 -> 0.20
    });
    expect(hysteresisKeep.detection).toBeCloseTo(0.20, 6);
    expect(hysteresisKeep.stage).toBe('suspicious');
    expect(hysteresisKeep.newlySuspicious).toBe(false);
    expect(hysteresisKeep.bark).toBeUndefined();

    // Decaying below 0.15 returns to unaware
    const hysteresisDrop = updateEnemyAwareness({
      detection: 0.20,
      prevStage: 'suspicious',
      targetDist: 15,
      alertRange: 10,
      isSneaking: false,
      isDecoy: false,
      entryGraceRemaining: 0,
      dt: 0.25, // -0.0625 -> 0.1375
    });
    expect(hysteresisDrop.detection).toBeCloseTo(0.1375, 6);
    expect(hysteresisDrop.stage).toBe('unaware');

    // Reaching 1.0 transitions to hostile once
    const hostile = updateEnemyAwareness({
      detection: 0.85,
      prevStage: 'suspicious',
      targetDist: 3,
      alertRange: 10,
      isSneaking: false,
      isDecoy: false,
      entryGraceRemaining: 0,
      dt: 1.0,
    });
    expect(hostile.detection).toBe(1.0);
    expect(hostile.stage).toBe('hostile');
    expect(hostile.newlyHostile).toBe(true);
    expect(hostile.newlySuspicious).toBe(false);

    // Already hostile does not re-trigger newlyHostile
    const stillHostile = updateEnemyAwareness({
      detection: 1.0,
      prevStage: 'hostile',
      targetDist: 3,
      alertRange: 10,
      isSneaking: false,
      isDecoy: false,
      entryGraceRemaining: 0,
      dt: 0.1,
    });
    expect(stillHostile.newlyHostile).toBe(false);
  });
});

describe('CombatEncounterEngine - Tactical Multi-Hit Combat Rebalance', () => {
  it('returns exact base profiles at depth 0 and scales only non-boss HP gently with zoneDepth', () => {
    const sentinel0 = getEnemyCombatProfile('sentinel', 0);
    expect(sentinel0).toEqual({
      kind: 'sentinel',
      maxHp: 135,
      maxPoise: 65,
      baseDamage: 12,
      heavyDamage: 20,
      canGuard: true,
      windupLight: 0.55,
      windupHeavy: 0.80,
      speed: 2.3,
    });

    const kinds: EnemyCombatKind[] = [
      'sentinel',
      'archer',
      'stalker',
      'wraith',
      'executioner',
      'captain',
      'tree_guardian',
      'vaelor',
    ];
    for (const k of kinds) {
      expect(getEnemyCombatProfile(k).kind).toBe(k);
    }

    // Non-boss depth scaling (+8% per depth, capped at +40%)
    expect(getEnemyCombatProfile('sentinel', 2).maxHp).toBe(Math.round(135 * 1.16));
    expect(getEnemyCombatProfile('captain', 5).maxHp).toBe(Math.round(320 * 1.4));
    expect(getEnemyCombatProfile('captain', 12).maxHp).toBe(Math.round(320 * 1.4));

    // Bosses do not scale HP with zoneDepth
    expect(getEnemyCombatProfile('vaelor', 10).maxHp).toBe(520);
    expect(getEnemyCombatProfile('tree_guardian', 10).maxHp).toBe(340);
  });

  it('exports expected stamina costs', () => {
    expect(STAMINA_COSTS).toEqual({
      lightAttack: 10,
      heavyFinisher: 18,
      dodgeRoll: 16,
      parryAttempt: 6,
      perfectParryRefund: 25,
    });
  });

  it('resolves unguarded hits, crits, heavy finishers, and backstabs', () => {
    const light1 = resolvePlayerStrike({
      baseAttackTier: 1,
      isBackstab: false,
      isStunned: false,
      enemyGuarding: false,
      consecutiveLightHits: 0,
      enemyCanGuard: false,
      isCrit: false,
      multipliers: 1,
      gearBonus: 0,
      poiseMult: 1,
    });
    expect(light1).toEqual({
      damage: 16,
      poiseDamage: 14,
      brokeGuard: false,
      wasBlocked: false,
      triggerGuardStance: false,
      nextConsecutiveLightHits: 1,
      label: 'HIT',
    });

    const critTier2 = resolvePlayerStrike({
      baseAttackTier: 2,
      isBackstab: false,
      isStunned: false,
      enemyGuarding: false,
      consecutiveLightHits: 1,
      enemyCanGuard: false,
      isCrit: true,
      multipliers: 1.0,
      gearBonus: 4,
      poiseMult: 1.0,
    });
    // round(19 * 1.55) + 4 = 29 + 4 = 33
    expect(critTier2.damage).toBe(33);
    // round(20 * 1.35) = 27
    expect(critTier2.poiseDamage).toBe(27);
    expect(critTier2.label).toBe('CRIT!');
    expect(critTier2.nextConsecutiveLightHits).toBe(2);

    const heavy = resolvePlayerStrike({
      baseAttackTier: 3,
      isBackstab: false,
      isStunned: false,
      enemyGuarding: false,
      consecutiveLightHits: 2,
      enemyCanGuard: true,
      isCrit: false,
      multipliers: 1,
      gearBonus: 0,
      poiseMult: 1,
    });
    expect(heavy.damage).toBe(30);
    expect(heavy.poiseDamage).toBe(42);
    expect(heavy.nextConsecutiveLightHits).toBe(0);
    expect(heavy.triggerGuardStance).toBe(false);
    expect(heavy.label).toBe('HEAVY!');

    // Backstab ignores damage crit multiplier and outputs BACKSTAB!
    const backstab = resolvePlayerStrike({
      baseAttackTier: 1,
      isBackstab: true,
      isStunned: false,
      enemyGuarding: false,
      consecutiveLightHits: 1,
      enemyCanGuard: true,
      isCrit: true,
      multipliers: 1,
      gearBonus: 5,
      poiseMult: 1,
    });
    expect(backstab.damage).toBe(65);
    expect(backstab.poiseDamage).toBe(Math.round(55 * 1.35));
    expect(backstab.nextConsecutiveLightHits).toBe(0);
    expect(backstab.label).toBe('BACKSTAB!');
  });

  it('triggers guard stance after 2 consecutive light hits only when enemyCanGuard is true', () => {
    const hit1 = resolvePlayerStrike({
      baseAttackTier: 1,
      isBackstab: false,
      isStunned: false,
      enemyGuarding: false,
      consecutiveLightHits: 0,
      enemyCanGuard: true,
      isCrit: false,
      multipliers: 1,
      gearBonus: 0,
      poiseMult: 1,
    });
    expect(hit1.triggerGuardStance).toBe(false);
    expect(hit1.nextConsecutiveLightHits).toBe(1);

    const hit2 = resolvePlayerStrike({
      baseAttackTier: 2,
      isBackstab: false,
      isStunned: false,
      enemyGuarding: false,
      consecutiveLightHits: hit1.nextConsecutiveLightHits,
      enemyCanGuard: true,
      isCrit: false,
      multipliers: 1,
      gearBonus: 0,
      poiseMult: 1,
    });
    expect(hit2.triggerGuardStance).toBe(true);
    expect(hit2.nextConsecutiveLightHits).toBe(0);
    expect(hit2.label).toBe('HIT');
  });

  it('blocks light attacks on guarding enemies and shatters guard on tier 3 or backstab', () => {
    const blocked = resolvePlayerStrike({
      baseAttackTier: 1,
      isBackstab: false,
      isStunned: false,
      enemyGuarding: true,
      consecutiveLightHits: 1,
      enemyCanGuard: true,
      isCrit: false,
      multipliers: 1,
      gearBonus: 0,
      poiseMult: 1,
    });
    expect(blocked).toEqual({
      damage: Math.round(16 * 0.4),
      poiseDamage: 7,
      brokeGuard: false,
      wasBlocked: true,
      triggerGuardStance: false,
      nextConsecutiveLightHits: 0,
      label: 'GUARDED! Heavy/Parry Breaks',
    });

    const shatteredHeavy = resolvePlayerStrike({
      baseAttackTier: 3,
      isBackstab: false,
      isStunned: false,
      enemyGuarding: true,
      consecutiveLightHits: 0,
      enemyCanGuard: true,
      isCrit: false,
      multipliers: 1,
      gearBonus: 0,
      poiseMult: 1.5,
    });
    expect(shatteredHeavy).toEqual({
      damage: 30,
      poiseDamage: Math.round((42 + 40) * 1.5),
      brokeGuard: true,
      wasBlocked: false,
      triggerGuardStance: false,
      nextConsecutiveLightHits: 0,
      label: 'GUARD SHATTERED!',
    });

    const shatteredBackstab = resolvePlayerStrike({
      baseAttackTier: 1,
      isBackstab: true,
      isStunned: false,
      enemyGuarding: true,
      consecutiveLightHits: 0,
      enemyCanGuard: true,
      isCrit: false,
      multipliers: 1,
      gearBonus: 0,
      poiseMult: 1,
    });
    expect(shatteredBackstab.brokeGuard).toBe(true);
    expect(shatteredBackstab.damage).toBe(60);
    expect(shatteredBackstab.poiseDamage).toBe(95);
    expect(shatteredBackstab.label).toBe('GUARD SHATTERED!');
  });

  it('deals 2.0x execution damage with 0 poise damage against stunned enemies', () => {
    const exec = resolvePlayerStrike({
      baseAttackTier: 1,
      isBackstab: false,
      isStunned: true,
      enemyGuarding: true, // Stunned takes priority
      consecutiveLightHits: 1,
      enemyCanGuard: true,
      isCrit: false,
      multipliers: 1,
      gearBonus: 2,
      poiseMult: 1,
    });
    expect(exec).toEqual({
      damage: (16 + 2) * 2,
      poiseDamage: 0,
      brokeGuard: false,
      wasBlocked: false,
      triggerGuardStance: false,
      nextConsecutiveLightHits: 0,
      label: 'EXECUTION!',
    });
  });

  it('alternates enemy attack telegraphs by archetype cadence', () => {
    // Non-heavy: every 3rd attack (index 2, 5, ...) is red_unblockable
    expect(chooseEnemyTelegraph(0, false)).toEqual({
      kind: 'amber_parriable',
      duration: 0.55,
      damageMult: 1.0,
    });
    expect(chooseEnemyTelegraph(1, false)).toEqual({
      kind: 'amber_parriable',
      duration: 0.55,
      damageMult: 1.0,
    });
    expect(chooseEnemyTelegraph(2, false)).toEqual({
      kind: 'red_unblockable',
      duration: 0.80,
      damageMult: 1.55,
    });
    expect(chooseEnemyTelegraph(5, false).kind).toBe('red_unblockable');

    // Heavy archetype: every 2nd attack (index 1, 3, ...) is red_unblockable
    expect(chooseEnemyTelegraph(0, true).kind).toBe('amber_parriable');
    expect(chooseEnemyTelegraph(1, true)).toEqual({
      kind: 'red_unblockable',
      duration: 0.80,
      damageMult: 1.55,
    });
    expect(chooseEnemyTelegraph(2, true).kind).toBe('amber_parriable');
    expect(chooseEnemyTelegraph(3, true).kind).toBe('red_unblockable');
  });
});
