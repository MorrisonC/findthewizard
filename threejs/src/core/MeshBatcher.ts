import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface BatchResult {
  mergedGroups: number;
  removedMeshes: number;
  createdMeshes: number;
}

export interface BatchStaticOptions {
  skipNamePattern?: RegExp;
  maxTrianglesPerBatch?: number;
  minMeshesToBatch?: number;
}

export const DEFAULT_SKIP_NAME_PATTERN =
  /^(enemy_|npc_|door_|exit_|Jester_Orb_|Orrery_|MZ1Trail_|telegraph|ring|beam|portal|gate|flame|torch|lever|plaque|orb|pickup|shard)/i;

const DEFAULT_MAX_TRIANGLES_PER_BATCH = 65_536;
const DEFAULT_MIN_MESHES_TO_BATCH = 2;

const BLOCKED_USER_DATA_KEYS = [
  'dynamic',
  'noBatch',
  'interactive',
  'npcId',
  'puzzleId',
  'enemyId',
  'doorId',
  'isExit',
] as const;

type MaterialWithCommonProps = THREE.Material & {
  color?: THREE.Color;
  emissive?: THREE.Color;
  emissiveIntensity?: number;
  roughness?: number;
  metalness?: number;
  map?: THREE.Texture | null;
  normalMap?: THREE.Texture | null;
  roughnessMap?: THREE.Texture | null;
  metalnessMap?: THREE.Texture | null;
  emissiveMap?: THREE.Texture | null;
  alphaMap?: THREE.Texture | null;
  aoMap?: THREE.Texture | null;
  bumpMap?: THREE.Texture | null;
  envMap?: THREE.Texture | null;
  flatShading?: boolean;
  wireframe?: boolean;
};

function fmtNum(value: number | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';
  const normalized = Object.is(value, -0) ? 0 : value;
  return normalized.toFixed(4);
}

function fmtColor(color: THREE.Color | undefined): string {
  return color instanceof THREE.Color ? color.getHexString() : '';
}

function fmtTex(tex: THREE.Texture | null | undefined): string {
  return tex ? tex.uuid : '';
}

/**
 * Computes a deterministic batching key from a material's visual properties and
 * texture UUIDs so cloned per-mesh materials with identical appearance merge
 * into the same draw call.
 */
export function materialBatchKey(material: THREE.Material): string {
  const m = material as MaterialWithCommonProps;
  return [
    `t=${m.type}`,
    `n=${m.name ?? ''}`,
    `c=${fmtColor(m.color)}`,
    `e=${fmtColor(m.emissive)}`,
    `ei=${fmtNum(m.emissiveIntensity)}`,
    `r=${fmtNum(m.roughness)}`,
    `m=${fmtNum(m.metalness)}`,
    `o=${fmtNum(m.opacity)}`,
    `tr=${m.transparent ? 1 : 0}`,
    `s=${m.side}`,
    `at=${fmtNum(m.alphaTest)}`,
    `bl=${m.blending}`,
    `dw=${m.depthWrite ? 1 : 0}`,
    `dt=${m.depthTest ? 1 : 0}`,
    `vc=${m.vertexColors ? 1 : 0}`,
    `fs=${m.flatShading ? 1 : 0}`,
    `wf=${m.wireframe ? 1 : 0}`,
    `map=${fmtTex(m.map)}`,
    `nmap=${fmtTex(m.normalMap)}`,
    `rmap=${fmtTex(m.roughnessMap)}`,
    `mmap=${fmtTex(m.metalnessMap)}`,
    `emap=${fmtTex(m.emissiveMap)}`,
    `amap=${fmtTex(m.alphaMap)}`,
    `aomap=${fmtTex(m.aoMap)}`,
    `bmap=${fmtTex(m.bumpMap)}`,
    `env=${fmtTex(m.envMap)}`,
  ].join('|');
}

function deinterleaveAttribute(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute
): THREE.BufferAttribute {
  if (!('isInterleavedBufferAttribute' in attr) || !attr.isInterleavedBufferAttribute) {
    return attr as THREE.BufferAttribute;
  }

  const count = attr.count;
  const itemSize = attr.itemSize;
  const data = new Float32Array(count * itemSize);

  for (let i = 0; i < count; i++) {
    const base = i * itemSize;
    if (itemSize >= 1) data[base] = attr.getX(i);
    if (itemSize >= 2) data[base + 1] = attr.getY(i);
    if (itemSize >= 3) data[base + 2] = attr.getZ(i);
    if (itemSize >= 4) data[base + 3] = attr.getW(i);
  }

  return new THREE.BufferAttribute(data, itemSize, attr.normalized);
}

function reverseTriangleWinding(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  if (!pos) return;
  const vertexCount = pos.count;

  for (const attrName of Object.keys(geo.attributes)) {
    const attr = geo.getAttribute(attrName) as THREE.BufferAttribute;
    const itemSize = attr.itemSize;
    const arr = attr.array as Float32Array | Int32Array | Uint32Array | Uint16Array | Int16Array | Uint8Array | Int8Array;

    for (let i = 0; i + 2 < vertexCount; i += 3) {
      const idx1 = (i + 1) * itemSize;
      const idx2 = (i + 2) * itemSize;
      for (let k = 0; k < itemSize; k++) {
        const tmp = arr[idx1 + k];
        arr[idx1 + k] = arr[idx2 + k];
        arr[idx2 + k] = tmp;
      }
    }
    attr.needsUpdate = true;
  }
}

function attributeSignature(geo: THREE.BufferGeometry): string {
  return Object.keys(geo.attributes)
    .sort()
    .map((name) => {
      const attr = geo.getAttribute(name);
      const ctorName = attr.array ? attr.array.constructor.name : 'unknown';
      return `${name}:${attr.itemSize}:${attr.normalized ? 1 : 0}:${ctorName}`;
    })
    .join(',');
}

function triangleCount(geo: THREE.BufferGeometry): number {
  const pos = geo.getAttribute('position');
  if (!pos) return 0;
  return Math.floor(pos.count / 3);
}

/**
 * Clones a geometry, converts indexed geometry to non-indexed, de-interleaves
 * attributes, strips morphTargets and skinning attributes, applies `worldMatrix`,
 * preserves outward winding under negative-determinant transforms, and ensures
 * `position` and `normal` attributes exist. Returns `null` if invalid or empty.
 */
export function normalizeGeometryForMerge(
  geo: THREE.BufferGeometry,
  worldMatrix: THREE.Matrix4
): THREE.BufferGeometry | null {
  if (!geo) return null;
  const srcPos = geo.getAttribute('position');
  if (!srcPos || srcPos.count === 0) return null;
  if (geo.index && geo.index.count < 3) return null;
  if (!geo.index && srcPos.count < 3) return null;

  const normalized = geo.index ? geo.toNonIndexed() : geo.clone();

  // Strip morph targets, skinning attributes, and sub-groups
  normalized.morphAttributes = {};
  normalized.morphTargetsRelative = false;
  normalized.deleteAttribute('skinIndex');
  normalized.deleteAttribute('skinWeight');
  normalized.clearGroups();

  // Ensure every attribute is a plain BufferAttribute (mergeGeometries rejects interleaved)
  for (const name of Object.keys(normalized.attributes)) {
    const attr = normalized.getAttribute(name);
    if ('isInterleavedBufferAttribute' in attr && attr.isInterleavedBufferAttribute) {
      normalized.setAttribute(name, deinterleaveAttribute(attr));
    }
  }

  const pos = normalized.getAttribute('position');
  if (!pos || pos.count < 3 || pos.itemSize !== 3) {
    normalized.dispose();
    return null;
  }

  normalized.applyMatrix4(worldMatrix);

  if (worldMatrix.determinant() < 0) {
    reverseTriangleWinding(normalized);
  }

  if (!normalized.getAttribute('normal')) {
    normalized.computeVertexNormals();
  }

  return normalized;
}

function sliceNonIndexedGeometry(
  geo: THREE.BufferGeometry,
  start: number,
  count: number
): THREE.BufferGeometry | null {
  const pos = geo.getAttribute('position');
  if (!pos) return null;

  const clampedStart = Math.max(0, start);
  const clampedEnd = Math.min(pos.count, clampedStart + (Number.isFinite(count) ? count : pos.count));
  const sliceCount = clampedEnd - clampedStart;
  if (sliceCount < 3) return null;

  const sliced = new THREE.BufferGeometry();
  for (const name of Object.keys(geo.attributes)) {
    const attr = geo.getAttribute(name) as THREE.BufferAttribute;
    const itemSize = attr.itemSize;
    const srcArr = attr.array as ArrayLike<number> & { slice: (s: number, e: number) => THREE.TypedArray };
    const subArr = srcArr.slice(clampedStart * itemSize, clampedEnd * itemSize);
    sliced.setAttribute(name, new THREE.BufferAttribute(subArr, itemSize, attr.normalized));
  }
  return sliced;
}

function hasBlockedUserData(obj: THREE.Object3D): boolean {
  const ud = obj.userData;
  if (!ud) return false;
  for (const key of BLOCKED_USER_DATA_KEYS) {
    if (ud[key]) return true;
  }
  return false;
}

function isMeshEligibleForStaticBatch(
  mesh: THREE.Mesh,
  root: THREE.Object3D,
  skipNamePattern: RegExp
): boolean {
  if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) return false;
  if ((mesh as THREE.InstancedMesh).isInstancedMesh) return false;
  if (!mesh.geometry || !mesh.material) return false;

  // Multi-material meshes with >1 material are conservatively skipped
  if (Array.isArray(mesh.material) && mesh.material.length !== 1) return false;

  // Walk up to root checking visibility, userData flags, and skipNamePattern
  let cur: THREE.Object3D | null = mesh;
  while (cur) {
    if (!cur.visible) return false;
    if (hasBlockedUserData(cur)) return false;
    if (cur !== root && cur.name && skipNamePattern.test(cur.name)) return false;
    if (cur === root) break;
    cur = cur.parent;
  }

  return true;
}

function pruneEmptyAncestors(startParent: THREE.Object3D | null, root: THREE.Object3D): void {
  let cur = startParent;
  while (cur && cur !== root) {
    if (cur.children.length > 0 || hasBlockedUserData(cur)) break;
    const nextParent = cur.parent;
    nextParent?.remove(cur);
    cur = nextParent;
  }
}

function collectLiveResources(root: THREE.Object3D): {
  geos: Set<THREE.BufferGeometry>;
  mats: Set<THREE.Material>;
} {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((node) => {
    const withGeo = node as { geometry?: THREE.BufferGeometry };
    if (withGeo.geometry && typeof withGeo.geometry.dispose === 'function') {
      geos.add(withGeo.geometry);
    }
    const withMat = node as { material?: THREE.Material | THREE.Material[] };
    if (withMat.material) {
      const list = Array.isArray(withMat.material) ? withMat.material : [withMat.material];
      for (const m of list) {
        if (m && typeof m.dispose === 'function') mats.add(m);
      }
    }
  });
  return { geos, mats };
}

function disposeReplacedResources(
  root: THREE.Object3D,
  replacedGeos: Set<THREE.BufferGeometry>,
  replacedMats: Set<THREE.Material>
): void {
  const live = collectLiveResources(root);
  for (const geo of replacedGeos) {
    if (!live.geos.has(geo) && !geo.userData?.sharedResource) {
      geo.dispose();
    }
  }
  for (const mat of replacedMats) {
    if (!live.mats.has(mat) && !mat.userData?.sharedResource) {
      mat.dispose();
    }
  }
}

interface SubtreeBucket {
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  renderOrder: number;
  geos: THREE.BufferGeometry[];
  sourceMeshes: Set<THREE.Mesh>;
}

/**
 * Merges all static, visible meshes under subtrees whose `node.name` matches
 * `pattern` into batched meshes attached to `root`, grouped by material visual
 * properties, shadow flags, and geometry attribute signature.
 */
export function mergeStaticSubtrees(root: THREE.Object3D, pattern: RegExp): BatchResult {
  root.updateWorldMatrix(true, true);
  const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();

  // Collect top-most matching subtrees so nested matches are not processed twice
  const targets: THREE.Object3D[] = [];
  const collectTargets = (node: THREE.Object3D): void => {
    if (node !== root && pattern.test(node.name)) {
      targets.push(node);
      return;
    }
    for (const child of node.children) {
      collectTargets(child);
    }
  };
  collectTargets(root);

  if (targets.length === 0) {
    return { mergedGroups: 0, removedMeshes: 0, createdMeshes: 0 };
  }

  const buckets = new Map<string, SubtreeBucket>();
  const localMatrix = new THREE.Matrix4();

  for (const target of targets) {
    target.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      if ((node as THREE.SkinnedMesh).isSkinnedMesh) return;
      if ((node as THREE.InstancedMesh).isInstancedMesh) return;

      // Ensure mesh and ancestors within target are visible
      let cur: THREE.Object3D | null = node;
      while (cur) {
        if (!cur.visible) return;
        if (cur === root) break;
        cur = cur.parent;
      }

      if (!node.geometry || !node.material) return;

      localMatrix.multiplyMatrices(rootInverse, node.matrixWorld);
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      if (mats.length === 0) return;

      if (mats.length === 1 || node.geometry.groups.length === 0) {
        const mat = mats[0];
        if (!mat) return;
        const normalized = normalizeGeometryForMerge(node.geometry, localMatrix);
        if (!normalized) return;

        const key = `${materialBatchKey(mat)}::cs=${node.castShadow ? 1 : 0}::rs=${node.receiveShadow ? 1 : 0}::ro=${node.renderOrder}::attr=${attributeSignature(normalized)}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            material: mat,
            castShadow: node.castShadow,
            receiveShadow: node.receiveShadow,
            renderOrder: node.renderOrder,
            geos: [],
            sourceMeshes: new Set(),
          };
          buckets.set(key, bucket);
        }
        bucket.geos.push(normalized);
        bucket.sourceMeshes.add(node);
      } else {
        // Multi-material mesh with geometry groups: normalize once and slice per group
        const fullNormalized = normalizeGeometryForMerge(node.geometry, localMatrix);
        if (!fullNormalized) return;

        for (const group of node.geometry.groups) {
          const mat = mats[group.materialIndex ?? 0];
          if (!mat) continue;
          const sliced = sliceNonIndexedGeometry(fullNormalized, group.start, group.count);
          if (!sliced) continue;

          const key = `${materialBatchKey(mat)}::cs=${node.castShadow ? 1 : 0}::rs=${node.receiveShadow ? 1 : 0}::ro=${node.renderOrder}::attr=${attributeSignature(sliced)}`;
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = {
              material: mat,
              castShadow: node.castShadow,
              receiveShadow: node.receiveShadow,
              renderOrder: node.renderOrder,
              geos: [],
              sourceMeshes: new Set(),
            };
            buckets.set(key, bucket);
          }
          bucket.geos.push(sliced);
          bucket.sourceMeshes.add(node);
        }

        fullNormalized.dispose();
      }
    });
  }

  let mergedGroups = 0;
  let createdMeshes = 0;
  const removedMeshSet = new Set<THREE.Mesh>();
  const replacedGeos = new Set<THREE.BufferGeometry>();
  const replacedMats = new Set<THREE.Material>();

  for (const bucket of buckets.values()) {
    const merged = mergeGeometries(bucket.geos, false);
    for (const g of bucket.geos) g.dispose();
    if (!merged) continue;

    merged.computeBoundingBox();
    merged.computeBoundingSphere();

    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.name = `MergedStatic_${bucket.material.name || createdMeshes}`;
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    mesh.renderOrder = bucket.renderOrder;
    mesh.userData.batchedStatic = true;
    root.add(mesh);

    mergedGroups++;
    createdMeshes++;

    for (const src of bucket.sourceMeshes) {
      removedMeshSet.add(src);
      replacedGeos.add(src.geometry);
      const srcMats = Array.isArray(src.material) ? src.material : [src.material];
      for (const m of srcMats) {
        if (m) replacedMats.add(m);
      }
    }
  }

  for (const src of removedMeshSet) {
    const parent = src.parent;
    parent?.remove(src);
    pruneEmptyAncestors(parent, root);
  }

  // Also prune target subtrees if they are now empty
  for (const target of targets) {
    if (target.children.length === 0 && target.parent) {
      const parent = target.parent;
      parent.remove(target);
      pruneEmptyAncestors(parent, root);
    }
  }

  disposeReplacedResources(root, replacedGeos, replacedMats);

  return {
    mergedGroups,
    removedMeshes: removedMeshSet.size,
    createdMeshes,
  };
}

interface StaticEntry {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  triangles: number;
}

interface StaticBucket {
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
  renderOrder: number;
  entries: StaticEntry[];
}

/**
 * Conservatively batches static, non-skinned, non-instanced, visible `THREE.Mesh`
 * nodes inside `root` into draw-call-minimized `BatchedStatic_<index>` meshes
 * attached directly to `root`, preserving world transforms, shadow flags, and
 * skipping dynamic/interactive/special nodes.
 */
export function batchStaticRoomMeshes(
  root: THREE.Object3D,
  options?: BatchStaticOptions
): BatchResult {
  const skipNamePattern = options?.skipNamePattern ?? DEFAULT_SKIP_NAME_PATTERN;
  const maxTrianglesPerBatch = Math.max(1, options?.maxTrianglesPerBatch ?? DEFAULT_MAX_TRIANGLES_PER_BATCH);
  const minMeshesToBatch = Math.max(2, options?.minMeshesToBatch ?? DEFAULT_MIN_MESHES_TO_BATCH);

  root.updateWorldMatrix(true, true);
  const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const localMatrix = new THREE.Matrix4();

  const buckets = new Map<string, StaticBucket>();

  // Snapshot eligible meshes before mutating the hierarchy
  const candidateMeshes: THREE.Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof THREE.Mesh && isMeshEligibleForStaticBatch(node, root, skipNamePattern)) {
      candidateMeshes.push(node);
    }
  });

  for (const mesh of candidateMeshes) {
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!mat) continue;

    localMatrix.multiplyMatrices(rootInverse, mesh.matrixWorld);
    const normalized = normalizeGeometryForMerge(mesh.geometry, localMatrix);
    if (!normalized) continue;

    const key = [
      materialBatchKey(mat),
      `cs=${mesh.castShadow ? 1 : 0}`,
      `rs=${mesh.receiveShadow ? 1 : 0}`,
      `ro=${mesh.renderOrder}`,
      `attr=${attributeSignature(normalized)}`,
    ].join('::');

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: mat,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        renderOrder: mesh.renderOrder,
        entries: [],
      };
      buckets.set(key, bucket);
    }

    bucket.entries.push({
      mesh,
      geo: normalized,
      triangles: triangleCount(normalized),
    });
  }

  let mergedGroups = 0;
  let removedMeshes = 0;
  let createdMeshes = 0;
  const replacedGeos = new Set<THREE.BufferGeometry>();
  const replacedMats = new Set<THREE.Material>();

  for (const bucket of buckets.values()) {
    if (bucket.entries.length < minMeshesToBatch) {
      for (const entry of bucket.entries) entry.geo.dispose();
      continue;
    }

    // Partition entries into triangle-bounded chunks
    const chunks: StaticEntry[][] = [];
    let currentChunk: StaticEntry[] = [];
    let currentTris = 0;

    for (const entry of bucket.entries) {
      if (currentChunk.length > 0 && currentTris + entry.triangles > maxTrianglesPerBatch) {
        chunks.push(currentChunk);
        currentChunk = [];
        currentTris = 0;
      }
      currentChunk.push(entry);
      currentTris += entry.triangles;
    }
    if (currentChunk.length > 0) {
      chunks.push(currentChunk);
    }

    for (const chunk of chunks) {
      if (chunk.length < minMeshesToBatch) {
        for (const entry of chunk) entry.geo.dispose();
        continue;
      }

      const geos = chunk.map((e) => e.geo);
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;

      merged.computeBoundingBox();
      merged.computeBoundingSphere();

      const batchedMesh = new THREE.Mesh(merged, bucket.material);
      batchedMesh.name = `BatchedStatic_${createdMeshes}`;
      batchedMesh.castShadow = bucket.castShadow;
      batchedMesh.receiveShadow = bucket.receiveShadow;
      batchedMesh.renderOrder = bucket.renderOrder;
      batchedMesh.userData.batchedStatic = true;
      root.add(batchedMesh);

      mergedGroups++;
      createdMeshes++;

      for (const entry of chunk) {
        const parent = entry.mesh.parent;
        parent?.remove(entry.mesh);
        pruneEmptyAncestors(parent, root);
        replacedGeos.add(entry.mesh.geometry);
        const entryMat = Array.isArray(entry.mesh.material) ? entry.mesh.material[0] : entry.mesh.material;
        if (entryMat) replacedMats.add(entryMat);
        removedMeshes++;
      }
    }
  }

  disposeReplacedResources(root, replacedGeos, replacedMats);

  return { mergedGroups, removedMeshes, createdMeshes };
}

/**
 * Safely disposes unique geometries and materials under `root` unless marked
 * with `userData.sharedResource`.
 */
export function disposeObject3D(root: THREE.Object3D): { geometries: number; materials: number } {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  root.traverse((node) => {
    const withGeo = node as { geometry?: THREE.BufferGeometry };
    if (withGeo.geometry && typeof withGeo.geometry.dispose === 'function') {
      const geo = withGeo.geometry;
      if (!geo.userData?.sharedResource && !disposedGeos.has(geo)) {
        geo.dispose();
        disposedGeos.add(geo);
      }
    }

    const withMat = node as { material?: THREE.Material | THREE.Material[] };
    if (withMat.material) {
      const mats = Array.isArray(withMat.material) ? withMat.material : [withMat.material];
      for (const mat of mats) {
        if (mat && typeof mat.dispose === 'function' && !mat.userData?.sharedResource && !disposedMats.has(mat)) {
          mat.dispose();
          disposedMats.add(mat);
        }
      }
    }
  });

  return {
    geometries: disposedGeos.size,
    materials: disposedMats.size,
  };
}
