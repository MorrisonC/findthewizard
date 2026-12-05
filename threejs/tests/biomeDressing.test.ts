import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import manifest from '../src/data/world_manifest.json';
import pbrMaterials from '../src/data/pbr_materials.json';
import {
  BIOME_IDS,
  BIOME_PALETTES,
  getBiomeForScene,
  buildBiomeDressing,
  applyBiomePbrMaterials,
  type BiomeId,
} from '../src/core/BiomeDressing';
import {
  AtmosphereFX,
  ATMOSPHERE_PARTICLE_COUNT,
  BIOME_PARTICLE_CONFIGS,
} from '../src/core/AtmosphereFX';

const REPRESENTATIVE_SCENES: Record<BiomeId, string> = {
  crag_courtyard: 'S00',
  wayfarer_town: 'WR1',
  undercrypt_cave: 'U1',
  gothic_keep: 'GH1',
  arcane_garden: 'AG1',
  observatory_void: 'AT1',
};

function collectMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) meshes.push(node);
  });
  return meshes;
}

describe('BiomeDressing', () => {
  it('maps all 55 scenes from world_manifest.json across all 6 biomes', () => {
    const scenes = manifest.mvpVerticalSliceScenes as Array<{ id: string }>;
    expect(scenes).toHaveLength(55);

    const counts: Record<BiomeId, number> = {
      crag_courtyard: 0,
      wayfarer_town: 0,
      undercrypt_cave: 0,
      gothic_keep: 0,
      arcane_garden: 0,
      observatory_void: 0,
    };

    for (const scene of scenes) {
      const biome = getBiomeForScene(scene.id);
      expect(BIOME_IDS).toContain(biome);
      counts[biome]++;
    }

    expect(counts.crag_courtyard).toBe(6);
    expect(counts.wayfarer_town).toBe(1);
    expect(counts.undercrypt_cave).toBe(4);
    expect(counts.gothic_keep).toBe(20);
    expect(counts.arcane_garden).toBe(3);
    expect(counts.observatory_void).toBe(21);

    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    expect(total).toBe(55);
  });

  it('defines valid PBR slugs and fog parameters in BIOME_PALETTES for all 6 biomes', () => {
    const knownSlugs = new Set(Object.keys(pbrMaterials.materials));
    for (const biome of BIOME_IDS) {
      const palette = BIOME_PALETTES[biome];
      expect(palette.id).toBe(biome);
      expect(knownSlugs.has(palette.floorSlug)).toBe(true);
      expect(knownSlugs.has(palette.wallSlug)).toBe(true);
      expect(palette.fogDensity).toBeGreaterThan(0);
      expect(Number.isFinite(palette.fogHex)).toBe(true);
    }
  });

  it('builds non-empty grounded dressing with <= 12 meshes and valid bounds for all 6 biomes', () => {
    const hw = 18;
    const hh = 18;

    for (const biome of BIOME_IDS) {
      const sceneId = REPRESENTATIVE_SCENES[biome];
      const group = buildBiomeDressing(sceneId, hw, hh);
      const meshes = collectMeshes(group);

      expect(meshes.length, `${biome} mesh count`).toBeGreaterThan(0);
      expect(meshes.length, `${biome} mesh count`).toBeLessThanOrEqual(12);

      const box = new THREE.Box3().setFromObject(group);
      expect(box.isEmpty()).toBe(false);
      expect(Number.isFinite(box.min.x)).toBe(true);
      expect(Number.isFinite(box.max.x)).toBe(true);
      expect(Number.isFinite(box.min.y)).toBe(true);
      expect(Number.isFinite(box.max.y)).toBe(true);
      expect(Number.isFinite(box.min.z)).toBe(true);
      expect(Number.isFinite(box.max.z)).toBe(true);
      expect(box.min.y, `${biome} min.y grounded`).toBeGreaterThanOrEqual(0);

      for (const mesh of meshes) {
        expect(mesh.name.length).toBeGreaterThan(0);
        expect(mesh.geometry.name.length).toBeGreaterThan(0);
        const mat = mesh.material as THREE.Material;
        expect(mat.name.length).toBeGreaterThan(0);
      }

      // Check tall non-flat dressing does not block center spawn (0, 0, 4) or doorways
      const checkZones: Array<[number, number, string]> = [
        [0, 4, 'center spawn'],
        [0, -hh, 'north doorway'],
        [0, hh, 'south doorway'],
        [-hw, 0, 'west doorway'],
        [hw, 0, 'east doorway'],
      ];
      for (const mesh of meshes) {
        const posAttr = mesh.geometry.getAttribute('position');
        for (let i = 0; i < posAttr.count; i++) {
          const vx = posAttr.getX(i);
          const vy = posAttr.getY(i);
          const vz = posAttr.getZ(i);
          if (vy <= 0.15) continue; // walkable flat floor trim/carpet/water
          for (const [zx, zz, label] of checkZones) {
            const dist = Math.hypot(vx - zx, vz - zz);
            expect(dist, `${biome} ${mesh.name} intrudes on ${label}`).toBeGreaterThan(1.4);
          }
        }
      }
    }
  });

  it('applyBiomePbrMaterials never throws in headless environments without DOM texture decoding', async () => {
    const room = new THREE.Group();
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(26, 0.4, 26),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    floor.name = 'room_floor';
    floor.position.set(0, -0.2, 0);

    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(26, 5, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x475569 })
    );
    walls.name = 'PerimeterWalls_S00';
    walls.position.set(0, 2.5, -13);

    room.add(floor, walls);

    const updated = await applyBiomePbrMaterials(room, 'S00');
    expect(Number.isInteger(updated)).toBe(true);
    expect(updated).toBeGreaterThanOrEqual(0);
  });

  it('applyBiomePbrMaterials binds floor and wall PBR materials when loader resolves', async () => {
    const fakeTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const loadSpy = vi
      .spyOn(THREE.TextureLoader.prototype, 'loadAsync')
      .mockResolvedValue(fakeTex);

    try {
      const room = new THREE.Group();
      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(26, 0.4, 26),
        new THREE.MeshStandardMaterial({ color: 0x1e293b })
      );
      floor.name = 'ModularFloor_Base';
      floor.position.set(0, -0.2, 0);

      const walls = new THREE.Mesh(
        new THREE.BoxGeometry(26, 5, 0.6),
        new THREE.MeshStandardMaterial({ color: 0x475569 })
      );
      walls.name = 'PerimeterWalls_GH1';
      walls.position.set(0, 2.5, -13);

      const prop = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ color: 0x888888 })
      );
      prop.name = 'decorative_crate';
      prop.position.set(4, 0.5, 4);

      room.add(floor, walls, prop);

      const updated = await applyBiomePbrMaterials(room, 'GH1');
      expect(updated).toBe(2);
      expect(floor.material).not.toBe(prop.material);
      expect((floor.material as THREE.Material).userData.sharedResource).toBe(true);
      expect((walls.material as THREE.Material).userData.sharedResource).toBe(true);
    } finally {
      loadSpy.mockRestore();
      fakeTex.dispose();
    }
  });
});

describe('AtmosphereFX', () => {
  it('initializes 140 particles with dynamic userData and frustumCulled=false', () => {
    const fx = new AtmosphereFX();
    expect(fx.points).toBeInstanceOf(THREE.Points);
    expect(fx.points.userData.dynamic).toBe(true);
    expect(fx.points.frustumCulled).toBe(false);

    const posAttr = fx.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    expect(posAttr.count).toBe(ATMOSPHERE_PARTICLE_COUNT);
    expect(ATMOSPHERE_PARTICLE_COUNT).toBe(140);
    fx.dispose();
  });

  it('switches cleanly across all 6 biomes and updates positions without NaNs', () => {
    const fx = new AtmosphereFX();
    const posAttr = fx.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;

    for (const biome of BIOME_IDS) {
      fx.setBiome(biome);
      expect(fx.getBiome()).toBe(biome);

      const cfg = BIOME_PARTICLE_CONFIGS[biome];
      expect(fx.points.material.color.getHex()).toBe(cfg.color);
      expect(fx.points.material.size).toBeCloseTo(cfg.size, 5);

      const before = arr.slice();
      const anchor = { x: 12, y: 1, z: -8 };
      fx.update(0.05, anchor);

      let moved = false;
      for (let i = 0; i < arr.length; i += 3) {
        const x = arr[i];
        const y = arr[i + 1];
        const z = arr[i + 2];
        expect(Number.isFinite(x)).toBe(true);
        expect(Number.isFinite(y)).toBe(true);
        expect(Number.isFinite(z)).toBe(true);

        // Wrapped cleanly around anchorPos
        expect(Math.abs(x - anchor.x)).toBeLessThanOrEqual(cfg.spreadRadius + 0.001);
        expect(y - anchor.y).toBeGreaterThanOrEqual(0.14);
        expect(y - anchor.y).toBeLessThanOrEqual(0.15 + cfg.heightRange + 0.001);
        expect(Math.abs(z - anchor.z)).toBeLessThanOrEqual(cfg.spreadRadius + 0.001);

        if (x !== before[i] || y !== before[i + 1] || z !== before[i + 2]) {
          moved = true;
        }
      }
      expect(moved).toBe(true);
    }

    fx.dispose();
  });
});
