/**
 * Pure TypeScript 6-beat castle-infiltration prologue director for VEILKEEP.
 * Progressively unlocks player control groups from Sunken Courtyard (S00)
 * through Outer Wards (OW1) and Gatehouse (GH1) to Wayfarer's Rest (WR1).
 * Zero DOM or Three.js coupling.
 */

export type TutorialControlGroup =
  | 'move'
  | 'look'
  | 'interact'
  | 'inventory'
  | 'tonic'
  | 'map'
  | 'journal'
  | 'combat'
  | 'attack'
  | 'parry'
  | 'sneak'
  | 'dash'
  | 'relics'
  | 'truth_lens'
  | 'echo_bell'
  | 'all';

export type TutorialEvent =
  | 'sable_talked'
  | 'chest_opened'
  | 'puzzle_solved'
  | 'enemy_defeated'
  | 'item_acquired'
  | 'orin_resolved'
  | 'scene_entered';

export type TutorialStepId =
  | 'prolog_raven'
  | 'prolog_chest'
  | 'prolog_brambles'
  | 'prolog_combat'
  | 'prolog_orin'
  | 'prolog_sanctuary';

export interface TutorialStep {
  readonly id: TutorialStepId;
  readonly stepNumber: number;
  readonly sceneId: 'S00' | 'OW1' | 'GH1' | 'WR1';
  readonly title: string;
  readonly instruction: string;
  readonly hint: string;
  readonly unlocks: readonly TutorialControlGroup[];
}

export interface TutorialNotifyResult {
  advanced: boolean;
  completedStepId: string | null;
  currentStep: TutorialStep | null;
  unlockedNow: TutorialControlGroup[];
}

export interface TutorialProgress {
  completedCount: number;
  totalCount: number;
  currentStepId: string | null;
  complete: boolean;
  unlockedGroups: TutorialControlGroup[];
}

export interface TutorialSnapshot {
  version: 1;
  completedStepIds: string[];
  unlockedGroups: TutorialControlGroup[];
}

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    id: 'prolog_raven',
    stepNumber: 1,
    sceneId: 'S00',
    title: 'The Starlight Contract',
    instruction:
      "Speak to Guildmaster Sable's Starlight Raven to accept the Shadowhand contract (Q0).",
    hint: 'Approach the Starlight Raven in the Sunken Courtyard and press E to talk.',
    unlocks: ['move', 'look', 'interact'],
  },
  {
    id: 'prolog_chest',
    stepNumber: 2,
    sceneId: 'S00',
    title: "Kaelen's Smuggler Cache",
    instruction: 'Loot the hidden smuggler cache chest in the Sunken Courtyard.',
    hint: 'Inspect the supply chest near the courtyard wall to recover your kit and Veil Tonics.',
    unlocks: ['inventory', 'tonic'],
  },
  {
    id: 'prolog_brambles',
    stepNumber: 3,
    sceneId: 'S00',
    title: 'Clear the Aether-Brambles',
    instruction:
      'Sever the Aether-Brambles sealing the barbican gate (PUZZLE_S00_BRAMBLES).',
    hint: 'Examine the overgrown gate mechanism to clear the path into the Outer Wards.',
    unlocks: ['map', 'journal'],
  },
  {
    id: 'prolog_combat',
    stepNumber: 4,
    sceneId: 'OW1',
    title: 'Cold Iron & Outer Sentries',
    instruction:
      'Neutralize or slip past the Outer Wards sentry and secure cold iron (ITEM_IRON_NAIL).',
    hint: 'Defeat the Outer Wards sentry or claim an Iron Nail from the smithy cache.',
    unlocks: ['combat', 'attack', 'parry', 'sneak', 'dash'],
  },
  {
    id: 'prolog_orin',
    stepNumber: 5,
    sceneId: 'GH1',
    title: "Gatekeeper Orin's Doubt",
    instruction:
      "Resolve Gatekeeper Orin's Doubt (Q1) by grounding him with cold iron, bluffing, or dueling.",
    hint: 'Confront Orin at the Gatehouse checkpoint to open the inner approach.',
    unlocks: ['relics', 'truth_lens', 'echo_bell'],
  },
  {
    id: 'prolog_sanctuary',
    stepNumber: 6,
    sceneId: 'WR1',
    title: "Sanctuary at Wayfarer's Rest",
    instruction:
      "Reach Wayfarer's Rest, the Shadowhand sanctuary shielded from Vaelor's mirrors.",
    hint: "Follow the postern passage to Wayfarer's Rest to complete your infiltration.",
    unlocks: ['all'],
  },
] as const;

const VALID_CONTROL_GROUPS = new Set<TutorialControlGroup>([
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
]);

const STEPS_BY_ID = new Map<string, TutorialStep>(
  TUTORIAL_STEPS.map((step) => [step.id, step]),
);

export class TutorialDirector {
  private readonly completedStepIds = new Set<TutorialStepId>();
  private readonly unlockedGroups = new Set<TutorialControlGroup>();

  public getCurrentStep(): TutorialStep | null {
    for (const step of TUTORIAL_STEPS) {
      if (!this.completedStepIds.has(step.id)) {
        return step;
      }
    }
    return null;
  }

  public getUnlockedControlGroups(): TutorialControlGroup[] {
    return Array.from(this.unlockedGroups);
  }

  public isControlUnlocked(group: TutorialControlGroup): boolean {
    return this.unlockedGroups.has('all') || this.unlockedGroups.has(group);
  }

  public notifyEvent(
    event: TutorialEvent,
    payload?: string,
  ): TutorialNotifyResult {
    const active = this.getCurrentStep();
    if (active && this.matchesStep(active.id, event, payload)) {
      const unlockedNow = this.completeStep(active);
      return {
        advanced: true,
        completedStepId: active.id,
        currentStep: this.getCurrentStep(),
        unlockedNow,
      };
    }

    // Out-of-order resilient advancement: complete the matching uncompleted step
    // while keeping getCurrentStep() pointing at the earliest uncompleted step.
    for (const step of TUTORIAL_STEPS) {
      if (this.completedStepIds.has(step.id)) {
        continue;
      }
      if (this.matchesStep(step.id, event, payload)) {
        const unlockedNow = this.completeStep(step);
        return {
          advanced: true,
          completedStepId: step.id,
          currentStep: this.getCurrentStep(),
          unlockedNow,
        };
      }
    }

    return {
      advanced: false,
      completedStepId: null,
      currentStep: active,
      unlockedNow: [],
    };
  }

  public skipAll(): void {
    for (const step of TUTORIAL_STEPS) {
      this.completedStepIds.add(step.id);
      for (const group of step.unlocks) {
        this.unlockedGroups.add(group);
      }
    }
    this.unlockedGroups.add('all');
  }

  public isComplete(): boolean {
    return this.completedStepIds.size >= TUTORIAL_STEPS.length;
  }

  public getProgress(): TutorialProgress {
    const current = this.getCurrentStep();
    return {
      completedCount: this.completedStepIds.size,
      totalCount: TUTORIAL_STEPS.length,
      currentStepId: current ? current.id : null,
      complete: this.isComplete(),
      unlockedGroups: this.getUnlockedControlGroups(),
    };
  }

  public serialize(): TutorialSnapshot {
    return {
      version: 1,
      completedStepIds: Array.from(this.completedStepIds),
      unlockedGroups: Array.from(this.unlockedGroups),
    };
  }

  public restore(snapshot: Partial<TutorialSnapshot> | null | undefined): void {
    this.reset();
    if (!snapshot || typeof snapshot !== 'object') {
      return;
    }

    if (Array.isArray(snapshot.completedStepIds)) {
      for (const rawId of snapshot.completedStepIds) {
        if (typeof rawId === 'string') {
          const step = STEPS_BY_ID.get(rawId);
          if (step) {
            this.completeStep(step);
          }
        }
      }
    }

    if (Array.isArray(snapshot.unlockedGroups)) {
      for (const rawGroup of snapshot.unlockedGroups) {
        if (
          typeof rawGroup === 'string' &&
          VALID_CONTROL_GROUPS.has(rawGroup as TutorialControlGroup)
        ) {
          this.unlockedGroups.add(rawGroup as TutorialControlGroup);
        }
      }
    }
  }

  public reset(): void {
    this.completedStepIds.clear();
    this.unlockedGroups.clear();
  }

  private completeStep(step: TutorialStep): TutorialControlGroup[] {
    this.completedStepIds.add(step.id);
    const unlockedNow: TutorialControlGroup[] = [];
    for (const group of step.unlocks) {
      if (!this.unlockedGroups.has(group)) {
        this.unlockedGroups.add(group);
        unlockedNow.push(group);
      }
    }
    return unlockedNow;
  }

  private matchesStep(
    stepId: TutorialStepId,
    event: TutorialEvent,
    payload?: string,
  ): boolean {
    const normalized = payload?.trim().toUpperCase() ?? '';

    switch (stepId) {
      case 'prolog_raven':
        return event === 'sable_talked';

      case 'prolog_chest':
        return (
          event === 'chest_opened' &&
          (normalized === '' ||
            normalized === 'CHEST_S00_CACHE' ||
            normalized.startsWith('CHEST_S00') ||
            normalized.includes('S00'))
        );

      case 'prolog_brambles':
        return (
          event === 'puzzle_solved' &&
          (normalized === '' ||
            normalized === 'PUZZLE_S00_BRAMBLES' ||
            normalized.includes('S00') ||
            normalized.includes('BRAMBLE'))
        );

      case 'prolog_combat':
        if (event === 'item_acquired') {
          return (
            normalized === 'ITEM_IRON_NAIL' ||
            normalized.includes('IRON_NAIL')
          );
        }
        if (event === 'enemy_defeated') {
          return (
            normalized === '' ||
            normalized.includes('OW1') ||
            normalized.includes('SENTRY') ||
            normalized.includes('GUARD')
          );
        }
        return false;

      case 'prolog_orin':
        return event === 'orin_resolved';

      case 'prolog_sanctuary':
        return event === 'scene_entered' && normalized === 'WR1';

      default:
        return false;
    }
  }
}

export default TutorialDirector;
