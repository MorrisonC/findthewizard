"""
Generate a production-ready VEILKEEP prop: the Town Notice Board.

Victorian Gothic / Arcane Steampunk town bounty board (~1.9m wide x 2.35m tall x 0.6m deep).
Features twin heavy timber posts seated in stepped gothic stone footings, a pitched slate
shingle canopy with iron ridge finials, a framed cork/oak backing board pinned with
5 parchment bounty notices & crimson wax seals, plus a glowing hanging brass lantern.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_notice_board.py -- public/assets/models/props/town_notice_board.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Euler, Matrix, Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'town_notice_board.glb')
OUT = os.path.abspath(OUT)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'


def make_material(name, base, rough, metal=0.0, emissive=None, strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*base, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if alpha < 1.0:
        bsdf.inputs['Alpha'].default_value = alpha
    if emissive:
        bsdf.inputs['Emission Color'].default_value = (*emissive, 1.0)
        bsdf.inputs['Emission Strength'].default_value = strength
    return mat


STONE = make_material('Notice_Stone_Footing', (0.22, 0.23, 0.26), 0.90, 0.03)
OAK_DARK = make_material('Notice_Oak_Frame', (0.12, 0.075, 0.045), 0.78, 0.02)
CORK = make_material('Notice_Cork_Board', (0.34, 0.22, 0.13), 0.92, 0.0)
SLATE = make_material('Notice_Slate_Shingle', (0.14, 0.155, 0.19), 0.80, 0.06)
IRON = make_material('Notice_Iron', (0.11, 0.115, 0.13), 0.48, 0.88)
BRASS = make_material('Notice_Brass', (0.58, 0.42, 0.16), 0.28, 0.90)
PARCHMENT = make_material('Notice_Parchment', (0.82, 0.75, 0.56), 0.78, 0.0, (0.76, 0.66, 0.44), 0.14)
WAX_CRIMSON = make_material('Notice_Wax_Seal', (0.56, 0.045, 0.055), 0.46, 0.04)
INK_DARK = make_material('Notice_Ink_Marks', (0.10, 0.07, 0.05), 0.85, 0.0)
LANTERN_GLASS = make_material('Notice_Lantern_Glass', (0.95, 0.72, 0.32), 0.14, 0.04, alpha=0.45)
LANTERN_GLOW = make_material('Notice_Lantern_Glow', (1.0, 0.65, 0.18), 0.20, 0.0, (1.0, 0.58, 0.14), 1.18)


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


# Bounds target: ~1.90m wide (X), ~2.35m tall (Z), ~0.60m deep (Y)
POST_X = 0.80

# --- 1. Stepped Stone Footings (Z=0.00 to 0.28) ---
bm_stone = bmesh.new()
for sx in (-1, 1):
    px = sx * POST_X
    add_box(bm_stone, (0.28, 0.34, 0.14), (px, 0, 0.07))
    add_box(bm_stone, (0.22, 0.26, 0.14), (px, 0, 0.21), taper=0.88)
link_mesh('NoticeBoard_Stone_Footings', bm_stone, STONE)

# --- 2. Heavy Oak Posts, Frame & Cork Backing Board ---
bm_timber = bmesh.new()
# Twin vertical posts (Z=0.26 to 2.04)
for sx in (-1, 1):
    px = sx * POST_X
    add_box(bm_timber, (0.14, 0.14, 1.78), (px, 0, 1.15))
    # Front/back shoe feet extensions for stability
    add_box(bm_timber, (0.12, 0.08, 0.30), (px, -0.10, 0.36), rot=(math.radians(18), 0, 0))
    add_box(bm_timber, (0.12, 0.08, 0.30), (px, 0.10, 0.36), rot=(math.radians(-18), 0, 0))
    # Top diagonal canopy braces
    add_box(bm_timber, (0.08, 0.36, 0.08), (px, 0, 1.92))

# Lower sill rail & upper header lintel framing the cork board
add_box(bm_timber, (1.50, 0.10, 0.10), (0, 0, 0.86))
add_box(bm_timber, (1.50, 0.10, 0.11), (0, 0, 1.90))
# Gable rafters under slate roof
add_box(bm_timber, (1.84, 0.09, 0.08), (0, 0, 2.18))
for rx in (-0.82, 0.0, 0.82):
    add_box(bm_timber, (0.07, 0.36, 0.06), (rx, -0.15, 2.08), rot=(math.radians(-32), 0, 0))
    add_box(bm_timber, (0.07, 0.36, 0.06), (rx, 0.15, 2.08), rot=(math.radians(32), 0, 0))

# Cork/oak backing board inset between Z=0.91 and 1.85 (mat_idx=1)
add_box(bm_timber, (1.46, 0.055, 0.94), (0, 0, 1.38), mat_idx=1)
link_mesh('NoticeBoard_Frame_And_Backing', bm_timber, (OAK_DARK, CORK))

# --- 3. Pitched Slate Shingle Canopy & Iron Ridge Finials (Z=1.94 to 2.35m) ---
bm_roof = bmesh.new()
# Layered slate shingle courses on front (-Y) and back (+Y) pitches
pitch = math.radians(32)
for row in range(3):
    t = row / 2.0  # 0 (eave) to 1 (ridge)
    y_off = 0.23 - t * 0.165
    z_off = 2.02 + t * 0.105
    for col in range(8):
        sx = -0.79 + col * 0.226
        add_box(bm_roof, (0.218, 0.14, 0.026), (sx, -y_off, z_off), rot=(-pitch, 0, 0), mat_idx=0)
        add_box(bm_roof, (0.218, 0.14, 0.026), (sx, y_off, z_off), rot=(pitch, 0, 0), mat_idx=0)

# Iron ridge cap & gothic crest spikes reaching Z=2.35m (mat_idx=1: IRON)
add_box(bm_roof, (1.90, 0.09, 0.06), (0, 0, 2.21), mat_idx=1)
for fx in (-0.88, -0.44, 0.0, 0.44, 0.88):
    add_cyl(bm_roof, 0.026, 0.004, 0.11, (fx, 0, 2.295), segs=6, mat_idx=1)

# Iron corner straps & post bolts (mat_idx=1)
for sx in (-1, 1):
    for bz in (0.86, 1.90):
        add_box(bm_roof, (0.16, 0.155, 0.065), (sx * POST_X, 0, bz), mat_idx=1)
link_mesh('NoticeBoard_Slate_Canopy', bm_roof, (SLATE, IRON))

# --- 4. Five Parchment Bounty Notices & Crimson Wax Seals (Front -Y face) ---
bm_notices = bmesh.new()
# 5 varied notices arranged across the cork board front face (y ~ -0.036)
notices = [
    (-0.50, 1.56, 0.28, 0.36, 0.05),
    (-0.15, 1.58, 0.25, 0.32, -0.06),
    (0.24, 1.54, 0.30, 0.38, 0.04),
    (-0.32, 1.15, 0.31, 0.34, -0.03),
    (0.18, 1.14, 0.27, 0.33, 0.07),
]
for idx, (nx, nz, nw, nh, tilt_y) in enumerate(notices):
    ny = -0.038 - (idx % 2) * 0.004
    # Slightly curled parchment sheet (mat_idx=0)
    add_box(bm_notices, (nw, 0.010, nh), (nx, ny, nz), rot=(0, tilt_y, 0), mat_idx=0)
    # Dark ink header & text lines on front of parchment (mat_idx=2)
    add_box(bm_notices, (nw * 0.65, 0.004, 0.024), (nx, ny - 0.007, nz + nh * 0.22), rot=(0, tilt_y, 0), mat_idx=2)
    add_box(bm_notices, (nw * 0.72, 0.004, 0.014), (nx, ny - 0.007, nz + nh * 0.04), rot=(0, tilt_y, 0), mat_idx=2)
    add_box(bm_notices, (nw * 0.58, 0.004, 0.014), (nx, ny - 0.007, nz - nh * 0.12), rot=(0, tilt_y, 0), mat_idx=2)
    # Crimson wax seal pinning top center (mat_idx=1)
    seal_z = nz + nh * 0.40
    add_cyl(bm_notices, 0.032, 0.028, 0.016, (nx, ny - 0.010, seal_z), rot=(math.radians(90), 0, 0), segs=10, mat_idx=1)
    # Brass pin tack center (mat_idx=3)
    add_cyl(bm_notices, 0.010, 0.006, 0.014, (nx, ny - 0.017, seal_z), rot=(math.radians(90), 0, 0), segs=8, mat_idx=3)

link_mesh('NoticeBoard_Bounty_Notices', bm_notices, (PARCHMENT, WAX_CRIMSON, INK_DARK, BRASS))

# --- 5. Glowing Hanging Brass Lantern (Right Post Bracket) ---
bm_lan = bmesh.new()
# Curved wrought-iron hanger arm extending from right post (+X) toward front-right (mat_idx=0: IRON)
arm_x = POST_X + 0.06
add_box(bm_lan, (0.22, 0.035, 0.035), (arm_x, -0.06, 1.88), rot=(0, 0, math.radians(-20)), mat_idx=0)
lx, ly, lz = POST_X + 0.14, -0.10, 1.66
add_cyl(bm_lan, 0.009, 0.009, 0.14, (lx, ly, lz + 0.14), segs=8, mat_idx=0)
# Brass hood, pan & cage (mat_idx=1: BRASS)
add_cyl(bm_lan, 0.105, 0.022, 0.085, (lx, ly, lz + 0.045), segs=6, mat_idx=1)
add_cyl(bm_lan, 0.075, 0.065, 0.028, (lx, ly, lz - 0.135), segs=6, mat_idx=1)
for i in range(6):
    ang = (i / 6.0) * math.tau
    add_cyl(bm_lan, 0.007, 0.007, 0.15, (lx + math.cos(ang) * 0.070, ly + math.sin(ang) * 0.070, lz - 0.045), segs=6, mat_idx=1)
# Glass & emissive core (mat_idx=2, 3)
add_cyl(bm_lan, 0.066, 0.060, 0.14, (lx, ly, lz - 0.045), segs=6, mat_idx=2)
res_f = bmesh.ops.create_icosphere(bm_lan, subdivisions=2, radius=0.038)
for v in res_f['verts']:
    v.co.z *= 1.35
    v.co += Vector((lx, ly, lz - 0.045))
vset_f = set(res_f['verts'])
for f in bm_lan.faces:
    if all(v in vset_f for v in f.verts):
        f.material_index = 3

link_mesh('NoticeBoard_Lantern', bm_lan, (IRON, BRASS, LANTERN_GLASS, LANTERN_GLOW))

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
