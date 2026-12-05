import { describe, it, expect } from 'vitest';
import { QuestChainManager, REGIONAL_CONTRACT_IDS } from '../src/systems/QuestChainManager';
import dialogueData from '../src/data/dialogue.json';
import { FORTRESS_EXITS } from '../src/data/doorGraph';
import worldManifest from '../src/data/world_manifest.json';

const ORIGINAL_NPCS = [
  'sable',
  'orin',
  'bartholomew',
  'eldrin',
  'maren',
  'eleanor',
  'aurelius',
  'asterion',
  'vaelor',
  'cynthia',
  'morvath',
  'yggdra',
  'hazel',
  'watcher',
  'jester',
  'steward',
] as const;

describe('QuestChainManager', () => {
  it('initializes with all 42 authored quests + 5 regional Notice Board contracts, Q0 active, and board contracts available', () => {
    const manager = new QuestChainManager();

    expect(manager.getAllQuestStates()).toHaveLength(47);

    const active = manager.getActiveQuests();
    expect(active.map((q) => q.id)).toEqual(['Q0']);
    expect(active[0].title).toBe('The Commission');

    const board = manager.getAvailableBoardQuests();
    expect(board.map((q) => q.id)).toEqual([...REGIONAL_CONTRACT_IDS]);
    expect(manager.getCompletedQuests()).toHaveLength(0);
  });

  it('unlocks Q1 on entering OW1 or GH1, or upon explicit acceptQuest("Q1")', () => {
    const byScene = new QuestChainManager();
    expect(byScene.getQuest('Q1')?.status).toBe('locked');
    byScene.notifySceneVisited('OW1');
    expect(byScene.getQuest('Q1')?.status).toBe('active');
    expect(byScene.getActiveQuests().map((q) => q.id)).toContain('Q1');

    const byGh1 = new QuestChainManager();
    byGh1.notifySceneVisited('GH1');
    expect(byGh1.getQuest('Q1')?.status).toBe('active');

    const byAccept = new QuestChainManager();
    const res = byAccept.acceptQuest('Q1');
    expect(res.ok).toBe(true);
    expect(res.quest?.status).toBe('active');
  });

  it('completes Q0 and Q1 via scene/NPC events with exact rewards and unlocks Q2', () => {
    const manager = new QuestChainManager();

    // Visit OW1 (completes Q0 step 1, unlocks Q1 & completes Q1 step 2)
    expect(manager.notifySceneVisited('OW1')).toEqual([]);

    // Visit SQ1 -> completes Q0
    const q0Done = manager.notifySceneVisited('SQ1');
    expect(q0Done).toEqual([
      {
        questId: 'Q0',
        title: 'The Commission',
        xpReward: 150,
        moonsReward: 100,
        itemIds: ['consumable_lockpick'],
      },
    ]);

    // Visit GH1 and talk to Orin -> completes Q1 and unlocks Q2
    expect(manager.notifySceneVisited('GH1')).toEqual([]);
    const q1Done = manager.notifyNpcTalked('orin');
    expect(q1Done).toEqual([
      {
        questId: 'Q1',
        title: "The Gatekeeper's Doubt",
        xpReward: 250,
        moonsReward: 150,
        itemIds: ['relic_iron_nails'],
      },
    ]);

    expect(manager.getQuest('Q2')?.status).toBe('available');
    expect(manager.acceptQuest('Q2').ok).toBe(true);

    // Prevent accepting main quest Q3 before Q2 completes
    expect(manager.acceptQuest('Q3')).toEqual({
      ok: false,
      reason: 'prerequisites_not_met',
      quest: expect.objectContaining({ id: 'Q3', status: 'locked' }),
    });
  });

  it('advances and completes regional Notice Board contracts via scene, puzzle, enemy, and chest events', () => {
    const manager = new QuestChainManager();

    // Accept Undercrypt Caves (U1-U4) and Trophy Hall (TR1-TR4)
    expect(manager.acceptQuest('CONTRACT_UNDERCRYPT').ok).toBe(true);
    expect(manager.acceptQuest('CONTRACT_TROPHY_HALL').ok).toBe(true);
    expect(manager.getAvailableBoardQuests().map((q) => q.id)).not.toContain('CONTRACT_UNDERCRYPT');

    // Undercrypt progression: U1 visit -> U2 enemy -> U3 Echo Chamber puzzle -> U4 visit
    expect(manager.notifySceneVisited('U1')).toEqual([]);
    expect(manager.notifyEnemyDefeated('U2')).toEqual([]);
    expect(manager.notifyPuzzleSolved('PUZZLE_ECHO_CHAMBER')).toEqual([]);
    const undercryptDone = manager.notifySceneVisited('U4');
    expect(undercryptDone).toEqual([
      {
        questId: 'CONTRACT_UNDERCRYPT',
        title: 'Undercrypt Caves: Echoes Below',
        xpReward: 300,
        moonsReward: 180,
        itemIds: ['relic_echo_bell'],
      },
    ]);

    // Trophy Hall progression: TR1 visit -> TR2 chest -> TR2 enemy -> TR4 visit
    expect(manager.notifySceneVisited('TR1')).toEqual([]);
    expect(manager.notifyChestOpened('CHEST_MIMIC_TR2', 'TR2')).toEqual([]);
    expect(manager.notifyEnemyDefeated('TR2')).toEqual([]);
    const trophyDone = manager.notifySceneVisited('TR4');
    expect(trophyDone).toEqual([
      {
        questId: 'CONTRACT_TROPHY_HALL',
        title: "Trophy Hall: The Curator's Ledger",
        xpReward: 320,
        moonsReward: 200,
        itemIds: ['consumable_lockpick'],
      },
    ]);
  });

  it('supports Alchemy, Prison Break, and Astronomy board contracts and never awards rewards twice', () => {
    const manager = new QuestChainManager();

    expect(manager.acceptQuest('CONTRACT_ALCHEMY_WING').ok).toBe(true);
    expect(manager.notifySceneVisited('AL1')).toEqual([]);
    expect(manager.notifySceneVisited('AL2')).toEqual([]);
    const alchemyDone = manager.notifySceneVisited('AL3');
    expect(alchemyDone).toEqual([
      {
        questId: 'CONTRACT_ALCHEMY_WING',
        title: "Alchemy Wing: Vex's Volatile Formula",
        xpReward: 340,
        moonsReward: 210,
        itemIds: ['consumable_sun_oil'],
      },
    ]);

    // Deduplication: completeQuest or re-accepting or re-visiting must not pay out again
    expect(manager.completeQuest('CONTRACT_ALCHEMY_WING')).toBeNull();
    expect(manager.acceptQuest('CONTRACT_ALCHEMY_WING')).toEqual({
      ok: false,
      reason: 'already_completed',
      quest: expect.objectContaining({ id: 'CONTRACT_ALCHEMY_WING', status: 'completed' }),
    });
    expect(manager.notifySceneVisited('AL3')).toEqual([]);

    // Prison Break
    expect(manager.acceptQuest('CONTRACT_PRISON_BREAK').ok).toBe(true);
    expect(manager.notifySceneVisited('PB1')).toEqual([]);
    expect(manager.notifyEnemyDefeated('PB2')).toEqual([]);
    expect(manager.notifySceneVisited('PB4')).toEqual([
      {
        questId: 'CONTRACT_PRISON_BREAK',
        title: 'Prison Break: Chains of the Abyss',
        xpReward: 350,
        moonsReward: 220,
        itemIds: ['relic_martyr_amulet'],
      },
    ]);

    // Astronomy Wing
    expect(manager.acceptQuest('CONTRACT_ASTRONOMY_WING').ok).toBe(true);
    expect(manager.notifySceneVisited('AT1')).toEqual([]);
    expect(manager.notifyPuzzleSolved('PUZZLE_CONSTELLATION')).toEqual([]);
    expect(manager.notifySceneVisited('AT3')).toEqual([
      {
        questId: 'CONTRACT_ASTRONOMY_WING',
        title: 'Astronomy Wing: Chart the False Sky',
        xpReward: 360,
        moonsReward: 240,
        itemIds: ['relic_truth_lens'],
      },
    ]);
  });

  it('serializes, restores, and resets quest progress while preserving reward deduplication', () => {
    const manager = new QuestChainManager();
    manager.acceptQuest('CONTRACT_ALCHEMY_WING');
    manager.notifySceneVisited('AL1');
    const firstReward = manager.completeQuest('Q0');
    expect(firstReward?.questId).toBe('Q0');

    const snapshot = JSON.parse(JSON.stringify(manager.serialize()));

    const restored = new QuestChainManager();
    restored.restore(snapshot);

    expect(restored.getCompletedQuests().map((q) => q.id)).toEqual(['Q0']);
    expect(restored.getActiveQuests().map((q) => q.id)).toContain('CONTRACT_ALCHEMY_WING');
    expect(restored.getQuest('CONTRACT_ALCHEMY_WING')?.objectives[0].completed).toBe(true);
    expect(restored.completeQuest('Q0')).toBeNull();

    restored.reset();
    expect(restored.getCompletedQuests()).toHaveLength(0);
    expect(restored.getActiveQuests().map((q) => q.id)).toEqual(['Q0']);
    expect(restored.getAvailableBoardQuests()).toHaveLength(5);
  });
});

describe('Wayfarer Rest Early Unlock & Living Hub Dialogues', () => {
  it('unlocks S00 -> WR1 without ITEM_GATEHOUSE_KEY in both doorGraph and world_manifest', () => {
    const doorToWr1 = FORTRESS_EXITS.S00.find((d) => d.to === 'WR1');
    expect(doorToWr1).toBeDefined();
    expect(doorToWr1?.requires).toEqual([]);

    const s00 = (worldManifest.mvpVerticalSliceScenes as Array<{ id: string; exits: Array<{ to: string; requires: string[] }> }>).find(
      (s) => s.id === 'S00',
    );
    const manifestExit = s00?.exits.find((e) => e.to === 'WR1');
    expect(manifestExit).toBeDefined();
    expect(manifestExit?.requires).toEqual([]);
  });

  it('preserves all 16 original NPC dialogue trees and adds kord, venn, and board', () => {
    const trees = dialogueData as Record<string, { npcId: string; rootNodeId: string; nodes: Record<string, { choices: Array<{ nextDialogueNodeId?: string; actionTrigger?: string; actionPayload?: string }> }> }>;

    for (const npc of ORIGINAL_NPCS) {
      expect(trees).toHaveProperty(npc);
      expect(trees[npc].nodes).toHaveProperty(trees[npc].rootNodeId);
    }

    expect(Object.keys(trees)).toHaveLength(19);
    for (const hubNpc of ['kord', 'venn', 'board'] as const) {
      expect(trees).toHaveProperty(hubNpc);
      expect(trees[hubNpc].npcId).toBe(hubNpc);
      expect(trees[hubNpc].nodes).toHaveProperty(trees[hubNpc].rootNodeId);
      for (const node of Object.values(trees[hubNpc].nodes)) {
        for (const choice of node.choices) {
          if (choice.nextDialogueNodeId) {
            expect(trees[hubNpc].nodes).toHaveProperty(choice.nextDialogueNodeId);
          }
        }
      }
    }

    const manager = new QuestChainManager();

    // Kord offers blade and cloak upgrades
    const kordChoices = trees.kord.nodes[trees.kord.rootNodeId].choices;
    expect(kordChoices.some((c) => c.actionTrigger === 'STEWARD_UPGRADE_BLADE')).toBe(true);
    expect(kordChoices.some((c) => c.actionTrigger === 'STEWARD_UPGRADE_CLOAK')).toBe(true);

    // Venn offers tonic, heal, and Alchemy Wing contract (AL3)
    const vennRootChoices = trees.venn.nodes[trees.venn.rootNodeId].choices;
    expect(vennRootChoices.some((c) => c.actionTrigger === 'STEWARD_BUY_TONIC')).toBe(true);
    expect(vennRootChoices.some((c) => c.actionTrigger === 'STEWARD_BUY_HEAL')).toBe(true);
    const vennAcceptChoices = Object.values(trees.venn.nodes)
      .flatMap((n) => n.choices)
      .filter((c) => c.actionTrigger === 'ACCEPT_QUEST');
    expect(vennAcceptChoices.length).toBeGreaterThanOrEqual(1);
    for (const c of vennAcceptChoices) {
      expect(manager.getQuest(c.actionPayload ?? '')).not.toBeNull();
    }

    // Board offers all 5 regional contracts matching QuestChainManager IDs
    const boardAcceptPayloads = trees.board.nodes[trees.board.rootNodeId].choices
      .filter((c) => c.actionTrigger === 'ACCEPT_QUEST')
      .map((c) => c.actionPayload);
    expect(boardAcceptPayloads).toEqual([...REGIONAL_CONTRACT_IDS]);
  });
});
