/**
 * Wayfarer's Rest Town Economy & Progression System.
 *
 * Implements the GDD's Moon currency, town reputation pricing tiers,
 * salvageable curio trading (closing the infinite-sell exploit), portable
 * Veil Tonics, puzzle bounties, and permanent Steward upgrades (Blade Honing
 * and Reinforced Cloak).
 */

export type ReputationTierName = 'Stranger' | 'Regular' | 'Confidant' | 'Patron';

export interface ReputationTier {
  name: ReputationTierName;
  minReputation: number;
  discount: number;
  sellMultiplier: number;
}

export const REPUTATION_TIERS: readonly ReputationTier[] = [
  { name: 'Stranger', minReputation: 0, discount: 0.0, sellMultiplier: 1.0 },
  { name: 'Regular', minReputation: 3, discount: 0.1, sellMultiplier: 1.15 },
  { name: 'Confidant', minReputation: 7, discount: 0.2, sellMultiplier: 1.3 },
  { name: 'Patron', minReputation: 12, discount: 0.3, sellMultiplier: 1.45 },
];

export const MAX_TONICS = 5;
export const MAX_UPGRADE_RANK = 3;
export const BASE_MAX_HP = 100;
export const HP_PER_CLOAK_RANK = 20;
export const TONIC_HEAL_AMOUNT = 45;
export const DRAUGHT_HEAL_AMOUNT = 35;

const BLADE_BASE_PRICES = [45, 75, 115] as const;
const CLOAK_BASE_PRICES = [40, 70, 110] as const;

export interface EconomySnapshot {
  moons: number;
  curios: number;
  tonics: number;
  reputation: number;
  bladeLevel: number;
  cloakLevel: number;
  rewardedPuzzles: string[];
}

export interface EconomySummary extends EconomySnapshot {
  tier: ReputationTierName;
  discountPercent: number;
  maxHp: number;
  damageMultiplier: number;
  nextBladePrice: number | null;
  nextCloakPrice: number | null;
  draughtPrice: number;
  tonicPrice: number;
  curioSellPayout: number;
}

export interface EconomyActionResult {
  ok: boolean;
  reason?: 'insufficient_moons' | 'no_curios' | 'max_tonics' | 'no_tonics' | 'full_hp' | 'max_rank';
  moonsDelta: number;
  healedAmount?: number;
  newHp?: number;
  stashedTonic?: boolean;
  rank?: number;
}

export class TownEconomy {
  public moons = 60;
  public curios = 1;
  public tonics = 1;
  public reputation = 0;
  public bladeLevel = 0;
  public cloakLevel = 0;
  private rewardedPuzzles = new Set<string>();

  public reset(): void {
    this.moons = 60;
    this.curios = 1;
    this.tonics = 1;
    this.reputation = 0;
    this.bladeLevel = 0;
    this.cloakLevel = 0;
    this.rewardedPuzzles.clear();
  }

  public getTier(): ReputationTier {
    let current = REPUTATION_TIERS[0];
    for (const tier of REPUTATION_TIERS) {
      if (this.reputation >= tier.minReputation) {
        current = tier;
      }
    }
    return current;
  }

  public get maxHp(): number {
    return BASE_MAX_HP + this.cloakLevel * HP_PER_CLOAK_RANK;
  }

  public get damageMultiplier(): number {
    return Number((1 + this.bladeLevel * 0.2).toFixed(2));
  }

  public discountedPrice(basePrice: number): number {
    const tier = this.getTier();
    return Math.max(1, Math.round(basePrice * (1 - tier.discount)));
  }

  public curioSellPayout(basePayout = 15): number {
    const tier = this.getTier();
    return Math.max(1, Math.round(basePayout * tier.sellMultiplier));
  }

  public nextBladePrice(): number | null {
    if (this.bladeLevel >= MAX_UPGRADE_RANK) return null;
    return this.discountedPrice(BLADE_BASE_PRICES[this.bladeLevel]);
  }

  public nextCloakPrice(): number | null {
    if (this.cloakLevel >= MAX_UPGRADE_RANK) return null;
    return this.discountedPrice(CLOAK_BASE_PRICES[this.cloakLevel]);
  }

  public setMoons(value: number): number {
    this.moons = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
    return this.moons;
  }

  public addReputation(amount: number): number {
    if (amount > 0) this.reputation += Math.floor(amount);
    return this.reputation;
  }

  public buyHealingDraught(currentHp: number, basePrice = 25): EconomyActionResult {
    const price = this.discountedPrice(basePrice);
    if (this.moons < price) {
      return { ok: false, reason: 'insufficient_moons', moonsDelta: 0 };
    }
    if (currentHp >= this.maxHp) {
      if (this.tonics >= MAX_TONICS) {
        return { ok: false, reason: 'max_tonics', moonsDelta: 0 };
      }
      this.moons -= price;
      this.tonics += 1;
      this.reputation += 1;
      return { ok: true, moonsDelta: -price, healedAmount: 0, newHp: currentHp, stashedTonic: true };
    }
    this.moons -= price;
    this.reputation += 1;
    const newHp = Math.min(this.maxHp, currentHp + DRAUGHT_HEAL_AMOUNT);
    return { ok: true, moonsDelta: -price, healedAmount: newHp - currentHp, newHp, stashedTonic: false };
  }

  public buyTonic(basePrice = 30): EconomyActionResult {
    if (this.tonics >= MAX_TONICS) {
      return { ok: false, reason: 'max_tonics', moonsDelta: 0 };
    }
    const price = this.discountedPrice(basePrice);
    if (this.moons < price) {
      return { ok: false, reason: 'insufficient_moons', moonsDelta: 0 };
    }
    this.moons -= price;
    this.tonics += 1;
    this.reputation += 1;
    return { ok: true, moonsDelta: -price, stashedTonic: true };
  }

  public useTonic(currentHp: number): EconomyActionResult {
    if (this.tonics <= 0) {
      return { ok: false, reason: 'no_tonics', moonsDelta: 0 };
    }
    if (currentHp >= this.maxHp) {
      return { ok: false, reason: 'full_hp', moonsDelta: 0, newHp: currentHp };
    }
    this.tonics -= 1;
    const newHp = Math.min(this.maxHp, currentHp + TONIC_HEAL_AMOUNT);
    return { ok: true, moonsDelta: 0, healedAmount: newHp - currentHp, newHp };
  }

  public sellCurio(basePayout = 15): EconomyActionResult {
    if (this.curios <= 0) {
      return { ok: false, reason: 'no_curios', moonsDelta: 0 };
    }
    const payout = this.curioSellPayout(basePayout);
    this.curios -= 1;
    this.moons += payout;
    this.reputation += 1;
    return { ok: true, moonsDelta: payout };
  }

  public upgradeBlade(): EconomyActionResult {
    const price = this.nextBladePrice();
    if (price === null) {
      return { ok: false, reason: 'max_rank', moonsDelta: 0, rank: this.bladeLevel };
    }
    if (this.moons < price) {
      return { ok: false, reason: 'insufficient_moons', moonsDelta: 0, rank: this.bladeLevel };
    }
    this.moons -= price;
    this.bladeLevel += 1;
    this.reputation += 2;
    return { ok: true, moonsDelta: -price, rank: this.bladeLevel };
  }

  public upgradeCloak(currentHp: number): EconomyActionResult {
    const price = this.nextCloakPrice();
    if (price === null) {
      return { ok: false, reason: 'max_rank', moonsDelta: 0, rank: this.cloakLevel };
    }
    if (this.moons < price) {
      return { ok: false, reason: 'insufficient_moons', moonsDelta: 0, rank: this.cloakLevel };
    }
    this.moons -= price;
    this.cloakLevel += 1;
    this.reputation += 2;
    const newHp = Math.min(this.maxHp, currentHp + HP_PER_CLOAK_RANK);
    return { ok: true, moonsDelta: -price, rank: this.cloakLevel, healedAmount: newHp - currentHp, newHp };
  }

  public awardGuardBounty(): { moons: number; curios: number } {
    this.moons += 8;
    this.curios += 1;
    return { moons: 8, curios: 1 };
  }

  public awardCaptainBounty(): { moons: number; curios: number; reputation: number } {
    this.moons += 40;
    this.curios += 3;
    this.reputation += 3;
    return { moons: 40, curios: 3, reputation: 3 };
  }

  public awardPuzzleBounty(puzzleId: string): { awarded: boolean; moons: number; curios: number; reputation: number } {
    const key = puzzleId.trim();
    if (!key || this.rewardedPuzzles.has(key)) {
      return { awarded: false, moons: 0, curios: 0, reputation: 0 };
    }
    this.rewardedPuzzles.add(key);
    this.moons += 25;
    this.curios += 1;
    this.reputation += 2;
    return { awarded: true, moons: 25, curios: 1, reputation: 2 };
  }

  public serialize(): EconomySnapshot {
    return {
      moons: this.moons,
      curios: this.curios,
      tonics: this.tonics,
      reputation: this.reputation,
      bladeLevel: this.bladeLevel,
      cloakLevel: this.cloakLevel,
      rewardedPuzzles: [...this.rewardedPuzzles],
    };
  }

  public restore(snapshot?: Partial<EconomySnapshot> | null, legacyMoons?: number): void {
    this.reset();
    if (typeof legacyMoons === 'number' && Number.isFinite(legacyMoons)) {
      this.moons = Math.max(0, Math.floor(legacyMoons));
    }
    if (!snapshot) return;
    if (typeof snapshot.moons === 'number' && Number.isFinite(snapshot.moons)) {
      this.moons = Math.max(0, Math.floor(snapshot.moons));
    }
    if (typeof snapshot.curios === 'number' && Number.isFinite(snapshot.curios)) {
      this.curios = Math.max(0, Math.floor(snapshot.curios));
    }
    if (typeof snapshot.tonics === 'number' && Number.isFinite(snapshot.tonics)) {
      this.tonics = Math.max(0, Math.min(MAX_TONICS, Math.floor(snapshot.tonics)));
    }
    if (typeof snapshot.reputation === 'number' && Number.isFinite(snapshot.reputation)) {
      this.reputation = Math.max(0, Math.floor(snapshot.reputation));
    }
    if (typeof snapshot.bladeLevel === 'number' && Number.isFinite(snapshot.bladeLevel)) {
      this.bladeLevel = Math.max(0, Math.min(MAX_UPGRADE_RANK, Math.floor(snapshot.bladeLevel)));
    }
    if (typeof snapshot.cloakLevel === 'number' && Number.isFinite(snapshot.cloakLevel)) {
      this.cloakLevel = Math.max(0, Math.min(MAX_UPGRADE_RANK, Math.floor(snapshot.cloakLevel)));
    }
    if (Array.isArray(snapshot.rewardedPuzzles)) {
      snapshot.rewardedPuzzles.forEach((id) => {
        if (typeof id === 'string' && id.trim()) this.rewardedPuzzles.add(id.trim());
      });
    }
  }

  public summary(): EconomySummary {
    const tier = this.getTier();
    return {
      ...this.serialize(),
      tier: tier.name,
      discountPercent: Math.round(tier.discount * 100),
      maxHp: this.maxHp,
      damageMultiplier: this.damageMultiplier,
      nextBladePrice: this.nextBladePrice(),
      nextCloakPrice: this.nextCloakPrice(),
      draughtPrice: this.discountedPrice(25),
      tonicPrice: this.discountedPrice(30),
      curioSellPayout: this.curioSellPayout(15),
    };
  }
}
