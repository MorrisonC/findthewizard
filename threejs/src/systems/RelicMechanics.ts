import * as THREE from 'three';
import { SoundFX } from '../core/SoundFX';
import { GlobalEventBus } from '../core/EventBus';

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export interface TruthLensUniforms {
  uTruthLensActive: { value: number };
  uPlayerPosition: { value: THREE.Vector3 };
  uRadius: { value: number };
}

export class TruthLensSystem {
  public active = false;
  public uniforms: TruthLensUniforms;
  private illusoryObjects: THREE.Object3D[] = [];
  private decoyObjects: THREE.Object3D[] = [];
  private phaseInterval: ReturnType<typeof setInterval> | null = null;
  private isPhasing = false;

  constructor() {
    this.uniforms = {
      uTruthLensActive: { value: 0.0 },
      uPlayerPosition: { value: new THREE.Vector3() },
      uRadius: { value: 12.0 },
    };
  }

  public registerIllusoryObject(obj: THREE.Object3D): void {
    this.illusoryObjects.push(obj);
  }

  public registerDecoyObject(obj: THREE.Object3D): void {
    this.decoyObjects.push(obj);
  }

  public clearSceneObjects(): void {
    this.illusoryObjects.length = 0;
    this.decoyObjects.length = 0;
  }

  public setActive(active: boolean, playerPos?: THREE.Vector3): void {
    this.active = active;
    this.uniforms.uTruthLensActive.value = active ? 1.0 : 0.0;
    if (playerPos) {
      this.uniforms.uPlayerPosition.value.copy(playerPos);
    }

    if (active) {
      SoundFX.startTruthLensHum();
    } else {
      SoundFX.stopTruthLensHum();
    }

    // Dissolve illusory walls and reveal true decoys
    for (const obj of this.illusoryObjects) {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const mat = child.material as THREE.MeshStandardMaterial;
          if (mat) {
            mat.transparent = true;
            mat.opacity = active ? 0.22 : 1.0;
          }
        }
      });
    }

    // Highlight true decoys in HM1, CO3, and SAN1 with cyan-violet rim glow
    for (const obj of this.decoyObjects) {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const mat = child.material as THREE.MeshStandardMaterial;
          if (mat && 'emissive' in mat) {
            if (active) {
              mat.emissive.setHex(0xa855f7); // cyan-violet rim glow
              mat.emissiveIntensity = 2.4;
            } else {
              mat.emissive.setHex(0x000000);
              mat.emissiveIntensity = 0.0;
            }
          }
        }
      });
    }

    GlobalEventBus.emit('ITEM_USED', { itemId: 'ITEM_TRUTH_LENS' });
  }

  public update(playerPos: THREE.Vector3): void {
    this.uniforms.uPlayerPosition.value.copy(playerPos);
  }

  /**
   * Phase through modular mirror doors (KIT_Door_Mirror_2.glb or crystal_theater_mirror.glb).
   */
  public phaseThroughMirror(
    playerGroup: THREE.Object3D,
    mirrorObject: THREE.Object3D,
    onComplete?: () => void
  ): void {
    if (this.isPhasing) return;
    this.isPhasing = true;

    SoundFX.playGlassShatter();
    const forward = new THREE.Vector3();
    mirrorObject.getWorldDirection(forward);

    const startPos = playerGroup.position.clone();
    const endPos = startPos.clone().addScaledVector(forward, 2.8);

    let progress = 0;
    this.phaseInterval = setInterval(() => {
      progress += 0.08;
      if (progress >= 1.0) {
        if (this.phaseInterval !== null) {
          clearInterval(this.phaseInterval);
          this.phaseInterval = null;
        }
        this.isPhasing = false;
        playerGroup.position.copy(endPos);
        onComplete?.();
        GlobalEventBus.emit('ITEM_USED', { itemId: 'ABILITY_MIRROR_PHASE' });
      } else {
        const eased = smoothstep(progress);
        playerGroup.position.lerpVectors(startPos, endPos, eased);
      }
    }, 16);
  }

  public dispose(): void {
    if (this.phaseInterval !== null) {
      clearInterval(this.phaseInterval);
      this.phaseInterval = null;
    }
    this.isPhasing = false;
    if (this.active) {
      this.active = false;
      this.uniforms.uTruthLensActive.value = 0.0;
      SoundFX.stopTruthLensHum();
    }
    this.clearSceneObjects();
  }
}

export interface AcousticTarget {
  id: string;
  position: THREE.Vector3;
  type: 'spectral_enemy' | 'resonant_switch' | 'prop';
  onHit?: () => void;
}

export class EchoBellSystem {
  private activeRings: { mesh: THREE.Mesh; radius: number; maxRadius: number; speed: number; opacity: number }[] = [];

  public emitAcousticRing(
    scene: THREE.Scene,
    origin: THREE.Vector3,
    targets: AcousticTarget[] = []
  ): THREE.Mesh {
    SoundFX.playEchoBell();

    const geom = new THREE.TorusGeometry(0.3, 0.06, 16, 48);
    geom.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(geom, mat);
    ringMesh.position.set(origin.x, origin.y + 0.1, origin.z);
    scene.add(ringMesh);

    const ringData = {
      mesh: ringMesh,
      radius: 0.3,
      maxRadius: 8.5,
      speed: 7.2,
      opacity: 1.0,
    };
    this.activeRings.push(ringData);

    // Apply pushback to spectral enemies and activate resonant switches
    for (const target of targets) {
      const dist = origin.distanceTo(target.position);
      if (dist <= 8.5) {
        if (target.type === 'spectral_enemy') {
          // Push back spectral enemies (mirror_wraith, poltergeist, paradox_wraith)
          const pushDir = target.position.clone().sub(origin).setY(0);
          if (pushDir.lengthSq() < 1e-6) {
            pushDir.set(0, 0, 1);
          } else {
            pushDir.normalize();
          }
          target.position.addScaledVector(pushDir, 3.5);
          target.onHit?.();
        } else if (target.type === 'resonant_switch') {
          target.onHit?.();
          SoundFX.playPuzzleSolved();
        }
      }
    }

    GlobalEventBus.emit('ITEM_USED', { itemId: 'relic_echo_bell' });
    return ringMesh;
  }

  public update(dt: number): void {
    for (let i = this.activeRings.length - 1; i >= 0; i--) {
      const ring = this.activeRings[i];
      ring.radius += ring.speed * dt;
      const s = ring.radius / 0.3;
      ring.mesh.scale.set(s, s, s);

      const progress = ring.radius / ring.maxRadius;
      const mat = ring.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 1.0 - progress);

      if (ring.radius >= ring.maxRadius) {
        ring.mesh.geometry.dispose();
        (ring.mesh.material as THREE.Material).dispose();
        ring.mesh.parent?.remove(ring.mesh);
        this.activeRings.splice(i, 1);
      }
    }
  }

  public clear(): void {
    for (const ring of this.activeRings) {
      ring.mesh.geometry.dispose();
      const mat = ring.mesh.material;
      if (Array.isArray(mat)) {
        for (const m of mat) m.dispose();
      } else {
        mat.dispose();
      }
      ring.mesh.parent?.remove(ring.mesh);
    }
    this.activeRings.length = 0;
  }
}

export class EscherGravitySystem {
  public currentGravityVector = new THREE.Vector3(0, -9.81, 0);
  public isAnchored = false;
  private transitionInterval: ReturnType<typeof setInterval> | null = null;
  private isTransitioning = false;

  /**
   * Slerp the room's gravity vector and camera roll by 90°.
   */
  public activateGravityAnchor(
    cameraRig: { camera?: THREE.Camera; roll?: number },
    onComplete?: () => void
  ): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;

    SoundFX.playGravityFlip();

    // Rotate gravity vector 90 degrees
    const oldGrav = this.currentGravityVector.clone();
    const newGrav = new THREE.Vector3(-oldGrav.y, oldGrav.x, 0);
    const startRoll = cameraRig.camera
      ? cameraRig.camera.rotation.z
      : (cameraRig.roll ?? 0);
    const targetRoll = startRoll + Math.PI / 2;

    let progress = 0;
    this.transitionInterval = setInterval(() => {
      progress += 0.05;
      if (progress >= 1.0) {
        if (this.transitionInterval !== null) {
          clearInterval(this.transitionInterval);
          this.transitionInterval = null;
        }
        this.isTransitioning = false;
        this.currentGravityVector.copy(newGrav);
        if (cameraRig.camera) {
          cameraRig.camera.rotation.z = targetRoll;
        }
        if ('roll' in cameraRig) {
          cameraRig.roll = targetRoll;
        }
        this.isAnchored = true;
        onComplete?.();
        GlobalEventBus.emit('ITEM_USED', { itemId: 'ITEM_IRON_NAIL' });
      } else {
        const eased = smoothstep(progress);
        this.currentGravityVector.lerpVectors(oldGrav, newGrav, eased);
        const currentRoll = THREE.MathUtils.lerp(startRoll, targetRoll, eased);
        if (cameraRig.camera) {
          cameraRig.camera.rotation.z = currentRoll;
        }
        if ('roll' in cameraRig) {
          cameraRig.roll = currentRoll;
        }
      }
    }, 16);
  }

  public dispose(): void {
    if (this.transitionInterval !== null) {
      clearInterval(this.transitionInterval);
      this.transitionInterval = null;
    }
    this.isTransitioning = false;
  }

  public pinIronNail(_anchorLocation: string): void {
    this.isAnchored = true;
    SoundFX.playPickup();
    GlobalEventBus.emit('ITEM_ACQUIRED', { itemId: 'ITEM_IRON_NAIL', quantity: 1 });
  }
}
