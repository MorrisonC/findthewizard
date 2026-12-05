/**
 * VEILKEEP Shadowhand ARPG Progression, Attribute & Talent Tree System.
 *
 * Pure TypeScript progression state covering:
 * - Leveling from Lv. 1 up to Lv. 15 (`xpThreshold = round(100 * level^1.25)`)
 * - +2 Attribute Points (`STR`, `AGI`, `VIT`, `INT`, `CHA`, `LCK`) and +1 Talent Point per level
 * - 3 Victorian Shadowhand talent branches (Steel, Shadow, Veil; 9 talents total)
 * - Derived combat/stealth/exploration bonuses and JSON-safe serialization
 */

export const MAX_PLAYER_LEVEL = 15;
export const ATTRIBUTE_POINTS_PER_LEVEL = 2;
export const TALENT_POINTS_PER_LEVEL = 1;

export type AttributeKey = 'STR' | 'AGI' | 'VIT' | 'INT' | 'CHA' | 'LCK';

export const ATTRIBUTE_KEYS: readonly AttributeKey[] = [
  'STR',
  'AGI',
  'VIT',
  'INT',
  'CHA',
  'LCK',
] as const;

export const BASE_ATTRIBUTES: Readonly<Record<AttributeKey, number>> = {
  STR: 10,
  AGI: 10,
  VIT: 10,
  INT: 10,
  CHA: 10,
  LCK: 10,
};

export type TalentBranch = 'steel' | 'shadow' | 'veil';

export type TalentId =
  | 'riposte_edge'
  | 'armor_breaker'
  | 'crimson_finisher'
  | 'silent_stride'
  | 'throat_cutter'
  | 'phantom_evasion'
  | 'deep_lens'
  | 'resonant_bell'
  | 'gilded_hand';

export interface TalentDef {
  id: TalentId;
  branch: TalentBranch;
  tier: 1 | 2 | 3;
  name: string;
  description: string;
  effectSummary: string;
}

export const SHADOWHAND_TALENTS: readonly TalentDef[] = [
  // Steel Branch — Duelling, poise break & heavy execution
  {
    id: 'riposte_edge',
    branch: 'steel',
    tier: 1,
    name: 'Riposte Edge',
    description: 'Hone every deflection into a lethal Victorian counter-thrust.',
    effectSummary: '+25% parry counter damage',
  },
  {
    id: 'armor_breaker',
    branch: 'steel',
    tier: 2,
    name: 'Armor Breaker',
    description: 'Drive starlight steel into clockwork joints and brass breastplates.',
    effectSummary: '+30% poise damage',
  },
  {
    id: 'crimson_finisher',
    branch: 'steel',
    tier: 3,
    name: 'Crimson Finisher',
    description: 'Siphon vital momentum whenever a heavy execution lands cleanly.',
    effectSummary: '+8 HP healed on heavy finisher',
  },

  // Shadow Branch — Infiltration, ambush & lethal precision
  {
    id: 'silent_stride',
    branch: 'shadow',
    tier: 1,
    name: 'Silent Stride',
    description: 'Move across damp flagstones and velvet runners without breaking cadence.',
    effectSummary: '+25% sneak speed',
  },
  {
    id: 'throat_cutter',
    branch: 'shadow',
    tier: 2,
    name: 'Throat Cutter',
    description: 'Exploit unguarded seams when striking from behind.',
    effectSummary: '+35% backstab damage',
  },
  {
    id: 'phantom_evasion',
    branch: 'shadow',
    tier: 3,
    name: 'Phantom Evasion',
    description: 'Slip through enemy guard arcs to turn feints into fatal openings.',
    effectSummary: '+12% crit chance',
  },

  // Veil Branch — Occult perception, acoustic craft & smuggling fortune
  {
    id: 'deep_lens',
    branch: 'veil',
    tier: 1,
    name: 'Deep Lens',
    description: 'Widen the refraction field of the Icelandic spar monocle.',
    effectSummary: '+50% Truth Lens radius',
  },
  {
    id: 'resonant_bell',
    branch: 'veil',
    tier: 2,
    name: 'Resonant Bell',
    description: 'Tune the Echo Bell to shatter phantasmal focus on impact.',
    effectSummary: '+25 Echo Bell stun damage',
  },
  {
    id: 'gilded_hand',
    branch: 'veil',
    tier: 3,
    name: 'Gilded Hand',
    description: 'Appraise hidden hallmarks and squeeze extra silver from every fence.',
    effectSummary: '+25% moon bounties',
  },
] as const;

export interface GrantXpResult {
  xpAdded: number;
  leveledUp: boolean;
  oldLevel: number;
  newLevel: number;
  attributePointsGained: number;
  talentPointsGained: number;
}

export interface SpendAttributeResult {
  ok: boolean;
  reason?: 'invalid_attribute' | 'insufficient_attribute_points';
  newValue?: number;
}

export interface UnlockTalentResult {
  ok: boolean;
  reason?: 'unknown_talent' | 'already_unlocked' | 'insufficient_talent_points';
  talent?: TalentDef;
}

export interface DerivedProgressionBonuses {
  damageMult: number;
  parryCounterMult: number;
  poiseMult: number;
  finisherHeal: number;
  sneakSpeedMult: number;
  backstabMult: number;
  critChanceBonus: number;
  truthLensRadiusMult: number;
  echoBellStunBonus: number;
  moonBountyMult: number;
  maxHpFromVit: number;
}

export interface ProgressionSnapshot {
  level: number;
  xp: number;
  totalXp: number;
  attributePoints: number;
  talentPoints: number;
  attributes: Record<AttributeKey, number>;
  unlockedTalents: TalentId[];
}

export interface ProgressionSummary extends ProgressionSnapshot {
  xpToNext: number;
}

const TALENT_BY_ID = new Map<TalentId, TalentDef>(
  SHADOWHAND_TALENTS.map((talent) => [talent.id, talent]),
);

/** Computes XP required to advance from `level` to `level + 1`. Returns 0 at max level. */
export function xpThresholdForLevel(level: number): number {
  const clamped = Math.max(1, Math.floor(level));
  if (clamped >= MAX_PLAYER_LEVEL) {
    return 0;
  }
  return Math.round(100 * Math.pow(clamped, 1.25));
}

function roundMetric(value: number): number {
  return Number(value.toFixed(4));
}

/**
 * Manages player XP, level-ups, attribute allocation, and Shadowhand talent unlocks.
 */
export class ProgressionSystem {
  private level = 1;
  private xp = 0;
  private totalXp = 0;
  private attributePoints = 0;
  private talentPoints = 0;
  private attributes: Record<AttributeKey, number> = { ...BASE_ATTRIBUTES };
  private unlockedTalents = new Set<TalentId>();
  private readonly initialAttributes: Record<AttributeKey, number>;

  constructor(initialAttributes?: Partial<Record<AttributeKey, number>>) {
    this.initialAttributes = {
      ...BASE_ATTRIBUTES,
      ...initialAttributes,
    };
    this.attributes = { ...this.initialAttributes };
  }

  /** Resets all progression back to Lv. 1 defaults. */
  public reset(): void {
    this.level = 1;
    this.xp = 0;
    this.totalXp = 0;
    this.attributePoints = 0;
    this.talentPoints = 0;
    this.attributes = { ...this.initialAttributes };
    this.unlockedTalents.clear();
  }

  /** Grants XP, handles single or multi-level-ups up to `MAX_PLAYER_LEVEL`, and awards points. */
  public grantXp(amount: number, _reason?: string): GrantXpResult {
    const oldLevel = this.level;
    if (!Number.isFinite(amount) || amount <= 0) {
      return {
        xpAdded: 0,
        leveledUp: false,
        oldLevel,
        newLevel: oldLevel,
        attributePointsGained: 0,
        talentPointsGained: 0,
      };
    }

    const xpAdded = Math.max(0, Math.round(amount));
    this.totalXp += xpAdded;

    let attributePointsGained = 0;
    let talentPointsGained = 0;

    if (this.level < MAX_PLAYER_LEVEL) {
      this.xp += xpAdded;
      while (this.level < MAX_PLAYER_LEVEL) {
        const needed = xpThresholdForLevel(this.level);
        if (needed <= 0 || this.xp < needed) {
          break;
        }
        this.xp -= needed;
        this.level += 1;
        attributePointsGained += ATTRIBUTE_POINTS_PER_LEVEL;
        talentPointsGained += TALENT_POINTS_PER_LEVEL;
      }
      if (this.level >= MAX_PLAYER_LEVEL) {
        this.xp = 0;
      }
    } else {
      this.xp = 0;
    }

    this.attributePoints += attributePointsGained;
    this.talentPoints += talentPointsGained;

    return {
      xpAdded,
      leveledUp: this.level > oldLevel,
      oldLevel,
      newLevel: this.level,
      attributePointsGained,
      talentPointsGained,
    };
  }

  /** Spends 1 available attribute point on the specified attribute. */
  public spendAttribute(stat: AttributeKey): SpendAttributeResult {
    if (!ATTRIBUTE_KEYS.includes(stat)) {
      return { ok: false, reason: 'invalid_attribute' };
    }
    if (this.attributePoints < 1) {
      return { ok: false, reason: 'insufficient_attribute_points' };
    }
    this.attributePoints -= 1;
    this.attributes[stat] += 1;
    return { ok: true, newValue: this.attributes[stat] };
  }

  /** Spends 1 available talent point to unlock a Shadowhand talent. */
  public unlockTalent(id: TalentId): UnlockTalentResult {
    const talent = TALENT_BY_ID.get(id);
    if (!talent) {
      return { ok: false, reason: 'unknown_talent' };
    }
    if (this.unlockedTalents.has(id)) {
      return { ok: false, reason: 'already_unlocked' };
    }
    if (this.talentPoints < 1) {
      return { ok: false, reason: 'insufficient_talent_points' };
    }
    this.talentPoints -= 1;
    this.unlockedTalents.add(id);
    return { ok: true, talent };
  }

  /** Checks whether a specific Shadowhand talent has been unlocked. */
  public hasTalent(id: TalentId): boolean {
    return this.unlockedTalents.has(id);
  }

  /** Computes derived multipliers and flat bonuses from attributes and unlocked talents. */
  public getDerivedBonuses(): DerivedProgressionBonuses {
    const strBonus = Math.max(0, this.attributes.STR - BASE_ATTRIBUTES.STR);
    const agiBonus = Math.max(0, this.attributes.AGI - BASE_ATTRIBUTES.AGI);
    const vitBonus = Math.max(0, this.attributes.VIT - BASE_ATTRIBUTES.VIT);
    const intBonus = Math.max(0, this.attributes.INT - BASE_ATTRIBUTES.INT);
    const chaBonus = Math.max(0, this.attributes.CHA - BASE_ATTRIBUTES.CHA);
    const lckBonus = Math.max(0, this.attributes.LCK - BASE_ATTRIBUTES.LCK);

    return {
      damageMult: roundMetric(1 + strBonus * 0.04),
      parryCounterMult: this.hasTalent('riposte_edge') ? 1.25 : 1,
      poiseMult: this.hasTalent('armor_breaker') ? 1.3 : 1,
      finisherHeal: this.hasTalent('crimson_finisher') ? 8 : 0,
      sneakSpeedMult: roundMetric(
        (1 + agiBonus * 0.02) * (this.hasTalent('silent_stride') ? 1.25 : 1),
      ),
      backstabMult: this.hasTalent('throat_cutter') ? 1.35 : 1,
      critChanceBonus: roundMetric(
        lckBonus * 0.015 + (this.hasTalent('phantom_evasion') ? 0.12 : 0),
      ),
      truthLensRadiusMult: roundMetric(
        (1 + intBonus * 0.02) * (this.hasTalent('deep_lens') ? 1.5 : 1),
      ),
      echoBellStunBonus: this.hasTalent('resonant_bell') ? 25 : 0,
      moonBountyMult: roundMetric(
        (1 + chaBonus * 0.02) * (this.hasTalent('gilded_hand') ? 1.25 : 1),
      ),
      maxHpFromVit: vitBonus * 8,
    };
  }

  /** Returns a read-safe summary of current progression state. */
  public getSummary(): ProgressionSummary {
    return {
      ...this.serialize(),
      xpToNext: xpThresholdForLevel(this.level),
    };
  }

  /** Serializes progression state for save files. */
  public serialize(): ProgressionSnapshot {
    return {
      level: this.level,
      xp: this.xp,
      totalXp: this.totalXp,
      attributePoints: this.attributePoints,
      talentPoints: this.talentPoints,
      attributes: { ...this.attributes },
      unlockedTalents: Array.from(this.unlockedTalents),
    };
  }

  /** Restores progression state from a saved snapshot, clamping safely to valid bounds. */
  public restore(snapshot: Partial<ProgressionSnapshot> | null | undefined): void {
    this.reset();
    if (!snapshot) return;

    if (typeof snapshot.level === 'number' && Number.isFinite(snapshot.level)) {
      this.level = Math.min(MAX_PLAYER_LEVEL, Math.max(1, Math.floor(snapshot.level)));
    }
    if (typeof snapshot.xp === 'number' && Number.isFinite(snapshot.xp)) {
      const cap = xpThresholdForLevel(this.level);
      this.xp = this.level >= MAX_PLAYER_LEVEL ? 0 : Math.max(0, Math.min(cap > 0 ? cap - 1 : 0, Math.floor(snapshot.xp)));
    }
    if (typeof snapshot.totalXp === 'number' && Number.isFinite(snapshot.totalXp)) {
      this.totalXp = Math.max(0, Math.floor(snapshot.totalXp));
    }
    if (typeof snapshot.attributePoints === 'number' && Number.isFinite(snapshot.attributePoints)) {
      this.attributePoints = Math.max(0, Math.floor(snapshot.attributePoints));
    }
    if (typeof snapshot.talentPoints === 'number' && Number.isFinite(snapshot.talentPoints)) {
      this.talentPoints = Math.max(0, Math.floor(snapshot.talentPoints));
    }
    if (snapshot.attributes && typeof snapshot.attributes === 'object') {
      for (const key of ATTRIBUTE_KEYS) {
        const val = snapshot.attributes[key];
        if (typeof val === 'number' && Number.isFinite(val)) {
          this.attributes[key] = Math.max(1, Math.floor(val));
        }
      }
    }
    if (Array.isArray(snapshot.unlockedTalents)) {
      for (const id of snapshot.unlockedTalents) {
        if (TALENT_BY_ID.has(id)) {
          this.unlockedTalents.add(id);
        }
      }
    }
  }
}
