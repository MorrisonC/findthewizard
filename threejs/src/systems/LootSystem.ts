import rawRoomLootChests from '../data/room_loot_chests.json';

/**
 * VEILKEEP Treasure Chest & Victorian Heist Gear System.
 *
 * Manages room loot chests (including Truth-Lens-hidden caches), chest
 * deduplication, and 3-slot equipment (`weapon`, `cloak`, `relic`) with
 * concrete combat and stealth bonuses.
 */

export type GearSlot = 'weapon' | 'cloak' | 'relic';
export type GearRarity = 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary';

export interface GearSpec {
  id: string;
  label: string;
  slot: GearSlot;
  rarity: GearRarity;
  description: string;
  damageBonus: number;
  maxHpBonus: number;
  critBonus: number;
  sneakBonus: number;
  linkedItemId?: string;
}

export interface LootChestSpec {
  id: string;
  sceneId: string;
  label: string;
  position: [number, number, number];
  hiddenUntilLens: boolean;
  xpReward: number;
  moonsReward: number;
  itemIds: string[];
  gearIds: string[];
}

export interface OpenChestResult {
  ok: boolean;
  alreadyOpened: boolean;
  chest?: LootChestSpec;
  xpReward: number;
  moonsReward: number;
  itemIds: string[];
  gearUnlocked: GearSpec[];
}

export interface EquipItemResult {
  ok: boolean;
  reason?: 'unknown_gear' | 'not_owned';
  gear?: GearSpec;
}

export interface EquipmentBonuses {
  damageBonus: number;
  maxHpBonus: number;
  critBonus: number;
  sneakBonus: number;
}

export interface LootSnapshot {
  openedChestIds: string[];
  ownedGearIds: string[];
  equipped: Record<GearSlot, string | null>;
}

export const STARTING_WEAPON_ID = 'GEAR_WPN_WHISPER';

export const HEIST_GEAR_CATALOG: readonly GearSpec[] = [
  // Weapons
  {
    id: 'GEAR_WPN_WHISPER',
    label: 'Whisper (Starlight Dagger)',
    slot: 'weapon',
    rarity: 'Epic',
    description: "Kaelen's silent folded starlight-glass blade; quiet footwork and lethal precision.",
    damageBonus: 4,
    maxHpBonus: 0,
    critBonus: 0.05,
    sneakBonus: 0.15,
    linkedItemId: 'weapon_whisper',
  },
  {
    id: 'GEAR_WPN_KNUCKLE_PLATE',
    label: 'Dockside Knuckle Plate',
    slot: 'weapon',
    rarity: 'Uncommon',
    description: 'Pitted Greyport brass knuckles weighted to crack guard poise and stagger patrols.',
    damageBonus: 7,
    maxHpBonus: 10,
    critBonus: 0.03,
    sneakBonus: 0,
    linkedItemId: 'ITEM_KNUCKLE_PLATE',
  },
  {
    id: 'GEAR_WPN_DAYBREAK',
    label: 'Daybreak Solar Greatsword',
    slot: 'weapon',
    rarity: 'Legendary',
    description: 'Consecrated dawn-light blade that cleaves through phantasmal armor.',
    damageBonus: 16,
    maxHpBonus: 20,
    critBonus: 0.08,
    sneakBonus: 0,
    linkedItemId: 'weapon_daybreak',
  },
  {
    id: 'GEAR_WPN_MINOTAUR_LABRYS',
    label: "The Minotaur's Brass Labrys",
    slot: 'weapon',
    rarity: 'Legendary',
    description: 'Steam-driven double battleaxe forged in the Daedalian Labyrinth.',
    damageBonus: 20,
    maxHpBonus: 25,
    critBonus: 0.1,
    sneakBonus: 0,
    linkedItemId: 'weapon_minotaur_labrys',
  },

  // Cloaks
  {
    id: 'GEAR_CLK_STOLEN_TABARD',
    label: 'Stolen Guard Tabard',
    slot: 'cloak',
    rarity: 'Uncommon',
    description: 'Gatehouse relief-watch livery that blends into torchlit patrols.',
    damageBonus: 0,
    maxHpBonus: 15,
    critBonus: 0,
    sneakBonus: 0.15,
    linkedItemId: 'ITEM_STOLEN_TABARD',
  },
  {
    id: 'GEAR_CLK_SPELLWEAVER',
    label: "Spellweaver's Mantle",
    slot: 'cloak',
    rarity: 'Rare',
    description: 'Silk and brass thaumaturge mantle threaded with starlight filaments.',
    damageBonus: 3,
    maxHpBonus: 20,
    critBonus: 0.04,
    sneakBonus: 0.18,
    linkedItemId: 'armor_spellweaver_bracers',
  },
  {
    id: 'GEAR_CLK_VOIDWOVEN',
    label: 'Voidwoven Cloak',
    slot: 'cloak',
    rarity: 'Epic',
    description: 'Heavy midnight-velvet mantle steeped in Veil mist to swallow sound and shadow.',
    damageBonus: 2,
    maxHpBonus: 30,
    critBonus: 0.06,
    sneakBonus: 0.3,
    linkedItemId: 'armor_void_cloak',
  },
  {
    id: 'GEAR_CLK_SKY_SOVEREIGN',
    label: 'Cloak of the Sky-Sovereign',
    slot: 'cloak',
    rarity: 'Legendary',
    description: 'Regal mantle woven from the golden plumes of Lord Aurelius.',
    damageBonus: 5,
    maxHpBonus: 45,
    critBonus: 0.08,
    sneakBonus: 0.4,
    linkedItemId: 'relic_gryphon_cloak',
  },

  // Relics
  {
    id: 'GEAR_REL_RELIQUARY_LENS',
    label: 'Occult Reliquary Charm',
    slot: 'relic',
    rarity: 'Rare',
    description: 'Bone-framed antiquarian loupe tuned to expose seams in cursed wards.',
    damageBonus: 2,
    maxHpBonus: 10,
    critBonus: 0.05,
    sneakBonus: 0.08,
    linkedItemId: 'ITEM_RELIQUARY_LENS',
  },
  {
    id: 'GEAR_REL_COGITO_RING',
    label: 'The Cogito Signet',
    slot: 'relic',
    rarity: 'Rare',
    description: "Silver signet engraved with Doctor Renatus's proof against illusion.",
    damageBonus: 3,
    maxHpBonus: 15,
    critBonus: 0.07,
    sneakBonus: 0.05,
    linkedItemId: 'accessory_cogito_ring',
  },
  {
    id: 'GEAR_REL_POCKET_WATCH',
    label: "Sterling's Silver Pocket Watch",
    slot: 'relic',
    rarity: 'Epic',
    description: 'Engraved half-hunter timepiece calibrating riposte and parry cadence.',
    damageBonus: 4,
    maxHpBonus: 20,
    critBonus: 0.12,
    sneakBonus: 0.1,
    linkedItemId: 'accessory_pocket_watch',
  },
  {
    id: 'GEAR_REL_MARTYR_AMULET',
    label: "The Martyr's Starlight Amulet",
    slot: 'relic',
    rarity: 'Legendary',
    description: "Carrying Eldrin's starlight spark to pierce the deepest shadow wards.",
    damageBonus: 8,
    maxHpBonus: 35,
    critBonus: 0.15,
    sneakBonus: 0.12,
    linkedItemId: 'relic_martyr_amulet',
  },
] as const;

const GEAR_BY_ID = new Map<string, GearSpec>(
  HEIST_GEAR_CATALOG.map((gear) => [gear.id, gear]),
);

const ROOM_LOOT_CHESTS: readonly LootChestSpec[] = (rawRoomLootChests as LootChestSpec[]).map(
  (chest) => ({
    ...chest,
    position: [chest.position[0], chest.position[1], chest.position[2]],
    itemIds: [...chest.itemIds],
    gearIds: [...chest.gearIds],
  }),
);

const CHEST_BY_ID = new Map<string, LootChestSpec>(
  ROOM_LOOT_CHESTS.map((chest) => [chest.id, chest]),
);

function cloneChest(chest: LootChestSpec): LootChestSpec {
  return {
    ...chest,
    position: [chest.position[0], chest.position[1], chest.position[2]],
    itemIds: [...chest.itemIds],
    gearIds: [...chest.gearIds],
  };
}

function roundStat(value: number): number {
  return Number(value.toFixed(4));
}

/**
 * Manages room loot chests, gear ownership, equipped loadouts, and derived gear bonuses.
 */
export class LootSystem {
  private openedChests = new Set<string>();
  private ownedGearIds = new Set<string>([STARTING_WEAPON_ID]);
  private equippedIds: Record<GearSlot, string | null> = {
    weapon: STARTING_WEAPON_ID,
    cloak: null,
    relic: null,
  };

  /** Resets chests and equipment to initial heist state (`Whisper` owned & equipped). */
  public reset(): void {
    this.openedChests.clear();
    this.ownedGearIds = new Set<string>([STARTING_WEAPON_ID]);
    this.equippedIds = {
      weapon: STARTING_WEAPON_ID,
      cloak: null,
      relic: null,
    };
  }

  /** Returns all loot chests defined for the given room scene ID. */
  public getChestsInScene(sceneId: string): LootChestSpec[] {
    return ROOM_LOOT_CHESTS.filter((chest) => chest.sceneId === sceneId).map(cloneChest);
  }

  /** Checks whether a chest has already been looted. */
  public isChestOpened(chestId: string): boolean {
    return this.openedChests.has(chestId);
  }

  /** Opens a chest once, unlocks any contained gear, and returns its rewards. */
  public openChest(chestId: string): OpenChestResult {
    const chest = CHEST_BY_ID.get(chestId);
    if (!chest) {
      return {
        ok: false,
        alreadyOpened: false,
        xpReward: 0,
        moonsReward: 0,
        itemIds: [],
        gearUnlocked: [],
      };
    }

    if (this.openedChests.has(chestId)) {
      return {
        ok: false,
        alreadyOpened: true,
        chest: cloneChest(chest),
        xpReward: 0,
        moonsReward: 0,
        itemIds: [],
        gearUnlocked: [],
      };
    }

    this.openedChests.add(chestId);
    const gearUnlocked: GearSpec[] = [];
    for (const gearId of chest.gearIds) {
      if (this.grantGear(gearId)) {
        const spec = GEAR_BY_ID.get(gearId);
        if (spec) {
          gearUnlocked.push(spec);
        }
      }
    }

    return {
      ok: true,
      alreadyOpened: false,
      chest: cloneChest(chest),
      xpReward: chest.xpReward,
      moonsReward: chest.moonsReward,
      itemIds: [...chest.itemIds],
      gearUnlocked,
    };
  }

  /** Grants ownership of a gear piece by ID. Returns true if newly acquired. */
  public grantGear(itemId: string): boolean {
    if (!GEAR_BY_ID.has(itemId)) {
      return false;
    }
    if (this.ownedGearIds.has(itemId)) {
      return false;
    }
    this.ownedGearIds.add(itemId);
    return true;
  }

  /** Equips an owned gear piece into its corresponding slot (`weapon`, `cloak`, or `relic`). */
  public equipItem(itemId: string): EquipItemResult {
    const gear = GEAR_BY_ID.get(itemId);
    if (!gear) {
      return { ok: false, reason: 'unknown_gear' };
    }
    if (!this.ownedGearIds.has(itemId)) {
      return { ok: false, reason: 'not_owned' };
    }
    this.equippedIds[gear.slot] = gear.id;
    return { ok: true, gear };
  }

  /** Returns the currently equipped gear spec for each of the 3 slots. */
  public getEquipped(): Record<GearSlot, GearSpec | null> {
    return {
      weapon: this.equippedIds.weapon ? (GEAR_BY_ID.get(this.equippedIds.weapon) ?? null) : null,
      cloak: this.equippedIds.cloak ? (GEAR_BY_ID.get(this.equippedIds.cloak) ?? null) : null,
      relic: this.equippedIds.relic ? (GEAR_BY_ID.get(this.equippedIds.relic) ?? null) : null,
    };
  }

  /** Sums combat and stealth bonuses across all equipped gear slots. */
  public getEquipmentBonuses(): EquipmentBonuses {
    const equipped = this.getEquipped();
    let damageBonus = 0;
    let maxHpBonus = 0;
    let critBonus = 0;
    let sneakBonus = 0;

    for (const slot of ['weapon', 'cloak', 'relic'] as const) {
      const item = equipped[slot];
      if (!item) continue;
      damageBonus += item.damageBonus;
      maxHpBonus += item.maxHpBonus;
      critBonus += item.critBonus;
      sneakBonus += item.sneakBonus;
    }

    return {
      damageBonus,
      maxHpBonus,
      critBonus: roundStat(critBonus),
      sneakBonus: roundStat(sneakBonus),
    };
  }

  /** Returns all gear currently owned by the player in catalog order. */
  public getOwnedEquipment(): GearSpec[] {
    return HEIST_GEAR_CATALOG.filter((gear) => this.ownedGearIds.has(gear.id));
  }

  /** Returns the full Victorian heist gear catalog. */
  public getAllGearCatalog(): readonly GearSpec[] {
    return HEIST_GEAR_CATALOG;
  }

  /** Serializes opened chests, owned gear, and equipped slots for saving. */
  public serialize(): LootSnapshot {
    return {
      openedChestIds: Array.from(this.openedChests),
      ownedGearIds: Array.from(this.ownedGearIds),
      equipped: { ...this.equippedIds },
    };
  }

  /** Restores chest and equipment state from a saved snapshot. */
  public restore(snapshot: Partial<LootSnapshot> | null | undefined): void {
    this.reset();
    if (!snapshot) return;

    if (Array.isArray(snapshot.openedChestIds)) {
      for (const id of snapshot.openedChestIds) {
        if (CHEST_BY_ID.has(id)) {
          this.openedChests.add(id);
        }
      }
    }

    if (Array.isArray(snapshot.ownedGearIds)) {
      for (const id of snapshot.ownedGearIds) {
        if (GEAR_BY_ID.has(id)) {
          this.ownedGearIds.add(id);
        }
      }
    }

    if (snapshot.equipped && typeof snapshot.equipped === 'object') {
      for (const slot of ['weapon', 'cloak', 'relic'] as const) {
        const candidate = snapshot.equipped[slot];
        if (candidate === null) {
          this.equippedIds[slot] = null;
        } else if (typeof candidate === 'string') {
          const spec = GEAR_BY_ID.get(candidate);
          if (spec && spec.slot === slot && this.ownedGearIds.has(candidate)) {
            this.equippedIds[slot] = candidate;
          }
        }
      }
    }
  }
}
