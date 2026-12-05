import { describe, expect, it } from 'vitest';
import itemsData from '../src/data/items.json';
import roomLootChests from '../src/data/room_loot_chests.json';
import worldManifest from '../src/data/world_manifest.json';
import {
  ATTRIBUTE_KEYS,
  MAX_PLAYER_LEVEL,
  ProgressionSystem,
  SHADOWHAND_TALENTS,
  xpThresholdForLevel,
  type AttributeKey,
  type TalentId,
} from '../src/systems/ProgressionSystem';
import {
  HEIST_GEAR_CATALOG,
  LootSystem,
  STARTING_WEAPON_ID,
} from '../src/systems/LootSystem';

function distXZ(a: [number, number, number], b: [number, number]): number {
  return Math.hypot(a[0] - b[0], a[2] - b[1]);
}

describe('ProgressionSystem', () => {
  it('starts at Lv. 1 with base 10 attributes, 0 points, and 9 Shadowhand talents defined', () => {
    const prog = new ProgressionSystem();
    const summary = prog.getSummary();

    expect(MAX_PLAYER_LEVEL).toBe(15);
    expect(summary.level).toBe(1);
    expect(summary.xp).toBe(0);
    expect(summary.totalXp).toBe(0);
    expect(summary.xpToNext).toBe(100);
    expect(summary.attributePoints).toBe(0);
    expect(summary.talentPoints).toBe(0);
    expect(summary.unlockedTalents).toEqual([]);

    for (const key of ATTRIBUTE_KEYS) {
      expect(summary.attributes[key]).toBe(10);
    }

    expect(SHADOWHAND_TALENTS).toHaveLength(9);
    expect(SHADOWHAND_TALENTS.filter((t) => t.branch === 'steel')).toHaveLength(3);
    expect(SHADOWHAND_TALENTS.filter((t) => t.branch === 'shadow')).toHaveLength(3);
    expect(SHADOWHAND_TALENTS.filter((t) => t.branch === 'veil')).toHaveLength(3);
  });

  it('follows the exact XP curve, handles multi-level-ups, and caps at Lv. 15', () => {
    const prog = new ProgressionSystem();

    for (let lv = 1; lv < MAX_PLAYER_LEVEL; lv++) {
      expect(xpThresholdForLevel(lv)).toBe(Math.round(100 * Math.pow(lv, 1.25)));
    }
    expect(xpThresholdForLevel(MAX_PLAYER_LEVEL)).toBe(0);

    // 100 (Lv1->2) + 238 (Lv2->3) + 50 leftover = 388 XP -> Lv. 3 with 50 XP
    const multi = prog.grantXp(388, 'quest_completion');
    expect(multi.xpAdded).toBe(388);
    expect(multi.leveledUp).toBe(true);
    expect(multi.oldLevel).toBe(1);
    expect(multi.newLevel).toBe(3);
    expect(multi.attributePointsGained).toBe(4);
    expect(multi.talentPointsGained).toBe(2);

    const mid = prog.getSummary();
    expect(mid.level).toBe(3);
    expect(mid.xp).toBe(50);
    expect(mid.xpToNext).toBe(Math.round(100 * Math.pow(3, 1.25)));
    expect(mid.attributePoints).toBe(4);
    expect(mid.talentPoints).toBe(2);

    // Ignore non-positive XP
    const zero = prog.grantXp(0);
    expect(zero.xpAdded).toBe(0);
    expect(zero.leveledUp).toBe(false);

    // Massive XP surge caps cleanly at Lv. 15 (14 total level-ups -> +28 attr, +14 talent)
    const cap = prog.grantXp(100000, 'archillusionist_slain');
    expect(cap.leveledUp).toBe(true);
    expect(cap.oldLevel).toBe(3);
    expect(cap.newLevel).toBe(15);
    expect(cap.attributePointsGained).toBe(24);
    expect(cap.talentPointsGained).toBe(12);

    const maxed = prog.getSummary();
    expect(maxed.level).toBe(15);
    expect(maxed.xp).toBe(0);
    expect(maxed.xpToNext).toBe(0);
    expect(maxed.attributePoints).toBe(28);
    expect(maxed.talentPoints).toBe(14);

    // Further XP past Lv. 15 does not exceed cap or award extra points
    const postCap = prog.grantXp(5000);
    expect(postCap.leveledUp).toBe(false);
    expect(postCap.newLevel).toBe(15);
    expect(postCap.attributePointsGained).toBe(0);
    expect(postCap.talentPointsGained).toBe(0);
  });

  it('spends attributes, unlocks all 9 Shadowhand talents, and computes derived bonuses', () => {
    const prog = new ProgressionSystem();
    expect(prog.spendAttribute('STR')).toMatchObject({
      ok: false,
      reason: 'insufficient_attribute_points',
    });
    expect(prog.unlockTalent('riposte_edge')).toMatchObject({
      ok: false,
      reason: 'insufficient_talent_points',
    });

    // Grant enough XP to reach Lv. 10 -> 18 attribute points, 9 talent points
    prog.grantXp(15000);
    const s = prog.getSummary();
    expect(s.level).toBeGreaterThanOrEqual(10);
    expect(s.talentPoints).toBeGreaterThanOrEqual(9);

    // Spend attributes across all 6 stats
    const spends: AttributeKey[] = ['STR', 'STR', 'AGI', 'VIT', 'INT', 'CHA', 'LCK'];
    for (const stat of spends) {
      const res = prog.spendAttribute(stat);
      expect(res.ok).toBe(true);
    }

    // Unlock all 9 talents
    for (const talent of SHADOWHAND_TALENTS) {
      const unlock = prog.unlockTalent(talent.id);
      expect(unlock.ok).toBe(true);
      expect(unlock.talent?.id).toBe(talent.id);
      expect(prog.hasTalent(talent.id)).toBe(true);
    }

    // Prevent duplicate talent unlock
    expect(prog.unlockTalent('riposte_edge')).toMatchObject({
      ok: false,
      reason: 'already_unlocked',
    });
    expect(prog.unlockTalent('nonexistent_talent' as TalentId)).toMatchObject({
      ok: false,
      reason: 'unknown_talent',
    });

    const bonuses = prog.getDerivedBonuses();
    expect(bonuses.damageMult).toBeCloseTo(1.08, 4); // +2 STR * 0.04
    expect(bonuses.parryCounterMult).toBe(1.25);
    expect(bonuses.poiseMult).toBe(1.3);
    expect(bonuses.finisherHeal).toBe(8);
    expect(bonuses.sneakSpeedMult).toBeCloseTo(1.02 * 1.25, 4); // +1 AGI * 0.02 & silent_stride
    expect(bonuses.backstabMult).toBe(1.35);
    expect(bonuses.critChanceBonus).toBeCloseTo(0.015 + 0.12, 4); // +1 LCK * 0.015 & phantom_evasion
    expect(bonuses.truthLensRadiusMult).toBeCloseTo(1.02 * 1.5, 4); // +1 INT * 0.02 & deep_lens
    expect(bonuses.echoBellStunBonus).toBe(25);
    expect(bonuses.moonBountyMult).toBeCloseTo(1.02 * 1.25, 4); // +1 CHA * 0.02 & gilded_hand
    expect(bonuses.maxHpFromVit).toBe(8); // +1 VIT * 8
  });

  it('supports serialize, restore, and reset cleanly', () => {
    const prog = new ProgressionSystem();
    prog.grantXp(400);
    prog.spendAttribute('STR');
    prog.spendAttribute('LCK');
    prog.unlockTalent('throat_cutter');
    prog.unlockTalent('deep_lens');

    const snapshot = prog.serialize();

    const restored = new ProgressionSystem();
    restored.restore(snapshot);
    expect(restored.getSummary()).toEqual(prog.getSummary());
    expect(restored.getDerivedBonuses()).toEqual(prog.getDerivedBonuses());

    restored.reset();
    const fresh = restored.getSummary();
    expect(fresh.level).toBe(1);
    expect(fresh.xp).toBe(0);
    expect(fresh.totalXp).toBe(0);
    expect(fresh.attributePoints).toBe(0);
    expect(fresh.talentPoints).toBe(0);
    expect(fresh.unlockedTalents).toEqual([]);
  });
});

describe('room_loot_chests.json & LootSystem', () => {
  it('validates >= 24 unique chests, safe coordinates, >= 6 lens caches, and valid item/gear/scene IDs', () => {
    expect(roomLootChests.length).toBeGreaterThanOrEqual(24);

    const chestIds = new Set<string>();
    const validSceneIds = new Set(worldManifest.mvpVerticalSliceScenes.map((s) => s.id));
    const validItemIds = new Set(itemsData.map((i) => i.id));
    const validGearIds = new Set(HEIST_GEAR_CATALOG.map((g) => g.id));

    const forbiddenAnchors: [number, number][] = [
      [0, 0],
      [0, 4],
      [0, 5],
      [0, -5],
      [5, 0],
      [-5, 0],
    ];

    let lensHiddenCount = 0;

    for (const chest of roomLootChests) {
      expect(chestIds.has(chest.id)).toBe(false);
      chestIds.add(chest.id);

      expect(validSceneIds.has(chest.sceneId)).toBe(true);
      expect(chest.label.length).toBeGreaterThan(0);
      expect(chest.xpReward).toBeGreaterThan(0);
      expect(chest.moonsReward).toBeGreaterThan(0);

      const pos = chest.position as [number, number, number];
      expect(pos).toHaveLength(3);
      expect(Math.abs(pos[0])).toBeLessThanOrEqual(7.5);
      expect(pos[1]).toBe(0);
      expect(Math.abs(pos[2])).toBeLessThanOrEqual(7.5);

      for (const anchor of forbiddenAnchors) {
        expect(distXZ(pos, anchor)).toBeGreaterThanOrEqual(2.5);
      }

      if (chest.hiddenUntilLens) {
        lensHiddenCount += 1;
      }

      for (const itemId of chest.itemIds) {
        expect(validItemIds.has(itemId)).toBe(true);
      }
      for (const gearId of chest.gearIds) {
        expect(validGearIds.has(gearId)).toBe(true);
      }
    }

    expect(lensHiddenCount).toBeGreaterThanOrEqual(6);

    const starter = roomLootChests.find((c) => c.id === 'CHEST_S00_CACHE');
    expect(starter).toBeDefined();
    expect(starter?.sceneId).toBe('S00');
    expect(starter?.position).toEqual([3.4, 0, 2.2]);
  });

  it('starts with Whisper owned & equipped and handles chest opening + deduplication', () => {
    const loot = new LootSystem();
    const equipped = loot.getEquipped();

    expect(equipped.weapon?.id).toBe(STARTING_WEAPON_ID);
    expect(equipped.cloak).toBeNull();
    expect(equipped.relic).toBeNull();
    expect(loot.getOwnedEquipment().map((g) => g.id)).toEqual([STARTING_WEAPON_ID]);
    expect(loot.getEquipmentBonuses()).toEqual({
      damageBonus: 4,
      maxHpBonus: 0,
      critBonus: 0.05,
      sneakBonus: 0.15,
    });

    const s00Chests = loot.getChestsInScene('S00');
    expect(s00Chests.some((c) => c.id === 'CHEST_S00_CACHE')).toBe(true);

    // Open a chest that unlocks gear
    const firstOpen = loot.openChest('CHEST_OW1_PANOPTICON');
    expect(firstOpen.ok).toBe(true);
    expect(firstOpen.alreadyOpened).toBe(false);
    expect(firstOpen.xpReward).toBeGreaterThan(0);
    expect(firstOpen.moonsReward).toBeGreaterThan(0);
    expect(firstOpen.itemIds).toContain('consumable_lockpick');
    expect(firstOpen.gearUnlocked.map((g) => g.id)).toContain('GEAR_CLK_STOLEN_TABARD');
    expect(loot.isChestOpened('CHEST_OW1_PANOPTICON')).toBe(true);

    // Second open is deduplicated
    const secondOpen = loot.openChest('CHEST_OW1_PANOPTICON');
    expect(secondOpen.ok).toBe(false);
    expect(secondOpen.alreadyOpened).toBe(true);
    expect(secondOpen.xpReward).toBe(0);
    expect(secondOpen.moonsReward).toBe(0);
    expect(secondOpen.itemIds).toEqual([]);
    expect(secondOpen.gearUnlocked).toEqual([]);

    // Unknown chest fails cleanly
    expect(loot.openChest('CHEST_DOES_NOT_EXIST')).toEqual({
      ok: false,
      alreadyOpened: false,
      xpReward: 0,
      moonsReward: 0,
      itemIds: [],
      gearUnlocked: [],
    });
  });

  it('grants and equips Victorian gear across all 3 slots and sums equipment bonuses', () => {
    const loot = new LootSystem();

    // Cannot equip unowned or unknown gear
    expect(loot.equipItem('GEAR_WPN_DAYBREAK')).toMatchObject({
      ok: false,
      reason: 'not_owned',
    });
    expect(loot.equipItem('GEAR_UNKNOWN')).toMatchObject({
      ok: false,
      reason: 'unknown_gear',
    });
    expect(loot.grantGear('GEAR_UNKNOWN')).toBe(false);

    // Grant & equip weapon, cloak, relic
    expect(loot.grantGear('GEAR_WPN_DAYBREAK')).toBe(true);
    expect(loot.grantGear('GEAR_WPN_DAYBREAK')).toBe(false); // duplicate grant returns false
    expect(loot.grantGear('GEAR_CLK_VOIDWOVEN')).toBe(true);
    expect(loot.grantGear('GEAR_REL_POCKET_WATCH')).toBe(true);

    expect(loot.equipItem('GEAR_WPN_DAYBREAK').ok).toBe(true);
    expect(loot.equipItem('GEAR_CLK_VOIDWOVEN').ok).toBe(true);
    expect(loot.equipItem('GEAR_REL_POCKET_WATCH').ok).toBe(true);

    const equipped = loot.getEquipped();
    expect(equipped.weapon?.id).toBe('GEAR_WPN_DAYBREAK');
    expect(equipped.cloak?.id).toBe('GEAR_CLK_VOIDWOVEN');
    expect(equipped.relic?.id).toBe('GEAR_REL_POCKET_WATCH');

    expect(loot.getEquipmentBonuses()).toEqual({
      damageBonus: 16 + 2 + 4,
      maxHpBonus: 20 + 30 + 20,
      critBonus: Number((0.08 + 0.06 + 0.12).toFixed(4)),
      sneakBonus: Number((0 + 0.3 + 0.1).toFixed(4)),
    });
    expect(loot.getAllGearCatalog().length).toBe(HEIST_GEAR_CATALOG.length);
  });

  it('supports serialize, restore, and reset cleanly', () => {
    const loot = new LootSystem();
    loot.openChest('CHEST_S00_CACHE');
    loot.openChest('CHEST_AT3_HIDDEN_ROOM');
    loot.equipItem('GEAR_CLK_VOIDWOVEN');
    loot.grantGear('GEAR_REL_MARTYR_AMULET');
    loot.equipItem('GEAR_REL_MARTYR_AMULET');

    const snapshot = loot.serialize();

    const restored = new LootSystem();
    restored.restore(snapshot);
    expect(restored.isChestOpened('CHEST_S00_CACHE')).toBe(true);
    expect(restored.isChestOpened('CHEST_AT3_HIDDEN_ROOM')).toBe(true);
    expect(restored.getEquipped().cloak?.id).toBe('GEAR_CLK_VOIDWOVEN');
    expect(restored.getEquipped().relic?.id).toBe('GEAR_REL_MARTYR_AMULET');
    expect(restored.getEquipmentBonuses()).toEqual(loot.getEquipmentBonuses());

    restored.reset();
    expect(restored.isChestOpened('CHEST_S00_CACHE')).toBe(false);
    expect(restored.getEquipped().weapon?.id).toBe(STARTING_WEAPON_ID);
    expect(restored.getEquipped().cloak).toBeNull();
    expect(restored.getEquipped().relic).toBeNull();
    expect(restored.getOwnedEquipment().map((g) => g.id)).toEqual([STARTING_WEAPON_ID]);
  });
});
