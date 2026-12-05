import { describe, expect, it } from 'vitest';
import worldManifest from '../src/data/world_manifest.json';
import roomStoryEvents from '../src/data/room_story_events.json';
import {
  StoryEventDirector,
  createStoryEventDirector,
  type ConvictionAxis,
  type FocalPropAnimation,
  type RoomStoryScript,
  type StorySfx,
} from '../src/systems/StoryEventDirector';

const VALID_CONVICTIONS: readonly ConvictionAxis[] = [
  'empathy',
  'rationalism',
  'solipsism',
];

const VALID_ANIMATIONS: readonly FocalPropAnimation[] = [
  'float',
  'spin',
  'pendulum',
  'pulse',
  'sway',
];

const VALID_SFX: readonly StorySfx[] = [
  'whisper',
  'chime',
  'bell',
  'gravity',
  'shatter',
  'pickup',
];

const REQUIRED_PHASE12_GLBS: readonly string[] = [
  '/assets/models/props/chronos_hourglass.glb',
  '/assets/models/props/maestro_harpsichord.glb',
  '/assets/models/props/belfry_pendulum.glb',
  '/assets/models/props/warden_ledger_desk.glb',
  '/assets/models/props/alchemy_alembic.glb',
  '/assets/models/props/void_monolith.glb',
  '/assets/models/props/trophy_pedestal.glb',
  '/assets/models/props/crypt_reliquary.glb',
  '/assets/models/props/colosseum_brazier.glb',
  '/assets/models/props/rooftop_windvane.glb',
  '/assets/models/props/barracks_wartable.glb',
  '/assets/models/props/constellation_table.glb',
];

describe('room_story_events.json data integrity (55 rooms)', () => {
  const manifestSceneIds = worldManifest.mvpVerticalSliceScenes.map((s) => s.id);
  const scripts = roomStoryEvents as unknown as RoomStoryScript[];

  it('covers all 55 exact scene IDs from world_manifest.json with zero missing or duplicate entries', () => {
    expect(manifestSceneIds).toHaveLength(55);
    expect(scripts).toHaveLength(55);

    const scriptIds = scripts.map((s) => s.sceneId);
    const uniqueScriptIds = new Set(scriptIds);
    expect(uniqueScriptIds.size).toBe(55);

    for (const sceneId of manifestSceneIds) {
      expect(uniqueScriptIds.has(sceneId)).toBe(true);
    }
  });

  it('has unique beat IDs, unique focal prop IDs, valid GLB models, safe prop coordinates, and complete narrative data for every room', () => {
    const seenBeatIds = new Set<string>();
    const seenPropIds = new Set<string>();
    const usedModels = new Set<string>();

    for (const script of scripts) {
      expect(script.wing.trim().length).toBeGreaterThan(0);
      expect(script.purpose.trim().length).toBeGreaterThan(10);
      expect(script.engagementHook.trim().length).toBeGreaterThan(10);

      // Focal prop validation
      expect(seenPropIds.has(script.focalProp.id)).toBe(false);
      seenPropIds.add(script.focalProp.id);
      expect(script.focalProp.label.trim().length).toBeGreaterThan(0);
      expect(script.focalProp.model).toMatch(/^\/assets\/models\/props\/[a-z0-9_]+\.glb$/);
      usedModels.add(script.focalProp.model);
      expect(VALID_ANIMATIONS).toContain(script.focalProp.animation);
      expect(script.focalProp.scale).toBeGreaterThanOrEqual(0.9);
      expect(script.focalProp.scale).toBeLessThanOrEqual(1.2);
      expect(script.focalProp.accentColor).toMatch(/^#[0-9a-fA-F]{6}$/);

      // Safe off-center XZ placement (not on origin [0,0] or spawn [0,2..4])
      const [px, py, pz] = script.focalProp.position;
      expect(py).toBe(0);
      expect(Math.hypot(px, pz)).toBeGreaterThanOrEqual(3.0);
      expect(Math.hypot(px, pz - 4)).toBeGreaterThanOrEqual(3.0);

      // Ambient mood validation
      expect(script.ambientMood.fogHex).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(script.ambientMood.accentHex).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(script.ambientMood.fogDensity).toBeGreaterThan(0);
      expect(script.ambientMood.fogDensity).toBeLessThan(0.1);

      // Beats validation (at least 3: on_enter, timer, on_interact)
      expect(script.beats.length).toBeGreaterThanOrEqual(3);
      expect(script.beats.length).toBeLessThanOrEqual(4);

      const triggers = script.beats.map((b) => b.trigger);
      expect(triggers).toContain('on_enter');
      expect(triggers).toContain('timer');
      expect(triggers).toContain('on_interact');

      for (const beat of script.beats) {
        expect(seenBeatIds.has(beat.id)).toBe(false);
        seenBeatIds.add(beat.id);
        expect(beat.speaker.trim().length).toBeGreaterThan(0);
        expect(beat.text.trim().length).toBeGreaterThan(10);
        expect(VALID_SFX).toContain(beat.sfx);
        expect(beat.cameraPulse).toBeGreaterThanOrEqual(0);
        expect(beat.cameraPulse).toBeLessThanOrEqual(0.22);

        if (beat.trigger === 'on_enter') {
          expect(beat.delaySeconds).toBeGreaterThanOrEqual(1.0);
          expect(beat.delaySeconds).toBeLessThanOrEqual(1.5);
        }
        if (beat.trigger === 'timer') {
          expect(beat.delaySeconds).toBeGreaterThanOrEqual(7.0);
          expect(beat.delaySeconds).toBeLessThanOrEqual(11.0);
        }
        if (beat.trigger === 'on_interact') {
          expect(beat.delaySeconds).toBe(0);
          expect(VALID_CONVICTIONS).toContain(beat.convictionAxis);
          expect(beat.moonsReward).toBeGreaterThanOrEqual(10);
          expect(beat.moonsReward).toBeLessThanOrEqual(20);
        }
      }

      // Story interaction validation
      const si = script.storyInteraction;
      expect(si.prompt.trim().length).toBeGreaterThan(0);
      expect(si.title.trim().length).toBeGreaterThan(0);
      expect(si.inspectText.trim().length).toBeGreaterThan(10);

      for (const choice of [si.choiceA, si.choiceB]) {
        expect(choice.label.trim().length).toBeGreaterThan(0);
        expect(choice.outcomeText.trim().length).toBeGreaterThan(10);
        expect(VALID_CONVICTIONS).toContain(choice.conviction);
        expect(choice.moons).toBeGreaterThanOrEqual(10);
        expect(choice.moons).toBeLessThanOrEqual(20);
      }
    }

    // All 12 new Phase-12 GLBs must be referenced
    for (const modelPath of REQUIRED_PHASE12_GLBS) {
      expect(usedModels.has(modelPath)).toBe(true);
    }
  });
});

describe('StoryEventDirector runtime behavior', () => {
  it('fires on_enter and timer beats at their configured delays and never double-fires on subsequent ticks or re-entry', () => {
    const director = createStoryEventDirector();
    const enterResult = director.enterRoom('CR1');

    expect(enterResult.script?.sceneId).toBe('CR1');
    expect(enterResult.immediateBeats).toEqual([]);

    const enterBeat = enterResult.script!.beats.find((b) => b.trigger === 'on_enter')!;
    const timerBeat = enterResult.script!.beats.find((b) => b.trigger === 'timer')!;

    // Before on_enter delay
    expect(director.tick(enterBeat.delaySeconds - 0.2)).toEqual([]);

    // Cross on_enter delay
    const firstBatch = director.tick(0.3);
    expect(firstBatch).toHaveLength(1);
    expect(firstBatch[0].id).toBe(enterBeat.id);

    // Subsequent ticks before timer delay fire nothing
    expect(director.tick(1.0)).toEqual([]);

    // Cross timer delay
    const remainingToTimer = timerBeat.delaySeconds - director.getProgress().roomElapsed + 0.1;
    const secondBatch = director.tick(remainingToTimer);
    expect(secondBatch).toHaveLength(1);
    expect(secondBatch[0].id).toBe(timerBeat.id);

    // Further ticks fire nothing
    expect(director.tick(20)).toEqual([]);

    // Re-entering CR1 and ticking past all delays never double-fires already-played beats
    director.enterRoom('S00');
    director.enterRoom('CR1');
    expect(director.tick(30)).toEqual([]);
  });

  it('handles triggerFocalInteraction with choices A and B, deduplicates repeat interactions, and tracks resolved rooms', () => {
    const director = new StoryEventDirector();
    director.enterRoom('MS3');

    expect(director.isRoomResolved('MS3')).toBe(false);

    const resA = director.triggerFocalInteraction(undefined, 'A');
    expect(resA.ok).toBe(true);
    expect(resA.alreadyResolved).toBe(false);
    expect(resA.beat?.trigger).toBe('on_interact');
    expect(resA.choiceResult?.label).toBe(
      director.getScript('MS3')!.storyInteraction.choiceA.label,
    );
    expect(director.isRoomResolved('MS3')).toBe(true);

    // Repeat interaction on same room is deduplicated
    const repeat = director.triggerFocalInteraction('MS3', 'B');
    expect(repeat.ok).toBe(false);
    expect(repeat.alreadyResolved).toBe(true);
    expect(repeat.beat).toBeNull();
    expect(repeat.choiceResult).toBeUndefined();

    // Choice B on a different room by explicit sceneId
    const resB = director.triggerFocalInteraction('SAN1', 'B');
    expect(resB.ok).toBe(true);
    expect(resB.alreadyResolved).toBe(false);
    expect(resB.beat?.id).toBe('BEAT_SAN1_INTERACT');
    expect(resB.choiceResult?.label).toBe(
      director.getScript('SAN1')!.storyInteraction.choiceB.label,
    );
    expect(director.isRoomResolved('SAN1')).toBe(true);

    // Unknown sceneId returns cleanly
    const unknown = director.triggerFocalInteraction('DOES_NOT_EXIST', 'A');
    expect(unknown).toEqual({ ok: false, alreadyResolved: false, beat: null });
  });

  it('fires on_puzzle_solved beats exactly once via notifyPuzzleSolved', () => {
    const director = createStoryEventDirector();

    const solvedFirst = director.notifyPuzzleSolved('OW9');
    expect(solvedFirst).toHaveLength(1);
    expect(solvedFirst[0].trigger).toBe('on_puzzle_solved');
    expect(solvedFirst[0].id).toBe('BEAT_OW9_SOLVED');

    // Deduplicated on second call
    expect(director.notifyPuzzleSolved('OW9')).toEqual([]);

    // Room without on_puzzle_solved returns empty array
    expect(director.notifyPuzzleSolved('WR1')).toEqual([]);
  });

  it('accurately reports progress and supports full serialize, restore, and reset', () => {
    const director = createStoryEventDirector();
    director.enterRoom('S00');
    director.tick(2.0); // fires BEAT_S00_ENTER
    director.triggerFocalInteraction('S00', 'A'); // fires BEAT_S00_INTERACT & resolves S00
    director.notifyPuzzleSolved('S00'); // fires BEAT_S00_SOLVED

    const progress = director.getProgress();
    expect(progress.currentSceneId).toBe('S00');
    expect(progress.roomElapsed).toBeCloseTo(2.0, 5);
    expect(progress.triggeredBeatCount).toBe(3);
    expect(progress.resolvedRooms).toEqual(['S00']);
    expect(progress.totalRooms).toBe(55);

    const snapshot = director.serialize();
    expect(snapshot.version).toBe(1);
    expect(snapshot.resolvedChoices).toEqual({ S00: 'A' });

    // Restore into a fresh director instance
    const restored = createStoryEventDirector();
    restored.restore(snapshot);

    expect(restored.getProgress()).toEqual(progress);
    expect(restored.isRoomResolved('S00')).toBe(true);
    expect(restored.triggerFocalInteraction('S00', 'B').alreadyResolved).toBe(true);
    expect(restored.notifyPuzzleSolved('S00')).toEqual([]);

    // Only the remaining un-fired timer beat in S00 should fire when advancing past its delay
    const remainingBeats = restored.tick(10.0);
    expect(remainingBeats).toHaveLength(1);
    expect(remainingBeats[0].id).toBe('BEAT_S00_TIMER');

    // Reset wipes all runtime state
    restored.reset();
    expect(restored.getProgress()).toEqual({
      currentSceneId: null,
      roomElapsed: 0,
      triggeredBeatCount: 0,
      resolvedRooms: [],
      totalRooms: 55,
    });
    expect(restored.isRoomResolved('S00')).toBe(false);
    expect(restored.getAllScripts()).toHaveLength(55);
  });
});
