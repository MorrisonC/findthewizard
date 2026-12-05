"""
Generate a production-ready VEILKEEP modular kit piece: the Town Market Stall.

Victorian Gothic / Arcane Steampunk apothecary & merchant stall (~2.8m wide x 2.45m tall x 1.6m deep).
Features heavy chamfered timber posts & crossbeams grounded on stone plinths, a pitched
crimson-and-cream striped canvas awning roof with scalloped valance, a planked oak counter
stocked with apothecary crates and glowing potion jars, plus a hanging warm brass lantern.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_town_stall.py -- public/assets/models/kit/town_market_stall.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Euler, Matrix, Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'town_market_stall.glb')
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


TIMBER_DARK = make_material('Stall_Timber_Dark', (0.12, 0.075, 0.045), 0.78, 0.02)
TIMBER_PLANK = make_material('Stall_Timber_Plank', (0.20, 0.13, 0.075), 0.72, 0.02)
STONE = make_material('Stall_Stone_Footing', (0.22, 0.23, 0.26), 0.90, 0.03)
IRON = make_material('Stall_Iron', (0.12, 0.12, 0.14), 0.48, 0.88)
BRASS = make_material('Stall_Brass', (0.58, 0.42, 0.16), 0.28, 0.90)
CANVAS_CRIMSON = make_material('Stall_Awning_Crimson', (0.42, 0.055, 0.065), 0.86, 0.0)
CANVAS_CREAM = make_material('Stall_Awning_Cream', (0.76, 0.69, 0.54), 0.84, 0.0)
POTION_CYAN = make_material('Stall_Potion_Cyan', (0.08, 0.72, 0.90), 0.16, 0.05, (0.08, 0.72, 0.92), 0.95)
POTION_EMERALD = make_material('Stall_Potion_Emerald', (0.10, 0.72, 0.34), 0.16, 0.05, (0.10, 0.74, 0.34), 0.88)
LANTERN_GLASS = make_material('Stall_Lantern_Glass', (0.95, 0.72, 0.32), 0.14, 0.04, alpha=0.45)
LANTERN_GLOW = make_material('Stall_Lantern_Glow', (1.0, 0.65, 0.18), 0.20, 0.0, (1.0, 0.58, 0.14), 1.25)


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


def add_box(bm, size, center=(0, 0, 0), rot=(0, 0, 0), mat_idx=0):
    res = bmesh.ops.create_cube(bm, size=1.0)
    xf = Matrix.Translation(center) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1.0))
    for v in res['verts']:
        v.co = xf @ v.co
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


# Footprint: X in [-1.40, 1.40] (2.80m), Y in [-0.80, 0.80] (1.60m), Z in [0.0, 2.45] (2.45m)
POST_X = 1.24
POST_Y_FRONT = -0.62
POST_Y_BACK = 0.62

# --- 1. Stone Footings & Timber Frame ---
bm_stone = bmesh.new()
for sx in (-1, 1):
    for py in (POST_Y_FRONT, POST_Y_BACK):
        add_box(bm_stone, (0.22, 0.22, 0.14), (sx * POST_X, py, 0.07))
link_mesh('Stall_Stone_Footings', bm_stone, STONE)

bm_frame = bmesh.new()
# Front posts (Z=0.14 to 2.08) and Back posts (Z=0.14 to 2.38)
for sx in (-1, 1):
    px = sx * POST_X
    add_box(bm_frame, (0.12, 0.12, 1.94), (px, POST_Y_FRONT, 0.14 + 0.97))
    add_box(bm_frame, (0.12, 0.12, 2.24), (px, POST_Y_BACK, 0.14 + 1.12))
    # Side bottom rails & top tie beams
    add_box(bm_frame, (0.09, POST_Y_BACK - POST_Y_FRONT, 0.09), (px, 0, 0.22))
    add_box(bm_frame, (0.10, 1.38, 0.10), (px, 0, 2.18), rot=(math.radians(-14), 0, 0))
    # Diagonal knee braces on front & back
    add_box(bm_frame, (0.07, 0.07, 0.42), (px - sx * 0.18, POST_Y_FRONT, 1.88), rot=(0, sx * math.radians(45), 0))
    add_box(bm_frame, (0.07, 0.07, 0.42), (px - sx * 0.18, POST_Y_BACK, 2.18), rot=(0, sx * math.radians(45), 0))

# Horizontal front/back purlins & ridge header
add_box(bm_frame, (2.68, 0.10, 0.11), (0, POST_Y_FRONT, 2.05))
add_box(bm_frame, (2.68, 0.10, 0.11), (0, POST_Y_BACK, 2.36))
add_box(bm_frame, (2.60, 0.08, 0.08), (0, 0, 2.21))
# Front-right bracket beam extension for hanging lantern
add_box(bm_frame, (0.28, 0.08, 0.08), (-POST_X - 0.06, POST_Y_FRONT - 0.08, 2.02))
link_mesh('Stall_Timber_Frame', bm_frame, TIMBER_DARK)

# --- 2. Planked Counter, Apron & Lower Shelf ---
bm_counter = bmesh.new()
# Counter top planks (Y in [-0.70, 0.10], Z=0.86 to 0.93)
for i in range(5):
    py = -0.62 + i * 0.165
    add_box(bm_counter, (2.56, 0.152, 0.065), (0, py, 0.895))
# Counter support legs & front apron boards
for cx in (-1.20, 0.0, 1.20):
    add_box(bm_counter, (0.09, 0.09, 0.86), (cx, 0.04, 0.43))
for i in range(10):
    px = -1.125 + i * 0.25
    add_box(bm_counter, (0.23, 0.04, 0.68), (px, -0.66, 0.50))
# Lower storage shelf (Z=0.26)
for i in range(3):
    py = -0.45 + i * 0.21
    add_box(bm_counter, (2.42, 0.19, 0.04), (0, py, 0.26))
# Back half-wall slat paneling (Z=0.22 to 1.05)
for bz in (0.36, 0.58, 0.80, 1.02):
    add_box(bm_counter, (2.48, 0.04, 0.17), (0, POST_Y_BACK - 0.02, bz))
link_mesh('Stall_Plank_Counter', bm_counter, TIMBER_PLANK)

# --- 3. Pitched Striped Crimson & Cream Canvas Awning Roof (max Z = 2.45m) ---
bm_awning = bmesh.new()
# Sloped awning roof pitched from back (y=+0.78, z=2.45) to front overhang (y=-0.80, z=2.02)
num_stripes = 12
stripe_w = 2.80 / num_stripes
roof_tilt = math.atan2(2.45 - 2.02, 1.58)  # ~15.2 deg
roof_len = math.hypot(1.58, 0.43)
for i in range(num_stripes):
    sx = -1.40 + (i + 0.5) * stripe_w
    mat_idx = i % 2  # 0=Crimson, 1=Cream
    add_box(bm_awning, (stripe_w - 0.004, roof_len, 0.042), (sx, -0.01, 2.235), rot=(-roof_tilt, 0, 0), mat_idx=mat_idx)
    # Scalloped hanging front valance flap
    add_box(bm_awning, (stripe_w - 0.008, 0.028, 0.17), (sx, -0.785, 1.94), mat_idx=mat_idx)
    add_cyl(bm_awning, stripe_w * 0.46, stripe_w * 0.46, 0.028, (sx, -0.785, 1.855), rot=(math.radians(90), 0, 0), segs=10, mat_idx=mat_idx)

link_mesh('Stall_Striped_Awning', bm_awning, (CANVAS_CRIMSON, CANVAS_CREAM))

# --- 4. Apothecary Crates, Potion Jars & Merchant Goods ---
bm_props = bmesh.new()
# Wooden apothecary crate on counter left (X=-0.76, Y=-0.28, Z=0.93..1.18)
add_box(bm_props, (0.44, 0.34, 0.03), (-0.76, -0.28, 0.945), mat_idx=0)
for sy in (-0.435, -0.125):
    add_box(bm_props, (0.44, 0.03, 0.22), (-0.76, sy, 1.055), mat_idx=0)
for sx in (-0.965, -0.555):
    add_box(bm_props, (0.03, 0.31, 0.22), (sx, -0.28, 1.055), mat_idx=0)

# Second storage crate under counter on shelf (X=0.68, Y=-0.22, Z=0.28..0.58)
add_box(bm_props, (0.56, 0.40, 0.28), (0.68, -0.22, 0.42), rot=(0, 0, 0.14), mat_idx=0)
add_box(bm_props, (0.58, 0.42, 0.04), (0.68, -0.22, 0.56), rot=(0, 0, 0.14), mat_idx=0)

# Iron crate corner straps (mat_idx=1)
add_box(bm_props, (0.46, 0.36, 0.025), (-0.76, -0.28, 1.15), mat_idx=1)
add_box(bm_props, (0.58, 0.42, 0.03), (0.68, -0.22, 0.31), rot=(0, 0, 0.14), mat_idx=1)

# Brass apothecary balance scales on counter center-right (mat_idx=2)
add_cyl(bm_props, 0.08, 0.10, 0.03, (0.28, -0.30, 0.945), segs=12, mat_idx=2)
add_cyl(bm_props, 0.015, 0.015, 0.34, (0.28, -0.30, 1.12), segs=10, mat_idx=2)
add_box(bm_props, (0.30, 0.02, 0.02), (0.28, -0.30, 1.28), rot=(0, 0.06, 0), mat_idx=2)
add_cyl(bm_props, 0.065, 0.055, 0.025, (0.14, -0.30, 1.16), segs=12, mat_idx=2)
add_cyl(bm_props, 0.065, 0.055, 0.025, (0.42, -0.30, 1.18), segs=12, mat_idx=2)

# Glowing apothecary elixir jars & bottles inside crate and along counter (mat_idx=3 cyan, mat_idx=4 emerald)
jars = [
    (-0.84, -0.28, 1.04, 0.055, 0.16, 3),
    (-0.70, -0.22, 1.06, 0.062, 0.20, 4),
    (-0.72, -0.35, 1.02, 0.048, 0.13, 3),
    (-0.26, -0.26, 1.03, 0.065, 0.20, 3),
    (-0.10, -0.38, 1.01, 0.052, 0.16, 4),
    (0.76, -0.32, 1.04, 0.072, 0.22, 4),
    (0.92, -0.22, 1.02, 0.055, 0.18, 3),
]
for jx, jy, jz, jr, jh, m_idx in jars:
    add_cyl(bm_props, jr, jr * 0.85, jh, (jx, jy, jz), segs=12, mat_idx=m_idx)
    add_cyl(bm_props, jr * 0.36, jr * 0.42, 0.05, (jx, jy, jz + jh * 0.5 + 0.025), segs=10, mat_idx=m_idx)
    # Brass stopper cap
    add_cyl(bm_props, jr * 0.40, jr * 0.32, 0.035, (jx, jy, jz + jh * 0.5 + 0.065), segs=8, mat_idx=2)

link_mesh('Stall_Apothecary_Goods', bm_props, (TIMBER_PLANK, IRON, BRASS, POTION_CYAN, POTION_EMERALD))

# --- 5. Hanging Warm Brass Lantern (Front-Left Post) ---
bm_lan = bmesh.new()
lx, ly, lz = -POST_X - 0.12, POST_Y_FRONT - 0.10, 1.72
# Iron hook & chain link (mat_idx=0: IRON)
add_cyl(bm_lan, 0.012, 0.012, 0.24, (lx, ly, lz + 0.18), segs=8, mat_idx=0)
# Brass lantern cap, bottom pan & 4 cage struts (mat_idx=1: BRASS)
add_cyl(bm_lan, 0.125, 0.025, 0.10, (lx, ly, lz + 0.05), segs=6, mat_idx=1)
add_cyl(bm_lan, 0.09, 0.08, 0.03, (lx, ly, lz - 0.16), segs=6, mat_idx=1)
for i in range(6):
    ang = (i / 6.0) * math.tau
    add_cyl(bm_lan, 0.008, 0.008, 0.18, (lx + math.cos(ang) * 0.082, ly + math.sin(ang) * 0.082, lz - 0.06), segs=6, mat_idx=1)
# Translucent glass cylinder (mat_idx=2: LANTERN_GLASS)
add_cyl(bm_lan, 0.078, 0.072, 0.17, (lx, ly, lz - 0.06), segs=6, mat_idx=2)
# Emissive flame core (mat_idx=3: LANTERN_GLOW)
res_f = bmesh.ops.create_icosphere(bm_lan, subdivisions=2, radius=0.044)
for v in res_f['verts']:
    v.co.z *= 1.35
    v.co += Vector((lx, ly, lz - 0.06))
vset_f = set(res_f['verts'])
for f in bm_lan.faces:
    if all(v in vset_f for v in f.verts):
        f.material_index = 3

link_mesh('Stall_Hanging_Lantern', bm_lan, (IRON, BRASS, LANTERN_GLASS, LANTERN_GLOW))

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
