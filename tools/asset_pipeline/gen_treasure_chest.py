"""
Generate a production-ready VEILKEEP prop: the Ironbound Treasure Chest.

Victorian Gothic / Arcane Steampunk treasure chest (~1.15m wide x 0.90m tall x 0.78m deep).
Features an ironbound dark-oak hollow chest body, brass corner brackets and bands,
a heavy front padlock plate with shackle, glowing gold/cyan interior loot tray
(`Chest_LootGlow`), and a separately named `Chest_Lid` whose origin sits cleanly
along the back top hinge edge so runtime rotation around X opens the lid smoothly.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_treasure_chest.py -- public/assets/models/props/treasure_chest.glb
"""
import bpy
import bmesh
import math
import os
import random
import sys
from mathutils import Euler, Matrix, Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'treasure_chest.glb')
OUT = os.path.abspath(OUT)

random.seed(42)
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


OAK_DARK = make_material('Chest_Oak_Dark', (0.11, 0.065, 0.040), 0.76, 0.02)
OAK_PLANK = make_material('Chest_Oak_Plank', (0.16, 0.095, 0.056), 0.70, 0.02)
IRON = make_material('Chest_Iron', (0.11, 0.115, 0.13), 0.48, 0.88)
BRASS = make_material('Chest_Brass', (0.62, 0.45, 0.16), 0.28, 0.92)
VELVET = make_material('Chest_Velvet', (0.24, 0.04, 0.055), 0.86, 0.0)
GOLD_LOOT = make_material('Chest_Gold_Coins', (0.92, 0.72, 0.20), 0.24, 0.94, (0.85, 0.58, 0.12), 0.72)
CYAN_LOOT = make_material('Chest_Veil_Gems', (0.08, 0.78, 0.95), 0.14, 0.08, (0.10, 0.76, 0.98), 1.18)


def link_mesh(name, bm, mat, smooth=False, location=(0, 0, 0), rotation=(0, 0, 0)):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        mesh.polygons.foreach_set('use_smooth', [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    obj.data.materials.append(mat)
    scene.collection.objects.link(obj)
    return obj


def add_box_to_bm(bm, size, center=(0, 0, 0), rot=(0, 0, 0), mat_idx=0):
    res = bmesh.ops.create_cube(bm, size=1.0)
    rot_m = Euler(rot, 'XYZ').to_matrix().to_4x4()
    scale_m = Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    trans_m = Matrix.Translation(center)
    xf = trans_m @ rot_m @ scale_m
    for v in res['verts']:
        v.co = xf @ v.co
    if mat_idx != 0:
        verts_set = set(res['verts'])
        for f in bm.faces:
            if all(v in verts_set for v in f.verts):
                f.material_index = mat_idx
    return res['verts']


def add_cyl_to_bm(bm, radius, depth, center=(0, 0, 0), rot=(0, 0, 0), segs=12, mat_idx=0):
    res = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs,
        radius1=radius, radius2=radius, depth=depth
    )
    rot_m = Euler(rot, 'XYZ').to_matrix().to_4x4()
    trans_m = Matrix.Translation(center)
    xf = trans_m @ rot_m
    for v in res['verts']:
        v.co = xf @ v.co
    if mat_idx != 0:
        verts_set = set(res['verts'])
        for f in bm.faces:
            if all(v in verts_set for v in f.verts):
                f.material_index = mat_idx
    return res['verts']


# Dimensions (Blender Z-up):
# Total footprint: X in [-0.575, 0.575] (1.15m), Y in [-0.39, 0.39] (0.78m), Z in [0.0, 0.90] (0.90m)
BODY_W = 1.06
BODY_D = 0.70
WALL_T = 0.065
BODY_Z0 = 0.05
BODY_Z1 = 0.51
HINGE_Y = BODY_D * 0.5   # +0.35 (back edge)
HINGE_Z = BODY_Z1        # 0.51

# --- 1. Hollow Ironbound Dark-Oak Chest Body (grounded at Z=0 via corner feet) ---
bm_body = bmesh.new()
# Bottom floor slab (Z=0.05 to 0.13)
add_box_to_bm(bm_body, (BODY_W, BODY_D, 0.08), (0, 0, BODY_Z0 + 0.04))
# Front & back walls (Z=0.13 to 0.51)
wall_h = BODY_Z1 - (BODY_Z0 + 0.08)
wall_cz = (BODY_Z0 + 0.08) + wall_h * 0.5
add_box_to_bm(bm_body, (BODY_W, WALL_T, wall_h), (0, -BODY_D * 0.5 + WALL_T * 0.5, wall_cz))
add_box_to_bm(bm_body, (BODY_W, WALL_T, wall_h), (0, BODY_D * 0.5 - WALL_T * 0.5, wall_cz))
# Left & right walls
side_len = BODY_D - 2.0 * WALL_T
add_box_to_bm(bm_body, (WALL_T, side_len, wall_h), (-BODY_W * 0.5 + WALL_T * 0.5, 0, wall_cz))
add_box_to_bm(bm_body, (WALL_T, side_len, wall_h), (BODY_W * 0.5 - WALL_T * 0.5, 0, wall_cz))
link_mesh('Chest_Body', bm_body, OAK_DARK)

# Plank ribs & beveled trim on front/back/sides
bm_planks = bmesh.new()
for idx, pz in enumerate((0.18, 0.31, 0.44)):
    add_box_to_bm(bm_planks, (BODY_W - 0.10, 0.018, 0.095), (0, -BODY_D * 0.5 - 0.005, pz))
    add_box_to_bm(bm_planks, (BODY_W - 0.10, 0.018, 0.095), (0, BODY_D * 0.5 + 0.005, pz))
    add_box_to_bm(bm_planks, (0.018, BODY_D - 0.10, 0.095), (-BODY_W * 0.5 - 0.005, 0, pz))
    add_box_to_bm(bm_planks, (0.018, BODY_D - 0.10, 0.095), (BODY_W * 0.5 + 0.005, 0, pz))
# Interior velvet liner
link_mesh('Chest_Planks', bm_planks, OAK_PLANK)

bm_velvet = bmesh.new()
add_box_to_bm(bm_velvet, (BODY_W - 2 * WALL_T - 0.01, BODY_D - 2 * WALL_T - 0.01, 0.03), (0, 0, 0.34))
link_mesh('Chest_Velvet_Liner', bm_velvet, VELVET)

# --- 2. Iron Straps, Rim Collar & Heavy Claw Feet (grounded at Z=0.000) ---
bm_iron = bmesh.new()
# 4 heavy stepped iron feet (Z=0.00 to 0.07)
for sx in (-1, 1):
    for sy in (-1, 1):
        fx = sx * (BODY_W * 0.5 - 0.055)
        fy = sy * (BODY_D * 0.5 - 0.055)
        add_box_to_bm(bm_iron, (0.14, 0.14, 0.05), (fx, fy, 0.025))
        add_box_to_bm(bm_iron, (0.11, 0.11, 0.04), (fx, fy, 0.065))

# Iron base skirt & upper rim collar around body
add_box_to_bm(bm_iron, (BODY_W + 0.03, BODY_D + 0.03, 0.045), (0, 0, BODY_Z0 + 0.022))
# Rim rails (hollow so cavity remains open!)
add_box_to_bm(bm_iron, (BODY_W + 0.04, 0.075, 0.045), (0, -BODY_D * 0.5 + 0.025, BODY_Z1 - 0.02))
add_box_to_bm(bm_iron, (BODY_W + 0.04, 0.075, 0.045), (0, BODY_D * 0.5 - 0.025, BODY_Z1 - 0.02))
add_box_to_bm(bm_iron, (0.075, BODY_D - 0.04, 0.045), (-BODY_W * 0.5 + 0.025, 0, BODY_Z1 - 0.02))
add_box_to_bm(bm_iron, (0.075, BODY_D - 0.04, 0.045), (BODY_W * 0.5 - 0.025, 0, BODY_Z1 - 0.02))

# Vertical iron straps wrapping body
for bx in (-0.33, 0.33):
    add_box_to_bm(bm_iron, (0.072, BODY_D + 0.045, BODY_Z1 - BODY_Z0 - 0.02), (bx, 0, (BODY_Z0 + BODY_Z1) * 0.5))
# Side carrying rings & mounts
for sx in (-1, 1):
    mx = sx * (BODY_W * 0.5 + 0.022)
    add_box_to_bm(bm_iron, (0.03, 0.14, 0.10), (mx, 0, 0.31))
    # Ring loop (octagonal segments)
    ring_x = sx * (BODY_W * 0.5 + 0.055)
    add_cyl_to_bm(bm_iron, 0.014, 0.13, (ring_x, 0, 0.24), rot=(math.radians(90), 0, 0), segs=8)
    add_cyl_to_bm(bm_iron, 0.014, 0.09, (ring_x - sx * 0.015, -0.065, 0.27), rot=(0, sx * math.radians(20), 0), segs=8)
    add_cyl_to_bm(bm_iron, 0.014, 0.09, (ring_x - sx * 0.015, 0.065, 0.27), rot=(0, sx * math.radians(20), 0), segs=8)
link_mesh('Chest_Iron_Hardware', bm_iron, IRON)

# --- 3. Brass Corner Brackets, Bands, Hinge Barrels & Rivets ---
bm_brass = bmesh.new()
for sx in (-1, 1):
    for sy in (-1, 1):
        cx = sx * (BODY_W * 0.5 + 0.012)
        cy = sy * (BODY_D * 0.5 + 0.012)
        add_box_to_bm(bm_brass, (0.075, 0.075, BODY_Z1 - BODY_Z0 + 0.01), (cx, cy, (BODY_Z0 + BODY_Z1) * 0.5))
        # Corner rivets
        for rz in (0.13, 0.28, 0.43):
            add_cyl_to_bm(bm_brass, 0.012, 0.02, (cx + sx * 0.032, cy, rz), rot=(0, math.radians(90), 0), segs=8)
            add_cyl_to_bm(bm_brass, 0.012, 0.02, (cx, cy + sy * 0.032, rz), rot=(math.radians(90), 0, 0), segs=8)

# Brass inlay trim strips on vertical iron bands
for bx in (-0.33, 0.33):
    add_box_to_bm(bm_brass, (0.036, BODY_D + 0.058, BODY_Z1 - BODY_Z0 - 0.06), (bx, 0, (BODY_Z0 + BODY_Z1) * 0.5))
    for rz in (0.14, 0.28, 0.42):
        for sy in (-1, 1):
            add_cyl_to_bm(bm_brass, 0.011, 0.02, (bx, sy * (BODY_D * 0.5 + 0.03), rz), rot=(math.radians(90), 0, 0), segs=8)

# Back hinge knuckles along (y=HINGE_Y, z=HINGE_Z)
for hx in (-0.33, 0.0, 0.33):
    add_cyl_to_bm(bm_brass, 0.024, 0.095, (hx, HINGE_Y + 0.018, HINGE_Z), rot=(0, math.radians(90), 0), segs=12)
link_mesh('Chest_Brass_Trim', bm_brass, BRASS)

# --- 4. Heavy Padlock Plate & Padlock on Front Face ---
bm_lock = bmesh.new()
front_y = -BODY_D * 0.5 - 0.022
# Escutcheon plate
add_box_to_bm(bm_lock, (0.19, 0.028, 0.22), (0, front_y, 0.36), mat_idx=0)
# Corner bolts
for lx in (-0.07, 0.07):
    for lz in (0.28, 0.44):
        add_cyl_to_bm(bm_lock, 0.012, 0.038, (lx, front_y - 0.008, lz), rot=(math.radians(90), 0, 0), segs=8, mat_idx=1)
# Heavy padlock body + iron shackle
add_box_to_bm(bm_lock, (0.11, 0.048, 0.13), (0, front_y - 0.026, 0.31), mat_idx=1)
add_box_to_bm(bm_lock, (0.07, 0.056, 0.08), (0, front_y - 0.028, 0.31), mat_idx=0)
# Shackle hoop
add_cyl_to_bm(bm_lock, 0.014, 0.06, (-0.034, front_y - 0.026, 0.40), segs=10, mat_idx=0)
add_cyl_to_bm(bm_lock, 0.014, 0.06, (0.034, front_y - 0.026, 0.40), segs=10, mat_idx=0)
add_cyl_to_bm(bm_lock, 0.014, 0.082, (0, front_y - 0.026, 0.43), rot=(0, math.radians(90), 0), segs=10, mat_idx=0)

mesh_lock = bpy.data.meshes.new('Chest_PadlockPlate')
bmesh.ops.recalc_face_normals(bm_lock, faces=bm_lock.faces)
bm_lock.to_mesh(mesh_lock)
bm_lock.free()
obj_lock = bpy.data.objects.new('Chest_PadlockPlate', mesh_lock)
obj_lock.data.materials.append(BRASS)
obj_lock.data.materials.append(IRON)
scene.collection.objects.link(obj_lock)

# --- 5. Glowing Gold & Cyan Interior Loot Tray (`Chest_LootGlow`) ---
bm_loot = bmesh.new()
# Gold coin mound bed inside cavity (mat_idx=0)
for ix in range(-4, 5):
    for iy in range(-2, 3):
        cx = ix * 0.092 + random.uniform(-0.012, 0.012)
        cy = iy * 0.096 + random.uniform(-0.012, 0.012)
        dist = math.hypot(cx / 0.45, cy / 0.26)
        if dist < 1.05:
            cz = 0.365 + (1.0 - dist * 0.65) * 0.075
            add_cyl_to_bm(
                bm_loot, 0.052, 0.022, (cx, cy, cz),
                rot=(random.uniform(-0.22, 0.22), random.uniform(-0.22, 0.22), random.uniform(0, math.tau)),
                segs=10, mat_idx=0
            )
# Stacked gold bullion bars
for bx, by, bz, rz in [(-0.22, 0.06, 0.42, 0.25), (0.20, -0.05, 0.42, -0.35), (0.02, 0.09, 0.43, 0.08)]:
    add_box_to_bm(bm_loot, (0.14, 0.07, 0.045), (bx, by, bz), rot=(0.06, -0.05, rz), mat_idx=0)

# Glowing cyan arcane veil-crystal gems nestled in the gold (mat_idx=1)
gem_spots = [
    (0.0, -0.02, 0.455, 0.055, 0.11, (0.12, -0.08, 0.4)),
    (-0.14, -0.06, 0.435, 0.040, 0.085, (-0.25, 0.18, 1.1)),
    (0.15, 0.04, 0.440, 0.042, 0.090, (0.20, -0.22, 2.2)),
    (-0.28, 0.02, 0.415, 0.034, 0.075, (0.18, 0.26, 0.7)),
    (0.29, -0.04, 0.415, 0.036, 0.078, (-0.15, -0.24, 1.8)),
]
for gx, gy, gz, rad, h, grot in gem_spots:
    res = bmesh.ops.create_cone(bm_loot, cap_ends=True, cap_tris=False, segments=6, radius1=rad, radius2=0.006, depth=h)
    xf = Matrix.Translation((gx, gy, gz)) @ Euler(grot, 'XYZ').to_matrix().to_4x4()
    for v in res['verts']:
        v.co = xf @ v.co
    vset = set(res['verts'])
    for f in bm_loot.faces:
        if all(v in vset for v in f.verts):
            f.material_index = 1

bmesh.ops.recalc_face_normals(bm_loot, faces=bm_loot.faces)
mesh_loot = bpy.data.meshes.new('Chest_LootGlow')
bm_loot.to_mesh(mesh_loot)
bm_loot.free()
obj_loot = bpy.data.objects.new('Chest_LootGlow', mesh_loot)
obj_loot.data.materials.append(GOLD_LOOT)
obj_loot.data.materials.append(CYAN_LOOT)
scene.collection.objects.link(obj_loot)

# --- 6. Separately Named `Chest_Lid` (Origin at back top edge: (0, HINGE_Y, HINGE_Z)) ---
# Local coords relative to pivot (0, 0.35, 0.51):
#   y_local in [-BODY_D, 0.0] (back hinge at 0.0, front lip at -0.70)
#   z_local in [0.0, 0.39] (total world Z up to 0.51 + 0.39 = 0.90m)
bm_lid = bmesh.new()
# Build a vaulted gothic arch lid profile extruded along X
arch_segs = 10
half_d = BODY_D * 0.5
half_w = BODY_W * 0.5
arch_r = half_d
lid_h = 0.33

# Create arched oak lid shell (outer & inner curve)
def make_arch_strip(bm, x0, x1, r_outer, r_inner, h_scale, y_center_local, mat_idx=0):
    outer_rings = []
    inner_rings = []
    for x in (x0, x1):
        oring = []
        iring = []
        for i in range(arch_segs + 1):
            t = i / arch_segs
            ang = math.pi * (1.0 - t)  # pi (back y=0) to 0 (front y=-BODY_D)
            # In local Y: center is -half_d; back edge at ang=pi -> y_local=0, front at ang=0 -> y_local=-BODY_D
            cy = y_center_local - math.cos(ang) * r_outer
            cz = math.sin(ang) * r_outer * h_scale
            oring.append(bm.verts.new((x, cy, cz)))
            cy_i = y_center_local - math.cos(ang) * r_inner
            cz_i = math.sin(ang) * r_inner * h_scale
            iring.append(bm.verts.new((x, cy_i, cz_i)))
        outer_rings.append(oring)
        inner_rings.append(iring)

    created_faces = []
    for i in range(arch_segs):
        created_faces.append(bm.faces.new((outer_rings[0][i], outer_rings[0][i + 1], outer_rings[1][i + 1], outer_rings[1][i])))
        created_faces.append(bm.faces.new((inner_rings[1][i], inner_rings[1][i + 1], inner_rings[0][i + 1], inner_rings[0][i])))
    # Front and back bottom lip faces
    created_faces.append(bm.faces.new((outer_rings[0][0], inner_rings[0][0], inner_rings[1][0], outer_rings[1][0])))
    created_faces.append(bm.faces.new((inner_rings[0][-1], outer_rings[0][-1], outer_rings[1][-1], inner_rings[1][-1])))
    # End caps
    for side_idx in (0, 1):
        for i in range(arch_segs):
            if side_idx == 0:
                created_faces.append(bm.faces.new((outer_rings[0][i], inner_rings[0][i], inner_rings[0][i + 1], outer_rings[0][i + 1])))
            else:
                created_faces.append(bm.faces.new((inner_rings[1][i], outer_rings[1][i], outer_rings[1][i + 1], inner_rings[1][i + 1])))
    for f in created_faces:
        f.material_index = mat_idx

# Main dark-oak vaulted lid (mat_idx=0: OAK_DARK)
make_arch_strip(bm_lid, -half_w, half_w, half_d, half_d - 0.055, lid_h / half_d, -half_d, mat_idx=0)

# Two iron barrel straps arching over the lid (mat_idx=1: IRON)
for bx in (-0.33, 0.33):
    make_arch_strip(bm_lid, bx - 0.038, bx + 0.038, half_d + 0.022, half_d - 0.005, (lid_h + 0.020) / half_d, -half_d, mat_idx=1)

# Left & right brass end-rim bands + center brass crest band (mat_idx=2: BRASS)
for bx in (-half_w - 0.015, -0.33, 0.33, half_w - 0.025):
    w_band = 0.042 if abs(bx) > 0.4 else 0.022
    make_arch_strip(bm_lid, bx, bx + w_band, half_d + 0.028, half_d + 0.002, (lid_h + 0.026) / half_d, -half_d, mat_idx=2)

# Brass gothic crest ridge along top crown (raises peak to Z_local = 0.39 -> world Z = 0.90m)
add_box_to_bm(bm_lid, (BODY_W + 0.05, 0.055, 0.048), (0, -half_d, lid_h + 0.036), mat_idx=2)
# Center brass finial crest & front lid hasp latch
add_box_to_bm(bm_lid, (0.14, 0.075, 0.055), (0, -half_d, lid_h + 0.042), mat_idx=2)
add_box_to_bm(bm_lid, (0.09, 0.036, 0.10), (0, -BODY_D - 0.015, 0.02), mat_idx=2)
# Lid lower brass rim flange
add_box_to_bm(bm_lid, (BODY_W + 0.05, 0.045, 0.038), (0, -BODY_D + 0.01, 0.018), mat_idx=2)
add_box_to_bm(bm_lid, (BODY_W + 0.05, 0.045, 0.038), (0, -0.01, 0.018), mat_idx=2)

bmesh.ops.recalc_face_normals(bm_lid, faces=bm_lid.faces)
mesh_lid = bpy.data.meshes.new('Chest_Lid')
bm_lid.to_mesh(mesh_lid)
bm_lid.free()
obj_lid = bpy.data.objects.new('Chest_Lid', mesh_lid)
obj_lid.location = (0.0, HINGE_Y, HINGE_Z)
obj_lid.data.materials.append(OAK_DARK)
obj_lid.data.materials.append(IRON)
obj_lid.data.materials.append(BRASS)
scene.collection.objects.link(obj_lid)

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
