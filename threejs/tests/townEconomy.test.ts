import { describe, expect, it } from 'vitest';
import {
  BASE_MAX_HP,
  MAX_TONICS,
  MAX_UPGRADE_RANK,
  TownEconomy,
} from '../src/systems/TownEconomy';

describe('TownEconomy', () => {
  it('starts with balanced defaults and Stranger reputation tier', () => {
    const eco = new TownEconomy();
    const s = eco.summary();
    expect(s.moons).toBe(60);
    expect(s.curios).toBe(1);
    expect(s.tonics).toBe(1);
    expect(s.reputation).toBe(0);
    expect(s.tier).toBe('Stranger');
    expect(s.discountPercent).toBe(0);
    expect(s.maxHp).toBe(BASE_MAX_HP);
    expect(s.damageMultiplier).toBe(1);
  });

  it('prevents infinite trinket selling by consuming salvageable curios', () => {
    const eco = new TownEconomy();
    const first = eco.sellCurio();
    expect(first.ok).toBe(true);
    expect(first.moonsDelta).toBe(15);
    expect(eco.curios).toBe(0);
    expect(eco.moons).toBe(75);

    const second = eco.sellCurio();
    expect(second.ok).toBe(false);
    expect(second.reason).toBe('no_curios');
    expect(eco.moons).toBe(75);
  });

  it('scales Steward buy discounts and curio payouts with town reputation', () => {
    const eco = new TownEconomy();
    expect(eco.discountedPrice(100)).toBe(100);
    expect(eco.curioSellPayout(15)).toBe(15);

    eco.addReputation(3); // Regular (10% off, 1.15x sell)
    expect(eco.getTier().name).toBe('Regular');
    expect(eco.discountedPrice(100)).toBe(90);
    expect(eco.curioSellPayout(15)).toBe(17);

    eco.addReputation(4); // Confidant (20% off, 1.3x sell)
    expect(eco.getTier().name).toBe('Confidant');
    expect(eco.discountedPrice(100)).toBe(80);
    expect(eco.curioSellPayout(15)).toBe(20);

    eco.addReputation(5); // Patron (30% off, 1.45x sell)
    expect(eco.getTier().name).toBe('Patron');
    expect(eco.discountedPrice(100)).toBe(70);
    expect(eco.curioSellPayout(15)).toBe(22);
  });

  it('heals when injured and stashes a portable tonic when buying a draught at full HP', () => {
    const eco = new TownEconomy();
    const injured = eco.buyHealingDraught(50, 25);
    expect(injured.ok).toBe(true);
    expect(injured.newHp).toBe(85);
    expect(injured.stashedTonic).toBe(false);
    expect(eco.moons).toBe(35);

    const atFull = eco.buyHealingDraught(100, 25);
    expect(atFull.ok).toBe(true);
    expect(atFull.stashedTonic).toBe(true);
    expect(eco.tonics).toBe(2);
    expect(eco.moons).toBe(10);
  });

  it('supports portable Veil Tonics with caps and full-HP protection', () => {
    const eco = new TownEconomy();
    eco.setMoons(500);
    for (let i = 1; i < MAX_TONICS; i++) {
      expect(eco.buyTonic().ok).toBe(true);
    }
    expect(eco.tonics).toBe(MAX_TONICS);
    expect(eco.buyTonic()).toMatchObject({ ok: false, reason: 'max_tonics' });

    expect(eco.useTonic(100)).toMatchObject({ ok: false, reason: 'full_hp' });
    const drank = eco.useTonic(40);
    expect(drank.ok).toBe(true);
    expect(drank.newHp).toBe(85);
    expect(eco.tonics).toBe(MAX_TONICS - 1);
  });

  it('upgrades Blade Honing and Reinforced Cloak up to rank 3 and raises damage/maxHP', () => {
    const eco = new TownEconomy();
    eco.setMoons(600);
    let hp = 100;

    for (let r = 1; r <= MAX_UPGRADE_RANK; r++) {
      const b = eco.upgradeBlade();
      expect(b.ok).toBe(true);
      expect(b.rank).toBe(r);
      const c = eco.upgradeCloak(hp);
      expect(c.ok).toBe(true);
      expect(c.rank).toBe(r);
      hp = c.newHp!;
    }

    expect(eco.damageMultiplier).toBe(1.6);
    expect(eco.maxHp).toBe(160);
    expect(hp).toBe(160);
    expect(eco.upgradeBlade()).toMatchObject({ ok: false, reason: 'max_rank' });
    expect(eco.upgradeCloak(hp)).toMatchObject({ ok: false, reason: 'max_rank' });
  });

  it('awards deduplicated puzzle bounties and combat curio drops', () => {
    const eco = new TownEconomy();
    const firstSolve = eco.awardPuzzleBounty('PUZ_OW9_ORRERY');
    expect(firstSolve).toEqual({ awarded: true, moons: 25, curios: 1, reputation: 2 });
    const dupSolve = eco.awardPuzzleBounty('PUZ_OW9_ORRERY');
    expect(dupSolve.awarded).toBe(false);
    expect(eco.moons).toBe(85);
    expect(eco.curios).toBe(2);

    eco.awardGuardBounty();
    expect(eco.moons).toBe(93);
    expect(eco.curios).toBe(3);

    eco.awardCaptainBounty();
    expect(eco.moons).toBe(133);
    expect(eco.curios).toBe(6);
  });

  it('serializes and restores full economy state and legacy moon-only saves', () => {
    const eco = new TownEconomy();
    eco.setMoons(180);
    eco.awardPuzzleBounty('PUZ_JC1_GLYPHS');
    eco.upgradeBlade();
    const saved = eco.serialize();

    const restored = new TownEconomy();
    restored.restore(saved);
    expect(restored.serialize()).toEqual(saved);
    expect(restored.awardPuzzleBounty('PUZ_JC1_GLYPHS').awarded).toBe(false);

    const legacy = new TownEconomy();
    legacy.restore(undefined, 94);
    expect(legacy.moons).toBe(94);
    expect(legacy.curios).toBe(1);
    expect(legacy.tonics).toBe(1);
  });
});
