import { describe, it, expect } from 'vitest';
import manifest from '../src/data/world_manifest.json';

type Exit = { id: string; to: string; spawn: number[]; requires: string[]; oneWay: boolean };
type Scene = {
  id: string;
  name?: string;
  spawn: number[];
  exits: Exit[];
  items?: { id: string }[];
  rewards?: string[];
  puzzle?: string;
};

const scenes = manifest.mvpVerticalSliceScenes as Scene[];
const byId = new Map(scenes.map(s => [s.id, s]));
const ids = new Set(scenes.map(s => s.id));
const manifestText = JSON.stringify(manifest);

function directedReach(start: string): Set<string> {
  const seen = new Set<string>([start]);
  const queue = [start];
  while (queue.length) {
    const from = queue.shift()!;
    for (const exit of byId.get(from)?.exits ?? []) {
      if (!seen.has(exit.to)) {
        seen.add(exit.to);
        queue.push(exit.to);
      }
    }
  }
  return seen;
}

describe('VEILKEEP world manifest', () => {
  it('contains all 55 scenes with unique IDs, valid spawns, and valid exits', () => {
    expect(scenes).toHaveLength(55);
    expect(ids.size).toBe(55);
    expect(ids.has('S00')).toBe(true);
    for (const scene of scenes) {
      expect(scene.spawn).toHaveLength(3);
      expect(scene.spawn.every(n => typeof n === 'number')).toBe(true);
      expect(Array.isArray(scene.exits)).toBe(true);
      expect(scene.exits.length).toBeGreaterThan(0);

      const seenTargets = new Set<string>();
      for (const exit of scene.exits) {
        expect(typeof exit.id).toBe('string');
        expect(exit.id.trim().length).toBeGreaterThan(0);
        expect(ids.has(exit.to)).toBe(true);
        expect(seenTargets.has(exit.to)).toBe(false);
        seenTargets.add(exit.to);
        expect(Array.isArray(exit.requires)).toBe(true);
        expect(exit.spawn).toHaveLength(3);
        expect(exit.spawn.every(n => typeof n === 'number')).toBe(true);
        expect(exit.oneWay).toBeTypeOf('boolean');
      }
    }
  });

  it('has zero asymmetric two-way exits and no broken one-way shortcuts', () => {
    for (const scene of scenes) {
      for (const exit of scene.exits) {
        const back = byId.get(exit.to)?.exits.find(e => e.to === scene.id);
        if (!exit.oneWay) {
          expect(back, `${scene.id} -> ${exit.to} is two-way but missing return exit`).toBeDefined();
          expect(back?.oneWay, `${scene.id} -> ${exit.to} return exit is marked oneWay`).toBe(false);
        } else {
          expect(
            directedReach(exit.to).has(scene.id),
            `${scene.id} -> ${exit.to} is one-way and ${exit.to} cannot reach ${scene.id}`,
          ).toBe(true);
        }
      }
    }
  });

  it('references only declared requirements', () => {
    for (const scene of scenes) {
      for (const exit of scene.exits) {
        for (const req of exit.requires) {
          expect(manifestText).toContain(req);
        }
      }
    }
  });

  it('never gates a scene behind its own reward', () => {
    for (const scene of scenes) {
      const ownRewards = new Set([...(scene.rewards || []), ...(scene.items || []).map(i => i.id)]);
      for (const exit of scene.exits) {
        for (const req of exit.requires) expect(ownRewards.has(req)).toBe(false);
      }
    }
  });

  it('has a reachable path from S00 to the encounter finale', () => {
    const visited = new Set<string>();
    const queue = ['S00'];
    while (queue.length) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      const scene = scenes.find(s => s.id === id)!;
      for (const exit of scene.exits) {
        // Ignore one-way shortcuts for required progression reachability.
        if (!exit.oneWay) queue.push(exit.to);
      }
    }
    expect(visited.has('GH3')).toBe(true);
  });
});
