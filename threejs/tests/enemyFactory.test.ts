import { describe, it, expect, vi, afterEach } from 'vitest';
import * as THREE from 'three';
import {
  EnemyFactory,
  snapObjectToFloor,
  type EnemyArchetype,
  type EnemySpawnConfig,
} from '../src/systems/EnemyFactory';
import { PuzzleFactory } from '../src/systems/PuzzleFactory';
import { AssetLoader } from '../src/core/AssetLoader';

function makeConfig(overrides: Partial<EnemySpawnConfig> = {}): EnemySpawnConfig {
  return {
    encounterId: 'enc_test_guard',
    sceneId: 'GH3',
    modelId: 'procedural_rig',
    name: 'Test Sentinel',
    position: [0, 0, 0],
    level: 1,
    baseHp: 200,
    baseArmor: 0,
    baseDamage: 20,
    basePoise: 50,
    isBoss: false,
    floating: false,
    ...overrides,
  };
}

describe('EnemyFactory', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('grounds non-floating enemies strictly to floorY and oscillates floating enemies', () => {
    const grounded = EnemyFactory.spawnEnemy(null, makeConfig({ position: [0, 1.5, 0], floating: false }));
    const groundedBox = new THREE.Box3().setFromObject(grounded.group);
    expect(groundedBox.min.y).toBeCloseTo(1.5, 4);

    const farPlayer = new THREE.Vector3(50, 1.5, 50);
    grounded.update(0.25, farPlayer);
    expect(grounded.group.position.y).toBe(grounded.baseGroundY);

    const floating = EnemyFactory.spawnEnemy(
      null,
      makeConfig({ encounterId: 'enc_wraith', position: [2, 0.5, 0], floating: true, hoverHeight: 0.6 })
    );
    const floatBox = new THREE.Box3().setFromObject(floating.group);
    expect(floatBox.min.y).toBeCloseTo(1.1, 4);

    floating.update(0.3, farPlayer);
    expect(floating.group.position.y).not.toBe(floating.baseGroundY);
    expect(Math.abs(floating.group.position.y - floating.baseGroundY)).toBeLessThanOrEqual(0.12 + 1e-6);
  });

  it('snapObjectToFloor handles NaN/non-finite bounds safely', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute([NaN, NaN, NaN, 1, 2, 3], 3));
    const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial());
    mesh.position.y = NaN;

    const y = snapObjectToFloor(mesh, 1.25, false, 0);
    expect(Number.isFinite(y)).toBe(true);
    expect(y).toBeCloseTo(1.25, 5);
    expect(mesh.position.y).toBeCloseTo(1.25, 5);
  });

  it('scales telegraph ring inward and ramps opacity smoothly during windup', () => {
    // Force light_parriable attack roll (>= 0.35 for phase 1)
    vi.spyOn(Math, 'random').mockReturnValue(0.8);
    const enemy = EnemyFactory.spawnEnemy(null, makeConfig({ position: [0, 0, 0] }));
    const nearPlayer = new THREE.Vector3(0, 0, 2.0);

    // Exhaust initial idle timer to enter windup
    enemy.stateTimer = 0.01;
    enemy.update(0.02, nearPlayer);
    expect(enemy.attackState).toBe('windup');
    expect(enemy.attackType).toBe('light_parriable');

    const ringMat = enemy.telegraphRing.material as THREE.MeshBasicMaterial;
    const earlyScale = enemy.telegraphRing.scale.x;
    const earlyOpacity = ringMat.opacity;

    // Advance partway through windup (0.65s total)
    enemy.update(0.3, nearPlayer);
    const midScale = enemy.telegraphRing.scale.x;
    const midOpacity = ringMat.opacity;

    enemy.update(0.25, nearPlayer);
    const lateScale = enemy.telegraphRing.scale.x;
    const lateOpacity = ringMat.opacity;

    expect(midScale).toBeLessThan(earlyScale);
    expect(lateScale).toBeLessThan(midScale);
    expect(midOpacity).toBeGreaterThan(earlyOpacity);
    expect(lateOpacity).toBeGreaterThan(midOpacity);
  });

  it('onParried succeeds on light_parriable attacks and fails on unblockable/idle/dead states', () => {
    const enemy = EnemyFactory.spawnEnemy(null, makeConfig());
    const ringMat = enemy.telegraphRing.material as THREE.MeshBasicMaterial;

    // Fails in idle
    expect(enemy.onParried?.()).toBe(false);

    // Fails on heavy_unblockable windup
    enemy.attackState = 'windup';
    enemy.attackType = 'heavy_unblockable';
    ringMat.opacity = 0.6;
    expect(enemy.onParried?.()).toBe(false);
    expect(enemy.isStunned).toBe(false);

    // Fails on aoe_nova active_swing
    enemy.attackState = 'active_swing';
    enemy.attackType = 'aoe_nova';
    expect(enemy.onParried?.()).toBe(false);
    expect(enemy.isStunned).toBe(false);

    // Succeeds on light_parriable windup
    enemy.attackState = 'windup';
    enemy.attackType = 'light_parriable';
    ringMat.opacity = 0.7;
    expect(enemy.onParried?.()).toBe(true);
    expect(enemy.isStunned).toBe(true);
    expect(enemy.stunTimer).toBe(2.0);
    expect(enemy.attackState).toBe('idle');
    expect(ringMat.opacity).toBe(0);

    // Clear stun and verify active_swing light_parriable also succeeds
    enemy.isStunned = false;
    enemy.stunTimer = 0;
    enemy.attackState = 'active_swing';
    enemy.attackType = 'light_parriable';
    ringMat.opacity = 0.85;
    expect(enemy.onParried?.()).toBe(true);
    expect(enemy.isStunned).toBe(true);
    expect(enemy.stunTimer).toBe(2.0);
    expect(ringMat.opacity).toBe(0);

    // Fails when dead
    enemy.playDeath();
    enemy.attackState = 'windup';
    enemy.attackType = 'light_parriable';
    expect(enemy.onParried?.()).toBe(false);
  });

  it('triggers guard break stun when poise reaches zero', () => {
    const enemy = EnemyFactory.spawnEnemy(null, makeConfig({ baseHp: 300, basePoise: 40 }));
    enemy.attackState = 'windup';
    const ringMat = enemy.telegraphRing.material as THREE.MeshBasicMaterial;
    ringMat.opacity = 0.6;

    const hit1 = enemy.takeDamage(20, 20);
    expect(hit1.guardBroken).toBe(false);
    expect(enemy.isStunned).toBe(false);

    const hit2 = enemy.takeDamage(20, 25);
    expect(hit2.guardBroken).toBe(true);
    expect(enemy.isStunned).toBe(true);
    expect(enemy.stunTimer).toBe(2.5);
    expect(enemy.attackState).toBe('idle');
    expect(ringMat.opacity).toBe(0);
  });

  it('executes boss phase 1 -> 2 -> 3 transitions across HP thresholds', () => {
    const boss = EnemyFactory.spawnEnemy(
      null,
      makeConfig({ encounterId: 'enc_boss', isBoss: true, baseHp: 300, baseArmor: 0, basePoise: 500 })
    );
    expect(boss.bossPhase).toBe(1);

    // Drop HP below 66% (<= 198) -> Phase 2
    const p2 = boss.takeDamage(120, 10);
    expect(p2.phaseTransitioned).toBe(true);
    expect(p2.newPhase).toBe(2);
    expect(boss.bossPhase).toBe(2);

    // Drop HP below 33% (<= 99) -> Phase 3
    const p3 = boss.takeDamage(100, 10);
    expect(p3.phaseTransitioned).toBe(true);
    expect(p3.newPhase).toBe(3);
    expect(boss.bossPhase).toBe(3);
  });

  it('playDeath cleans up telegraph ring, attack state, and blocks further damage', () => {
    const enemy = EnemyFactory.spawnEnemy(null, makeConfig());
    const ringMat = enemy.telegraphRing.material as THREE.MeshBasicMaterial;
    enemy.attackState = 'active_swing';
    ringMat.opacity = 0.85;
    enemy.telegraphRing.scale.set(0.7, 0.7, 0.7);

    enemy.playDeath();
    expect(enemy.dead).toBe(true);
    expect(enemy.attackState).toBe('idle');
    expect(ringMat.opacity).toBe(0);
    expect(enemy.telegraphRing.scale.x).toBe(1);
    expect(enemy.group.rotation.x).toBeCloseTo(-Math.PI / 2, 5);

    const afterDeath = enemy.takeDamage(50, 50);
    expect(afterDeath.finalDamage).toBe(0);
  });

  it('defaults archetype to sentinel and assigns distinct xpReward and moonReward per archetype', () => {
    const defaultEnemy = EnemyFactory.spawnEnemy(null, makeConfig());
    expect(defaultEnemy.archetype).toBe('sentinel');
    expect(defaultEnemy.xpReward).toBe(25);
    expect(defaultEnemy.moonReward).toBe(8);

    const expectedRewards: Record<EnemyArchetype, { xp: number; moon: number }> = {
      sentinel: { xp: 25, moon: 8 },
      lantern_archer: { xp: 30, moon: 10 },
      mirror_wraith: { xp: 40, moon: 14 },
      iron_stalker: { xp: 28, moon: 9 },
      heavy_executioner: { xp: 55, moon: 18 },
    };

    for (const [archetype, rewards] of Object.entries(expectedRewards) as Array<
      [EnemyArchetype, { xp: number; moon: number }]
    >) {
      const enemy = EnemyFactory.spawnEnemy(null, makeConfig({ archetype }));
      expect(enemy.archetype).toBe(archetype);
      expect(enemy.xpReward).toBe(rewards.xp);
      expect(enemy.moonReward).toBe(rewards.moon);
    }
  });

  it('lantern_archer maintains standoff range (4.5-8.0m) and fires cyan telegraphed starlight attacks', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.8);

    // Backs away when player is closer than 3.5m
    const closeArcher = EnemyFactory.spawnEnemy(
      null,
      makeConfig({ archetype: 'lantern_archer', position: [0, 0, 0] })
    );
    expect(closeArcher.preferredRange).toBeGreaterThanOrEqual(4.5);
    expect(closeArcher.preferredRange).toBeLessThanOrEqual(8.0);
    closeArcher.update(0.3, new THREE.Vector3(0, 0, 2.0));
    expect(closeArcher.group.position.z).toBeLessThan(0);

    // Closes in when player is farther than 8.5m
    const farArcher = EnemyFactory.spawnEnemy(
      null,
      makeConfig({ archetype: 'lantern_archer', position: [0, 0, 0] })
    );
    farArcher.update(0.3, new THREE.Vector3(0, 0, 11.0));
    expect(farArcher.group.position.z).toBeGreaterThan(0);

    // Holds range at 6.0m and fires cyan telegraphed attack
    const rangedArcher = EnemyFactory.spawnEnemy(
      null,
      makeConfig({ archetype: 'lantern_archer', position: [0, 0, 0] })
    );
    const targetPos = new THREE.Vector3(0, 0, 6.0);
    rangedArcher.stateTimer = 0.01;
    rangedArcher.update(0.02, targetPos);
    expect(rangedArcher.group.position.z).toBeCloseTo(0, 5);
    expect(rangedArcher.attackState).toBe('windup');
    expect(rangedArcher.attackType).toBe('light_parriable');
    const ringMat = rangedArcher.telegraphRing.material as THREE.MeshBasicMaterial;
    expect(ringMat.color.getHex()).toBe(0x22d3ee);

    // Finish windup (0.75s) -> active_swing records lastRangedShotAt
    rangedArcher.update(0.8, targetPos);
    expect(rangedArcher.attackState).toBe('active_swing');
    expect(rangedArcher.lastRangedShotAt).toBeDefined();
  });

  it('mirror_wraith floats automatically with translucent amethyst form and flanks laterally', () => {
    const wraith = EnemyFactory.spawnEnemy(
      null,
      makeConfig({ archetype: 'mirror_wraith', position: [0, 0, 0], floating: undefined })
    );
    expect(wraith.floating).toBe(true);
    const box = new THREE.Box3().setFromObject(wraith.group);
    expect(box.min.y).toBeCloseTo(wraith.hoverHeight, 3);

    // Verify translucent amethyst body material exists
    let hasTranslucentMesh = false;
    wraith.group.traverse((child) => {
      if (child instanceof THREE.Mesh && child !== wraith.telegraphRing) {
        const mat = child.material as THREE.MeshStandardMaterial;
        if (mat.transparent && mat.opacity < 1) {
          hasTranslucentMesh = true;
        }
      }
    });
    expect(hasTranslucentMesh).toBe(true);

    // Advance toward player on +Z and verify lateral X flanking drift
    wraith.update(0.4, new THREE.Vector3(0, 0, 8.0));
    expect(wraith.group.position.z).toBeGreaterThan(0);
    expect(Math.abs(wraith.group.position.x)).toBeGreaterThan(0.1);
  });

  it('iron_stalker closes distance at walk speed 3.1 and executes fast strikes', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.8);
    const sentinel = EnemyFactory.spawnEnemy(null, makeConfig({ archetype: 'sentinel', position: [0, 0, 0] }));
    const stalker = EnemyFactory.spawnEnemy(null, makeConfig({ archetype: 'iron_stalker', position: [0, 0, 0] }));

    const farTarget = new THREE.Vector3(0, 0, 10.0);
    sentinel.update(0.5, farTarget);
    stalker.update(0.5, farTarget);

    // 3.1 * 0.5 = 1.55m vs sentinel 2.1 * 0.5 = 1.05m
    expect(stalker.group.position.z).toBeCloseTo(1.55, 3);
    expect(stalker.group.position.z).toBeGreaterThan(sentinel.group.position.z);

    // Fast windup (0.45s completes within 0.5s)
    const closeTarget = new THREE.Vector3(0, 0, 1.55 + 1.5);
    stalker.stateTimer = 0.01;
    stalker.update(0.02, closeTarget);
    expect(stalker.attackState).toBe('windup');
    expect(stalker.attackType).toBe('light_parriable');
    stalker.update(0.5, closeTarget);
    expect(stalker.attackState).toBe('active_swing');
  });

  it('heavy_executioner has towering scale, higher HP/poise, and primarily red unblockable cleaves', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const sentinel = EnemyFactory.spawnEnemy(null, makeConfig({ archetype: 'sentinel' }));
    const exec = EnemyFactory.spawnEnemy(null, makeConfig({ archetype: 'heavy_executioner' }));

    expect(exec.maxHp).toBeGreaterThan(sentinel.maxHp);
    expect(exec.maxPoise).toBeGreaterThan(sentinel.maxPoise);

    // Taller bounding box due to 1.22 scale
    const sentinelBox = new THREE.Box3().setFromObject(sentinel.group);
    const execBox = new THREE.Box3().setFromObject(exec.group);
    expect(execBox.max.y - execBox.min.y).toBeGreaterThan(sentinelBox.max.y - sentinelBox.min.y);

    // At roll = 0.5, heavy_executioner chooses heavy_unblockable with red telegraph ring
    exec.stateTimer = 0.01;
    exec.update(0.02, new THREE.Vector3(0, 0, 2.0));
    expect(exec.attackState).toBe('windup');
    expect(exec.attackType).toBe('heavy_unblockable');
    const ringMat = exec.telegraphRing.material as THREE.MeshBasicMaterial;
    expect(ringMat.color.getHex()).toBe(0xef4444);
    expect(exec.onParried?.()).toBe(false);
  });
});

describe('PuzzleFactory Phase 8/9 Blender props', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves the 4 authored Blender puzzle props and grounds them cleanly to pos.y', async () => {
    vi.spyOn(AssetLoader, 'load').mockImplementation(async () => {
      const modelScene = new THREE.Group();
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1, 2, 1),
        new THREE.MeshStandardMaterial({ color: 0xffffff })
      );
      // Center of box at local Y=0 => min.y = -1 before grounding
      modelScene.add(mesh);
      return { scene: modelScene, animations: [] } as any;
    });

    const expected: Array<{ id: string; modelPath: string; requiredItem?: string }> = [
      { id: 'puz_ow9_orrery', modelPath: '/assets/models/props/orrery_armillary.glb' },
      { id: 'puz_jc1_glyphs', modelPath: '/assets/models/props/jester_plinth.glb' },
      { id: 'puz_mz1_waystones', modelPath: '/assets/models/props/waystone_runic.glb' },
      { id: 'puz_rc9_gravity', modelPath: '/assets/models/props/gravity_lever.glb', requiredItem: 'ITEM_IRON_NAIL' },
    ];

    for (const item of expected) {
      const handle = await PuzzleFactory.spawn(item.id, { x: 1, y: 0.5, z: -2 });
      expect(handle.modelPath).toBe(item.modelPath);
      expect(handle.requiredItem).toBe(item.requiredItem);

      handle.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(handle.model);
      expect(box.min.y).toBeCloseTo(0.5, 4);
    }

    expect(PuzzleFactory.canSolveWithInventory('puz_rc9_gravity', [])).toBe(false);
    expect(PuzzleFactory.canSolveWithInventory('puz_rc9_gravity', ['ITEM_IRON_NAIL'])).toBe(true);
  });
});
