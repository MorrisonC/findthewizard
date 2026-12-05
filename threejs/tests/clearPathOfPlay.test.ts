import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import roomLootChests from '../src/data/room_loot_chests.json';
import roomStoryEvents from '../src/data/room_story_events.json';
import worldManifest from '../src/data/world_manifest.json';
import { FORTRESS_EXITS, type DoorDef } from '../src/data/doorGraph';
import { buildBiomeDressing, isInsideClearPath } from '../src/core/BiomeDressing';

interface ManifestScene {
  id: string;
  bounds?: { width: number; height: number };
}

const scenes = worldManifest.mvpVerticalSliceScenes as ManifestScene[];
const sceneById = new Map<string, ManifestScene>(scenes.map((s) => [s.id, s]));

function getManifestHalfExtents(sceneId: string): { hw: number; hh: number } {
  const bounds = sceneById.get(sceneId)?.bounds ?? { width: 36, height: 36 };
  return { hw: bounds.width / 2, hh: bounds.height / 2 };
}

function getRuntimeHalfExtents(sceneId: string): { hw: number; hh: number } {
  const isCustomCompound =
    sceneId === 'MH1' || sceneId === 'SAN1' || sceneId === 'BQ1' || sceneId === 'AG1';
  const isExtendedHall = sceneId === 'CO1' || sceneId === 'CO3';
  if (isCustomCompound) {
    return getManifestHalfExtents(sceneId);
  }
  return { hw: 18, hh: isExtendedHall ? 24 : 18 };
}

describe('Clear Path-of-Play Audit', () => {
  it('verifies all loot chests clear cardinal door corridors, door arrival thresholds, and stay inside room half-extents', () => {
    expect(roomLootChests.length).toBeGreaterThan(0);

    for (const chest of roomLootChests) {
      const exits: DoorDef[] = FORTRESS_EXITS[chest.sceneId] ?? [];
      expect(exits.length, `${chest.sceneId} missing FORTRESS_EXITS`).toBeGreaterThan(0);

      const [x, y, z] = chest.position;
      expect(y).toBe(0);

      const hasNS = exits.some((d) => Math.abs(d.z) >= 4);
      const hasEW = exits.some((d) => Math.abs(d.x) >= 4);

      if (hasNS) {
        expect(
          Math.abs(x),
          `${chest.id} (${chest.sceneId}) blocks N/S corridor at x=${x}`
        ).toBeGreaterThanOrEqual(2.0);
      }
      if (hasEW) {
        expect(
          Math.abs(z),
          `${chest.id} (${chest.sceneId}) blocks E/W corridor at z=${z}`
        ).toBeGreaterThanOrEqual(2.0);
      }

      for (const door of exits) {
        const distToDoor = Math.hypot(x - door.x, z - door.z);
        expect(
          distToDoor,
          `${chest.id} (${chest.sceneId}) too close (${distToDoor.toFixed(2)}m) to door -> ${door.to}`
        ).toBeGreaterThanOrEqual(2.8);
      }

      const { hw, hh } = getManifestHalfExtents(chest.sceneId);
      expect(Math.abs(x), `${chest.id} x exceeds manifest hw=${hw}`).toBeLessThan(hw - 0.5);
      expect(Math.abs(z), `${chest.id} z exceeds manifest hh=${hh}`).toBeLessThan(hh - 0.5);
    }
  });

  it('verifies all 55 story focalProps clear cardinal door corridors, door arrival thresholds (>= 3.2m), and stay inside room half-extents', () => {
    expect(roomStoryEvents).toHaveLength(55);

    for (const entry of roomStoryEvents) {
      const exits: DoorDef[] = FORTRESS_EXITS[entry.sceneId] ?? [];
      expect(exits.length, `${entry.sceneId} missing FORTRESS_EXITS`).toBeGreaterThan(0);

      const [x, y, z] = entry.focalProp.position;
      expect(y).toBe(0);

      const hasNS = exits.some((d) => Math.abs(d.z) >= 4);
      const hasEW = exits.some((d) => Math.abs(d.x) >= 4);

      if (hasNS) {
        expect(
          Math.abs(x),
          `${entry.focalProp.id} (${entry.sceneId}) blocks N/S corridor at x=${x}`
        ).toBeGreaterThanOrEqual(2.0);
      }
      if (hasEW) {
        expect(
          Math.abs(z),
          `${entry.focalProp.id} (${entry.sceneId}) blocks E/W corridor at z=${z}`
        ).toBeGreaterThanOrEqual(2.0);
      }

      for (const door of exits) {
        const distToDoor = Math.hypot(x - door.x, z - door.z);
        expect(
          distToDoor,
          `${entry.focalProp.id} (${entry.sceneId}) within arrival zone (${distToDoor.toFixed(2)}m) of door -> ${door.to}`
        ).toBeGreaterThanOrEqual(3.2);
      }

      const { hw, hh } = getManifestHalfExtents(entry.sceneId);
      expect(Math.abs(x), `${entry.focalProp.id} x exceeds manifest hw=${hw}`).toBeLessThan(hw - 0.5);
      expect(Math.abs(z), `${entry.focalProp.id} z exceeds manifest hh=${hh}`).toBeLessThan(hh - 0.5);
    }
  });

  it('verifies all FORTRESS_EXITS doors match world_manifest.json rooms and have valid clear inward approach vectors', () => {
    const fortressRoomIds = Object.keys(FORTRESS_EXITS);
    expect(fortressRoomIds).toHaveLength(scenes.length);

    for (const scene of scenes) {
      const exits = FORTRESS_EXITS[scene.id];
      expect(exits, `FORTRESS_EXITS missing ${scene.id}`).toBeDefined();
      expect(exits.length, `${scene.id} has no doors`).toBeGreaterThan(0);

      const { hw, hh } = getManifestHalfExtents(scene.id);
      const chestsInRoom = roomLootChests.filter((c) => c.sceneId === scene.id);
      const storyInRoom = roomStoryEvents.find((s) => s.sceneId === scene.id);

      for (const door of exits) {
        expect(sceneById.has(door.to), `${scene.id} -> ${door.to} unknown target`).toBe(true);
        expect(Math.abs(door.x)).toBeLessThan(hw);
        expect(Math.abs(door.z)).toBeLessThan(hh);

        const distFromCenter = Math.hypot(door.x, door.z);
        expect(
          distFromCenter,
          `${scene.id} -> ${door.to} door has zero approach length`
        ).toBeGreaterThanOrEqual(4.0);

        // Inward approach vector from door toward room interior (unit vector * 1.5m & 2.5m)
        const inX = -door.x / distFromCenter;
        const inZ = -door.z / distFromCenter;
        expect(Number.isFinite(inX) && Number.isFinite(inZ)).toBe(true);

        for (const step of [1.5, 2.5]) {
          const ax = door.x + inX * step;
          const az = door.z + inZ * step;

          for (const chest of chestsInRoom) {
            const d = Math.hypot(ax - chest.position[0], az - chest.position[2]);
            expect(
              d,
              `${scene.id} door -> ${door.to} inward approach (${ax.toFixed(1)}, ${az.toFixed(1)}) blocked by ${chest.id}`
            ).toBeGreaterThanOrEqual(1.6);
          }

          if (storyInRoom) {
            const [px, , pz] = storyInRoom.focalProp.position;
            const d = Math.hypot(ax - px, az - pz);
            expect(
              d,
              `${scene.id} door -> ${door.to} inward approach (${ax.toFixed(1)}, ${az.toFixed(1)}) blocked by ${storyInRoom.focalProp.id}`
            ).toBeGreaterThanOrEqual(1.6);
          }
        }
      }
    }
  });

  it('BiomeDressing isInsideClearPath rejects centerline obstacle coords and accepts safe alcove coords', () => {
    const sampleExits: Pick<DoorDef, 'x' | 'z'>[] = [
      { x: 0, z: -5 },
      { x: 0, z: 5 },
      { x: -5, z: 0 },
      { x: 5, z: 0 },
    ];

    expect(isInsideClearPath(0, 0, sampleExits)).toBe(true);
    expect(isInsideClearPath(0, -2, sampleExits)).toBe(true);
    expect(isInsideClearPath(1.2, 0, sampleExits)).toBe(true);
    expect(isInsideClearPath(4.2, -3.5, sampleExits)).toBe(false);

    // Also validates N/S-only, E/W-only, door proximity (< 3.2m), and spawn clearance
    const nsOnly: Pick<DoorDef, 'x' | 'z'>[] = [{ x: 0, z: -5 }];
    expect(isInsideClearPath(0, 0, nsOnly)).toBe(true);
    expect(isInsideClearPath(0, -2, nsOnly)).toBe(true);
    expect(isInsideClearPath(1.2, 0, nsOnly)).toBe(true);
    expect(isInsideClearPath(4.2, -3.5, nsOnly)).toBe(false);
    expect(isInsideClearPath(2.3, -4.5, nsOnly)).toBe(true); // < 3.2m from (0, -5)

    // Room spawn points (0, ±(hh-4.5)) and (±(hw-4.5), 0)
    expect(
      isInsideClearPath(0, -13.5, sampleExits, { halfWidth: 18, halfHeight: 18 })
    ).toBe(true);
    expect(
      isInsideClearPath(13.5, 0, sampleExits, { halfWidth: 18, halfHeight: 18 })
    ).toBe(true);
    expect(
      isInsideClearPath(4.2, -3.5, sampleExits, { halfWidth: 18, halfHeight: 18 })
    ).toBe(false);
  });

  it('buildBiomeDressing keeps all raised obstacles clear of active cardinal lanes across all 55 rooms', () => {
    for (const scene of scenes) {
      const { hw, hh } = getRuntimeHalfExtents(scene.id);
      const exits = FORTRESS_EXITS[scene.id] ?? [];
      const hasNS = exits.some((d) => Math.abs(d.z) >= 4);
      const hasEW = exits.some((d) => Math.abs(d.x) >= 4);

      const group = buildBiomeDressing(scene.id, hw, hh);
      group.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        const pos = node.geometry.getAttribute('position');
        if (!pos) return;

        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i);
          const vy = pos.getY(i);
          const vz = pos.getZ(i);
          // Skip flat floor trim / carpets / water pools / stepping stones
          if (vy <= 0.2) continue;

          if (hasNS) {
            expect(
              Math.abs(vx),
              `${scene.id} ${node.name} vertex (${vx.toFixed(2)}, ${vy.toFixed(2)}, ${vz.toFixed(2)}) intrudes on N/S lane`
            ).toBeGreaterThanOrEqual(1.8);
          }
          if (hasEW) {
            expect(
              Math.abs(vz),
              `${scene.id} ${node.name} vertex (${vx.toFixed(2)}, ${vy.toFixed(2)}, ${vz.toFixed(2)}) intrudes on E/W lane`
            ).toBeGreaterThanOrEqual(1.8);
          }
        }
      });
    }
  });
});
