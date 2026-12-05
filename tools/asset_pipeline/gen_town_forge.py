"""
Generate a production-ready VEILKEEP prop: the Town Forge & Anvil.

Victorian Gothic / Arcane Steampunk blacksmith hearth & anvil station (~2.2m wide x 2.3m tall x 1.3m deep).
Features a dressed ashlar stone hearth firebox with a glowing ember coal bed (`Forge_EmberBed`),
a tapered dark iron smoke hood & riveted chimney, a heavy wrought-iron horned anvil seated on a
banded oak stump, plus blacksmith hammer, tongs, and quenching trough.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_town_forge.py -- public/assets/models/props/town_forge_anvil.glb
"""
import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Euler, Matrix, Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'town_forge_anvil.glb')
OUT = os.path.abspath(OUT)

random.seed(19)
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


STONE_DARK = make_material('Forge_Stone_Dark', (0.16, 0.165, 0.19), 0.92, 0.03)
STONE_LIGHT = make_material('Forge_Stone_Trim', (0.26, 0.265, 0.29), 0.86, 0.04)
IRON = make_material('Forge_Iron', (0.10, 0.105, 0.12), 0.44, 0.90)
STEEL = make_material('Forge_Anvil_Steel', (0.22, 0.23, 0.26), 0.34, 0.92)
BRASS = make_material('Forge_Brass', (0.56, 0.40, 0.15), 0.30, 0.90)
OAK = make_material('Forge_Oak_Stump', (0.15, 0.09, 0.052), 0.78, 0.02)
COAL = make_material('Forge_Charred_Coal', (0.04, 0.04, 0.045), 0.95, 0.05)
EMBER_GLOW = make_material('Forge_Ember_Glow', (1.0, 0.36, 0.05), 0.30, 0.0, (1.0, 0.32, 0.04), 1.30)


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


# Overall bounds target: X in [-1.10, 1.10] (2.20m), Y in [-0.65, 0.65] (1.30m), Z in [0.0, 2.30] (2.30m)
HX = -0.46  # Hearth center X
HY = 0.08   # Hearth center Y

# --- 1. Dressed Stone Hearth Firebox (Z=0.00 to 1.10) ---
bm_hearth = bmesh.new()
# Plinth slab grounded at Z=0
add_box(bm_hearth, (1.28, 1.14, 0.14), (HX, HY, 0.07), mat_idx=1)
# Main stone masonry body (Z=0.14 to 0.72) with arched recess opening facing -Y
add_box(bm_hearth, (1.16, 1.02, 0.58), (HX, HY, 0.43), mat_idx=0)
# Ashlar front lip & stone hearth tray at Z=0.72..0.82
add_box(bm_hearth, (1.26, 1.12, 0.10), (HX, HY - 0.03, 0.77), mat_idx=1)
# Back and side firebox walls rising Z=0.82 to 1.16 (leaving front open for glowing coals)
add_box(bm_hearth, (1.14, 0.24, 0.34), (HX, HY + 0.38, 0.99), mat_idx=0)
add_box(bm_hearth, (0.20, 0.78, 0.34), (HX - 0.47, HY - 0.10, 0.99), mat_idx=0)
add_box(bm_hearth, (0.20, 0.78, 0.34), (HX + 0.47, HY - 0.10, 0.99), mat_idx=0)
# Decorative quoins along hearth corners
for qx in (-0.57, 0.57):
    for qy in (-0.49, 0.49):
        for qz in (0.24, 0.44, 0.64):
            add_box(bm_hearth, (0.14, 0.14, 0.15), (HX + qx, HY + qy, qz), mat_idx=1)
link_mesh('Forge_Stone_Hearth', bm_hearth, (STONE_DARK, STONE_LIGHT))

# --- 2. Glowing Coal & Ember Bed (`Forge_EmberBed`) ---
bm_embers = bmesh.new()
# Main glowing ember mound at Z=0.82..0.96
res_bed = bmesh.ops.create_icosphere(bm_embers, subdivisions=2, radius=0.34)
for v in res_bed['verts']:
    v.co.x = v.co.x * 1.1 + HX
    v.co.y = v.co.y * 0.88 + (HY - 0.04)
    v.co.z = max(0.81, v.co.z * 0.34 + 0.85)
for f in bm_embers.faces:
    f.material_index = 1

# Scattered dark coal chunks and bright ember nuggets on top
for i in range(28):
    ang = random.uniform(0, math.tau)
    dist = random.uniform(0.03, 0.32)
    cx = HX + math.cos(ang) * dist * 1.05
    cy = (HY - 0.04) + math.sin(ang) * dist * 0.80
    cz = 0.88 + (1.0 - dist / 0.34) * 0.08
    rad = random.uniform(0.032, 0.062)
    is_glow = (i % 3 != 0)
    res_c = bmesh.ops.create_icosphere(bm_embers, subdivisions=1, radius=rad)
    xf = Matrix.Translation((cx, cy, cz)) @ Euler((random.uniform(0, 3), random.uniform(0, 3), 0)).to_matrix().to_4x4()
    for v in res_c['verts']:
        v.co = xf @ Matrix.Diagonal((1.1, 0.9, 0.72, 1.0)) @ v.co
    vset = set(res_c['verts'])
    m_i = 1 if is_glow else 0
    for f in bm_embers.faces:
        if all(v in vset for v in f.verts):
            f.material_index = m_i
link_mesh('Forge_EmberBed', bm_embers, (COAL, EMBER_GLOW))

# --- 3. Tapered Dark Iron Smoke Hood & Chimney (Z=1.16 to 2.30m) ---
bm_hood = bmesh.new()
# Corner iron hood support posts at front of hearth
for sx in (-1, 1):
    add_box(bm_hood, (0.07, 0.07, 0.34), (HX + sx * 0.47, HY - 0.42, 1.00), mat_idx=0)
# Flared pyramidal smoke hood (Z=1.16 to 1.66)
add_box(bm_hood, (1.18, 1.02, 0.50), (HX, HY, 1.41), taper=0.38, mat_idx=0)
# Iron rim collar & rivets around hood mouth
add_box(bm_hood, (1.22, 1.06, 0.06), (HX, HY, 1.18), mat_idx=0)
for rx in (-0.45, -0.15, 0.15, 0.45):
    add_cyl(bm_hood, 0.014, 0.014, 0.025, (HX + rx, HY - 0.53, 1.18), rot=(math.radians(90), 0, 0), segs=8, mat_idx=1)
# Tapered chimney flue (Z=1.66 to 2.22)
add_box(bm_hood, (0.44, 0.40, 0.56), (HX, HY + 0.05, 1.94), taper=0.76, mat_idx=0)
add_box(bm_hood, (0.42, 0.38, 0.05), (HX, HY + 0.05, 1.92), mat_idx=0)
# Rain cap / gothic iron chimney cowl (top at Z=2.30m)
for sx in (-1, 1):
    for sy in (-1, 1):
        add_box(bm_hood, (0.035, 0.035, 0.10), (HX + sx * 0.14, HY + 0.05 + sy * 0.13, 2.24), mat_idx=0)
add_box(bm_hood, (0.48, 0.44, 0.06), (HX, HY + 0.05, 2.27), taper=0.55, mat_idx=0)
link_mesh('Forge_Smoke_Hood', bm_hood, (IRON, BRASS))

# --- 4. Banded Oak Stump (X=+0.66, Y=-0.16, Z=0.00 to 0.50) ---
AX = 0.66
AY = -0.16
bm_stump = bmesh.new()
add_cyl(bm_stump, 0.33, 0.29, 0.50, (AX, AY, 0.25), segs=14, mat_idx=0)
# Two riveted iron hoop bands
add_cyl(bm_stump, 0.334, 0.326, 0.055, (AX, AY, 0.12), segs=14, mat_idx=1)
add_cyl(bm_stump, 0.312, 0.304, 0.055, (AX, AY, 0.39), segs=14, mat_idx=1)
link_mesh('Forge_Anvil_Stump', bm_stump, (OAK, IRON))

# --- 5. Heavy Wrought-Iron Horned Anvil (Z=0.50 to 0.90) ---
bm_anvil = bmesh.new()
# Stepped base feet
add_box(bm_anvil, (0.42, 0.28, 0.07), (AX, AY, 0.535), taper=0.84, mat_idx=0)
add_box(bm_anvil, (0.34, 0.22, 0.06), (AX, AY, 0.59), taper=0.78, mat_idx=0)
# Waisted center column
add_box(bm_anvil, (0.24, 0.16, 0.15), (AX, AY, 0.69), taper=1.18, mat_idx=0)
# Hardened flat steel face block & heel
add_box(bm_anvil, (0.48, 0.21, 0.12), (AX - 0.03, AY, 0.82), mat_idx=1)
# Pointed conical horn extending toward +X (reaching X ~ +1.08m)
add_cyl(bm_anvil, 0.088, 0.012, 0.34, (AX + 0.28, AY, 0.815), rot=(0, math.radians(90), 0), segs=12, mat_idx=1)
# Hardy hole boss on heel
add_box(bm_anvil, (0.12, 0.19, 0.03), (AX - 0.22, AY, 0.885), mat_idx=1)
link_mesh('Forge_Horned_Anvil', bm_anvil, (IRON, STEEL))

# --- 6. Blacksmith Hammer, Tongs & Quench Bucket ---
bm_tools = bmesh.new()
# Blacksmith hammer resting atop the anvil
add_cyl(bm_tools, 0.016, 0.018, 0.36, (AX - 0.04, AY + 0.02, 0.90), rot=(math.radians(88), 0, math.radians(32)), segs=8, mat_idx=0)
add_box(bm_tools, (0.12, 0.055, 0.055), (AX + 0.04, AY - 0.07, 0.91), rot=(0, 0, math.radians(32)), mat_idx=1)

# Iron tongs hanging on side of stone hearth (X = HX + 0.62)
tx = HX + 0.61
add_box(bm_tools, (0.04, 0.28, 0.03), (tx, HY - 0.10, 0.62), mat_idx=1)
add_cyl(bm_tools, 0.010, 0.010, 0.38, (tx + 0.025, HY - 0.13, 0.44), rot=(math.radians(6), 0, 0), segs=8, mat_idx=1)
add_cyl(bm_tools, 0.010, 0.010, 0.38, (tx + 0.025, HY - 0.07, 0.44), rot=(math.radians(-6), 0, 0), segs=8, mat_idx=1)

# Banded wooden quench bucket beside stump (X=0.22, Y=-0.42, Z=0.00 to 0.34)
bx, by = 0.22, -0.42
add_cyl(bm_tools, 0.15, 0.18, 0.34, (bx, by, 0.17), segs=12, mat_idx=0)
add_cyl(bm_tools, 0.158, 0.162, 0.035, (bx, by, 0.08), segs=12, mat_idx=1)
add_cyl(bm_tools, 0.176, 0.182, 0.035, (bx, by, 0.27), segs=12, mat_idx=1)
link_mesh('Forge_Tools_And_Bucket', bm_tools, (OAK, IRON))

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
