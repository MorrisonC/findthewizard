"""
Generate a production-ready VEILKEEP modular kit piece: the Gothic Arch Pillar.

Victorian Gothic cathedral column (~1.2m wide x 4.8m tall x 1.2m deep).
Features a stepped stone plinth grounded cleanly at Z=0, clustered gothic stone
shafts tied by a mid-height annulet band, a carved foliate stone capital, a
pointed four-way vault rib springer crowning at 4.8m, and an iron-and-brass
torch sconce with warm amber flame glow (`Pillar_TorchGlow`).

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_gothic_arch_pillar.py -- public/assets/models/kit/gothic_arch_pillar.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Euler, Matrix, Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'gothic_arch_pillar.glb')
OUT = os.path.abspath(OUT)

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


STONE_BASE = make_material('Pillar_Stone_Dark', (0.18, 0.19, 0.22), 0.90, 0.03)
STONE_TRIM = make_material('Pillar_Stone_Trim', (0.28, 0.29, 0.33), 0.84, 0.04)
IRON = make_material('Pillar_Iron', (0.11, 0.115, 0.13), 0.46, 0.90)
BRASS = make_material('Pillar_Brass', (0.60, 0.43, 0.16), 0.28, 0.92)
CHARCOAL = make_material('Pillar_Torch_Char', (0.06, 0.05, 0.045), 0.94, 0.02)
FLAME_OUTER = make_material('Pillar_Flame_Amber', (1.0, 0.45, 0.08), 0.22, 0.0, (1.0, 0.42, 0.06), 1.05)
FLAME_CORE = make_material('Pillar_Flame_Core', (1.0, 0.78, 0.28), 0.15, 0.0, (1.0, 0.72, 0.22), 1.32)


def link_mesh(name, bm, mats, smooth=False):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    if isinstance(mats, (list, tuple)):
        for m in mats:
            obj.data.materials.append(m)
    else:
        obj.data.materials.append(mats)
    scene.collection.objects.link(obj)
    return obj


def add_box(bm, size, center=(0, 0, 0), rot=(0, 0, 0), taper=1.0, mat_idx=0):
    res = bmesh.ops.create_cube(bm, size=1.0)
    xf_rs = Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1.0))
    for v in res['verts']:
        if taper != 1.0 and v.co.z > 0:
            v.co.x *= taper
            v.co.y *= taper
        v.co = Matrix.Translation(center) @ xf_rs @ v.co
    if mat_idx != 0:
        vset = set(res['verts'])
        for f in bm.faces:
            if all(v in vset for v in f.verts):
                f.material_index = mat_idx
    return res['verts']


def add_cyl(bm, r1, r2, depth, center=(0, 0, 0), rot=(0, 0, 0), segs=12, mat_idx=0):
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth)
    xf = Matrix.Translation(center) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    for v in res['verts']:
        v.co = xf @ v.co
    if mat_idx != 0:
        vset = set(res['verts'])
        for f in bm.faces:
            if all(v in vset for v in f.verts):
                f.material_index = mat_idx
    return res['verts']


# Bounds target: ~1.20m wide (X), ~4.80m tall (Z), ~1.20m deep (Y)
# --- 1. Stepped Gothic Plinth (Z=0.00 to 0.62) ---
bm_plinth = bmesh.new()
add_box(bm_plinth, (1.18, 1.18, 0.18), (0, 0, 0.09), mat_idx=0)
add_box(bm_plinth, (1.02, 1.02, 0.18), (0, 0, 0.27), taper=0.90, mat_idx=1)
add_cyl(bm_plinth, 0.50, 0.44, 0.16, (0, 0, 0.44), segs=8, mat_idx=0)
add_cyl(bm_plinth, 0.44, 0.39, 0.10, (0, 0, 0.57), segs=8, mat_idx=1)
link_mesh('Pillar_Stepped_Plinth', bm_plinth, (STONE_BASE, STONE_TRIM))

# --- 2. Clustered Gothic Stone Shafts & Mid-Annulet Band (Z=0.62 to 3.66) ---
bm_shaft = bmesh.new()
SHAFT_Z0 = 0.62
SHAFT_Z1 = 3.66
SHAFT_H = SHAFT_Z1 - SHAFT_Z0
SHAFT_CZ = (SHAFT_Z0 + SHAFT_Z1) * 0.5

# Central octagonal pier core
add_cyl(bm_shaft, 0.30, 0.29, SHAFT_H, (0, 0, SHAFT_CZ), segs=8, mat_idx=0)

# 4 primary cardinal engaged colonnettes
for i in range(4):
    ang = i * (math.pi * 0.5)
    cx = math.cos(ang) * 0.29
    cy = math.sin(ang) * 0.29
    add_cyl(bm_shaft, 0.095, 0.092, SHAFT_H, (cx, cy, SHAFT_CZ), segs=10, mat_idx=1)
    # Colonnette base torus collar & neck collar
    add_cyl(bm_shaft, 0.115, 0.105, 0.07, (cx, cy, SHAFT_Z0 + 0.035), segs=10, mat_idx=1)
    add_cyl(bm_shaft, 0.105, 0.115, 0.07, (cx, cy, SHAFT_Z1 - 0.035), segs=10, mat_idx=1)

# 4 smaller diagonal engaged shafts
for i in range(4):
    ang = i * (math.pi * 0.5) + math.pi * 0.25
    cx = math.cos(ang) * 0.28
    cy = math.sin(ang) * 0.28
    add_cyl(bm_shaft, 0.055, 0.052, SHAFT_H, (cx, cy, SHAFT_CZ), segs=8, mat_idx=0)

# Mid-height carved stone shaft ring / annulet band at Z=2.18
add_cyl(bm_shaft, 0.41, 0.41, 0.12, (0, 0, 2.18), segs=8, mat_idx=1)
add_cyl(bm_shaft, 0.37, 0.43, 0.05, (0, 0, 2.10), segs=8, mat_idx=0)
add_cyl(bm_shaft, 0.43, 0.37, 0.05, (0, 0, 2.26), segs=8, mat_idx=0)
link_mesh('Pillar_Clustered_Shafts', bm_shaft, (STONE_BASE, STONE_TRIM))

# --- 3. Carved Stone Capital & Molded Abacus (Z=3.66 to 4.10) ---
bm_cap = bmesh.new()
# Necking astragal
add_cyl(bm_cap, 0.39, 0.39, 0.07, (0, 0, 3.695), segs=8, mat_idx=1)
# Flaring bell capital
add_cyl(bm_cap, 0.35, 0.52, 0.24, (0, 0, 3.85), segs=8, mat_idx=0)
# 8 stylized gothic crocket ribs flaring around the capital bell
for i in range(8):
    ang = i * (math.pi * 0.25)
    rx = math.cos(ang) * 0.42
    ry = math.sin(ang) * 0.42
    add_box(bm_cap, (0.09, 0.12, 0.22), (rx, ry, 3.86), rot=(0, 0, ang), taper=1.28, mat_idx=1)
# Heavy molded square-chamfered abacus slab (Z=3.97 to 4.10)
add_box(bm_cap, (1.02, 1.02, 0.13), (0, 0, 4.035), mat_idx=1)
link_mesh('Pillar_Carved_Capital', bm_cap, (STONE_BASE, STONE_TRIM))

# --- 4. Pointed Vault Rib Springer (Z=4.10 to 4.80m) ---
bm_spring = bmesh.new()
# Central tapered tas-de-charge springer core (Z=4.10 to 4.80)
add_box(bm_spring, (0.64, 0.64, 0.70), (0, 0, 4.45), taper=1.18, mat_idx=0)

# 4 cardinal pointed gothic arch ribs flaring outward to ±0.60m, top at Z=4.80m
for i in range(4):
    ang = i * (math.pi * 0.5)
    # Curved/segmented rib springer radiating from abacus
    for step in range(4):
        t = step / 3.0
        r_dist = 0.28 + t * 0.24
        rz = 4.16 + t * 0.52
        tilt = math.radians(14 + t * 24)
        rx = math.cos(ang) * r_dist
        ry = math.sin(ang) * r_dist
        # Rib block oriented radially
        add_box(
            bm_spring, (0.20, 0.18, 0.22), (rx, ry, rz),
            rot=(0, -tilt if abs(math.cos(ang)) > 0.5 else 0, ang),
            mat_idx=1 if step % 2 == 0 else 0
        )

# 4 diagonal groin vault ribs (within ±0.60m footprint, topping at Z=4.80m)
for i in range(4):
    ang = i * (math.pi * 0.5) + math.pi * 0.25
    for step in range(3):
        t = step / 2.0
        r_dist = 0.30 + t * 0.20
        rz = 4.18 + t * 0.46
        rx = math.cos(ang) * r_dist
        ry = math.sin(ang) * r_dist
        add_box(bm_spring, (0.14, 0.11, 0.20), (rx, ry, rz), rot=(0, 0, ang), mat_idx=1)

# Top stone cap plate flush at Z=4.80m
add_box(bm_spring, (1.16, 1.16, 0.08), (0, 0, 4.76), mat_idx=1)
link_mesh('Pillar_Vault_Springer', bm_spring, (STONE_BASE, STONE_TRIM))

# --- 5. Iron-and-Brass Torch Sconce with Warm Amber Flame Glow (Front -Y face at Z~2.15m) ---
bm_torch = bmesh.new()
# Forged iron collar hugging the pillar at Z=2.18 (mat_idx=0: IRON)
add_box(bm_torch, (0.22, 0.16, 0.09), (0, -0.40, 2.18), mat_idx=0)
# Angled forged iron sconce arm projecting forward (-Y)
add_cyl(bm_torch, 0.022, 0.018, 0.34, (0, -0.49, 2.26), rot=(math.radians(32), 0, 0), segs=8, mat_idx=0)
# Brass bracket ring & flared torch cup (mat_idx=1: BRASS)
add_cyl(bm_torch, 0.042, 0.082, 0.13, (0, -0.56, 2.40), segs=10, mat_idx=1)
add_cyl(bm_torch, 0.088, 0.088, 0.028, (0, -0.56, 2.465), segs=10, mat_idx=1)
# Charred torch shaft & pitch head (mat_idx=2: CHARCOAL)
add_cyl(bm_torch, 0.026, 0.036, 0.24, (0, -0.56, 2.34), segs=8, mat_idx=2)
add_cyl(bm_torch, 0.052, 0.046, 0.09, (0, -0.56, 2.49), segs=8, mat_idx=2)

# Warm amber outer flame shell (mat_idx=3: FLAME_OUTER)
res_fo = bmesh.ops.create_cone(bm_torch, cap_ends=True, cap_tris=False, segments=8, radius1=0.064, radius2=0.008, depth=0.22)
for v in res_fo['verts']:
    v.co += Vector((0, -0.56, 2.63))
vset_fo = set(res_fo['verts'])
for f in bm_torch.faces:
    if all(v in vset_fo for v in f.verts):
        f.material_index = 3

# Bright inner flame core (mat_idx=4: FLAME_CORE)
res_fc = bmesh.ops.create_icosphere(bm_torch, subdivisions=2, radius=0.042)
for v in res_fc['verts']:
    v.co.z *= 1.45
    v.co += Vector((0, -0.56, 2.59))
vset_fc = set(res_fc['verts'])
for f in bm_torch.faces:
    if all(v in vset_fc for v in f.verts):
        f.material_index = 4

link_mesh('Pillar_TorchGlow', bm_torch, (IRON, BRASS, CHARCOAL, FLAME_OUTER, FLAME_CORE))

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
