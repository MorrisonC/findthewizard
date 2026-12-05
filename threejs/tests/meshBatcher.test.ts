import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import {
  materialBatchKey,
  normalizeGeometryForMerge,
  mergeStaticSubtrees,
  batchStaticRoomMeshes,
  disposeObject3D,
} from '../src/core/MeshBatcher';
import { RoomSceneBuilder } from '../src/systems/RoomSceneBuilder';

function countMeshes(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) count++;
  });
  return count;
}

function countTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      const geo = node.geometry;
      if (geo.index) {
        tris += Math.floor(geo.index.count / 3);
      } else {
        const pos = geo.getAttribute('position');
        if (pos) tris += Math.floor(pos.count / 3);
      }
    }
  });
  return tris;
}

function computeWorldVertexBounds(root: THREE.Object3D): THREE.Box3 {
  root.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3();
  const v = new THREE.Vector3();
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      const pos = node.geometry.getAttribute('position');
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld);
        bounds.expandByPoint(v);
      }
    }
  });
  return bounds;
}

describe('MeshBatcher', () => {
  it('generates identical materialBatchKey for cloned visually identical materials and distinct keys when properties differ', () => {
    const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    const matA = new THREE.MeshStandardMaterial({
      name: 'StoneBrick',
      color: 0x334455,
      emissive: 0x110022,
      emissiveIntensity: 0.5,
      roughness: 0.75,
      metalness: 0.2,
      map: tex,
    });
    const matClone = matA.clone();
    const matDifferentColor = matA.clone();
    matDifferentColor.color.setHex(0x884455);
    const matDifferentSide = matA.clone();
    matDifferentSide.side = THREE.DoubleSide;

    expect(materialBatchKey(matA)).toBe(materialBatchKey(matClone));
    expect(materialBatchKey(matA)).not.toBe(materialBatchKey(matDifferentColor));
    expect(materialBatchKey(matA)).not.toBe(materialBatchKey(matDifferentSide));

    matA.dispose();
    matClone.dispose();
    matDifferentColor.dispose();
    matDifferentSide.dispose();
    tex.dispose();
  });

  it('merges multiple meshes with cloned equivalent materials into 1 draw call while preserving triangle count and world bounding box', () => {
    const parent = new THREE.Group();
    parent.position.set(5, 2, -3);
    parent.rotation.y = Math.PI / 4;

    const room = new THREE.Group();
    room.position.set(1, 0, 2);
    parent.add(room);

    const baseMat = new THREE.MeshStandardMaterial({
      name: 'ArchStone',
      color: 0x475569,
      roughness: 0.7,
      metalness: 0.15,
    });

    for (let i = 0; i < 6; i++) {
      const subGroup = new THREE.Group();
      subGroup.position.set(i * 2.5 - 5, 0.5, (i % 2) * 3);
      subGroup.rotation.y = i * 0.3;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), baseMat.clone());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      subGroup.add(mesh);
      room.add(subGroup);
    }

    parent.updateMatrixWorld(true);
    const expectedTris = countTriangles(room);
    const expectedBounds = computeWorldVertexBounds(room);

    const result = batchStaticRoomMeshes(room);

    expect(result.mergedGroups).toBe(1);
    expect(result.removedMeshes).toBe(6);
    expect(result.createdMeshes).toBe(1);
    expect(countMeshes(room)).toBe(1);

    parent.updateMatrixWorld(true);
    const actualTris = countTriangles(room);
    const actualBounds = computeWorldVertexBounds(room);

    expect(actualTris).toBe(expectedTris);
    expect(actualBounds.min.distanceTo(expectedBounds.min)).toBeLessThan(1e-4);
    expect(actualBounds.max.distanceTo(expectedBounds.max)).toBeLessThan(1e-4);

    const batched = room.getObjectByName('BatchedStatic_0') as THREE.Mesh;
    expect(batched).toBeInstanceOf(THREE.Mesh);
    expect(batched.castShadow).toBe(true);
    expect(batched.receiveShadow).toBe(true);

    baseMat.dispose();
    disposeObject3D(room);
  });

  it('handles mixed indexed & non-indexed geometries and mixed UV / non-UV geometries without throwing or logging errors', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const room = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });

    // 1. Indexed geometry WITH UVs (BoxGeometry is indexed + has uv)
    const indexedWithUvA = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat.clone());
    indexedWithUvA.position.set(0, 0, 0);

    // 2. Non-indexed geometry WITH UVs
    const nonIndexedWithUv = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), mat.clone());
    nonIndexedWithUv.position.set(2, 0, 0);

    // 3. Indexed geometry WITHOUT UVs and WITHOUT normals
    const noUvGeoA = new THREE.BoxGeometry(1, 1, 1);
    noUvGeoA.deleteAttribute('uv');
    noUvGeoA.deleteAttribute('normal');
    const meshNoUvA = new THREE.Mesh(noUvGeoA, mat.clone());
    meshNoUvA.position.set(4, 0, 0);

    // 4. Non-indexed geometry WITHOUT UVs
    const noUvGeoB = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    noUvGeoB.deleteAttribute('uv');
    const meshNoUvB = new THREE.Mesh(noUvGeoB, mat.clone());
    meshNoUvB.position.set(6, 0, 0);

    room.add(indexedWithUvA, nonIndexedWithUv, meshNoUvA, meshNoUvB);
    const expectedTris = countTriangles(room);

    const result = batchStaticRoomMeshes(room);

    expect(errorSpy).not.toHaveBeenCalled();
    expect(result.mergedGroups).toBe(2); // UV bucket + non-UV bucket
    expect(result.removedMeshes).toBe(4);
    expect(result.createdMeshes).toBe(2);
    expect(countMeshes(room)).toBe(2);
    expect(countTriangles(room)).toBe(expectedTris);

    errorSpy.mockRestore();
    mat.dispose();
    disposeObject3D(room);
  });

  it('normalizes empty/invalid geometries to null and strips morph/skin attributes', () => {
    const empty = new THREE.BufferGeometry();
    expect(normalizeGeometryForMerge(empty, new THREE.Matrix4())).toBeNull();
    empty.dispose();

    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(geo.attributes.position.count * 4), 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 4), 4));
    geo.morphAttributes.position = [geo.attributes.position.clone()];
    geo.morphTargetsRelative = true;
    geo.deleteAttribute('normal');

    const mirrored = new THREE.Matrix4().makeScale(-1, 1, 1);
    const normalized = normalizeGeometryForMerge(geo, mirrored);
    expect(normalized).not.toBeNull();
    expect(normalized!.index).toBeNull();
    expect(normalized!.getAttribute('position')).toBeDefined();
    expect(normalized!.getAttribute('normal')).toBeDefined();
    expect(normalized!.getAttribute('skinIndex')).toBeUndefined();
    expect(normalized!.getAttribute('skinWeight')).toBeUndefined();
    expect(Object.keys(normalized!.morphAttributes)).toHaveLength(0);
    expect(normalized!.morphTargetsRelative).toBe(false);

    geo.dispose();
    normalized!.dispose();
  });

  it('skips dynamic, interactive, skinned, instanced, and skip-pattern-named nodes', () => {
    const room = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x334155 });

    // 3 static meshes that SHOULD batch
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
      m.name = `wall_static_${i}`;
      m.position.set(i * 2, 0, 0);
      room.add(m);
    }

    // Dynamic node (via userData.dynamic on parent group)
    const dynamicGroup = new THREE.Group();
    dynamicGroup.userData.dynamic = true;
    const dynamicChild = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    dynamicGroup.add(dynamicChild);
    room.add(dynamicGroup);

    // Interactive node
    const interactiveMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    interactiveMesh.userData.interactive = true;
    room.add(interactiveMesh);

    // NPC / Puzzle / Door / Enemy / Exit flagged nodes
    const npcMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    npcMesh.userData.npcId = 'archivist';
    const puzzleMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    puzzleMesh.userData.puzzleId = 'p1';
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    doorMesh.userData.doorId = 'd1';
    room.add(npcMesh, puzzleMesh, doorMesh);

    // Skip-pattern named node (and ancestor)
    const enemyGroup = new THREE.Group();
    enemyGroup.name = 'enemy_guard_01';
    const enemyPart = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    enemyPart.name = 'Torso';
    enemyGroup.add(enemyPart);
    room.add(enemyGroup);

    const orbMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    orbMesh.name = 'Jester_Orb_1';
    room.add(orbMesh);

    // SkinnedMesh & InstancedMesh
    const skinned = new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 1, 1), mat);
    const instanced = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, 2);
    room.add(skinned, instanced);

    const result = batchStaticRoomMeshes(room);

    expect(result.mergedGroups).toBe(1);
    expect(result.removedMeshes).toBe(3);
    expect(result.createdMeshes).toBe(1);

    // All 9 protected meshes must still be attached in the scene graph
    expect(dynamicChild.parent).toBe(dynamicGroup);
    expect(interactiveMesh.parent).toBe(room);
    expect(npcMesh.parent).toBe(room);
    expect(puzzleMesh.parent).toBe(room);
    expect(doorMesh.parent).toBe(room);
    expect(enemyPart.parent).toBe(enemyGroup);
    expect(orbMesh.parent).toBe(room);
    expect(skinned.parent).toBe(room);
    expect(instanced.parent).toBe(room);

    // 1 batched + 9 preserved = 10 meshes
    expect(countMeshes(room)).toBe(10);

    mat.dispose();
    disposeObject3D(room);
  });

  it('mergeStaticSubtrees merges matching Vine_N subtrees like S00 courtyard vines', () => {
    const s00 = new THREE.Group();
    const keepMesh = new THREE.Mesh(
      new THREE.BoxGeometry(4, 0.2, 4),
      new THREE.MeshStandardMaterial({ name: 'Floor', color: 0x222222 })
    );
    keepMesh.name = 'CourtyardFloor';
    s00.add(keepMesh);

    const vineMat = new THREE.MeshStandardMaterial({ name: 'VK_Vine_Leaf', color: 0x166534 });
    for (let v = 0; v < 5; v++) {
      const cluster = new THREE.Group();
      cluster.name = `Vine_${v}`;
      cluster.position.set(v * 2, 0, 0);
      for (let leaf = 0; leaf < 10; leaf++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), vineMat.clone());
        m.position.set(0, leaf * 0.25, 0);
        cluster.add(m);
      }
      s00.add(cluster);
    }

    const expectedTris = countTriangles(s00);
    const result = mergeStaticSubtrees(s00, /^Vine_\d+$/);

    expect(result.mergedGroups).toBe(1);
    expect(result.removedMeshes).toBe(50);
    expect(result.createdMeshes).toBe(1);
    expect(countMeshes(s00)).toBe(2); // CourtyardFloor + 1 merged vine mesh
    expect(countTriangles(s00)).toBe(expectedTris);

    vineMat.dispose();
    disposeObject3D(s00);
  });

  it('RoomSceneBuilder.buildFullRoom("L1") drastically reduces mesh count (<30) while preserving all 15 colliders and 4 interactive lecterns', () => {
    const built = RoomSceneBuilder.buildFullRoom('L1');

    const totalMeshes = countMeshes(built.group);
    expect(totalMeshes).toBeLessThan(30);
    expect(totalMeshes).toBeGreaterThan(0);

    // 14 bookshelves + 1 astrolabe plinth = 15 colliders
    expect(built.colliders).toHaveLength(15);
    for (const box of built.colliders) {
      expect(box.isEmpty()).toBe(false);
    }

    // 4 interactive elemental lecterns remain intact and attached to the room group
    expect(built.interactiveProps.size).toBe(4);
    for (const id of ['lectern_ignis', 'lectern_aer', 'lectern_aqua', 'lectern_terra']) {
      const prop = built.interactiveProps.get(id);
      expect(prop).toBeDefined();
      expect(prop!.parent).toBe(built.group);
      expect(prop!.userData.interactive).toBe(true);
      expect(countMeshes(prop!)).toBe(2);
    }

    disposeObject3D(built.group);
  });

  it('RoomSceneBuilder.buildFullRoom("HM1") batches hedge walls and preserves all 9 colliders, 3 pressure plates, and thorn_gate_main', () => {
    const built = RoomSceneBuilder.buildFullRoom('HM1');

    // 1 floor + 1 batched hedge mesh + 3 pressure plates + 1 thorn gate = 6 meshes
    const totalMeshes = countMeshes(built.group);
    expect(totalMeshes).toBeLessThanOrEqual(8);

    // 9 hedge wall colliders preserved
    expect(built.colliders).toHaveLength(9);
    for (const box of built.colliders) {
      expect(box.isEmpty()).toBe(false);
    }

    // 3 pressure plates preserved and still attached
    expect(built.interactiveProps.size).toBe(3);
    for (const id of ['maze_plate_1', 'maze_plate_2', 'maze_plate_3']) {
      const plate = built.interactiveProps.get(id);
      expect(plate).toBeDefined();
      expect(plate!.parent).toBe(built.group);
      expect(plate!.userData.interactive).toBe(true);
    }

    // thorn_gate_main preserved as dynamic gate and still attached
    expect(built.dynamicGates.size).toBe(1);
    const gate = built.dynamicGates.get('thorn_gate_main');
    expect(gate).toBeDefined();
    expect(gate!.parent).toBe(built.group);
    expect(gate!.userData.dynamic).toBe(true);

    disposeObject3D(built.group);
  });

  it('disposeObject3D disposes non-shared geometries & materials and skips sharedResource', () => {
    const root = new THREE.Group();

    const sharedGeo = new THREE.BoxGeometry(1, 1, 1);
    sharedGeo.userData.sharedResource = true;
    const sharedMat = new THREE.MeshStandardMaterial({ color: 0x112233 });
    sharedMat.userData.sharedResource = true;

    const ownedGeo = new THREE.BoxGeometry(2, 2, 2);
    const ownedMat = new THREE.MeshStandardMaterial({ color: 0x445566 });

    const sharedGeoSpy = vi.spyOn(sharedGeo, 'dispose');
    const sharedMatSpy = vi.spyOn(sharedMat, 'dispose');
    const ownedGeoSpy = vi.spyOn(ownedGeo, 'dispose');
    const ownedMatSpy = vi.spyOn(ownedMat, 'dispose');

    // Two meshes referencing the same owned geo/mat should only dispose each once
    const meshA = new THREE.Mesh(ownedGeo, ownedMat);
    const meshB = new THREE.Mesh(ownedGeo, ownedMat);
    const meshShared = new THREE.Mesh(sharedGeo, sharedMat);
    root.add(meshA, meshB, meshShared);

    const disposed = disposeObject3D(root);

    expect(disposed).toEqual({ geometries: 1, materials: 1 });
    expect(ownedGeoSpy).toHaveBeenCalledTimes(1);
    expect(ownedMatSpy).toHaveBeenCalledTimes(1);
    expect(sharedGeoSpy).not.toHaveBeenCalled();
    expect(sharedMatSpy).not.toHaveBeenCalled();

    // Clean up shared fixtures manually
    sharedGeoSpy.mockRestore();
    sharedMatSpy.mockRestore();
    sharedGeo.dispose();
    sharedMat.dispose();
  });
});
