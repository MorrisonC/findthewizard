import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FORTRESS_EXITS, type DoorDef } from '../data/doorGraph';
import { pbrMaterial } from './MaterialLibrary';

export type BiomeId =
  | 'crag_courtyard'
  | 'wayfarer_town'
  | 'undercrypt_cave'
  | 'gothic_keep'
  | 'arcane_garden'
  | 'observatory_void';

export interface BiomePalette {
  id: BiomeId;
  label: string;
  floorSlug: string;
  wallSlug: string;
  accentColor: number;
  fogHex: number;
  fogDensity: number;
}

export const BIOME_IDS: readonly BiomeId[] = [
  'crag_courtyard',
  'wayfarer_town',
  'undercrypt_cave',
  'gothic_keep',
  'arcane_garden',
  'observatory_void',
] as const;

export const BIOME_PALETTES: Record<BiomeId, BiomePalette> = {
  crag_courtyard: {
    id: 'crag_courtyard',
    label: 'Moonlit Crag Courtyard',
    floorSlug: 'courtyard_cobble',
    wallSlug: 'wall_ashlar',
    accentColor: 0x7dd3fc,
    fogHex: 0x09111e,
    fogDensity: 0.0085,
  },
  wayfarer_town: {
    id: 'wayfarer_town',
    label: 'Wayfarer Timber Plaza',
    floorSlug: 'courtyard_cobble',
    wallSlug: 'wall_brick_medieval',
    accentColor: 0xf59e0b,
    fogHex: 0x16110d,
    fogDensity: 0.008,
  },
  undercrypt_cave: {
    id: 'undercrypt_cave',
    label: 'Flooded Undercrypt Cavern',
    floorSlug: 'dungeon_slab',
    wallSlug: 'wall_ashlar',
    accentColor: 0x22d3ee,
    fogHex: 0x061318,
    fogDensity: 0.0115,
  },
  gothic_keep: {
    id: 'gothic_keep',
    label: 'Victorian Gothic Keep',
    floorSlug: 'castle_floor_broken',
    wallSlug: 'wall_brick_medieval',
    accentColor: 0xd4af37,
    fogHex: 0x0c0a14,
    fogDensity: 0.009,
  },
  arcane_garden: {
    id: 'arcane_garden',
    label: 'Starlit Arcane Garden',
    floorSlug: 'ground_gravel',
    wallSlug: 'wall_ashlar',
    accentColor: 0x2dd4bf,
    fogHex: 0x071412,
    fogDensity: 0.0095,
  },
  observatory_void: {
    id: 'observatory_void',
    label: 'Clockwork Observatory & Void',
    floorSlug: 'sanctum_marble',
    wallSlug: 'metal_plate_rusted',
    accentColor: 0xa855f7,
    fogHex: 0x0b0818,
    fogDensity: 0.008,
  },
};

export const SCENE_BIOME_MAP: Readonly<Record<string, BiomeId>> = {
  // crag_courtyard
  S00: 'crag_courtyard',
  OW1: 'crag_courtyard',
  RG1: 'crag_courtyard',
  RG2: 'crag_courtyard',
  RG3: 'crag_courtyard',
  RG4: 'crag_courtyard',

  // wayfarer_town
  WR1: 'wayfarer_town',

  // undercrypt_cave
  U1: 'undercrypt_cave',
  U2: 'undercrypt_cave',
  U3: 'undercrypt_cave',
  U4: 'undercrypt_cave',

  // gothic_keep
  GH1: 'gothic_keep',
  GH2: 'gothic_keep',
  GH3: 'gothic_keep',
  GH4: 'gothic_keep',
  B1: 'gothic_keep',
  SQ1: 'gothic_keep',
  BQ1: 'gothic_keep',
  TR1: 'gothic_keep',
  TR2: 'gothic_keep',
  TR3: 'gothic_keep',
  TR4: 'gothic_keep',
  PB1: 'gothic_keep',
  PB2: 'gothic_keep',
  PB3: 'gothic_keep',
  PB4: 'gothic_keep',
  HM1: 'gothic_keep',
  CO1: 'gothic_keep',
  CO3: 'gothic_keep',
  JC1: 'gothic_keep',
  MS3: 'gothic_keep',

  // arcane_garden
  MZ1: 'arcane_garden',
  AG1: 'arcane_garden',
  MH1: 'arcane_garden',

  // observatory_void
  OW9: 'observatory_void',
  AT1: 'observatory_void',
  AT2: 'observatory_void',
  AT3: 'observatory_void',
  AL1: 'observatory_void',
  AL2: 'observatory_void',
  AL3: 'observatory_void',
  BT1: 'observatory_void',
  CR1: 'observatory_void',
  RC1: 'observatory_void',
  RC9: 'observatory_void',
  RS1: 'observatory_void',
  RS2: 'observatory_void',
  RS3: 'observatory_void',
  RS4: 'observatory_void',
  RS5: 'observatory_void',
  RS6: 'observatory_void',
  VR1: 'observatory_void',
  VR2: 'observatory_void',
  VR3: 'observatory_void',
  SAN1: 'observatory_void',
};

/** Resolve the canonical Victorian Gothic Steampunk biome for a VEILKEEP scene ID. */
export function getBiomeForScene(sceneId: string): BiomeId {
  const mapped = SCENE_BIOME_MAP[sceneId];
  if (mapped) return mapped;

  const upper = sceneId.toUpperCase();
  if (upper.startsWith('U')) return 'undercrypt_cave';
  if (upper.startsWith('WR')) return 'wayfarer_town';
  if (upper.startsWith('RG') || upper === 'S00' || upper === 'OW1') return 'crag_courtyard';
  if (upper.startsWith('AG') || upper.startsWith('MH') || upper.startsWith('MZ')) return 'arcane_garden';
  if (
    upper.startsWith('AT') ||
    upper.startsWith('AL') ||
    upper.startsWith('RS') ||
    upper.startsWith('VR') ||
    upper.startsWith('RC') ||
    upper.startsWith('SAN')
  ) {
    return 'observatory_void';
  }
  return 'gothic_keep';
}

const FLOOR_NAME_RE = /floor|ModularFloor|ModularTiledFloor/i;
const FLOOR_EXCLUDE_RE = /(rim|coping|pillar|carpet|rug|water|trim|pier|wall)/i;
const WALL_NAME_RE = /^PerimeterWalls_|wall/i;
const WALL_EXCLUDE_RE = /(trim|pier|torch|door|flame|lamp|brazier|sconce)/i;

function isWideLowFloorSlab(mesh: THREE.Mesh): boolean {
  const geo = mesh.geometry;
  if (!geo) return false;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return false;

  const sizeX = (bb.max.x - bb.min.x) * Math.abs(mesh.scale.x);
  const sizeY = (bb.max.y - bb.min.y) * Math.abs(mesh.scale.y);
  const sizeZ = (bb.max.z - bb.min.z) * Math.abs(mesh.scale.z);
  const maxY = mesh.position.y + bb.max.y * Math.abs(mesh.scale.y);

  return maxY < 0.05 && sizeX >= 4 && sizeZ >= 4 && sizeY <= 1.5;
}

function hasModularFloorAncestor(obj: THREE.Object3D): boolean {
  let curr = obj.parent;
  while (curr) {
    if (/ModularFloor|ModularTiledFloor/i.test(curr.name)) return true;
    curr = curr.parent;
  }
  return false;
}

function isFloorMesh(mesh: THREE.Mesh): boolean {
  if (FLOOR_EXCLUDE_RE.test(mesh.name)) return false;
  if (FLOOR_NAME_RE.test(mesh.name)) return true;
  if (hasModularFloorAncestor(mesh) && isWideLowFloorSlab(mesh)) return true;
  return isWideLowFloorSlab(mesh);
}

function isWallMesh(mesh: THREE.Mesh): boolean {
  if (WALL_EXCLUDE_RE.test(mesh.name)) return false;
  return WALL_NAME_RE.test(mesh.name);
}

function extractPreservedFloorTint(mesh: THREE.Mesh): number | undefined {
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (!(mat instanceof THREE.MeshStandardMaterial)) return undefined;
  const hsl = { h: 0, s: 0, l: 0 };
  mat.color.getHSL(hsl);
  // Skip near-white defaults and very dark foundation slabs that would black out PBR albedo maps.
  if (hsl.l < 0.22 || hsl.s < 0.14) return undefined;
  const lifted = new THREE.Color().setHSL(hsl.h, Math.min(0.45, hsl.s), Math.max(0.68, hsl.l));
  return lifted.getHex();
}

async function tryLoadPbr(
  slug: string,
  options: { repeat: number; anisotropy?: number; tint?: number }
): Promise<THREE.MeshStandardMaterial | null> {
  try {
    const mat = await pbrMaterial(slug, options);
    mat.userData.sharedResource = true;
    return mat;
  } catch {
    return null;
  }
}

/**
 * Lazily binds biome-appropriate ambientCG PBR materials to floor and perimeter
 * wall meshes inside `group`. Safe in headless/non-DOM environments.
 */
export async function applyBiomePbrMaterials(
  group: THREE.Object3D,
  sceneId: string
): Promise<number> {
  const biome = getBiomeForScene(sceneId);
  const palette = BIOME_PALETTES[biome];

  const [baseFloorMat, wallMat] = await Promise.all([
    tryLoadPbr(palette.floorSlug, {
      repeat: 3,
      anisotropy: 4,
      tint: biome === 'observatory_void' ? 0xb8c4d8 : biome === 'undercrypt_cave' ? 0x94a3b8 : undefined,
    }),
    tryLoadPbr(palette.wallSlug, {
      repeat: 2,
      tint: biome === 'undercrypt_cave' ? 0x64748b : undefined,
    }),
  ]);

  if (!baseFloorMat && !wallMat) return 0;

  const tintedFloorCache = new Map<number, THREE.MeshStandardMaterial | null>();
  const targets: Array<{ mesh: THREE.Mesh; kind: 'floor' | 'wall' }> = [];

  group.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    if (isWallMesh(node)) {
      targets.push({ mesh: node, kind: 'wall' });
    } else if (isFloorMesh(node)) {
      targets.push({ mesh: node, kind: 'floor' });
    }
  });

  let updated = 0;
  for (const { mesh, kind } of targets) {
    if (kind === 'wall' && wallMat) {
      mesh.material = wallMat;
      updated++;
    } else if (kind === 'floor' && baseFloorMat) {
      const tint = extractPreservedFloorTint(mesh);
      if (tint !== undefined) {
        let tintedMat = tintedFloorCache.get(tint);
        if (tintedMat === undefined) {
          tintedMat = await tryLoadPbr(palette.floorSlug, {
            repeat: 3,
            anisotropy: 4,
            tint,
          });
          tintedFloorCache.set(tint, tintedMat);
        }
        mesh.material = tintedMat ?? baseFloorMat;
      } else {
        mesh.material = baseFloorMat;
      }
      updated++;
    }
  }

  return updated;
}

// ---------------------------------------------------------------------------
// Procedural Biome Dressing Builder (<= 12 meshes per room via mergeGeometries)
// ---------------------------------------------------------------------------

interface TransformSpec {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  clampGroundY?: boolean;
}

function normalizeAndPlace(
  src: THREE.BufferGeometry,
  t: TransformSpec = {}
): THREE.BufferGeometry {
  const geo = src.index ? src.toNonIndexed() : src.clone();
  src.dispose();

  if (!geo.getAttribute('normal')) {
    geo.computeVertexNormals();
  }
  if (!geo.getAttribute('uv')) {
    const pos = geo.getAttribute('position');
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
  }

  const m = new THREE.Matrix4();
  const euler = new THREE.Euler(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0, 'XYZ');
  const quat = new THREE.Quaternion().setFromEuler(euler);
  const posVec = new THREE.Vector3(t.x ?? 0, t.y ?? 0, t.z ?? 0);
  const scaleVec = new THREE.Vector3(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
  m.compose(posVec, quat, scaleVec);
  geo.applyMatrix4(m);

  if (t.clampGroundY) {
    const posAttr = geo.getAttribute('position');
    for (let i = 0; i < posAttr.count; i++) {
      if (posAttr.getY(i) < 0) {
        posAttr.setY(i, 0);
      }
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
  } else {
    const posAttr = geo.getAttribute('position');
    let clamped = false;
    for (let i = 0; i < posAttr.count; i++) {
      const y = posAttr.getY(i);
      if (y < 0 && y > -1e-4) {
        posAttr.setY(i, 0);
        clamped = true;
      }
    }
    if (clamped) posAttr.needsUpdate = true;
  }

  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function pushBox(
  list: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  bottomY: number,
  z: number,
  ry = 0
): void {
  list.push(
    normalizeAndPlace(new THREE.BoxGeometry(w, h, d), {
      x,
      y: bottomY + h * 0.5,
      z,
      ry,
    })
  );
}

function pushCylinder(
  list: THREE.BufferGeometry[],
  rTop: number,
  rBottom: number,
  h: number,
  segs: number,
  x: number,
  bottomY: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
): void {
  list.push(
    normalizeAndPlace(new THREE.CylinderGeometry(rTop, rBottom, h, segs), {
      x,
      y: bottomY + h * 0.5,
      z,
      rx,
      ry,
      rz,
      clampGroundY: bottomY === 0,
    })
  );
}

/** Push a 2-tier stepped rectangular stone plinth grounded at Y=0. */
function pushSteppedPlinth(
  list: THREE.BufferGeometry[],
  w: number,
  d: number,
  baseH: number,
  tierH: number,
  x: number,
  z: number,
  ry = 0
): void {
  pushBox(list, w, baseH, d, x, 0, z, ry);
  pushBox(list, w * 0.74, tierH, d * 0.74, x, baseH, z, ry);
}

/** Push a chamfered octagonal masonry pier with stepped footing and coping cap. */
function pushChamferedPier(
  list: THREE.BufferGeometry[],
  width: number,
  height: number,
  x: number,
  z: number,
  ry = 0
): void {
  const baseH = Math.min(0.28, height * 0.22);
  const capH = Math.min(0.2, height * 0.16);
  const shaftH = Math.max(0.2, height - baseH - capH);
  pushBox(list, width * 1.28, baseH, width * 1.28, x, 0, z, ry);
  pushCylinder(
    list,
    width * 0.44,
    width * 0.54,
    shaftH,
    8,
    x,
    baseH,
    z,
    0,
    ry + Math.PI / 8
  );
  pushBox(list, width * 1.16, capH, width * 1.16, x, baseH + shaftH, z, ry);
}

/** Push a carved octagonal stone urn or brazier bowl perched at `baseY`. */
function pushUrnOrBrazier(
  list: THREE.BufferGeometry[],
  radius: number,
  baseY: number,
  x: number,
  z: number
): void {
  pushCylinder(list, radius * 0.78, radius * 0.94, 0.12, 8, x, baseY, z);
  pushCylinder(list, radius * 0.44, radius * 0.62, 0.16, 8, x, baseY + 0.12, z);
  pushCylinder(list, radius, radius * 0.52, 0.26, 8, x, baseY + 0.28, z);
  pushCylinder(list, radius * 1.08, radius * 0.94, 0.08, 8, x, baseY + 0.54, z);
}

/** Push an ornate wrought-iron lantern standard and its glowing octahedral crystal. */
function pushLanternStandard(
  posts: THREE.BufferGeometry[],
  glows: THREE.BufferGeometry[],
  x: number,
  z: number,
  height: number,
  hoodStyle: 'gothic' | 'pagoda'
): void {
  pushCylinder(posts, 0.18, 0.26, 0.24, 8, x, 0, z);
  pushCylinder(posts, 0.12, 0.18, 0.22, 8, x, 0.24, z);
  pushCylinder(posts, 0.055, 0.075, Math.max(0.8, height - 0.78), 8, x, 0.46, z);
  pushBox(posts, 0.26, 0.06, 0.26, x, height - 0.34, z);
  if (hoodStyle === 'gothic') {
    pushBox(posts, 0.36, 0.07, 0.36, x, height - 0.04, z);
    pushCylinder(posts, 0.02, 0.16, 0.18, 4, x, height + 0.03, z, 0, Math.PI * 0.25);
  } else {
    pushCylinder(posts, 0.26, 0.04, 0.2, 6, x, height - 0.02, z);
  }
  glows.push(
    normalizeAndPlace(new THREE.OctahedronGeometry(0.17, 0), {
      x,
      y: height - 0.17,
      z,
    })
  );
}

function commitMergedMesh(
  parent: THREE.Group,
  geos: THREE.BufferGeometry[],
  material: THREE.Material,
  name: string,
  options: { castShadow?: boolean; receiveShadow?: boolean; dynamic?: boolean } = {}
): THREE.Mesh | null {
  if (geos.length === 0) return null;
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  if (!merged) return null;

  merged.name = `${name}_Geometry`;
  merged.computeBoundingBox();
  merged.computeBoundingSphere();

  const mesh = new THREE.Mesh(merged, material);
  mesh.name = name;
  mesh.castShadow = options.castShadow ?? true;
  mesh.receiveShadow = options.receiveShadow ?? true;
  if (options.dynamic) {
    mesh.userData.dynamic = true;
  }
  parent.add(mesh);
  return mesh;
}

function makeMat(
  name: string,
  params: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial(params);
  mat.name = name;
  return mat;
}

function addAccentLight(
  parent: THREE.Group,
  name: string,
  color: number,
  intensity: number,
  distance: number,
  x: number,
  y: number,
  z: number
): void {
  const light = new THREE.PointLight(color, intensity, distance, 2);
  light.name = name;
  light.position.set(x, y, z);
  light.castShadow = false;
  parent.add(light);
}

export interface ClearPathOptions {
  /** Room half-width in meters (enables wall-anchored door & spawn clearance checks). */
  halfWidth?: number;
  /** Room half-height in meters (enables wall-anchored door & spawn clearance checks). */
  halfHeight?: number;
  /** Extra obstacle footprint radius in meters added to exclusion thresholds. */
  obstacleRadius?: number;
  /** Half-width of cardinal door-to-door corridors (default 2.2m). */
  corridorHalfWidth?: number;
  /** Exclusion radius around each door trigger (default 3.2m). */
  doorClearRadius?: number;
  /** Exclusion radius around room spawn points (default 2.2m). */
  spawnClearRadius?: number;
}

/**
 * Returns true if `(x, z)` intrudes on a room's cardinal door-to-door corridor,
 * door arrival threshold zone (`< 3.2m`), or room spawn clearance zone.
 */
export function isInsideClearPath(
  x: number,
  z: number,
  exitsForRoom: readonly Pick<DoorDef, 'x' | 'z'>[] = [],
  options: ClearPathOptions = {}
): boolean {
  const pad = Math.max(0, options.obstacleRadius ?? 0);
  const corridorHalf = (options.corridorHalfWidth ?? 2.2) + pad;
  const doorRadius = (options.doorClearRadius ?? 3.2) + pad;
  const spawnRadius = (options.spawnClearRadius ?? 2.2) + pad;

  if (exitsForRoom.length === 0) {
    if (Math.abs(x) < corridorHalf || Math.abs(z) < corridorHalf) {
      return true;
    }
  } else {
    const hasNorthSouth = exitsForRoom.some((d) => Math.abs(d.z) >= 4);
    const hasEastWest = exitsForRoom.some((d) => Math.abs(d.x) >= 4);
    if (hasNorthSouth && Math.abs(x) < corridorHalf) return true;
    if (hasEastWest && Math.abs(z) < corridorHalf) return true;
  }

  if (Math.hypot(x, z) < spawnRadius || Math.hypot(x, z - 4) < spawnRadius) {
    return true;
  }

  const hasExtents =
    options.halfWidth !== undefined && options.halfHeight !== undefined;
  const hw = options.halfWidth ?? 0;
  const hh = options.halfHeight ?? 0;

  for (const door of exitsForRoom) {
    if (Math.hypot(x - door.x, z - door.z) < doorRadius) return true;
    if (hasExtents) {
      let effX = door.x;
      let effZ = door.z;
      if (door.z <= -4) effZ = -(hh - 1.0);
      else if (door.z >= 4) effZ = hh - 1.0;
      if (door.x >= 4) effX = hw - 1.0;
      else if (door.x <= -4) effX = -(hw - 1.0);
      if (Math.hypot(x - effX, z - effZ) < doorRadius) return true;
    }
  }

  if (hasExtents) {
    const entrySpawns: ReadonlyArray<[number, number]> = [
      [0, -(hh - 4.5)],
      [0, hh - 4.5],
      [-(hw - 4.5), 0],
      [hw - 4.5, 0],
    ];
    for (const [sx, sz] of entrySpawns) {
      if (Math.hypot(x - sx, z - sz) < spawnRadius) return true;
    }
  }

  return false;
}

type ClearPathChecker = (x: number, z: number, obstacleRadius?: number) => boolean;

function createClearPathChecker(
  exitsForRoom: readonly Pick<DoorDef, 'x' | 'z'>[],
  hw: number,
  hh: number
): ClearPathChecker {
  return (x: number, z: number, obstacleRadius = 0) =>
    !isInsideClearPath(x, z, exitsForRoom, {
      halfWidth: hw,
      halfHeight: hh,
      obstacleRadius,
    });
}

function getCornerCoords(hw: number, hh: number, margin: number): Array<[number, number, number, number]> {
  const cx = Math.max(4.5, hw - margin);
  const cz = Math.max(4.5, hh - margin);
  return [
    [-cx, -cz, -1, -1],
    [cx, -cz, 1, -1],
    [-cx, cz, -1, 1],
    [cx, cz, 1, 1],
  ];
}

function buildCragCourtyard(
  group: THREE.Group,
  hw: number,
  hh: number,
  canPlace: ClearPathChecker
): void {
  const plinths: THREE.BufferGeometry[] = [];
  const parapets: THREE.BufferGeometry[] = [];
  const daisEdge: THREE.BufferGeometry[] = [];
  const lanternPosts: THREE.BufferGeometry[] = [];
  const lanternGlows: THREE.BufferGeometry[] = [];

  for (const [cx, cz, sx, sz] of getCornerCoords(hw, hh, 2.3)) {
    // Corner stepped gothic stone plinth + chamfered parapet pier
    if (canPlace(cx, cz, 1.35)) {
      pushSteppedPlinth(plinths, 2.35, 2.35, 0.34, 0.34, cx, cz);
      pushChamferedPier(plinths, 0.92, 2.1, cx, cz);
    }

    // Flanking stepped parapet piers along perimeter walls
    const px1 = cx - sx * 2.0;
    const pz1 = cz + sz * 0.95;
    if (canPlace(px1, pz1, 1.2)) {
      pushSteppedPlinth(parapets, 2.1, 0.85, 0.24, 0.62, px1, pz1);
      pushBox(parapets, 1.75, 0.16, 0.72, px1, 0.86, pz1);
    }

    const px2 = cx + sx * 0.95;
    const pz2 = cz - sz * 2.0;
    if (canPlace(px2, pz2, 1.2)) {
      pushSteppedPlinth(parapets, 0.85, 2.1, 0.24, 0.78, px2, pz2);
      pushBox(parapets, 0.72, 0.16, 1.75, px2, 1.02, pz2);
    }

    // Secondary carved stone urn pedestal along perimeter
    const ux = cx - sx * 3.25;
    const uz = cz + sz * 0.95;
    if (canPlace(ux, uz, 0.75)) {
      pushSteppedPlinth(plinths, 1.05, 1.05, 0.22, 0.26, ux, uz);
      pushUrnOrBrazier(plinths, 0.32, 0.48, ux, uz);
    }

    // Wrought-iron moon-lantern standard
    const lx = cx - sx * 1.3;
    const lz = cz - sz * 1.3;
    if (canPlace(lx, lz, 0.45)) {
      pushLanternStandard(lanternPosts, lanternGlows, lx, lz, 2.55, 'gothic');
      // Keep point lights sparse (2 diagonal lights) with warm-cool balance
      if (sx === sz) {
        const isCool = sx < 0;
        addAccentLight(
          group,
          `Crag_MoonLanternLight_${sx}_${sz}`,
          isCool ? 0x93c5fd : 0xf6d59b,
          1.15,
          14,
          lx,
          2.35,
          lz
        );
      }
    }
  }

  // Flanking outer chamfered parapet merlons (clear of [0,±hh] and [±hw,0] doorways)
  const flankX = Math.max(5.5, hw * 0.55);
  const flankZ = Math.max(5.5, hh * 0.55);
  for (const sign of [-1, 1]) {
    if (canPlace(flankX * sign, -(hh - 1.15), 1.2)) {
      pushSteppedPlinth(parapets, 2.1, 0.82, 0.24, 0.52, flankX * sign, -(hh - 1.15));
      pushBox(parapets, 1.78, 0.14, 0.68, flankX * sign, 0.76, -(hh - 1.15));
    }
    if (canPlace(flankX * sign, hh - 1.15, 1.2)) {
      pushSteppedPlinth(parapets, 2.1, 0.82, 0.24, 0.52, flankX * sign, hh - 1.15);
      pushBox(parapets, 1.78, 0.14, 0.68, flankX * sign, 0.76, hh - 1.15);
    }
    if (canPlace(-(hw - 1.15), flankZ * sign, 1.2)) {
      pushSteppedPlinth(parapets, 0.82, 2.1, 0.24, 0.52, -(hw - 1.15), flankZ * sign);
      pushBox(parapets, 0.68, 0.14, 1.78, -(hw - 1.15), 0.76, flankZ * sign);
    }
    if (canPlace(hw - 1.15, flankZ * sign, 1.2)) {
      pushSteppedPlinth(parapets, 0.82, 2.1, 0.24, 0.52, hw - 1.15, flankZ * sign);
      pushBox(parapets, 0.68, 0.14, 1.78, hw - 1.15, 0.76, flankZ * sign);
    }
  }

  // Engraved diagonal dais trim frames (flat walkable architectural inlays framing center)
  const rimR = Math.max(5.2, Math.min(hw, hh) * 0.44);
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const angle = Math.atan2(sz, sx) + Math.PI * 0.25;
    const dx = sx * rimR * 0.72;
    const dz = sz * rimR * 0.72;
    if (canPlace(dx, dz, 0.9)) {
      pushBox(daisEdge, 3.3, 0.07, 0.88, dx, 0, dz, angle);
      pushBox(daisEdge, 2.65, 0.05, 0.44, dx, 0.07, dz, angle);
      // Engraved end-cap bosses along the diagonal tangent
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      pushBox(daisEdge, 0.52, 0.13, 0.94, dx + cosA * 1.42, 0, dz - sinA * 1.42, angle);
      pushBox(daisEdge, 0.52, 0.13, 0.94, dx - cosA * 1.42, 0, dz + sinA * 1.42, angle);
    }
  }

  commitMergedMesh(
    group,
    plinths,
    makeMat('Crag_SteppedStone', { color: 0x525e70, roughness: 0.82, metalness: 0.08 }),
    'Crag_SteppedPlinths'
  );
  commitMergedMesh(
    group,
    parapets,
    makeMat('Crag_ParapetAshlar', { color: 0x647082, roughness: 0.8, metalness: 0.08 }),
    'Crag_ParapetPiers'
  );
  commitMergedMesh(
    group,
    daisEdge,
    makeMat('Crag_DaisSlate', { color: 0x6c7a8e, roughness: 0.78, metalness: 0.12 }),
    'Crag_MoonlitDaisEdge',
    { castShadow: false }
  );
  commitMergedMesh(
    group,
    lanternPosts,
    makeMat('Crag_WroughtIron', { color: 0x2b3340, roughness: 0.5, metalness: 0.76 }),
    'Crag_IronLanternPosts'
  );
  commitMergedMesh(
    group,
    lanternGlows,
    makeMat('Crag_MoonLanternMat', {
      color: 0xbae6fd,
      emissive: 0x7dd3fc,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    }),
    'Crag_MoonLanternGlow',
    { castShadow: false }
  );
}

function buildWayfarerTown(
  group: THREE.Group,
  hw: number,
  hh: number,
  canPlace: ClearPathChecker
): void {
  const timberDecks: THREE.BufferGeometry[] = [];
  const stoneCurbs: THREE.BufferGeometry[] = [];
  const planterGreenery: THREE.BufferGeometry[] = [];
  const hearthStands: THREE.BufferGeometry[] = [];
  const hearthEmbers: THREE.BufferGeometry[] = [];

  // Raised flanking timber plaza boardwalks along west/east halves (clear of doorways and (0,0,4))
  const deckW = Math.max(2.6, Math.min(4.8, hw * 0.28));
  const deckL = Math.max(3.6, hh * 0.45);
  const deckX = hw - deckW * 0.5 - 1.6;
  const deckZOffset = Math.max(4.4, hh * 0.45);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * deckX;
      const pz = sz * deckZOffset;
      if (canPlace(px, pz, Math.max(deckW, deckL) * 0.5)) {
        pushBox(timberDecks, deckW, 0.14, deckL, px, 0, pz);
        pushBox(timberDecks, deckW - 0.3, 0.05, deckL - 0.3, px, 0.14, pz);
        // Stone curb step facing the center plaza
        pushBox(stoneCurbs, 0.45, 0.11, deckL + 0.2, px - sx * (deckW * 0.5 + 0.25), 0, pz);
      }
    }
  }

  for (const [cx, cz, sx, sz] of getCornerCoords(hw, hh, 2.5)) {
    // Stepped cobblestone corner planter with sculpted topiary shrubs
    const plX = cx - sx * 0.5;
    const plZ = cz + sz * 0.2;
    if (canPlace(plX, plZ, 1.25)) {
      pushSteppedPlinth(stoneCurbs, 2.3, 1.5, 0.24, 0.24, plX, plZ);
      pushCylinder(planterGreenery, 0.44, 0.54, 0.32, 8, plX - 0.42, 0.48, plZ);
      pushCylinder(planterGreenery, 0.22, 0.42, 0.36, 8, plX - 0.42, 0.8, plZ);
      pushCylinder(planterGreenery, 0.36, 0.46, 0.28, 8, plX + 0.45, 0.48, plZ);
      pushCylinder(planterGreenery, 0.14, 0.34, 0.34, 8, plX + 0.45, 0.76, plZ);
    }

    // Warm hearth brazier pedestals
    const hx = cx - sx * 1.7;
    const hz = cz - sz * 1.4;
    if (canPlace(hx, hz, 0.75)) {
      pushCylinder(hearthStands, 0.48, 0.62, 0.42, 8, hx, 0, hz);
      pushCylinder(hearthStands, 0.58, 0.42, 0.28, 8, hx, 0.42, hz);
      hearthEmbers.push(
        normalizeAndPlace(new THREE.DodecahedronGeometry(0.32, 0), {
          x: hx,
          y: 0.74,
          z: hz,
          sy: 0.65,
          clampGroundY: true,
        })
      );
      addAccentLight(group, `Wayfarer_HearthLight_${sx}_${sz}`, 0xff9f43, 1.6, 15, hx, 1.45, hz);
    }
  }

  commitMergedMesh(
    group,
    timberDecks,
    makeMat('Town_TimberPlanks', { color: 0x7a5132, roughness: 0.84, metalness: 0.04 }),
    'Town_TimberPlaza'
  );
  commitMergedMesh(
    group,
    stoneCurbs,
    makeMat('Town_StoneCurb', { color: 0x6b6760, roughness: 0.84, metalness: 0.06 }),
    'Town_StoneCurbSteps'
  );
  commitMergedMesh(
    group,
    planterGreenery,
    makeMat('Town_PlanterFoliage', { color: 0x355e39, roughness: 0.86, metalness: 0.02 }),
    'Town_PlanterFoliage'
  );
  commitMergedMesh(
    group,
    hearthStands,
    makeMat('Town_HearthIron', { color: 0x36312e, roughness: 0.55, metalness: 0.76 }),
    'Town_HearthBraziers'
  );
  commitMergedMesh(
    group,
    hearthEmbers,
    makeMat('Town_HearthEmbersMat', {
      color: 0xfb923c,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.9,
      roughness: 0.35,
    }),
    'Town_HearthEmbers',
    { castShadow: false }
  );
}

function buildUndercryptCave(
  group: THREE.Group,
  hw: number,
  hh: number,
  canPlace: ClearPathChecker
): void {
  const basalt: THREE.BufferGeometry[] = [];
  const stalactites: THREE.BufferGeometry[] = [];
  const pools: THREE.BufferGeometry[] = [];
  const poolCurbs: THREE.BufferGeometry[] = [];
  const crystals: THREE.BufferGeometry[] = [];

  for (const [cx, cz, sx, sz] of getCornerCoords(hw, hh, 2.2)) {
    // Stepped crypt masonry plinths + hexagonal basalt columns tucked along outer corners
    if (canPlace(cx, cz, 1.45)) {
      pushSteppedPlinth(basalt, 2.25, 2.25, 0.34, 0.34, cx, cz);
      pushCylinder(basalt, 0.56, 0.76, 1.95, 6, cx, 0.68, cz, 0, sx * 0.4);
      pushBox(basalt, 1.25, 0.2, 1.25, cx, 2.63, cz);
    }
    if (canPlace(cx - sx * 1.4, cz + sz * 0.6, 0.95)) {
      pushSteppedPlinth(basalt, 1.4, 1.4, 0.24, 0.24, cx - sx * 1.4, cz + sz * 0.6);
      pushCylinder(basalt, 0.38, 0.56, 1.75, 6, cx - sx * 1.4, 0.48, cz + sz * 0.6, 0, 0.3);
    }
    if (canPlace(cx + sx * 0.6, cz - sz * 1.4, 0.9)) {
      pushSteppedPlinth(basalt, 1.3, 1.3, 0.22, 0.22, cx + sx * 0.6, cz - sz * 1.4);
      pushCylinder(basalt, 0.34, 0.48, 1.35, 6, cx + sx * 0.6, 0.44, cz - sz * 1.4, 0, 1.1);
    }

    // Hanging ceiling stalactite spikes high along the outer perimeter (Y >= 3.0)
    for (let k = 0; k < 3; k++) {
      const stX = cx - sx * (0.4 + k * 1.15);
      const stZ = cz - sz * (0.6 + (k % 2) * 1.0);
      if (!canPlace(stX, stZ, 0.45)) continue;
      const stH = 1.4 + (k % 2) * 0.65;
      stalactites.push(
        normalizeAndPlace(new THREE.ConeGeometry(0.32 + k * 0.05, stH, 5), {
          x: stX,
          y: 5.1 - stH * 0.5,
          z: stZ,
          rx: Math.PI,
          ry: k * 0.9,
        })
      );
    }

    // Reflective shallow cavern water pool with flat beveled slate curb ring
    const poolX = sx * Math.min(6.4, Math.max(4.4, hw * 0.36));
    const poolZ = sz * Math.min(5.8, Math.max(4.2, hh * 0.34));
    const poolR = Math.max(1.85, Math.min(2.6, Math.min(hw, hh) * 0.18));
    pools.push(
      normalizeAndPlace(new THREE.CircleGeometry(poolR, 18), {
        x: poolX,
        y: 0.015,
        z: poolZ,
        rx: -Math.PI * 0.5,
      })
    );
    pushCylinder(poolCurbs, poolR + 0.18, poolR + 0.26, 0.012, 16, poolX, 0, poolZ);

    // Carved corner reliquary pedestal + glowing veil-fungi crystal cluster (tucked in outer perimeter)
    const crX = cx - sx * 1.35;
    const crZ = cz - sz * 1.35;
    if (canPlace(crX, crZ, 0.85)) {
      pushSteppedPlinth(basalt, 1.25, 1.25, 0.2, 0.2, crX, crZ);
      crystals.push(
        normalizeAndPlace(new THREE.ConeGeometry(0.22, 1.15, 5), {
          x: crX,
          y: 0.95,
          z: crZ,
          rz: sx * 0.2,
        }),
        normalizeAndPlace(new THREE.ConeGeometry(0.15, 0.82, 5), {
          x: crX - sx * 0.24,
          y: 0.8,
          z: crZ + sz * 0.18,
          rx: -sz * 0.22,
          rz: sx * 0.32,
        })
      );
      addAccentLight(group, `Cave_FungiLight_${sx}_${sz}`, 0x22d3ee, 1.4, 13, crX, 1.25, crZ);
    }
  }

  commitMergedMesh(
    group,
    basalt,
    makeMat('Cave_BasaltRock', { color: 0x4e596b, roughness: 0.82, metalness: 0.1 }),
    'Cave_BasaltColonnades'
  );
  commitMergedMesh(
    group,
    stalactites,
    makeMat('Cave_StalactiteStone', { color: 0x566478, roughness: 0.84, metalness: 0.08 }),
    'Cave_Stalactites'
  );
  commitMergedMesh(
    group,
    poolCurbs,
    makeMat('Cave_PoolCurbStone', { color: 0x5f6d82, roughness: 0.8, metalness: 0.08 }),
    'Cave_PoolCurbTrim',
    { castShadow: false }
  );
  commitMergedMesh(
    group,
    pools,
    makeMat('Cave_WaterPoolMat', {
      color: 0x0e3a46,
      roughness: 0.12,
      metalness: 0.35,
      transparent: true,
      opacity: 0.86,
    }),
    'Cave_WaterPools',
    { castShadow: false }
  );
  commitMergedMesh(
    group,
    crystals,
    makeMat('Cave_VeilFungiMat', {
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.6,
      roughness: 0.22,
      metalness: 0.1,
    }),
    'Cave_CrystalClusters',
    { castShadow: false }
  );
}

function buildGothicKeep(
  group: THREE.Group,
  hw: number,
  hh: number,
  canPlace: ClearPathChecker
): void {
  const dais: THREE.BufferGeometry[] = [];
  const carpet: THREE.BufferGeometry[] = [];
  const carpetTrim: THREE.BufferGeometry[] = [];
  const buttresses: THREE.BufferGeometry[] = [];
  const sconces: THREE.BufferGeometry[] = [];

  // Crimson wool runner carpet strip along central nave (flat, walkable, clear of doorways)
  const runnerLen = Math.max(6, (hh - 3.6) * 2);
  pushBox(carpet, 2.5, 0.022, runnerLen, 0, 0, 0);
  pushBox(carpetTrim, 0.12, 0.028, runnerLen, -1.28, 0, 0);
  pushBox(carpetTrim, 0.12, 0.028, runnerLen, 1.28, 0, 0);

  // Flanking gothic stone altar/nave dais steps (offset from center spawn & north exit)
  const daisZ = -Math.max(4.5, hh * 0.54);
  for (const sx of [-1, 1]) {
    const dx = sx * Math.max(4.6, hw * 0.42);
    if (canPlace(dx, daisZ, 1.75)) {
      pushBox(dais, 3.2, 0.16, 2.2, dx, 0, daisZ);
      pushBox(dais, 2.4, 0.16, 1.5, dx, 0.16, daisZ - 0.15);
      pushBox(dais, 1.15, 0.78, 0.78, dx, 0.32, daisZ - 0.25);
      pushBox(dais, 1.28, 0.12, 0.9, dx, 1.1, daisZ - 0.25);
    }
  }

  // Carved corner buttress plinths + chamfered piers + stone brazier urns
  for (const [cx, cz, sx, sz] of getCornerCoords(hw, hh, 2.2)) {
    if (canPlace(cx, cz, 1.15)) {
      pushSteppedPlinth(buttresses, 2.0, 2.0, 0.36, 0.3, cx, cz);
      pushChamferedPier(buttresses, 1.0, 2.1, cx, cz);
    }

    const flX = cx - sx * 1.15;
    const flZ = cz - sz * 1.15;
    if (canPlace(flX, flZ, 0.65)) {
      pushSteppedPlinth(buttresses, 0.95, 0.95, 0.2, 0.2, flX, flZ);
      pushUrnOrBrazier(buttresses, 0.34, 0.4, flX, flZ);
      sconces.push(
        normalizeAndPlace(new THREE.OctahedronGeometry(0.2, 0), {
          x: flX,
          y: 1.14,
          z: flZ,
        })
      );
      addAccentLight(group, `Keep_SconceLight_${sx}_${sz}`, 0xffaa44, 1.5, 14, flX, 1.55, flZ);
    }
  }

  commitMergedMesh(
    group,
    dais,
    makeMat('Keep_AltarStone', { color: 0x556175, roughness: 0.8, metalness: 0.1 }),
    'Keep_SteppedDais'
  );
  commitMergedMesh(
    group,
    carpet,
    makeMat('Keep_FabricWoolRed', { color: 0x882222, roughness: 0.9, metalness: 0.02 }),
    'Keep_CrimsonCarpetRunner',
    { castShadow: false }
  );
  commitMergedMesh(
    group,
    carpetTrim,
    makeMat('Keep_CarpetGoldTrimMat', { color: 0xd4af37, roughness: 0.34, metalness: 0.82 }),
    'Keep_CarpetGoldTrim',
    { castShadow: false }
  );
  commitMergedMesh(
    group,
    buttresses,
    makeMat('Keep_ButtressStone', { color: 0x4e596b, roughness: 0.82, metalness: 0.08 }),
    'Keep_CornerButtressPlinths'
  );
  commitMergedMesh(
    group,
    sconces,
    makeMat('Keep_SconceFlameMat', {
      color: 0xfdba74,
      emissive: 0xf97316,
      emissiveIntensity: 1.85,
      roughness: 0.3,
    }),
    'Keep_SconceFlames',
    { castShadow: false }
  );
}

function buildArcaneGarden(
  group: THREE.Group,
  hw: number,
  hh: number,
  canPlace: ClearPathChecker
): void {
  const planters: THREE.BufferGeometry[] = [];
  const hedges: THREE.BufferGeometry[] = [];
  const lanternPosts: THREE.BufferGeometry[] = [];
  const lanternOrbs: THREE.BufferGeometry[] = [];
  const steppingStones: THREE.BufferGeometry[] = [];

  for (const [cx, cz, sx, sz] of getCornerCoords(hw, hh, 2.6)) {
    // Beveled stone corner planter frames + carved urn finials
    if (canPlace(cx, cz - sz * 1.15, 1.45)) {
      pushSteppedPlinth(planters, 2.8, 0.56, 0.24, 0.2, cx, cz - sz * 1.15);
    }
    if (canPlace(cx - sx * 1.25, cz, 1.4)) {
      pushSteppedPlinth(planters, 0.56, 2.6, 0.24, 0.2, cx - sx * 1.25, cz);
    }
    if (canPlace(cx, cz, 1.3)) {
      pushSteppedPlinth(planters, 2.3, 2.0, 0.22, 0.18, cx, cz);
      // Sculpted tiered boxwood hedge + tapered cypress topiary
      pushBox(hedges, 1.65, 0.42, 1.35, cx, 0.4, cz);
      pushBox(hedges, 1.15, 0.36, 0.95, cx, 0.82, cz);
      pushCylinder(hedges, 0.14, 0.36, 0.85, 8, cx + sx * 0.25, 1.18, cz + sz * 0.15);
    }
    if (canPlace(cx - sx * 1.35, cz + sz * 0.6, 0.8)) {
      pushSteppedPlinth(planters, 1.15, 1.15, 0.2, 0.16, cx - sx * 1.35, cz + sz * 0.6);
      pushUrnOrBrazier(planters, 0.3, 0.36, cx - sx * 1.35, cz + sz * 0.6);
    }

    // Starlight garden lantern standard
    const lx = cx - sx * 1.5;
    const lz = cz - sz * 1.4;
    if (canPlace(lx, lz, 0.45)) {
      pushLanternStandard(lanternPosts, lanternOrbs, lx, lz, 2.4, 'pagoda');
      addAccentLight(group, `Garden_Starlight_${sx}_${sz}`, 0x2dd4bf, 1.3, 13, lx, 2.2, lz);
    }

    // Mossy stepping stones curving inward along corners (flat, walkable)
    const st1X = sx * (hw * 0.36);
    const st1Z = sz * (hh * 0.44);
    if (canPlace(st1X, st1Z, 0.5)) {
      pushCylinder(steppingStones, 0.46, 0.5, 0.04, 8, st1X, 0, st1Z);
    }
    const st2X = sx * (hw * 0.44);
    const st2Z = sz * (hh * 0.32);
    if (canPlace(st2X, st2Z, 0.45)) {
      pushCylinder(steppingStones, 0.38, 0.42, 0.04, 8, st2X, 0, st2Z);
    }
  }

  commitMergedMesh(
    group,
    planters,
    makeMat('Garden_MossyStone', { color: 0x546658, roughness: 0.82, metalness: 0.05 }),
    'Garden_MossyPlanters'
  );
  commitMergedMesh(
    group,
    hedges,
    makeMat('Garden_HedgeFoliage', { color: 0x2e6043, roughness: 0.86, metalness: 0.02 }),
    'Garden_HedgeTerraces'
  );
  commitMergedMesh(
    group,
    lanternPosts,
    makeMat('Garden_IronPost', { color: 0x2d3744, roughness: 0.5, metalness: 0.72 }),
    'Garden_LanternPosts'
  );
  commitMergedMesh(
    group,
    lanternOrbs,
    makeMat('Garden_StarlightMat', {
      color: 0x99f6e4,
      emissive: 0x2dd4bf,
      emissiveIntensity: 1.7,
      roughness: 0.2,
    }),
    'Garden_StarlightLanterns',
    { castShadow: false }
  );
  commitMergedMesh(
    group,
    steppingStones,
    makeMat('Garden_SteppingStoneMat', { color: 0x647769, roughness: 0.82, metalness: 0.05 }),
    'Garden_SteppingStones',
    { castShadow: false }
  );
}

function buildObservatoryVoid(
  group: THREE.Group,
  hw: number,
  hh: number,
  canPlace: ClearPathChecker
): void {
  const marbleRing: THREE.BufferGeometry[] = [];
  const brassRims: THREE.BufferGeometry[] = [];
  const obsidianPlinths: THREE.BufferGeometry[] = [];
  const riftShards: THREE.BufferGeometry[] = [];
  const astralNodes: THREE.BufferGeometry[] = [];

  // Stepped marble astral platform ring segments (placed diagonally to keep doorways & (0,0,4) clear)
  const ringRadius = Math.max(4.8, Math.min(hw, hh) * 0.42);
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const diagX = sx * ringRadius * 0.707;
    const diagZ = sz * ringRadius * 0.707;
    const rotY = Math.atan2(sx, sz);

    if (canPlace(diagX, diagZ, 1.35)) {
      pushBox(marbleRing, 3.4, 0.09, 1.35, diagX, 0, diagZ, rotY);
      pushBox(marbleRing, 2.5, 0.07, 0.95, diagX, 0.09, diagZ, rotY);
      pushBox(brassRims, 3.48, 0.05, 0.14, diagX, 0.09, diagZ, rotY);
      pushCylinder(astralNodes, 0.32, 0.36, 0.035, 8, diagX, 0.16, diagZ);
    }

    const astX = diagX * 1.32;
    const astZ = diagZ * 1.32;
    if (canPlace(astX, astZ, 0.75)) {
      pushSteppedPlinth(obsidianPlinths, 1.05, 1.05, 0.2, 0.2, astX, astZ);
      pushCylinder(obsidianPlinths, 0.28, 0.36, 0.42, 8, astX, 0.4, astZ);
      pushCylinder(brassRims, 0.34, 0.34, 0.06, 12, astX, 0.78, astZ);
      riftShards.push(
        normalizeAndPlace(new THREE.OctahedronGeometry(0.28, 0), {
          x: astX,
          y: 1.52,
          z: astZ,
          rx: 0.16 * sz,
          ry: 0.5,
          rz: -0.14 * sx,
          sx: 0.65,
          sy: 1.45,
          sz: 0.65,
        })
      );
    }
  }

  // Corner slate-obsidian pedestals + brass meridian collars + hovering amethyst rift shards
  for (const [cx, cz, sx, sz] of getCornerCoords(hw, hh, 2.6)) {
    if (!canPlace(cx, cz, 1.05)) continue;
    pushSteppedPlinth(obsidianPlinths, 1.75, 1.75, 0.26, 0.24, cx, cz);
    pushCylinder(obsidianPlinths, 0.48, 0.64, 0.85, 8, cx, 0.5, cz);
    pushBox(obsidianPlinths, 1.15, 0.14, 1.15, cx, 1.35, cz);
    pushCylinder(brassRims, 0.62, 0.62, 0.09, 12, cx, 0.5, cz);
    pushCylinder(brassRims, 0.46, 0.46, 0.08, 12, cx, 1.28, cz);

    // Floating amethyst rift shard hovering above the outer corner pedestal
    riftShards.push(
      normalizeAndPlace(new THREE.OctahedronGeometry(0.42, 0), {
        x: cx,
        y: 2.35,
        z: cz,
        rx: 0.18 * sz,
        ry: 0.6,
        rz: -0.15 * sx,
        sx: 0.72,
        sy: 1.65,
        sz: 0.72,
      })
    );
    addAccentLight(group, `Void_RiftLight_${sx}_${sz}`, 0xa855f7, 1.4, 14, cx, 2.4, cz);
  }

  commitMergedMesh(
    group,
    marbleRing,
    makeMat('Void_AstralMarble', { color: 0x708096, roughness: 0.36, metalness: 0.22 }),
    'Void_AstralPlatformRing',
    { castShadow: false }
  );
  commitMergedMesh(
    group,
    brassRims,
    makeMat('Void_BrassMeridian', { color: 0xd4af37, roughness: 0.28, metalness: 0.88 }),
    'Void_BrassMeridianRims'
  );
  commitMergedMesh(
    group,
    obsidianPlinths,
    makeMat('Void_ObsidianMat', { color: 0x3d445c, roughness: 0.55, metalness: 0.35 }),
    'Void_ObsidianBases'
  );
  commitMergedMesh(
    group,
    riftShards,
    makeMat('Void_AmethystRiftMat', {
      color: 0xc084fc,
      emissive: 0x9333ea,
      emissiveIntensity: 1.5,
      roughness: 0.18,
      metalness: 0.4,
    }),
    'Void_RiftShards',
    { dynamic: true }
  );
  commitMergedMesh(
    group,
    astralNodes,
    makeMat('Void_AstralNodeMat', {
      color: 0x818cf8,
      emissive: 0x6366f1,
      emissiveIntensity: 1.15,
      roughness: 0.3,
    }),
    'Void_AstralRunes',
    { castShadow: false }
  );
}

/**
 * Builds spatial, grounded biome architecture tailored to `sceneId` while
 * keeping total mesh count under 12 and leaving center spawn `(0,0,4)` and
 * cardinal doorways (`[0,±hh]`, `[±hw,0]`) unobstructed.
 */
export function buildBiomeDressing(
  sceneId: string,
  halfWidth: number,
  halfHeight: number,
  exitsOverride?: readonly Pick<DoorDef, 'x' | 'z'>[]
): THREE.Group {
  const biome = getBiomeForScene(sceneId);
  const hw = Math.max(8, Number.isFinite(halfWidth) ? halfWidth : 13);
  const hh = Math.max(8, Number.isFinite(halfHeight) ? halfHeight : 13);
  const exitsForRoom = exitsOverride ?? FORTRESS_EXITS[sceneId] ?? [];
  const canPlace = createClearPathChecker(exitsForRoom, hw, hh);

  const group = new THREE.Group();
  group.name = `BiomeDressing_${sceneId}_${biome}`;
  group.userData.biome = biome;
  group.userData.sceneId = sceneId;

  switch (biome) {
    case 'crag_courtyard':
      buildCragCourtyard(group, hw, hh, canPlace);
      break;
    case 'wayfarer_town':
      buildWayfarerTown(group, hw, hh, canPlace);
      break;
    case 'undercrypt_cave':
      buildUndercryptCave(group, hw, hh, canPlace);
      break;
    case 'gothic_keep':
      buildGothicKeep(group, hw, hh, canPlace);
      break;
    case 'arcane_garden':
      buildArcaneGarden(group, hw, hh, canPlace);
      break;
    case 'observatory_void':
      buildObservatoryVoid(group, hw, hh, canPlace);
      break;
  }

  return group;
}
