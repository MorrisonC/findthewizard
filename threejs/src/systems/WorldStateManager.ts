/**
 * Pure TypeScript world reactivity & Act progression manager for VEILKEEP.
 * Tracks cleared castle wings, Memory Shards, Veil Fracture (0..7),
 * Wayfarer's Rest town residents, dynamic sky mood, and Sanctum ending readiness.
 * Zero DOM or Three.js coupling.
 */

export type ActId = 'act1' | 'act2' | 'act3';

export type TownResidentId = 'orin' | 'maren' | 'hazel' | 'watcher';

export type EndingConviction = 'empathy' | 'rationalism' | 'solipsism';

export interface ActInfo {
  id: ActId;
  title: string;
  subtitle: string;
}

export interface SkyMoodSpec {
  act: ActId;
  veilFracture: number;
  skyTopHex: string;
  fogHex: string;
  fogDensity: number;
  moonHex: string;
  starIntensity: number;
  description: string;
}

export interface EndingConvictionsInput {
  empathy: number;
  rationalism: number;
  solipsism: number;
}

export interface EndingReadiness {
  dominant: EndingConviction;
  readyForSanctum: boolean;
  shardCount: number;
  residentCount: number;
}

export interface WorldStateSnapshot {
  version: 1;
  clearedWings: string[];
  townResidents: TownResidentId[];
  shardCount: number;
}

export const MAX_VEIL_FRACTURE = 7;

export const VALID_TOWN_RESIDENTS: readonly TownResidentId[] = [
  'orin',
  'maren',
  'hazel',
  'watcher',
];

const TOWN_RESIDENT_SET = new Set<string>(VALID_TOWN_RESIDENTS);

const ACT_METADATA: Record<ActId, Omit<ActInfo, 'id'>> = {
  act1: {
    title: 'Act I: The Outer Breach',
    subtitle:
      "Infiltrate the Outer Wards and establish a foothold at Wayfarer's Rest.",
  },
  act2: {
    title: 'Act II: Shattering the Wings',
    subtitle:
      "Break Vaelor's wing-anchors and recover the fractured Memory Shards.",
  },
  act3: {
    title: 'Act III: The Glass Heart',
    subtitle:
      'Ascend to the Inner Sanctum as the false sky splits across the horizon.',
  },
};

export class WorldStateManager {
  private readonly clearedWings = new Set<string>();
  private readonly townResidents = new Set<TownResidentId>();
  private shardCount = 0;

  public recordWingCleared(wingId: string): {
    added: boolean;
    actChanged: boolean;
    act: ActId;
  } {
    const normalized = wingId.trim();
    const prevAct = this.computeAct();
    if (!normalized || this.clearedWings.has(normalized)) {
      return {
        added: false,
        actChanged: false,
        act: prevAct,
      };
    }

    this.clearedWings.add(normalized);
    const nextAct = this.computeAct();
    return {
      added: true,
      actChanged: nextAct !== prevAct,
      act: nextAct,
    };
  }

  public recordAllyRecruited(npcId: string): boolean {
    const normalized = npcId.trim().toLowerCase();
    if (!TOWN_RESIDENT_SET.has(normalized)) {
      return false;
    }
    const resident = normalized as TownResidentId;
    if (this.townResidents.has(resident)) {
      return false;
    }
    this.townResidents.add(resident);
    return true;
  }

  public setShardCount(n: number): {
    shardCount: number;
    act: ActId;
    veilFracture: number;
  } {
    if (typeof n === 'number' && Number.isFinite(n)) {
      this.shardCount = Math.max(0, Math.floor(n));
    }
    return {
      shardCount: this.shardCount,
      act: this.computeAct(),
      veilFracture: this.getVeilFracture(),
    };
  }

  public getAct(): ActInfo {
    const id = this.computeAct();
    const meta = ACT_METADATA[id];
    return {
      id,
      title: meta.title,
      subtitle: meta.subtitle,
    };
  }

  public getVeilFracture(): number {
    return Math.min(
      MAX_VEIL_FRACTURE,
      Math.max(0, this.clearedWings.size + this.shardCount),
    );
  }

  public getClearedWings(): string[] {
    return Array.from(this.clearedWings);
  }

  public getTownResidents(): TownResidentId[] {
    return Array.from(this.townResidents);
  }

  public getSkyMood(): SkyMoodSpec {
    const act = this.computeAct();
    const veilFracture = this.getVeilFracture();
    const fractureRatio = veilFracture / MAX_VEIL_FRACTURE;

    switch (act) {
      case 'act1':
        return {
          act,
          veilFracture,
          skyTopHex: '#0a1022',
          fogHex: '#10182f',
          fogDensity: Number((0.026 - fractureRatio * 0.002).toFixed(4)),
          moonHex: '#b8d4ff',
          starIntensity: Number((0.45 + fractureRatio * 0.15).toFixed(3)),
          description:
            'Cold frozen night locked beneath Vaelor’s pale winter moon.',
        };

      case 'act2':
        return {
          act,
          veilFracture,
          skyTopHex: '#1d1136',
          fogHex: '#251745',
          fogDensity: Number((0.022 - fractureRatio * 0.003).toFixed(4)),
          moonHex: '#d9a7ff',
          starIntensity: Number((0.65 + fractureRatio * 0.2).toFixed(3)),
          description:
            'Fractured amethyst aurora rippling across the cracked illusion dome.',
        };

      case 'act3':
        return {
          act,
          veilFracture,
          skyTopHex: '#241c4a',
          fogHex: '#2d2359',
          fogDensity: Number((0.016 - fractureRatio * 0.002).toFixed(4)),
          moonHex: '#fff0c4',
          starIntensity: Number(
            Math.min(1, 0.85 + fractureRatio * 0.15).toFixed(3),
          ),
          description:
            'Shattered starlight horizon revealing the true mortal sea beyond the glass.',
        };
    }
  }

  public getEndingReadiness(
    convictions: EndingConvictionsInput,
  ): EndingReadiness {
    const empathy = Number.isFinite(convictions.empathy)
      ? convictions.empathy
      : 0;
    const rationalism = Number.isFinite(convictions.rationalism)
      ? convictions.rationalism
      : 0;
    const solipsism = Number.isFinite(convictions.solipsism)
      ? convictions.solipsism
      : 0;

    let dominant: EndingConviction = 'empathy';
    let best = empathy;
    if (rationalism > best) {
      dominant = 'rationalism';
      best = rationalism;
    }
    if (solipsism > best) {
      dominant = 'solipsism';
    }

    return {
      dominant,
      readyForSanctum: this.computeAct() === 'act3',
      shardCount: this.shardCount,
      residentCount: this.townResidents.size,
    };
  }

  public serialize(): WorldStateSnapshot {
    return {
      version: 1,
      clearedWings: this.getClearedWings(),
      townResidents: this.getTownResidents(),
      shardCount: this.shardCount,
    };
  }

  public restore(
    snapshot: Partial<WorldStateSnapshot> | null | undefined,
  ): void {
    this.reset();
    if (!snapshot || typeof snapshot !== 'object') {
      return;
    }

    if (Array.isArray(snapshot.clearedWings)) {
      for (const wingId of snapshot.clearedWings) {
        if (typeof wingId === 'string') {
          this.recordWingCleared(wingId);
        }
      }
    }

    if (Array.isArray(snapshot.townResidents)) {
      for (const npcId of snapshot.townResidents) {
        if (typeof npcId === 'string') {
          this.recordAllyRecruited(npcId);
        }
      }
    }

    if (typeof snapshot.shardCount === 'number') {
      this.setShardCount(snapshot.shardCount);
    }
  }

  public reset(): void {
    this.clearedWings.clear();
    this.townResidents.clear();
    this.shardCount = 0;
  }

  private computeAct(): ActId {
    if (this.clearedWings.size >= 4 || this.shardCount >= 5) {
      return 'act3';
    }
    if (this.clearedWings.size >= 2 || this.shardCount >= 2) {
      return 'act2';
    }
    return 'act1';
  }
}

export default WorldStateManager;
