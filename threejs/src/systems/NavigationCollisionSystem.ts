/**
 * Pure TypeScript navigation & interaction collision utilities for VEILKEEP.
 *
 * Provides per-room solid prop collider specifications (strictly kept clear of
 * the 3.4 m cardinal door corridors and door thresholds) and line-of-sight
 * gating for world interactions so players/automata never "talk through walls".
 */

import { hasLineOfSight, type ObstacleRect } from '../autobattler/Pathfinder';

export interface PropColliderSpec {
  x: number;
  z: number;
  hx: number;
  hz: number;
  height?: number;
  tag?: string;
}

const DEFAULT_PROP_HEIGHT = 1.6;

function prop(
  x: number,
  z: number,
  hx: number,
  hz: number,
  tag: string,
  height: number = DEFAULT_PROP_HEIGHT,
): PropColliderSpec {
  return { x, z, hx, hz, height, tag };
}

const ROOM_PROP_COLLIDERS: Record<string, readonly PropColliderSpec[]> = {
  S00: [
    prop(-3.8, -2.0, 0.7, 0.7, 'parapet_nw'),
    prop(3.8, -2.0, 0.7, 0.7, 'parapet_ne'),
    prop(-4.2, 2.2, 0.7, 0.7, 'parapet_sw'),
    prop(4.2, 2.2, 0.7, 0.7, 'parapet_se'),
  ],
  OW1: [prop(-6.0, -4.0, 1.0, 0.8, 'boiler')],
  GH1: [
    prop(-6.0, -4.0, 0.9, 0.8, 'boiler'),
    prop(-3.4, 3.2, 0.75, 0.55, 'alchemist_bench'),
    prop(3.2, -3.2, 0.65, 0.55, 'portcullis_gears'),
  ],
  GH2: [
    prop(6.0, -4.0, 0.9, 0.8, 'boiler'),
    prop(3.4, -3.0, 0.55, 0.45, 'mirror_pedestal'),
  ],
  U3: [
    prop(6.0, -4.0, 0.9, 0.8, 'boiler'),
    prop(3.4, -3.0, 0.55, 0.45, 'mirror_pedestal'),
  ],
  GH3: [
    prop(-4.2, -3.3, 0.85, 0.6, 'patrol_desk'),
    prop(6.0, -4.0, 0.9, 0.8, 'boiler'),
  ],
  GH4: [
    prop(-6.0, -4.0, 0.9, 0.8, 'boiler'),
    prop(3.4, 3.3, 0.65, 0.65, 'vent_frame'),
  ],
  WR1: [
    prop(-4.8, -2.4, 0.9, 0.75, 'servant_hearth'),
    prop(-6.8, -4.5, 1.2, 0.85, 'market_stall_west'),
    prop(6.8, -4.5, 1.2, 0.85, 'market_stall_east'),
    prop(4.8, -2.2, 0.65, 0.55, 'forge_anvil'),
    prop(-4.0, -4.6, 0.65, 0.4, 'notice_board'),
  ],
  U1: [prop(-3.6, -2.2, 0.75, 1.05, 'monk_sarcophagus')],
  U2: [prop(-3.6, -2.2, 0.75, 1.05, 'monk_sarcophagus')],
  U4: [prop(-3.6, -2.2, 0.75, 1.05, 'monk_sarcophagus')],
  TR1: [prop(-3.6, -2.0, 0.7, 0.55, 'mimic_chest_display')],
  TR2: [prop(-3.6, -2.0, 0.7, 0.55, 'mimic_chest_display')],
  TR3: [prop(-3.6, -2.0, 0.7, 0.55, 'mimic_chest_display')],
  TR4: [prop(-3.6, -2.0, 0.7, 0.55, 'mimic_chest_display')],
  AT1: [prop(3.6, -2.0, 0.7, 0.7, 'celestial_telescope')],
  AT2: [prop(-3.6, -2.0, 0.7, 0.7, 'celestial_telescope')],
  AT3: [prop(3.6, -2.0, 0.7, 0.7, 'starmap_pedestal')],
  AL1: [prop(3.6, -2.0, 0.85, 0.6, 'alchemist_bench')],
  AL2: [prop(3.6, -2.0, 0.85, 0.6, 'alchemist_bench')],
  AL3: [prop(3.6, -2.0, 0.85, 0.6, 'alchemist_bench')],
  RG1: [
    prop(-6.0, -4.0, 0.9, 0.7, 'starlight_planter_west'),
    prop(6.0, -4.0, 0.9, 0.7, 'starlight_planter_east'),
    prop(3.6, -2.0, 0.65, 0.65, 'rooftop_anemometer'),
  ],
  RG2: [
    prop(-6.0, -4.0, 0.9, 0.7, 'starlight_planter_west'),
    prop(6.0, -4.0, 0.9, 0.7, 'starlight_planter_east'),
    prop(3.6, -2.0, 0.65, 0.65, 'rooftop_anemometer'),
  ],
  RG3: [
    prop(-6.0, -4.0, 0.9, 0.7, 'starlight_planter_west'),
    prop(6.0, -4.0, 0.9, 0.7, 'starlight_planter_east'),
    prop(3.6, -2.0, 0.65, 0.65, 'rooftop_anemometer'),
  ],
  RG4: [
    prop(-6.0, -4.0, 0.9, 0.7, 'starlight_planter_west'),
    prop(6.0, -4.0, 0.9, 0.7, 'starlight_planter_east'),
    prop(3.6, -2.0, 0.65, 0.65, 'rooftop_anemometer'),
  ],
  VR1: [prop(-3.6, -2.0, 0.7, 0.7, 'void_rift_anchor')],
  VR2: [prop(-3.6, -2.0, 0.7, 0.7, 'void_rift_anchor')],
  VR3: [prop(-3.6, -2.0, 0.7, 0.7, 'void_rift_anchor')],
  RS1: [prop(3.6, -2.0, 0.7, 0.7, 'escher_anchor')],
  RS2: [prop(3.6, -2.0, 0.7, 0.7, 'escher_anchor')],
  RS3: [prop(3.6, -2.0, 0.7, 0.7, 'escher_anchor')],
  RS4: [prop(3.6, -2.0, 0.7, 0.7, 'escher_anchor')],
  RS5: [prop(3.6, -2.0, 0.7, 0.7, 'escher_anchor')],
  RS6: [prop(3.6, -2.0, 0.7, 0.7, 'escher_anchor')],
  RC1: [prop(-3.6, -3.4, 0.7, 0.7, 'escher_anchor')],
  RC9: [
    prop(3.6, -2.0, 0.7, 0.7, 'escher_anchor'),
    prop(-7, 0, 0.42, 0.42, 'gravity_lever_w', 0.8),
    prop(7, 0, 0.42, 0.42, 'gravity_lever_e', 0.8),
    prop(-3.2, -7.0, 0.42, 0.42, 'gravity_lever_n', 0.8),
    prop(3.2, 7.0, 0.42, 0.42, 'gravity_lever_s', 0.8),
  ],
  B1: [prop(-3.8, 3.3, 0.85, 0.6, 'armory_rack')],
  CR1: [prop(-3.6, -3.4, 0.7, 0.7, 'chronomantic_astrolabe')],
  MS3: [prop(3.6, -3.3, 0.85, 0.6, 'glass_armonica')],
  BT1: [prop(-3.8, -3.5, 0.8, 0.8, 'aeolian_belfry')],
  SQ1: [prop(-3.4, 3.4, 0.85, 0.7, 'servant_hearth')],
  PB1: [prop(-3.8, -2.0, 0.85, 0.6, 'warden_desk')],
  PB2: [prop(-3.8, -2.0, 0.85, 0.6, 'warden_desk')],
  PB3: [prop(-3.8, -2.0, 0.85, 0.6, 'warden_desk')],
  PB4: [prop(-3.8, -2.0, 0.85, 0.6, 'warden_desk')],
  MZ1: [
    prop(3.4, 0, 0.55, 0.55, 'starmap_pedestal', 1.5),
    prop(-5.5, -9, 0.45, 2.0, 'hedge_row_nw', 2.2),
    prop(5.5, -9, 0.45, 2.0, 'hedge_row_ne', 2.2),
    prop(-5.5, -3, 0.45, 2.0, 'hedge_row_cw', 2.2),
    prop(5.5, -3, 0.45, 2.0, 'hedge_row_ce', 2.2),
    prop(-5.5, 3, 0.45, 2.0, 'hedge_row_sw_mid', 2.2),
    prop(5.5, 3, 0.45, 2.0, 'hedge_row_se_mid', 2.2),
    prop(-5.5, 9, 0.45, 2.0, 'hedge_row_sw', 2.2),
    prop(5.5, 9, 0.45, 2.0, 'hedge_row_se', 2.2),
    prop(-2.4, -13.0, 0.38, 0.4, 'arch_pillar_nw', 2.6),
    prop(2.4, -13.0, 0.38, 0.4, 'arch_pillar_ne', 2.6),
  ],
  HM1: [
    prop(-3.8, -2.6, 0.55, 0.55, 'mirror_frame_nw'),
    prop(-3.8, 2.6, 0.55, 0.55, 'mirror_frame_sw'),
  ],
  OW9: [
    prop(-6.0, -4.0, 0.8, 0.8, 'orrery_telescope'),
    prop(3.6, -2.4, 0.7, 0.7, 'orrery_armillary_stand'),
  ],
  JC1: [
    prop(-3.6, -2.0, 0.75, 0.65, 'jester_stage_west'),
    prop(3.6, -2.0, 0.75, 0.65, 'jester_stage_east'),
  ],
  BQ1: [
    prop(-3.6, -2.0, 0.85, 0.65, 'banquet_table_west'),
    prop(3.6, -2.0, 0.85, 0.65, 'banquet_table_east'),
  ],
  AG1: [
    prop(-3.8, -2.0, 0.8, 0.8, 'heartwood_root_west'),
    prop(3.8, -2.0, 0.8, 0.8, 'heartwood_root_east'),
  ],
  MH1: [
    prop(3.6, -2.6, 0.75, 0.65, 'hearth_cauldron_table'),
  ],
  SAN1: [
    prop(-3.8, -2.0, 0.75, 0.75, 'sanctum_obelisk_west'),
    prop(3.8, -2.0, 0.75, 0.75, 'sanctum_obelisk_east'),
  ],
  CO1: [
    prop(-3.8, -2.5, 0.75, 0.65, 'grand_colonnade_pillar'),
  ],
  CO3: [prop(3.6, -3.0, 0.75, 0.5, 'crystal_theater_mirror')],
};

/**
 * Returns solid, compact prop collider specs for `sceneId`.
 * All returned boxes stay clear of active cardinal door lanes (`|x| < 1.85` /
 * `|z| < 1.85`) and at least 2.6 m away from every exit door.
 */
export function getRoomPropColliders(sceneId: string): PropColliderSpec[] {
  const list = ROOM_PROP_COLLIDERS[sceneId];
  return list ? list.map((item) => ({ ...item })) : [];
}

export interface InteractLineOfSightParams {
  playerX: number;
  playerZ: number;
  targetX: number;
  targetZ: number;
  maxDist: number;
  obstacles: readonly ObstacleRect[];
  exitCooldown: number;
  targetClearanceRadius?: number;
}

export type InteractLineOfSightReason = 'ok' | 'too_far' | 'in_transition' | 'blocked_by_wall';

/**
 * Validates whether the player may interact with a target at `(targetX, targetZ)`:
 * rejects interactions during door transitions, out-of-range targets, and
 * targets occluded by a wall or hedge obstacle.
 */
export function canInteractLineOfSight(params: InteractLineOfSightParams): {
  allowed: boolean;
  reason: InteractLineOfSightReason;
} {
  if (params.exitCooldown > 0.75) {
    return { allowed: false, reason: 'in_transition' };
  }

  const dist = Math.hypot(params.targetX - params.playerX, params.targetZ - params.playerZ);
  if (dist > params.maxDist) {
    return { allowed: false, reason: 'too_far' };
  }

  const clearance = params.targetClearanceRadius ?? 0.65;
  const filteredObstacles = params.obstacles.filter((o) => {
    const centerDist = Math.hypot(o.x - params.targetX, o.z - params.targetZ);
    if (centerDist <= clearance) return false;
    // Ignore compact prop colliders that directly contain the target point so
    // an NPC or chest near its own counter isn't self-blocked from the front,
    // while still keeping walls/hedges (hx or hz > 1.35) intact.
    const isCompactProp = Math.max(o.hx, o.hz) <= 1.35;
    if (
      isCompactProp &&
      Math.abs(params.targetX - o.x) <= o.hx + 0.1 &&
      Math.abs(params.targetZ - o.z) <= o.hz + 0.1
    ) {
      return false;
    }
    return true;
  });

  const clear = hasLineOfSight(
    { x: params.playerX, z: params.playerZ },
    { x: params.targetX, z: params.targetZ },
    filteredObstacles,
    0.10,
  );

  return clear
    ? { allowed: true, reason: 'ok' }
    : { allowed: false, reason: 'blocked_by_wall' };
}
