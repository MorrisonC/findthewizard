import rawRoomStoryEvents from '../data/room_story_events.json';

export type ConvictionAxis = 'empathy' | 'rationalism' | 'solipsism';

export type StoryBeatTrigger =
  | 'on_enter'
  | 'timer'
  | 'on_interact'
  | 'on_puzzle_solved';

export type StorySfx =
  | 'whisper'
  | 'chime'
  | 'bell'
  | 'gravity'
  | 'shatter'
  | 'pickup';

export type FocalPropAnimation =
  | 'float'
  | 'spin'
  | 'pendulum'
  | 'pulse'
  | 'sway';

export interface StoryFocalProp {
  id: string;
  label: string;
  model: string;
  position: [number, number, number];
  scale: number;
  animation: FocalPropAnimation;
  accentColor: string;
}

export interface StoryAmbientMood {
  fogHex: string;
  fogDensity: number;
  accentHex: string;
}

export interface StoryBeat {
  id: string;
  trigger: StoryBeatTrigger;
  delaySeconds: number;
  speaker: string;
  text: string;
  sfx: StorySfx;
  cameraPulse: number;
  convictionAxis?: ConvictionAxis;
  moonsReward?: number;
}

export interface StoryChoice {
  label: string;
  outcomeText: string;
  conviction: ConvictionAxis;
  moons: number;
}

export interface StoryInteraction {
  prompt: string;
  title: string;
  inspectText: string;
  choiceA: StoryChoice;
  choiceB: StoryChoice;
}

export interface RoomStoryScript {
  sceneId: string;
  wing: string;
  purpose: string;
  engagementHook: string;
  focalProp: StoryFocalProp;
  ambientMood: StoryAmbientMood;
  beats: StoryBeat[];
  storyInteraction: StoryInteraction;
}

export interface EnterRoomResult {
  script: RoomStoryScript | null;
  immediateBeats: StoryBeat[];
}

export interface FocalInteractionResult {
  ok: boolean;
  alreadyResolved: boolean;
  beat: StoryBeat | null;
  choiceResult?: StoryChoice;
}

export interface StoryDirectorProgress {
  currentSceneId: string | null;
  roomElapsed: number;
  triggeredBeatCount: number;
  resolvedRooms: string[];
  totalRooms: number;
}

export interface StoryDirectorSnapshot {
  version: 1;
  currentSceneId: string | null;
  roomElapsed: number;
  triggeredBeatIds: string[];
  resolvedRooms: string[];
  resolvedChoices: Record<string, 'A' | 'B'>;
}

export const DEFAULT_ROOM_STORY_SCRIPTS: readonly RoomStoryScript[] =
  rawRoomStoryEvents as unknown as RoomStoryScript[];

/**
 * Pure TypeScript real-time story event director for all 55 VEILKEEP rooms.
 * Zero DOM or Three.js coupling for deterministic runtime playback and fast unit testing.
 */
export class StoryEventDirector {
  private readonly scripts: readonly RoomStoryScript[];
  private readonly scriptsById: Map<string, RoomStoryScript>;

  private currentSceneId: string | null = null;
  private roomElapsed = 0;
  private triggeredBeatIds: Set<string> = new Set();
  private resolvedRooms: Set<string> = new Set();
  private resolvedChoices: Map<string, 'A' | 'B'> = new Map();

  constructor(scripts: readonly RoomStoryScript[] = DEFAULT_ROOM_STORY_SCRIPTS) {
    this.scripts = scripts;
    this.scriptsById = new Map();
    for (const script of scripts) {
      this.scriptsById.set(script.sceneId, script);
    }
  }

  getScript(sceneId: string): RoomStoryScript | null {
    return this.scriptsById.get(sceneId) ?? null;
  }

  getAllScripts(): readonly RoomStoryScript[] {
    return this.scripts;
  }

  enterRoom(sceneId: string): EnterRoomResult {
    const script = this.getScript(sceneId);
    this.currentSceneId = script ? sceneId : null;
    this.roomElapsed = 0;

    if (!script) {
      return { script: null, immediateBeats: [] };
    }

    const immediateBeats = this.collectDueTimedBeats(script, 0);
    return { script, immediateBeats };
  }

  tick(dt: number): StoryBeat[] {
    if (!this.currentSceneId || !Number.isFinite(dt) || dt <= 0) {
      return [];
    }

    const script = this.scriptsById.get(this.currentSceneId);
    if (!script) {
      return [];
    }

    this.roomElapsed += dt;
    return this.collectDueTimedBeats(script, this.roomElapsed);
  }

  triggerFocalInteraction(
    sceneId?: string,
    choice?: 'A' | 'B',
  ): FocalInteractionResult {
    const targetId = sceneId ?? this.currentSceneId;
    if (!targetId) {
      return { ok: false, alreadyResolved: false, beat: null };
    }

    const script = this.scriptsById.get(targetId);
    if (!script) {
      return { ok: false, alreadyResolved: false, beat: null };
    }

    if (this.resolvedRooms.has(targetId)) {
      return { ok: false, alreadyResolved: true, beat: null };
    }

    this.resolvedRooms.add(targetId);

    let firedBeat: StoryBeat | null = null;
    for (const beat of script.beats) {
      if (beat.trigger === 'on_interact' && !this.triggeredBeatIds.has(beat.id)) {
        this.triggeredBeatIds.add(beat.id);
        firedBeat = beat;
        break;
      }
    }

    let choiceResult: StoryChoice | undefined;
    if (choice === 'A') {
      this.resolvedChoices.set(targetId, 'A');
      choiceResult = { ...script.storyInteraction.choiceA };
    } else if (choice === 'B') {
      this.resolvedChoices.set(targetId, 'B');
      choiceResult = { ...script.storyInteraction.choiceB };
    }

    return {
      ok: true,
      alreadyResolved: false,
      beat: firedBeat,
      ...(choiceResult ? { choiceResult } : {}),
    };
  }

  notifyPuzzleSolved(sceneId: string): StoryBeat[] {
    const script = this.scriptsById.get(sceneId);
    if (!script) {
      return [];
    }

    const fired: StoryBeat[] = [];
    for (const beat of script.beats) {
      if (
        beat.trigger === 'on_puzzle_solved' &&
        !this.triggeredBeatIds.has(beat.id)
      ) {
        this.triggeredBeatIds.add(beat.id);
        fired.push(beat);
      }
    }
    return fired;
  }

  isRoomResolved(sceneId: string): boolean {
    return this.resolvedRooms.has(sceneId);
  }

  getProgress(): StoryDirectorProgress {
    return {
      currentSceneId: this.currentSceneId,
      roomElapsed: this.roomElapsed,
      triggeredBeatCount: this.triggeredBeatIds.size,
      resolvedRooms: Array.from(this.resolvedRooms),
      totalRooms: this.scripts.length,
    };
  }

  serialize(): StoryDirectorSnapshot {
    const resolvedChoices: Record<string, 'A' | 'B'> = {};
    for (const [roomId, choice] of this.resolvedChoices.entries()) {
      resolvedChoices[roomId] = choice;
    }

    return {
      version: 1,
      currentSceneId: this.currentSceneId,
      roomElapsed: this.roomElapsed,
      triggeredBeatIds: Array.from(this.triggeredBeatIds),
      resolvedRooms: Array.from(this.resolvedRooms),
      resolvedChoices,
    };
  }

  restore(snapshot: Partial<StoryDirectorSnapshot> | null | undefined): void {
    this.reset();
    if (!snapshot || typeof snapshot !== 'object') {
      return;
    }

    if (
      typeof snapshot.currentSceneId === 'string' &&
      this.scriptsById.has(snapshot.currentSceneId)
    ) {
      this.currentSceneId = snapshot.currentSceneId;
    }

    if (
      typeof snapshot.roomElapsed === 'number' &&
      Number.isFinite(snapshot.roomElapsed) &&
      snapshot.roomElapsed >= 0
    ) {
      this.roomElapsed = snapshot.roomElapsed;
    }

    if (Array.isArray(snapshot.triggeredBeatIds)) {
      for (const beatId of snapshot.triggeredBeatIds) {
        if (typeof beatId === 'string' && beatId.length > 0) {
          this.triggeredBeatIds.add(beatId);
        }
      }
    }

    if (Array.isArray(snapshot.resolvedRooms)) {
      for (const roomId of snapshot.resolvedRooms) {
        if (typeof roomId === 'string' && this.scriptsById.has(roomId)) {
          this.resolvedRooms.add(roomId);
        }
      }
    }

    if (snapshot.resolvedChoices && typeof snapshot.resolvedChoices === 'object') {
      for (const [roomId, choice] of Object.entries(snapshot.resolvedChoices)) {
        if (
          this.scriptsById.has(roomId) &&
          (choice === 'A' || choice === 'B')
        ) {
          this.resolvedChoices.set(roomId, choice);
        }
      }
    }
  }

  reset(): void {
    this.currentSceneId = null;
    this.roomElapsed = 0;
    this.triggeredBeatIds.clear();
    this.resolvedRooms.clear();
    this.resolvedChoices.clear();
  }

  private collectDueTimedBeats(
    script: RoomStoryScript,
    elapsed: number,
  ): StoryBeat[] {
    const due: StoryBeat[] = [];
    for (const beat of script.beats) {
      if (beat.trigger !== 'on_enter' && beat.trigger !== 'timer') {
        continue;
      }
      if (this.triggeredBeatIds.has(beat.id)) {
        continue;
      }
      if (elapsed >= beat.delaySeconds) {
        this.triggeredBeatIds.add(beat.id);
        due.push(beat);
      }
    }

    due.sort((a, b) => a.delaySeconds - b.delaySeconds);
    return due;
  }
}

export function createStoryEventDirector(
  scripts: readonly RoomStoryScript[] = DEFAULT_ROOM_STORY_SCRIPTS,
): StoryEventDirector {
  return new StoryEventDirector(scripts);
}

export default StoryEventDirector;
