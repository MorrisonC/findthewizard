import { describe, expect, it } from 'vitest';
import {
  TUTORIAL_STEPS,
  TutorialDirector,
  type TutorialControlGroup,
} from '../src/systems/TutorialDirector';
import {
  MAX_VEIL_FRACTURE,
  WorldStateManager,
} from '../src/systems/WorldStateManager';

describe('TutorialDirector', () => {
  it('progresses through all 6 prologue beats and unlocks exact control groups at each beat', () => {
    const director = new TutorialDirector();

    expect(TUTORIAL_STEPS).toHaveLength(6);
    expect(director.isComplete()).toBe(false);
    expect(director.getCurrentStep()?.id).toBe('prolog_raven');
    expect(director.getUnlockedControlGroups()).toEqual([]);
    expect(director.isControlUnlocked('move')).toBe(false);

    // Non-matching event does not advance
    const noop = director.notifyEvent('scene_entered', 'S00');
    expect(noop.advanced).toBe(false);
    expect(noop.completedStepId).toBeNull();
    expect(noop.unlockedNow).toEqual([]);
    expect(noop.currentStep?.id).toBe('prolog_raven');

    // Beat 1: prolog_raven (S00) -> unlocks move, look, interact
    const beat1 = director.notifyEvent('sable_talked', 'Q0');
    expect(beat1.advanced).toBe(true);
    expect(beat1.completedStepId).toBe('prolog_raven');
    expect(beat1.unlockedNow).toEqual(['move', 'look', 'interact']);
    expect(beat1.currentStep?.id).toBe('prolog_chest');
    expect(director.isControlUnlocked('move')).toBe(true);
    expect(director.isControlUnlocked('look')).toBe(true);
    expect(director.isControlUnlocked('interact')).toBe(true);
    expect(director.isControlUnlocked('inventory')).toBe(false);

    // Beat 2: prolog_chest (S00) -> unlocks inventory, tonic
    const beat2 = director.notifyEvent('chest_opened', 'CHEST_S00_CACHE');
    expect(beat2.advanced).toBe(true);
    expect(beat2.completedStepId).toBe('prolog_chest');
    expect(beat2.unlockedNow).toEqual(['inventory', 'tonic']);
    expect(beat2.currentStep?.id).toBe('prolog_brambles');
    expect(director.isControlUnlocked('inventory')).toBe(true);
    expect(director.isControlUnlocked('tonic')).toBe(true);
    expect(director.isControlUnlocked('map')).toBe(false);

    // Beat 3: prolog_brambles (S00) -> unlocks map, journal
    const beat3 = director.notifyEvent('puzzle_solved', 'PUZZLE_S00_BRAMBLES');
    expect(beat3.advanced).toBe(true);
    expect(beat3.completedStepId).toBe('prolog_brambles');
    expect(beat3.unlockedNow).toEqual(['map', 'journal']);
    expect(beat3.currentStep?.id).toBe('prolog_combat');
    expect(director.isControlUnlocked('map')).toBe(true);
    expect(director.isControlUnlocked('journal')).toBe(true);
    expect(director.isControlUnlocked('combat')).toBe(false);

    // Beat 4: prolog_combat (OW1) -> unlocks combat, attack, parry, sneak, dash
    const beat4 = director.notifyEvent('item_acquired', 'ITEM_IRON_NAIL');
    expect(beat4.advanced).toBe(true);
    expect(beat4.completedStepId).toBe('prolog_combat');
    expect(beat4.unlockedNow).toEqual([
      'combat',
      'attack',
      'parry',
      'sneak',
      'dash',
    ]);
    expect(beat4.currentStep?.id).toBe('prolog_orin');
    expect(director.isControlUnlocked('combat')).toBe(true);
    expect(director.isControlUnlocked('parry')).toBe(true);
    expect(director.isControlUnlocked('dash')).toBe(true);
    expect(director.isControlUnlocked('relics')).toBe(false);

    // Beat 5: prolog_orin (GH1) -> unlocks relics, truth_lens, echo_bell
    const beat5 = director.notifyEvent('orin_resolved', 'Q1');
    expect(beat5.advanced).toBe(true);
    expect(beat5.completedStepId).toBe('prolog_orin');
    expect(beat5.unlockedNow).toEqual(['relics', 'truth_lens', 'echo_bell']);
    expect(beat5.currentStep?.id).toBe('prolog_sanctuary');
    expect(director.isControlUnlocked('relics')).toBe(true);
    expect(director.isControlUnlocked('truth_lens')).toBe(true);
    expect(director.isControlUnlocked('echo_bell')).toBe(true);
    expect(director.isControlUnlocked('all')).toBe(false);

    // Beat 6: prolog_sanctuary (WR1) -> completes prologue & unlocks all
    const beat6 = director.notifyEvent('scene_entered', 'WR1');
    expect(beat6.advanced).toBe(true);
    expect(beat6.completedStepId).toBe('prolog_sanctuary');
    expect(beat6.unlockedNow).toEqual(['all']);
    expect(beat6.currentStep).toBeNull();
    expect(director.isComplete()).toBe(true);
    expect(director.isControlUnlocked('all')).toBe(true);
    expect(director.getProgress()).toEqual({
      completedCount: 6,
      totalCount: 6,
      currentStepId: null,
      complete: true,
      unlockedGroups: director.getUnlockedControlGroups(),
    });
  });

  it('supports enemy_defeated in OW1 for prolog_combat and resilient out-of-order completion', () => {
    const director = new TutorialDirector();

    // Out-of-order: loot S00 chest before talking to Sable
    const earlyChest = director.notifyEvent('chest_opened', 'CHEST_S00_CACHE');
    expect(earlyChest.advanced).toBe(true);
    expect(earlyChest.completedStepId).toBe('prolog_chest');
    expect(earlyChest.currentStep?.id).toBe('prolog_raven');

    // Now talk to Sable: skips over already-completed chest straight to brambles
    const raven = director.notifyEvent('sable_talked');
    expect(raven.advanced).toBe(true);
    expect(raven.completedStepId).toBe('prolog_raven');
    expect(raven.currentStep?.id).toBe('prolog_brambles');

    // Solve brambles
    director.notifyEvent('puzzle_solved', 'PUZZLE_S00_BRAMBLES');
    expect(director.getCurrentStep()?.id).toBe('prolog_combat');

    // Complete prolog_combat via defeating OW1 sentry
    const combat = director.notifyEvent('enemy_defeated', 'OW1_SENTRY');
    expect(combat.advanced).toBe(true);
    expect(combat.completedStepId).toBe('prolog_combat');
    expect(combat.currentStep?.id).toBe('prolog_orin');
  });

  it('supports skipAll(), reset(), and serialize()/restore()', () => {
    const director = new TutorialDirector();
    director.notifyEvent('sable_talked');
    director.notifyEvent('chest_opened', 'CHEST_S00_CACHE');

    const snapshot = director.serialize();
    expect(snapshot.completedStepIds).toEqual(['prolog_raven', 'prolog_chest']);

    const restored = new TutorialDirector();
    restored.restore(snapshot);
    expect(restored.getCurrentStep()?.id).toBe('prolog_brambles');
    expect(restored.isControlUnlocked('move')).toBe(true);
    expect(restored.isControlUnlocked('inventory')).toBe(true);
    expect(restored.isControlUnlocked('map')).toBe(false);
    expect(restored.getProgress().completedCount).toBe(2);

    restored.skipAll();
    expect(restored.isComplete()).toBe(true);
    expect(restored.getCurrentStep()).toBeNull();
    const allGroups: TutorialControlGroup[] = [
      'move',
      'look',
      'interact',
      'inventory',
      'tonic',
      'map',
      'journal',
      'combat',
      'attack',
      'parry',
      'sneak',
      'dash',
      'relics',
      'truth_lens',
      'echo_bell',
      'all',
    ];
    for (const group of allGroups) {
      expect(restored.isControlUnlocked(group)).toBe(true);
    }

    restored.reset();
    expect(restored.isComplete()).toBe(false);
    expect(restored.getCurrentStep()?.id).toBe('prolog_raven');
    expect(restored.getUnlockedControlGroups()).toEqual([]);
    expect(restored.isControlUnlocked('move')).toBe(false);
  });
});

describe('WorldStateManager', () => {
  it('starts in Act I with zero fracture and shifts across Act I -> II -> III via wings and shards', () => {
    const world = new WorldStateManager();

    expect(world.getAct()).toMatchObject({
      id: 'act1',
      title: 'Act I: The Outer Breach',
    });
    expect(world.getVeilFracture()).toBe(0);
    expect(world.getClearedWings()).toEqual([]);
    expect(world.getTownResidents()).toEqual([]);

    const act1Sky = world.getSkyMood();
    expect(act1Sky.act).toBe('act1');
    expect(act1Sky.description.toLowerCase()).toContain('cold frozen night');

    // First wing cleared -> still Act I
    const w1 = world.recordWingCleared('outer_wards');
    expect(w1).toEqual({ added: true, actChanged: false, act: 'act1' });

    // Duplicate wing ignored
    const w1Dup = world.recordWingCleared('outer_wards');
    expect(w1Dup).toEqual({ added: false, actChanged: false, act: 'act1' });

    // Second wing cleared -> Act II
    const w2 = world.recordWingCleared('gatehouse');
    expect(w2).toEqual({ added: true, actChanged: true, act: 'act2' });
    expect(world.getAct()).toMatchObject({
      id: 'act2',
      title: 'Act II: Shattering the Wings',
    });
    expect(world.getVeilFracture()).toBe(2);

    const act2Sky = world.getSkyMood();
    expect(act2Sky.act).toBe('act2');
    expect(act2Sky.skyTopHex).not.toBe(act1Sky.skyTopHex);
    expect(act2Sky.description.toLowerCase()).toContain('amethyst aurora');

    // 3rd and 4th wings cleared -> Act III
    expect(world.recordWingCleared('library')).toEqual({
      added: true,
      actChanged: false,
      act: 'act2',
    });
    expect(world.recordWingCleared('colosseum')).toEqual({
      added: true,
      actChanged: true,
      act: 'act3',
    });
    expect(world.getAct()).toMatchObject({
      id: 'act3',
      title: 'Act III: The Glass Heart',
    });

    const act3Sky = world.getSkyMood();
    expect(act3Sky.act).toBe('act3');
    expect(act3Sky.skyTopHex).not.toBe(act2Sky.skyTopHex);
    expect(act3Sky.description.toLowerCase()).toContain(
      'shattered starlight horizon',
    );
  });

  it('transitions acts via shard thresholds and clamps veilFracture to 0..7', () => {
    const world = new WorldStateManager();

    expect(world.setShardCount(-5)).toEqual({
      shardCount: 0,
      act: 'act1',
      veilFracture: 0,
    });

    // 2 shards -> Act II
    expect(world.setShardCount(2)).toEqual({
      shardCount: 2,
      act: 'act2',
      veilFracture: 2,
    });

    // 5 shards -> Act III
    expect(world.setShardCount(5)).toEqual({
      shardCount: 5,
      act: 'act3',
      veilFracture: 5,
    });

    // Exceeding 7 combined wings + shards clamps veilFracture to MAX_VEIL_FRACTURE (7)
    world.recordWingCleared('wing_a');
    world.recordWingCleared('wing_b');
    world.recordWingCleared('wing_c');
    expect(world.getVeilFracture()).toBe(MAX_VEIL_FRACTURE);
    expect(world.getSkyMood().veilFracture).toBe(7);
  });

  it('deduplicates town residents, rejects unknown NPCs, and computes ending readiness', () => {
    const world = new WorldStateManager();

    expect(world.recordAllyRecruited('orin')).toBe(true);
    expect(world.recordAllyRecruited('orin')).toBe(false);
    expect(world.recordAllyRecruited('MAREN')).toBe(true);
    expect(world.recordAllyRecruited('hazel')).toBe(true);
    expect(world.recordAllyRecruited('unknown_npc')).toBe(false);
    expect(world.getTownResidents()).toEqual(['orin', 'maren', 'hazel']);

    // Not ready for Sanctum before Act III
    world.setShardCount(3);
    expect(
      world.getEndingReadiness({ empathy: 2, rationalism: 6, solipsism: 1 }),
    ).toEqual({
      dominant: 'rationalism',
      readyForSanctum: false,
      shardCount: 3,
      residentCount: 3,
    });

    // Ready for Sanctum once Act III is reached
    world.setShardCount(5);
    expect(
      world.getEndingReadiness({ empathy: 2, rationalism: 4, solipsism: 9 }),
    ).toEqual({
      dominant: 'solipsism',
      readyForSanctum: true,
      shardCount: 5,
      residentCount: 3,
    });
  });

  it('supports serialize(), restore(), and reset()', () => {
    const world = new WorldStateManager();
    world.recordWingCleared('outer_wards');
    world.recordWingCleared('gatehouse');
    world.recordAllyRecruited('orin');
    world.recordAllyRecruited('watcher');
    world.setShardCount(3);

    const snapshot = world.serialize();
    const restored = new WorldStateManager();
    restored.restore(snapshot);

    expect(restored.getClearedWings()).toEqual(['outer_wards', 'gatehouse']);
    expect(restored.getTownResidents()).toEqual(['orin', 'watcher']);
    expect(restored.getVeilFracture()).toBe(5);
    expect(restored.getAct().id).toBe('act2');
    expect(
      restored.getEndingReadiness({ empathy: 5, rationalism: 1, solipsism: 2 }),
    ).toEqual({
      dominant: 'empathy',
      readyForSanctum: false,
      shardCount: 3,
      residentCount: 2,
    });

    restored.reset();
    expect(restored.getClearedWings()).toEqual([]);
    expect(restored.getTownResidents()).toEqual([]);
    expect(restored.getVeilFracture()).toBe(0);
    expect(restored.getAct().id).toBe('act1');
  });
});
