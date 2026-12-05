"""
Generate a production-ready VEILKEEP modular kit piece: the Cave Rock Arch.

Cavernous dark-basalt archway (~4.4m wide x 3.9m tall x 1.4m deep).
Features sculpted/displaced jagged basalt rock pillars grounded cleanly at Z=0,
an irregular natural stone arch span overhead, hanging cavern stalactites, and
glowing cyan veil-crystal clusters sprouting from the rock crevices.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_cave_rock_arch.py -- public/assets/models/kit/cave_rock_arch.glb
"""
import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Euler, Matrix, Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'cave_rock_arch.glb')
OUT = os.path.abspath(OUT)

random.seed(77)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'


def make_material(name, base, rough, metal=0.0, emissive=None, strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*base, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emissive:
        bsdf.inputs['Emission Color'].default_value = (*emissive, 1.0)
        bsdf.inputs['Emission Strength'].default_value = strength
    return mat


BASALT_DARK = make_material('CaveArch_Basalt_Dark', (0.11, 0.125, 0.15), 0.94, 0.03)
BASALT_EDGE = make_material('CaveArch_Basalt_Slate', (0.19, 0.21, 0.25), 0.88, 0.05)
VEIL_CRYSTAL = make_material('CaveArch_Veil_Crystal', (0.04, 0.56, 0.78), 0.16, 0.06, (0.06, 0.72, 0.96), 1.12)


def rock_noise(p, amp=0.14, freq=2.4, seed_off=0.0):
    n1 = math.sin(p.x * freq + seed_off) * math.cos(p.y * (freq * 1.15) - seed_off)
    n2 = math.sin(p.z * (freq * 0.92) + p.x * 1.4) * math.cos(p.z * 1.7 + p.y * 2.1)
    n3 = math.sin((p.x + p.y + p.z) * (freq * 1.8) + seed_off * 2.0)
    return Vector((
        (n1 * 0.6 + n3 * 0.4) * amp,
        (n2 * 0.5 + n1 * 0.5) * amp * 0.85,
        (n2 * 0.6 + n3 * 0.4) * amp * 0.75,
    ))


def add_jagged_boulder(bm, radii, center, rot=(0, 0, 0), subdiv=2, amp=0.12, seed_off=0.0, mat_idx=0, clamp_ground=False):
    res = bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    xf = Matrix.Translation(center) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*radii, 1.0))
    for v in res['verts']:
        co = xf @ v.co
        co += rock_noise(co, amp=amp, freq=2.6, seed_off=seed_off)
        if clamp_ground and co.z < 0.0:
            co.z = 0.0
        v.co = co
    vset = set(res['verts'])
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = mat_idx
    return res['verts']


def link_mesh(name, bm, mats):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    if isinstance(mats, (list, tuple)):
        for m in mats:
            obj.data.materials.append(m)
    else:
        obj.data.materials.append(mats)
    scene.collection.objects.link(obj)
    return obj


# Target bounds: ~4.4m wide (X in [-2.2, 2.2]), ~3.9m tall (Z in [0.0, 3.9]), ~1.4m deep (Y in [-0.7, 0.7])
# --- 1. Jagged Basalt Pillars & Craggy Arch Span ---
bm_rock = bmesh.new()

# Left & Right Pillar Base Boulders (grounded flat at Z=0.000)
for side in (-1, 1):
    # Broad ground footing boulders
    add_jagged_boulder(bm_rock, (0.64, 0.58, 0.56), (side * 1.56, 0.02, 0.42), amp=0.10, seed_off=side * 1.7, mat_idx=0, clamp_ground=True)
    add_jagged_boulder(bm_rock, (0.46, 0.44, 0.36), (side * 1.84, -0.14, 0.24), amp=0.07, seed_off=side * 3.1, mat_idx=1, clamp_ground=True)
    add_jagged_boulder(bm_rock, (0.42, 0.42, 0.32), (side * 1.30, 0.16, 0.22), amp=0.07, seed_off=side * 4.9, mat_idx=1, clamp_ground=True)

    # Stacked mid & upper basalt pillar strata (Z=0.75 to 2.55)
    pillar_tiers = [
        (0.55, 0.50, 0.62, side * 1.58, -0.02, 1.05, 0),
        (0.50, 0.48, 0.60, side * 1.52, 0.04, 1.68, 1),
        (0.48, 0.46, 0.56, side * 1.44, -0.03, 2.25, 0),
        (0.32, 0.36, 0.42, side * 1.76, 0.10, 1.45, 1),
    ]
    for idx, (rx, ry, rz, px, py, pz, m_i) in enumerate(pillar_tiers):
        add_jagged_boulder(
            bm_rock, (rx, ry, rz), (px, py, pz),
            rot=(random.uniform(-0.2, 0.2), side * random.uniform(-0.15, 0.2), random.uniform(0, 1.5)),
            amp=0.11, seed_off=idx * 2.3 + side * 5.0, mat_idx=m_i
        )

# Irregular Natural Stone Arch Span bridging across Z=2.35 to 3.85m
arch_segments = 11
for i in range(arch_segments):
    t = i / (arch_segments - 1)
    ang = math.pi * (1.0 - t)  # pi (left) -> 0 (right)
    ax = math.cos(ang) * 1.42
    az = 2.36 + math.sin(ang) * 1.12
    ay = math.sin(t * 4.5) * 0.08
    # Keystone & voussoir rock blocks get slightly taller near crown
    rx = 0.44 + (1.0 - abs(t - 0.5) * 1.4) * 0.10
    ry = 0.52 + random.uniform(-0.05, 0.06)
    rz = 0.42 + (1.0 - abs(t - 0.5) * 1.2) * 0.12
    add_jagged_boulder(
        bm_rock, (rx, ry, rz), (ax, ay, az),
        rot=(random.uniform(-0.15, 0.15), ang - math.pi * 0.5, random.uniform(-0.2, 0.2)),
        amp=0.11, seed_off=i * 1.9 + 11.0, mat_idx=(i % 2)
    )

# Upper crown crags & jagged ridge capstones reaching Z ~ 3.88m
crown_rocks = [
    (-0.52, -0.04, 3.55, 0.42, 0.44, 0.32, 1),
    (0.02, 0.05, 3.64, 0.48, 0.48, 0.34, 0),
    (0.56, -0.02, 3.52, 0.40, 0.42, 0.30, 1),
]
for idx, (cx, cy, cz, rx, ry, rz, m_i) in enumerate(crown_rocks):
    add_jagged_boulder(bm_rock, (rx, ry, rz), (cx, cy, cz), amp=0.10, seed_off=idx * 3.7 + 20.0, mat_idx=m_i)

# --- 2. Hanging Cavern Stalactites along Arch Underside ---
stalactites = [
    (-0.88, 0.04, 2.86, 0.11, 0.46),
    (-0.56, -0.10, 3.10, 0.09, 0.42),
    (-0.22, 0.08, 3.18, 0.12, 0.52),
    (0.18, -0.06, 3.20, 0.10, 0.44),
    (0.54, 0.06, 3.12, 0.09, 0.40),
    (0.86, -0.04, 2.88, 0.11, 0.48),
]
for idx, (sx, sy, sz, rad, length) in enumerate(stalactites):
    res_s = bmesh.ops.create_cone(
        bm_rock, cap_ends=True, cap_tris=False, segments=6,
        radius1=0.008, radius2=rad, depth=length
    )
    xf = Matrix.Translation((sx, sy, sz - length * 0.42)) @ Euler((random.uniform(-0.08, 0.08), random.uniform(-0.08, 0.08), idx * 0.8)).to_matrix().to_4x4()
    for v in res_s['verts']:
        co = xf @ v.co
        co += rock_noise(co, amp=0.022, freq=8.0, seed_off=idx * 2.1)
        v.co = co
    vset = set(res_s['verts'])
    for f in bm_rock.faces:
        if all(v in vset for v in f.verts):
            f.material_index = 1

# Exact ground clamp on rock mesh so min_z == 0.000
min_z = min(v.co.z for v in bm_rock.verts)
if abs(min_z) > 1e-5:
    for v in bm_rock.verts:
        v.co.z -= min_z

link_mesh('CaveArch_Basalt_Structure', bm_rock, (BASALT_DARK, BASALT_EDGE))

# --- 3. Glowing Cyan Veil-Crystal Clusters ---
def add_crystal_cluster(bm, origin, normal_dir, count=5, scale=1.0):
    n_vec = Vector(normal_dir).normalized()
    up_quat = n_vec.to_track_quat('Z', 'Y')
    for i in range(count):
        spread = 0.08 * scale
        tilt_x = random.uniform(-0.42, 0.42)
        tilt_y = random.uniform(-0.42, 0.42)
        h = random.uniform(0.24, 0.48) * scale
        rad = random.uniform(0.045, 0.085) * scale
        res = bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=6,
            radius1=rad, radius2=rad * 0.16, depth=h
        )
        local_off = Vector((random.uniform(-spread, spread), random.uniform(-spread, spread), h * 0.42))
        rot_q = up_quat @ Euler((tilt_x, tilt_y, random.uniform(0, math.tau)), 'XYZ').to_quaternion()
        xf = Matrix.Translation(Vector(origin)) @ rot_q.to_matrix().to_4x4() @ Matrix.Translation(local_off)
        for v in res['verts']:
            v.co = xf @ v.co


bm_crystals = bmesh.new()
# Crystal clusters sprouting from left/right pillar crevices and arch shoulder
cluster_specs = [
    ((-1.15, -0.22, 1.32), (0.8, -0.5, 0.35), 5, 1.05),
    ((-1.62, -0.44, 0.62), (-0.4, -0.9, 0.4), 4, 0.90),
    ((1.14, -0.24, 1.56), (-0.8, -0.5, 0.35), 5, 1.10),
    ((1.58, 0.38, 0.85), (0.4, 0.9, 0.35), 4, 0.85),
    ((-0.82, -0.34, 3.22), (-0.4, -0.7, 0.6), 4, 0.85),
    ((0.88, -0.32, 3.16), (0.4, -0.7, 0.6), 4, 0.85),
]
for pos, norm, cnt, sc in cluster_specs:
    add_crystal_cluster(bm_crystals, pos, norm, count=cnt, scale=sc)
link_mesh('CaveArch_VeilCrystals', bm_crystals, VEIL_CRYSTAL)

# --- Export ---
bpy.ops.object.select_all(action='SELECT')
os.makedirs(os.path.dirname(OUT) or '.', exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    export_apply=True,
    export_yup=True,
    use_selection=True,
)
print(
    'EXPORTED', OUT, os.path.getsize(OUT), 'bytes',
    f'parts={len(bpy.data.objects)}',
    f'materials={len(bpy.data.materials)}',
)
