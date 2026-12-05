/**
 * VEILKEEP Quest Chain & Wayfarer's Rest Notice Board Contract Manager.
 *
 * Wraps all 42 authored quests from `quests.json` (7 Main, 31 Side, 4 Hidden)
 * plus 5 regional Notice Board contracts into a deterministic, JSON-serializable
 * runtime quest system.
 *
 * Lifecycle highlights:
 * - `Q0` starts active (`accepted`) on initialization and reset.
 * - `Q1` unlocks automatically upon entering `OW1` or `GH1`, or via `acceptQuest('Q1')`.
 * - The 5 regional Notice Board contracts start available on the Wayfarer's Rest
 *   Contract Board and transition to `active` via `acceptQuest(id)`.
 * - Completion rewards (`xpReward`, `moonsReward`, `itemIds`) are strictly deduplicated
 *   so no quest can ever pay out twice.
 */

import rawQuestsData from '../data/quests.json';

export type QuestCategory = 'Main' | 'Side' | 'Hidden';
export type QuestRuntimeStatus = 'locked' | 'available' | 'active' | 'completed';
export type QuestObjectiveKind =
  | 'visit_scene'
  | 'solve_puzzle'
  | 'talk_npc'
  | 'defeat_enemy'
  | 'open_chest';

export interface QuestObjectiveRuntime {
  stepIndex: number;
  description: string;
  targetZoneId: string;
  isOptional: boolean;
  kind: QuestObjectiveKind;
  targetIds: string[];
  targetScenes: string[];
  requiredCount: number;
  currentCount: number;
  completed: boolean;
}

export interface QuestRewardsRuntime {
  xp: number;
  moons: number;
  itemIds: string[];
  unlockedZoneId?: string;
  unlockedSummonId?: string;
}

export interface QuestRuntimeState {
  id: string;
  title: string;
  type: QuestCategory;
  act: 1 | 2 | 3 | 4;
  giver: string;
  giverZoneId: string;
  summary: string;
  status: QuestRuntimeStatus;
  isBoardContract: boolean;
  regionScenes: string[];
  objectives: QuestObjectiveRuntime[];
  rewards: QuestRewardsRuntime;
  prerequisiteQuestIds: string[];
  acceptedAtOrder: number | null;
  completedAtOrder: number | null;
}

export interface QuestCompletionResult {
  questId: string;
  title: string;
  xpReward: number;
  moonsReward: number;
  itemIds: string[];
}

export interface AcceptQuestResult {
  ok: boolean;
  reason?: 'unknown_quest' | 'already_active' | 'already_completed' | 'prerequisites_not_met';
  quest?: QuestRuntimeState;
}

export interface QuestObjectiveSnapshot {
  stepIndex: number;
  currentCount: number;
  completed: boolean;
}

export interface QuestEntrySnapshot {
  status: QuestRuntimeStatus;
  objectives: QuestObjectiveSnapshot[];
  acceptedAtOrder: number | null;
  completedAtOrder: number | null;
}

export interface QuestChainSnapshot {
  version: number;
  orderCounter: number;
  rewardedQuestIds: string[];
  visitedScenes: string[];
  solvedPuzzles: string[];
  talkedNpcs: string[];
  quests: Record<string, QuestEntrySnapshot>;
}

interface RawQuestObjective {
  stepIndex: number;
  description: string;
  targetEntityId?: string;
  targetCount?: number;
  targetZoneId: string;
  isOptional: boolean;
}

interface RawQuestDef {
  id: string;
  title: string;
  type: string;
  act: number;
  giver: string;
  giverZoneId: string;
  summary: string;
  objectives: RawQuestObjective[];
  rewards: {
    xp: number;
    moons: number;
    itemIds: string[];
    unlockedZoneId?: string;
    unlockedSummonId?: string;
  };
  prerequisiteQuestIds: string[];
}

interface ObjectiveBinding {
  kind: QuestObjectiveKind;
  targetIds: string[];
  targetScenes?: string[];
  requiredCount?: number;
}

interface RegionalContractDef {
  id: string;
  title: string;
  act: 1 | 2 | 3 | 4;
  giver: string;
  giverZoneId: string;
  summary: string;
  regionScenes: string[];
  rewards: QuestRewardsRuntime;
  objectives: Array<{
    stepIndex: number;
    description: string;
    targetZoneId: string;
    kind: QuestObjectiveKind;
    targetIds: string[];
    targetScenes?: string[];
    requiredCount?: number;
  }>;
}

export const REGIONAL_CONTRACT_IDS = [
  'CONTRACT_UNDERCRYPT',
  'CONTRACT_TROPHY_HALL',
  'CONTRACT_PRISON_BREAK',
  'CONTRACT_ALCHEMY_WING',
  'CONTRACT_ASTRONOMY_WING',
] as const;

export type RegionalContractId = (typeof REGIONAL_CONTRACT_IDS)[number];

const REGIONAL_CONTRACTS: readonly RegionalContractDef[] = [
  {
    id: 'CONTRACT_UNDERCRYPT',
    title: 'Undercrypt Caves: Echoes Below',
    act: 1,
    giver: "Wayfarer's Contract Board",
    giverZoneId: 'undercrypt',
    summary:
      'Infiltrate the Undercrypt Caves (U1–U4), silence the tomb sentinel, resonate the Echo Chamber, and breach the Sealed Vault.',
    regionScenes: ['U1', 'U2', 'U3', 'U4'],
    rewards: { xp: 300, moons: 180, itemIds: ['relic_echo_bell'] },
    objectives: [
      {
        stepIndex: 1,
        description: 'Enter the Undercrypt Ossuary (U1)',
        targetZoneId: 'undercrypt',
        kind: 'visit_scene',
        targetIds: ['U1'],
      },
      {
        stepIndex: 2,
        description: 'Defeat the Monk Tombs sentinel (U2)',
        targetZoneId: 'undercrypt',
        kind: 'defeat_enemy',
        targetIds: ['U2', 'U4'],
        targetScenes: ['U2', 'U4'],
      },
      {
        stepIndex: 3,
        description: 'Solve the Echo Chamber resonance puzzle (U3)',
        targetZoneId: 'undercrypt',
        kind: 'solve_puzzle',
        targetIds: ['PUZZLE_ECHO_CHAMBER', 'PUZ_U3_ECHO'],
      },
      {
        stepIndex: 4,
        description: 'Reach the Sealed Undercrypt Vault (U4)',
        targetZoneId: 'undercrypt',
        kind: 'visit_scene',
        targetIds: ['U4'],
      },
    ],
  },
  {
    id: 'CONTRACT_TROPHY_HALL',
    title: "Trophy Hall: The Curator's Ledger",
    act: 1,
    giver: "Wayfarer's Contract Board",
    giverZoneId: 'trophy',
    summary:
      'Sweep Trophy Hall (TR1–TR4), crack the mimic chest in Beast Row, subdue the curator watch, and inspect the Alcove.',
    regionScenes: ['TR1', 'TR2', 'TR3', 'TR4'],
    rewards: { xp: 320, moons: 200, itemIds: ['consumable_lockpick'] },
    objectives: [
      {
        stepIndex: 1,
        description: 'Enter the Trophy Hall Vestibule (TR1)',
        targetZoneId: 'trophy',
        kind: 'visit_scene',
        targetIds: ['TR1'],
      },
      {
        stepIndex: 2,
        description: 'Open the Mimic Chest in Beast Row (TR2)',
        targetZoneId: 'trophy',
        kind: 'open_chest',
        targetIds: [],
        targetScenes: ['TR2'],
      },
      {
        stepIndex: 3,
        description: 'Defeat a Trophy Hall curator guard (TR1–TR4)',
        targetZoneId: 'trophy',
        kind: 'defeat_enemy',
        targetIds: ['TR1', 'TR2', 'TR3', 'TR4'],
        targetScenes: ['TR1', 'TR2', 'TR3', 'TR4'],
      },
      {
        stepIndex: 4,
        description: "Expose the Curator's Alcove (TR4)",
        targetZoneId: 'trophy',
        kind: 'visit_scene',
        targetIds: ['TR4'],
      },
    ],
  },
  {
    id: 'CONTRACT_PRISON_BREAK',
    title: 'Prison Break: Chains of the Abyss',
    act: 2,
    giver: "Wayfarer's Contract Board",
    giverZoneId: 'prison',
    summary:
      'Breach the Abyssal Prison Block (PB1–PB4), eliminate the jailer patrol, and reach the escape tunnel beyond the Warden Office.',
    regionScenes: ['PB1', 'PB2', 'PB3', 'PB4'],
    rewards: { xp: 350, moons: 220, itemIds: ['relic_martyr_amulet'] },
    objectives: [
      {
        stepIndex: 1,
        description: 'Breach the Abyssal Cell Row (PB1)',
        targetZoneId: 'prison',
        kind: 'visit_scene',
        targetIds: ['PB1'],
      },
      {
        stepIndex: 2,
        description: 'Defeat a Prison Block guard or warden (PB1–PB4)',
        targetZoneId: 'prison',
        kind: 'defeat_enemy',
        targetIds: ['PB1', 'PB2', 'PB3', 'PB4'],
        targetScenes: ['PB1', 'PB2', 'PB3', 'PB4'],
      },
      {
        stepIndex: 3,
        description: "Reach the Warden's Office escape tunnel (PB4)",
        targetZoneId: 'prison',
        kind: 'visit_scene',
        targetIds: ['PB4'],
      },
    ],
  },
  {
    id: 'CONTRACT_ALCHEMY_WING',
    title: "Alchemy Wing: Vex's Volatile Formula",
    act: 2,
    giver: 'Alchemist Venn',
    giverZoneId: 'alchemy',
    summary:
      "Infiltrate the Alchemy Wing (AL1–AL3), sweep the reagent vault, and stabilise Alchemist Vex's formula in his private office (AL3).",
    regionScenes: ['AL1', 'AL2', 'AL3'],
    rewards: { xp: 340, moons: 210, itemIds: ['consumable_sun_oil'] },
    objectives: [
      {
        stepIndex: 1,
        description: "Enter the Alchemist's Lab (AL1)",
        targetZoneId: 'alchemy',
        kind: 'visit_scene',
        targetIds: ['AL1'],
      },
      {
        stepIndex: 2,
        description: 'Inspect the Reagent Storage (AL2)',
        targetZoneId: 'alchemy',
        kind: 'visit_scene',
        targetIds: ['AL2'],
      },
      {
        stepIndex: 3,
        description: "Reach Vex's Office (AL3) and claim the unstable formula",
        targetZoneId: 'alchemy',
        kind: 'visit_scene',
        targetIds: ['AL3'],
      },
    ],
  },
  {
    id: 'CONTRACT_ASTRONOMY_WING',
    title: 'Astronomy Wing: Chart the False Sky',
    act: 2,
    giver: "Wayfarer's Contract Board",
    giverZoneId: 'astronomy',
    summary:
      'Climb into the Star Chamber (AT1–AT3), align the Constellation Floor puzzle, and uncover the hidden observatory.',
    regionScenes: ['AT1', 'AT2', 'AT3'],
    rewards: { xp: 360, moons: 240, itemIds: ['relic_truth_lens'] },
    objectives: [
      {
        stepIndex: 1,
        description: 'Enter the Star Chamber (AT1)',
        targetZoneId: 'astronomy',
        kind: 'visit_scene',
        targetIds: ['AT1'],
      },
      {
        stepIndex: 2,
        description: 'Align the Constellation Floor (AT2)',
        targetZoneId: 'astronomy',
        kind: 'solve_puzzle',
        targetIds: ['PUZZLE_CONSTELLATION', 'PUZ_AT2_CONSTELLATION'],
      },
      {
        stepIndex: 3,
        description: 'Enter the Astronomy Hidden Room (AT3)',
        targetZoneId: 'astronomy',
        kind: 'visit_scene',
        targetIds: ['AT3'],
      },
    ],
  },
];

const ZONE_SCENE_FALLBACKS: Readonly<Record<string, string[]>> = {
  outer: ['OW1', 'OW9'],
  gate: ['GH1', 'GH2', 'GH3', 'GH4'],
  library: ['HM1', 'GH2'],
  menagerie: ['AG1', 'TR2', 'TR3'],
  servants: ['SQ1'],
  clock: ['CO1', 'CO3'],
  sanctum: ['SAN1'],
  gardens: ['RG1', 'RG2', 'RG3', 'RG4', 'AG1'],
  haunted: ['HM1', 'BQ1', 'MH1'],
  undercrypt: ['U1', 'U2', 'U3', 'U4'],
  trophy: ['TR1', 'TR2', 'TR3', 'TR4'],
  prison: ['PB1', 'PB2', 'PB3', 'PB4'],
  alchemy: ['AL1', 'AL2', 'AL3'],
  astronomy: ['AT1', 'AT2', 'AT3'],
  fortress: ['OW1', 'GH1', 'GH2', 'GH3'],
};

/**
 * Explicit runtime objective bindings for authored quests so scene visits,
 * puzzle solves, NPC talks, enemy defeats, and chest openings advance them cleanly.
 */
const AUTHORED_OBJECTIVE_BINDINGS: Readonly<Record<string, ObjectiveBinding[]>> = {
  Q0: [
    { kind: 'visit_scene', targetIds: ['OW1'] },
    { kind: 'visit_scene', targetIds: ['SQ1'] },
  ],
  Q1: [
    { kind: 'talk_npc', targetIds: ['orin'] },
    { kind: 'visit_scene', targetIds: ['OW1'] },
    { kind: 'visit_scene', targetIds: ['GH1'] },
  ],
  Q2: [
    { kind: 'talk_npc', targetIds: ['maren'] },
    { kind: 'solve_puzzle', targetIds: ['PUZZLE_LIBRARY_INDEX', 'P5', 'PUZZLE_TRUE_MIRROR'] },
  ],
  Q3: [
    { kind: 'visit_scene', targetIds: ['AG1', 'HM1', 'TR3'] },
    { kind: 'defeat_enemy', targetIds: ['AG1', 'HM1', 'TR3'], targetScenes: ['AG1', 'HM1', 'TR3'] },
  ],
  Q4: [
    { kind: 'visit_scene', targetIds: ['SQ1', 'HM1', 'U1', 'U4'] },
    { kind: 'talk_npc', targetIds: ['cynthia', 'bartholomew'] },
  ],
  Q5: [
    { kind: 'solve_puzzle', targetIds: ['PUZZLE_CLOCKWORK_SEQUENCE', 'P4', 'PUZZLE_HOSPITALITY_GAMBIT'] },
    { kind: 'visit_scene', targetIds: ['CO1', 'CO3', 'MH1'] },
    { kind: 'defeat_enemy', targetIds: ['CO1', 'CO3', 'MH1'], targetScenes: ['CO1', 'CO3', 'MH1'] },
  ],
  Q6: [
    { kind: 'visit_scene', targetIds: ['SAN1'] },
    { kind: 'defeat_enemy', targetIds: ['SAN1'], targetScenes: ['SAN1'] },
  ],
  S3: [{ kind: 'solve_puzzle', targetIds: ['PUZZLE_MONK_TOMBS', 'PUZ_U2_TOMBS'] }],
  S6: [
    { kind: 'visit_scene', targetIds: ['RS1', 'RC1'] },
    { kind: 'solve_puzzle', targetIds: ['PUZZLE_RELATIVITY_STAIRS', 'PUZZLE_RELATIVITY_ANCHOR'] },
    { kind: 'visit_scene', targetIds: ['RC9'] },
    { kind: 'visit_scene', targetIds: ['RC1'] },
  ],
  S8: [
    { kind: 'open_chest', targetIds: [], targetScenes: ['TR2'] },
    { kind: 'visit_scene', targetIds: ['TR3'] },
    { kind: 'solve_puzzle', targetIds: ['PUZZLE_HUNTERS_LIE'] },
  ],
  S9: [
    { kind: 'visit_scene', targetIds: ['AT1'] },
    { kind: 'solve_puzzle', targetIds: ['PUZZLE_CONSTELLATION', 'PUZZLE_STAR_MAP'] },
  ],
  S10: [
    { kind: 'solve_puzzle', targetIds: ['PUZZLE_UNSTABLE_FORMULA'] },
    { kind: 'visit_scene', targetIds: ['AL3'] },
  ],
  S11: [
    { kind: 'defeat_enemy', targetIds: ['PB1', 'PB2', 'PB4'], targetScenes: ['PB1', 'PB2', 'PB4'] },
    { kind: 'solve_puzzle', targetIds: ['PUZZLE_PRISON_ESCAPE'] },
  ],
  S12: [{ kind: 'solve_puzzle', targetIds: ['PUZZLE_WIND_SECRET'] }],
  S13: [
    { kind: 'visit_scene', targetIds: ['VR1'] },
    { kind: 'solve_puzzle', targetIds: ['PUZZLE_DREAM_DESCENT'] },
  ],
  S26: [
    { kind: 'visit_scene', targetIds: ['HM1'] },
    { kind: 'talk_npc', targetIds: ['eleanor'] },
    { kind: 'defeat_enemy', targetIds: ['HM1', 'GH3'], targetScenes: ['HM1', 'GH3'] },
  ],
  S27: [
    { kind: 'talk_npc', targetIds: ['bartholomew'] },
    { kind: 'visit_scene', targetIds: ['SQ1'] },
    { kind: 'visit_scene', targetIds: ['BQ1'] },
    { kind: 'talk_npc', targetIds: ['bartholomew'] },
  ],
  S29: [
    { kind: 'solve_puzzle', targetIds: ['PUZZLE_AEOLIAN_CHIME'] },
    { kind: 'talk_npc', targetIds: ['aurelius'] },
  ],
  S30: [{ kind: 'talk_npc', targetIds: ['asterion'] }],
  S31: [
    { kind: 'talk_npc', targetIds: ['eldrin'] },
    { kind: 'defeat_enemy', targetIds: ['PB2', 'PB4'], targetScenes: ['PB2', 'PB4'] },
    { kind: 'visit_scene', targetIds: ['PB4'] },
  ],
  H1: [{ kind: 'open_chest', targetIds: [], targetScenes: ['OW1'] }],
  H2: [{ kind: 'visit_scene', targetIds: ['HM1', 'OW9'] }],
  H3: [{ kind: 'visit_scene', targetIds: ['RG1', 'RG4', 'MZ1'] }],
  H4: [{ kind: 'visit_scene', targetIds: ['HM1', 'SAN1'] }],
};

function normalizeCategory(raw: string): QuestCategory {
  if (raw === 'Main' || raw === 'Side' || raw === 'Hidden') return raw;
  return 'Side';
}

function normalizeAct(raw: number): 1 | 2 | 3 | 4 {
  if (raw === 1 || raw === 2 || raw === 3 || raw === 4) return raw;
  return 1;
}

function defaultBindingForObjective(obj: RawQuestObjective): ObjectiveBinding {
  const scenes = ZONE_SCENE_FALLBACKS[obj.targetZoneId] ?? ['OW1', 'GH1'];
  const desc = obj.description.toLowerCase();
  if (desc.includes('puzzle') || desc.includes('solve')) {
    return { kind: 'solve_puzzle', targetIds: [obj.targetEntityId ?? 'PUZZLE_MIRROR_LOCK'] };
  }
  if (desc.includes('speak') || desc.includes('talk') || desc.includes('deliver') || desc.includes('converse')) {
    return { kind: 'talk_npc', targetIds: [obj.targetEntityId ?? 'steward'] };
  }
  if (desc.includes('defeat') || desc.includes('slay')) {
    return { kind: 'defeat_enemy', targetIds: scenes, targetScenes: scenes };
  }
  return { kind: 'visit_scene', targetIds: scenes };
}

function cloneRuntimeState(entry: QuestRuntimeState): QuestRuntimeState {
  return {
    ...entry,
    regionScenes: [...entry.regionScenes],
    prerequisiteQuestIds: [...entry.prerequisiteQuestIds],
    rewards: {
      ...entry.rewards,
      itemIds: [...entry.rewards.itemIds],
    },
    objectives: entry.objectives.map((o) => ({
      ...o,
      targetIds: [...o.targetIds],
      targetScenes: [...o.targetScenes],
    })),
  };
}

export class QuestChainManager {
  private readonly quests = new Map<string, QuestRuntimeState>();
  private readonly questOrder: string[] = [];
  private readonly rewardedQuests = new Set<string>();
  private readonly visitedScenes = new Set<string>();
  private readonly solvedPuzzles = new Set<string>();
  private readonly talkedNpcs = new Set<string>();
  private orderCounter = 0;

  constructor() {
    this.initializeState();
  }

  private initializeState(): void {
    this.quests.clear();
    this.questOrder.length = 0;
    this.rewardedQuests.clear();
    this.visitedScenes.clear();
    this.solvedPuzzles.clear();
    this.talkedNpcs.clear();
    this.orderCounter = 0;

    const authored = rawQuestsData as RawQuestDef[];
    for (const q of authored) {
      const bindings = AUTHORED_OBJECTIVE_BINDINGS[q.id] ?? [];
      const objectives: QuestObjectiveRuntime[] = q.objectives.map((obj, idx) => {
        const binding = bindings[idx] ?? defaultBindingForObjective(obj);
        const requiredCount = Math.max(1, binding.requiredCount ?? obj.targetCount ?? 1);
        return {
          stepIndex: obj.stepIndex,
          description: obj.description,
          targetZoneId: obj.targetZoneId,
          isOptional: Boolean(obj.isOptional),
          kind: binding.kind,
          targetIds: [...binding.targetIds],
          targetScenes: [...(binding.targetScenes ?? [])],
          requiredCount,
          currentCount: 0,
          completed: false,
        };
      });

      const isOpeningQuest = q.id === 'Q0';
      const hasNoPrereqs = q.prerequisiteQuestIds.length === 0;
      const initialStatus: QuestRuntimeStatus = isOpeningQuest
        ? 'active'
        : hasNoPrereqs && q.type !== 'Hidden'
          ? 'available'
          : 'locked';

      const state: QuestRuntimeState = {
        id: q.id,
        title: q.title,
        type: normalizeCategory(q.type),
        act: normalizeAct(q.act),
        giver: q.giver,
        giverZoneId: q.giverZoneId,
        summary: q.summary,
        status: initialStatus,
        isBoardContract: false,
        regionScenes: [],
        objectives,
        rewards: {
          xp: q.rewards.xp,
          moons: q.rewards.moons,
          itemIds: [...(q.rewards.itemIds ?? [])],
          ...(q.rewards.unlockedZoneId ? { unlockedZoneId: q.rewards.unlockedZoneId } : {}),
          ...(q.rewards.unlockedSummonId ? { unlockedSummonId: q.rewards.unlockedSummonId } : {}),
        },
        prerequisiteQuestIds: [...q.prerequisiteQuestIds],
        acceptedAtOrder: isOpeningQuest ? ++this.orderCounter : null,
        completedAtOrder: null,
      };
      this.quests.set(state.id, state);
      this.questOrder.push(state.id);
    }

    for (const contract of REGIONAL_CONTRACTS) {
      const state: QuestRuntimeState = {
        id: contract.id,
        title: contract.title,
        type: 'Side',
        act: contract.act,
        giver: contract.giver,
        giverZoneId: contract.giverZoneId,
        summary: contract.summary,
        status: 'available',
        isBoardContract: true,
        regionScenes: [...contract.regionScenes],
        objectives: contract.objectives.map((obj) => ({
          stepIndex: obj.stepIndex,
          description: obj.description,
          targetZoneId: obj.targetZoneId,
          isOptional: false,
          kind: obj.kind,
          targetIds: [...obj.targetIds],
          targetScenes: [...(obj.targetScenes ?? [])],
          requiredCount: Math.max(1, obj.requiredCount ?? 1),
          currentCount: 0,
          completed: false,
        })),
        rewards: {
          xp: contract.rewards.xp,
          moons: contract.rewards.moons,
          itemIds: [...contract.rewards.itemIds],
        },
        prerequisiteQuestIds: [],
        acceptedAtOrder: null,
        completedAtOrder: null,
      };
      this.quests.set(state.id, state);
      this.questOrder.push(state.id);
    }
  }

  public reset(): void {
    this.initializeState();
  }

  public acceptQuest(id: string): AcceptQuestResult {
    const entry = this.quests.get(id);
    if (!entry) {
      return { ok: false, reason: 'unknown_quest' };
    }
    if (entry.status === 'completed') {
      return { ok: false, reason: 'already_completed', quest: cloneRuntimeState(entry) };
    }
    if (entry.status === 'active') {
      return { ok: false, reason: 'already_active', quest: cloneRuntimeState(entry) };
    }

    // Q1 unlocks explicitly upon accepting or entering OW1/GH1.
    if (entry.status === 'locked' && entry.id !== 'Q1') {
      const prereqsMet = entry.prerequisiteQuestIds.every(
        (preId) => this.quests.get(preId)?.status === 'completed',
      );
      if (!prereqsMet) {
        return { ok: false, reason: 'prerequisites_not_met', quest: cloneRuntimeState(entry) };
      }
    }

    entry.status = 'active';
    entry.acceptedAtOrder = ++this.orderCounter;
    return { ok: true, quest: cloneRuntimeState(entry) };
  }

  public notifySceneVisited(sceneId: string): QuestCompletionResult[] {
    this.visitedScenes.add(sceneId);

    // Entering OW1 or GH1 automatically unlocks Q1 (The Gatekeeper's Doubt).
    if (sceneId === 'OW1' || sceneId === 'GH1') {
      const q1 = this.quests.get('Q1');
      if (q1 && (q1.status === 'locked' || q1.status === 'available')) {
        q1.status = 'active';
        q1.acceptedAtOrder = q1.acceptedAtOrder ?? ++this.orderCounter;
      }
    }

    return this.advanceObjectives(
      (obj) => obj.kind === 'visit_scene' && obj.targetIds.includes(sceneId),
    );
  }

  public notifyPuzzleSolved(puzzleId: string): QuestCompletionResult[] {
    this.solvedPuzzles.add(puzzleId);
    return this.advanceObjectives(
      (obj) => obj.kind === 'solve_puzzle' && obj.targetIds.includes(puzzleId),
    );
  }

  public notifyNpcTalked(npcId: string): QuestCompletionResult[] {
    const normalized = npcId.toLowerCase();
    this.talkedNpcs.add(normalized);
    return this.advanceObjectives(
      (obj) =>
        obj.kind === 'talk_npc' &&
        obj.targetIds.some((target) => target.toLowerCase() === normalized),
    );
  }

  public notifyEnemyDefeated(sceneId: string): QuestCompletionResult[] {
    return this.advanceObjectives(
      (obj) =>
        obj.kind === 'defeat_enemy' &&
        (obj.targetIds.includes(sceneId) || obj.targetScenes.includes(sceneId)),
    );
  }

  public notifyChestOpened(chestId: string, sceneId: string): QuestCompletionResult[] {
    return this.advanceObjectives((obj) => {
      if (obj.kind !== 'open_chest') return false;
      if (obj.targetIds.length > 0) {
        return obj.targetIds.includes(chestId);
      }
      return obj.targetScenes.includes(sceneId);
    });
  }

  public completeQuest(id: string): QuestCompletionResult | null {
    const entry = this.quests.get(id);
    if (!entry) return null;
    if (entry.status === 'completed' || this.rewardedQuests.has(id)) {
      return null;
    }

    for (const obj of entry.objectives) {
      if (!obj.isOptional) {
        obj.currentCount = obj.requiredCount;
        obj.completed = true;
      }
    }

    return this.finalizeQuestCompletion(entry);
  }

  public getQuest(id: string): QuestRuntimeState | null {
    const entry = this.quests.get(id);
    return entry ? cloneRuntimeState(entry) : null;
  }

  public getActiveQuests(): QuestRuntimeState[] {
    return this.questOrder
      .map((id) => this.quests.get(id)!)
      .filter((q) => q.status === 'active')
      .map(cloneRuntimeState);
  }

  public getAvailableBoardQuests(): QuestRuntimeState[] {
    return this.questOrder
      .map((id) => this.quests.get(id)!)
      .filter((q) => q.isBoardContract && q.status === 'available')
      .map(cloneRuntimeState);
  }

  public getCompletedQuests(): QuestRuntimeState[] {
    return this.questOrder
      .map((id) => this.quests.get(id)!)
      .filter((q) => q.status === 'completed')
      .map(cloneRuntimeState);
  }

  public getAllQuestStates(): QuestRuntimeState[] {
    return this.questOrder.map((id) => cloneRuntimeState(this.quests.get(id)!));
  }

  public serialize(): QuestChainSnapshot {
    const quests: Record<string, QuestEntrySnapshot> = {};
    for (const id of this.questOrder) {
      const entry = this.quests.get(id)!;
      quests[id] = {
        status: entry.status,
        acceptedAtOrder: entry.acceptedAtOrder,
        completedAtOrder: entry.completedAtOrder,
        objectives: entry.objectives.map((o) => ({
          stepIndex: o.stepIndex,
          currentCount: o.currentCount,
          completed: o.completed,
        })),
      };
    }
    return {
      version: 1,
      orderCounter: this.orderCounter,
      rewardedQuestIds: [...this.rewardedQuests],
      visitedScenes: [...this.visitedScenes],
      solvedPuzzles: [...this.solvedPuzzles],
      talkedNpcs: [...this.talkedNpcs],
      quests,
    };
  }

  public restore(snapshot: Partial<QuestChainSnapshot> | null | undefined): void {
    this.initializeState();
    if (!snapshot) return;

    if (typeof snapshot.orderCounter === 'number' && Number.isFinite(snapshot.orderCounter)) {
      this.orderCounter = snapshot.orderCounter;
    }
    for (const id of snapshot.rewardedQuestIds ?? []) this.rewardedQuests.add(id);
    for (const sceneId of snapshot.visitedScenes ?? []) this.visitedScenes.add(sceneId);
    for (const puzzleId of snapshot.solvedPuzzles ?? []) this.solvedPuzzles.add(puzzleId);
    for (const npcId of snapshot.talkedNpcs ?? []) this.talkedNpcs.add(npcId);

    for (const [id, saved] of Object.entries(snapshot.quests ?? {})) {
      const entry = this.quests.get(id);
      if (!entry || !saved) continue;
      entry.status = saved.status;
      entry.acceptedAtOrder = saved.acceptedAtOrder ?? null;
      entry.completedAtOrder = saved.completedAtOrder ?? null;
      saved.objectives?.forEach((savedObj, idx) => {
        const target = entry.objectives[idx];
        if (!target) return;
        target.currentCount = savedObj.currentCount;
        target.completed = savedObj.completed;
      });
    }
  }

  private advanceObjectives(
    predicate: (obj: QuestObjectiveRuntime) => boolean,
  ): QuestCompletionResult[] {
    const completions: QuestCompletionResult[] = [];

    for (const id of this.questOrder) {
      const entry = this.quests.get(id)!;
      if (entry.status !== 'active') continue;

      let progressed = false;
      for (const obj of entry.objectives) {
        if (obj.completed) continue;
        if (!predicate(obj)) continue;
        obj.currentCount = Math.min(obj.requiredCount, obj.currentCount + 1);
        if (obj.currentCount >= obj.requiredCount) {
          obj.completed = true;
        }
        progressed = true;
      }

      if (!progressed) continue;

      const requiredObjectives = entry.objectives.filter((o) => !o.isOptional);
      const allRequiredDone =
        requiredObjectives.length > 0 && requiredObjectives.every((o) => o.completed);
      if (allRequiredDone) {
        const result = this.finalizeQuestCompletion(entry);
        if (result) completions.push(result);
      }
    }

    return completions;
  }

  private finalizeQuestCompletion(entry: QuestRuntimeState): QuestCompletionResult | null {
    if (this.rewardedQuests.has(entry.id)) {
      return null;
    }
    this.rewardedQuests.add(entry.id);
    entry.status = 'completed';
    entry.acceptedAtOrder = entry.acceptedAtOrder ?? ++this.orderCounter;
    entry.completedAtOrder = ++this.orderCounter;
    this.refreshUnlocks();

    return {
      questId: entry.id,
      title: entry.title,
      xpReward: entry.rewards.xp,
      moonsReward: entry.rewards.moons,
      itemIds: [...entry.rewards.itemIds],
    };
  }

  private refreshUnlocks(): void {
    for (const id of this.questOrder) {
      const entry = this.quests.get(id)!;
      if (entry.status !== 'locked') continue;
      const prereqsMet = entry.prerequisiteQuestIds.every(
        (preId) => this.quests.get(preId)?.status === 'completed',
      );
      if (prereqsMet) {
        entry.status = 'available';
      }
    }
  }
}
