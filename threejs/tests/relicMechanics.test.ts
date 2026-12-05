import { describe, it, expect, vi, afterEach } from 'vitest';
import * as THREE from 'three';
import { TruthLensSystem, EchoBellSystem, EscherGravitySystem, type AcousticTarget } from '../src/systems/RelicMechanics';
import { BossVaelorEncounter, VAELOR_ENDINGS } from '../src/character/BossVaelorEncounter';

describe('RelicMechanics', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('TruthLensSystem', () => {
    it('toggles uTruthLensActive and dissolves illusory walls', () => {
      const lens = new TruthLensSystem();
      const wallMat = new THREE.MeshStandardMaterial({ opacity: 1.0 });
      const wall = new THREE.Mesh(new THREE.BoxGeometry(), wallMat);
      lens.registerIllusoryObject(wall);

      expect(lens.uniforms.uTruthLensActive.value).toBe(0.0);
      lens.setActive(true, new THREE.Vector3(1, 0, 2));
      expect(lens.uniforms.uTruthLensActive.value).toBe(1.0);
      expect(wallMat.opacity).toBeLessThan(0.3);

      lens.setActive(false);
      expect(lens.uniforms.uTruthLensActive.value).toBe(0.0);
      expect(wallMat.opacity).toBe(1.0);
    });

    it('highlights true decoys with cyan-violet rim glow', () => {
      const lens = new TruthLensSystem();
      const decoyMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
      const decoy = new THREE.Mesh(new THREE.BoxGeometry(), decoyMat);
      lens.registerDecoyObject(decoy);

      lens.setActive(true);
      expect(decoyMat.emissive.getHex()).toBe(0xa855f7);
      expect(decoyMat.emissiveIntensity).toBeGreaterThan(2.0);

      lens.setActive(false);
      expect(decoyMat.emissiveIntensity).toBe(0.0);
    });

    it('clears registered illusory and decoy objects on room change', () => {
      const lens = new TruthLensSystem();
      const wallMat = new THREE.MeshStandardMaterial({ opacity: 1.0 });
      const wall = new THREE.Mesh(new THREE.BoxGeometry(), wallMat);
      const decoyMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissiveIntensity: 0.0 });
      const decoy = new THREE.Mesh(new THREE.BoxGeometry(), decoyMat);

      lens.registerIllusoryObject(wall);
      lens.registerDecoyObject(decoy);
      lens.clearSceneObjects();

      lens.setActive(true);
      expect(wallMat.opacity).toBe(1.0);
      expect(decoyMat.emissive.getHex()).toBe(0x000000);
      expect(decoyMat.emissiveIntensity).toBe(0.0);
      lens.dispose();
    });

    it('guards overlapping phaseThroughMirror transitions and cleans up on dispose', () => {
      vi.useFakeTimers();
      const lens = new TruthLensSystem();
      const player = new THREE.Group();
      player.position.set(0, 0, 0);
      const mirror = new THREE.Object3D();
      let completions = 0;

      lens.phaseThroughMirror(player, mirror, () => { completions += 1; });
      // Overlapping call while phasing should be ignored
      lens.phaseThroughMirror(player, mirror, () => { completions += 1; });

      vi.advanceTimersByTime(400);
      expect(completions).toBe(1);
      expect(player.position.z).toBeCloseTo(2.8, 5);

      // Starting another phase and disposing mid-way cancels cleanly
      const startZ = player.position.z;
      lens.phaseThroughMirror(player, mirror, () => { completions += 1; });
      vi.advanceTimersByTime(48);
      lens.dispose();
      const posAfterDispose = player.position.z;
      expect(posAfterDispose).toBeGreaterThan(startZ);
      vi.advanceTimersByTime(400);
      expect(player.position.z).toBe(posAfterDispose);
      expect(completions).toBe(1);
    });
  });

  describe('EchoBellSystem', () => {
    it('emits expanding acoustic ring and pushes back spectral enemies', () => {
      const scene = new THREE.Scene();
      const bell = new EchoBellSystem();
      const enemyPos = new THREE.Vector3(2, 0, 0);
      let hitCalled = false;
      const targets: AcousticTarget[] = [
        {
          id: 'wraith_1',
          position: enemyPos,
          type: 'spectral_enemy',
          onHit: () => { hitCalled = true; },
        },
      ];

      const ring = bell.emitAcousticRing(scene, new THREE.Vector3(0, 0, 0), targets);
      expect(ring).toBeTruthy();
      expect(hitCalled).toBe(true);
      expect(enemyPos.x).toBeGreaterThan(4.0); // pushed back by 3.5m
    });

    it('handles zero-distance spectral enemy pushback without NaN and clears active rings', () => {
      const scene = new THREE.Scene();
      const bell = new EchoBellSystem();
      const enemyPos = new THREE.Vector3(1, 0, -2);
      let hitCalled = false;
      const targets: AcousticTarget[] = [
        {
          id: 'wraith_zero',
          position: enemyPos,
          type: 'spectral_enemy',
          onHit: () => { hitCalled = true; },
        },
      ];

      bell.emitAcousticRing(scene, new THREE.Vector3(1, 0, -2), targets);
      expect(hitCalled).toBe(true);
      expect(Number.isFinite(enemyPos.x)).toBe(true);
      expect(Number.isFinite(enemyPos.y)).toBe(true);
      expect(Number.isFinite(enemyPos.z)).toBe(true);
      expect(enemyPos.x).toBeCloseTo(1, 5);
      expect(enemyPos.z).toBeCloseTo(1.5, 5); // pushed +3.5 along fallback (0, 0, 1)

      expect(scene.children.length).toBe(1);
      bell.clear();
      expect(scene.children.length).toBe(0);
    });

    it('activates resonant switches within range', () => {
      const scene = new THREE.Scene();
      const bell = new EchoBellSystem();
      let switchActivated = false;
      const targets: AcousticTarget[] = [
        {
          id: 'switch_1',
          position: new THREE.Vector3(0, 0, 3),
          type: 'resonant_switch',
          onHit: () => { switchActivated = true; },
        },
      ];

      bell.emitAcousticRing(scene, new THREE.Vector3(0, 0, 0), targets);
      expect(switchActivated).toBe(true);
    });
  });

  describe('EscherGravitySystem', () => {
    it('pins iron nails and tracks anchor status', () => {
      const gravity = new EscherGravitySystem();
      expect(gravity.isAnchored).toBe(false);
      gravity.pinIronNail('RC1');
      expect(gravity.isAnchored).toBe(true);
    });

    it('rotates camera roll to exact startRoll + Math.PI / 2 and guards concurrent flips', () => {
      vi.useFakeTimers();
      const gravity = new EscherGravitySystem();
      const camera = new THREE.PerspectiveCamera();
      const startRoll = 0.25;
      camera.rotation.z = startRoll;
      const rig = { camera, roll: startRoll };
      let completions = 0;

      gravity.activateGravityAnchor(rig, () => { completions += 1; });
      // Concurrent flip while transitioning must be ignored
      gravity.activateGravityAnchor(rig, () => { completions += 1; });

      vi.advanceTimersByTime(160);
      expect(camera.rotation.z).toBeGreaterThan(startRoll);
      expect(camera.rotation.z).toBeLessThan(startRoll + Math.PI / 2);

      vi.advanceTimersByTime(400);
      expect(completions).toBe(1);
      expect(camera.rotation.z).toBeCloseTo(startRoll + Math.PI / 2, 6);
      expect(rig.roll).toBeCloseTo(startRoll + Math.PI / 2, 6);
      expect(gravity.currentGravityVector.x).toBeCloseTo(9.81, 5);
      expect(gravity.currentGravityVector.y).toBeCloseTo(0, 5);
      expect(gravity.isAnchored).toBe(true);

      // Dispose mid-transition cancels interval cleanly
      const midStartRoll = camera.rotation.z;
      gravity.activateGravityAnchor(rig, () => { completions += 1; });
      vi.advanceTimersByTime(64);
      gravity.dispose();
      const frozenRoll = camera.rotation.z;
      expect(frozenRoll).toBeGreaterThan(midStartRoll);
      vi.advanceTimersByTime(500);
      expect(camera.rotation.z).toBe(frozenRoll);
      expect(completions).toBe(1);
    });
  });
});

describe('BossVaelorEncounter 4-Phase & Endings', () => {
  it('executes all 4 phases sequentially across health thresholds', () => {
    const boss = new BossVaelorEncounter();
    expect(boss.phase).toBe(1);

    // Hit 1: 50 dmg leaves 130 HP (<= 75% maxHp of 180 = 135) -> Phase 2
    boss.receivePlayerHit(50, 20);
    expect(boss.phase).toBe(2);

    // Hit 2: 45 dmg leaves 85 HP (<= 50% maxHp of 180 = 90) -> Phase 3
    boss.receivePlayerHit(45, 20);
    expect(boss.phase).toBe(3);

    // Hit 3: 45 dmg leaves 40 HP (<= 25% maxHp of 180 = 45) -> Phase 4
    boss.receivePlayerHit(45, 20);
    expect(boss.phase).toBe(4);

    // Hit 4: 35 dmg leaves 5 HP (<= 5% maxHp of 180 = 9) -> Ending Ready
    const hit4 = boss.receivePlayerHit(35, 20);
    expect(hit4.endingReady).toBe(true);
    expect(boss.endingChoiceAvailable).toBe(true);
  });

  it('provides all 4 canonical GDD ending choices', () => {
    const boss = new BossVaelorEncounter();
    expect(VAELOR_ENDINGS.length).toBe(4);

    const ending2 = boss.selectEnding(2);
    expect(ending2.key).toBe('unmaking');
    expect(boss.isDead).toBe(true);
    expect(boss.selectedEnding).toBe(ending2);
  });
});
