"""
Generate a production-ready VEILKEEP story prop: the Warden Ledger Desk.

Used by the Prison Block (PB1-PB4). A heavy ironbound oak sentencing desk with
a sloped lectern top, open gilded iron ledger book, hanging jailer keyring hook,
and a hooded brass inquisitor lantern glowing warm amber.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_warden_ledger_desk.py -- public/assets/models/props/warden_ledger_desk.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Matrix, Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'warden_ledger_desk.glb')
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


OAK = make_material('Warden_Oak', (0.14, 0.085, 0.052), 0.72, 0.02)
OAK_DARK = make_material('Warden_Oak_Dark', (0.09, 0.055, 0.034), 0.78, 0.02)
IRON = make_material('Warden_Iron', (0.12, 0.12, 0.14), 0.50, 0.86)
BRASS = make_material('Warden_Brass', (0.54, 0.40, 0.16), 0.30, 0.90)
LEATHER = make_material('Warden_Leather', (0.26, 0.06, 0.055), 0.62, 0.04)
PARCHMENT = make_material('Warden_Parchment', (0.82, 0.75, 0.58), 0.74, 0.0, (0.78, 0.66, 0.42), 0.18)
LANTERN_GLASS = make_material('Warden_Lantern_Glass', (0.94, 0.68, 0.28), 0.14, 0.04, alpha=0.40)
LANTERN_GLOW = make_material('Warden_Lantern_Glow', (1.0, 0.64, 0.16), 0.20, 0.0, (1.0, 0.56, 0.12), 1.25)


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


def add_box(name, size, location, mat, rotation=(0, 0, 0), taper=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
        if taper != 1.0 and v.co.z > 0:
            v.co.x *= taper
            v.co.y *= taper
    return link_mesh(name, bm, mat, smooth=False, location=location, rotation=rotation)


# --- 1. Heavy Ironbound Oak Sentencing Desk Base (grounded at Z=0) ---
# Plinth skirt
add_box('Desk_Base_Plinth', (1.36, 0.86, 0.12), (0, 0, 0.06), OAK_DARK, taper=0.96)

# Main cabinet body (Z=0.12 to 0.98)
add_box('Desk_Cabinet_Body', (1.24, 0.74, 0.86), (0, 0, 0.55), OAK)

# Recessed gothic front/back oak panels & drawer faces
for side, sy in [('Front', -0.375), ('Back', 0.375)]:
    for idx, px in enumerate([-0.36, 0.0, 0.36]):
        add_box(f'Desk_Panel_{side}_{idx}', (0.28, 0.03, 0.58), (px, sy, 0.54), OAK_DARK)

# Heavy wrought-iron corner straps & horizontal reinforcement bands
bm_iron = bmesh.new()
def append_cube(bm, size, loc):
    res = bmesh.ops.create_cube(bm, size=1.0)
    for v in res['verts']:
        v.co.x = v.co.x * size[0] + loc[0]
        v.co.y = v.co.y * size[1] + loc[1]
        v.co.z = v.co.z * size[2] + loc[2]

# Four iron corner angle brackets
for sx in (-0.625, 0.625):
    for sy in (-0.375, 0.375):
        append_cube(bm_iron, (0.065, 0.065, 0.88), (sx, sy, 0.55))
# Horizontal iron belly straps & top collar
for sz in (0.16, 0.94):
    append_cube(bm_iron, (1.29, 0.79, 0.055), (0, 0, sz))
# Iron rivet studs along straps
for sx in (-0.54, -0.18, 0.18, 0.54):
    for sy in (-0.40, 0.40):
        for sz in (0.16, 0.94):
            append_cube(bm_iron, (0.026, 0.022, 0.026), (sx, sy, sz))
link_mesh('Desk_Iron_Straps', bm_iron, IRON)

# --- 2. Sloped Lectern Top (Z=0.98 to 1.24, sloping toward -Y) ---
# Wedge lectern box built directly via bmesh
bm_top = bmesh.new()
w = 0.68
y_f, y_b = -0.44, 0.40
z_bot = 0.98
z_front = 1.06
z_back = 1.26
verts = [
    bm_top.verts.new((-w, y_f, z_bot)),
    bm_top.verts.new((w, y_f, z_bot)),
    bm_top.verts.new((w, y_b, z_bot)),
    bm_top.verts.new((-w, y_b, z_bot)),
    bm_top.verts.new((-w, y_f, z_front)),
    bm_top.verts.new((w, y_f, z_front)),
    bm_top.verts.new((w, y_b, z_back)),
    bm_top.verts.new((-w, y_b, z_back)),
]
bm_top.faces.new((verts[3], verts[2], verts[1], verts[0]))
bm_top.faces.new((verts[4], verts[5], verts[6], verts[7]))
bm_top.faces.new((verts[0], verts[1], verts[5], verts[4]))
bm_top.faces.new((verts[1], verts[2], verts[6], verts[5]))
bm_top.faces.new((verts[2], verts[3], verts[7], verts[6]))
bm_top.faces.new((verts[3], verts[0], verts[4], verts[7]))
link_mesh('Desk_Lectern_Top', bm_top, OAK)

# Slope angle of lectern surface: atan2(0.20, 0.84) ~ 13.4 deg
slope_ang = math.atan2(z_back - z_front, y_b - y_f)

# Brass book-stop lip rail along front edge + gothic raised gallery back rail
add_box('Desk_Book_Stop', (1.28, 0.04, 0.045), (0, -0.41, 1.075), BRASS, rotation=(slope_ang, 0, 0))
add_box('Desk_Gallery_Back', (1.36, 0.05, 0.10), (0, 0.38, 1.29), OAK_DARK)
add_box('Desk_Gallery_Cap', (1.40, 0.07, 0.025), (0, 0.38, 1.35), IRON)

# --- 3. Open Gilded Iron Sentencing Ledger Book ---
# Positioned at center-right of the sloped lectern top
book_center = Vector((0.08, -0.02, 1.168))
rot_slope = Matrix.Rotation(slope_ang, 4, 'X')


def on_slope(local_vec):
    return book_center + (rot_slope @ Vector(local_vec))


# Leather & iron-bound covers opened wide
add_box('Desk_Ledger_Cover_L', (0.34, 0.44, 0.022), on_slope((-0.18, 0, 0.012)), LEATHER, rotation=(slope_ang, math.radians(-5), 0))
add_box('Desk_Ledger_Cover_R', (0.34, 0.44, 0.022), on_slope((0.18, 0, 0.012)), LEATHER, rotation=(slope_ang, math.radians(5), 0))
add_box('Desk_Ledger_Spine', (0.06, 0.45, 0.026), on_slope((0.0, 0, 0.008)), IRON, rotation=(slope_ang, 0, 0))

# Curved arched parchment page blocks on left & right halves
def build_page_block(name, sign):
    bm = bmesh.new()
    steps = 6
    x0, x1 = 0.015 * sign, 0.32 * sign
    y_half = 0.205
    rings = []
    for i in range(steps + 1):
        t = i / steps
        x = x0 + (x1 - x0) * t
        arch = math.sin(t * math.pi) * 0.028
        z_b = 0.022
        z_t = 0.056 + arch
        ring = [
            bm.verts.new((x, -y_half, z_b)),
            bm.verts.new((x, y_half, z_b)),
            bm.verts.new((x, y_half, z_t)),
            bm.verts.new((x, -y_half, z_t)),
        ]
        rings.append(ring)
    for i in range(steps):
        r0, r1 = rings[i], rings[i + 1]
        for k in range(4):
            nk = (k + 1) % 4
            if sign > 0:
                bm.faces.new((r0[k], r0[nk], r1[nk], r1[k]))
            else:
                bm.faces.new((r1[k], r1[nk], r0[nk], r0[k]))
    bm.faces.new(list(reversed(rings[0])) if sign > 0 else rings[0])
    bm.faces.new(rings[-1] if sign > 0 else list(reversed(rings[-1])))
    return link_mesh(name, bm, PARCHMENT, smooth=True, location=book_center, rotation=(slope_ang, 0, 0))

build_page_block('Desk_Ledger_Pages_L', -1.0)
build_page_block('Desk_Ledger_Pages_R', 1.0)

# Gilt corner clasps on the ledger covers
for cx, cy in [(-0.34, -0.21), (-0.34, 0.21), (0.34, -0.21), (0.34, 0.21)]:
    add_box(f'Desk_Ledger_Clasp_{cx:+.0f}_{cy:+.0f}', (0.05, 0.05, 0.032), on_slope((cx, cy, 0.020)), BRASS, rotation=(slope_ang, 0, 0))

# Crimson ribbon bookmark draping over the front edge
add_box('Desk_Ledger_Ribbon', (0.024, 0.30, 0.008), on_slope((0.04, -0.14, 0.072)), LEATHER, rotation=(slope_ang, 0, math.radians(-10)))

# Brass inkwell on upper-right ledge
bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.048, depth=0.07, location=(0.54, 0.22, 1.24))
ink = bpy.context.active_object
ink.name = 'Desk_Inkwell'
ink.data.materials.append(BRASS)

# --- 4. Hanging Jailer Keyring Hook on Right Side of Desk ---
hook_x = 0.65
hook_y = -0.06
hook_z = 0.84
add_box('Desk_Key_Plate', (0.03, 0.14, 0.18), (0.635, hook_y, hook_z), IRON)
add_box('Desk_Key_Hook_Arm', (0.12, 0.024, 0.024), (hook_x + 0.05, hook_y, hook_z + 0.02), IRON)
add_box('Desk_Key_Hook_Tip', (0.024, 0.024, 0.06), (hook_x + 0.10, hook_y, hook_z + 0.045), IRON)

# Heavy iron jailer ring hanging from the hook
ring_loc = (hook_x + 0.085, hook_y, hook_z - 0.055)
bpy.ops.mesh.primitive_torus_add(
    major_radius=0.075,
    minor_radius=0.011,
    major_segments=20,
    minor_segments=8,
    location=ring_loc,
    rotation=(0, math.radians(90), 0),
)
keyring = bpy.context.active_object
keyring.name = 'Desk_Keyring'
keyring.data.materials.append(IRON)

# Three hanging skeleton keys fanned on the ring
key_specs = [
    (-0.04, 0.22, math.radians(-14), IRON),
    (0.0, 0.26, math.radians(2), BRASS),
    (0.04, 0.20, math.radians(16), IRON),
]
for idx, (dy, klen, kang, kmat) in enumerate(key_specs):
    bm_key = bmesh.new()
    # Shaft
    res = bmesh.ops.create_cube(bm_key, size=1.0)
    for v in res['verts']:
        v.co.x *= 0.014
        v.co.y *= 0.014
        v.co.z = v.co.z * klen - klen * 0.5
    # Bit teeth at bottom
    res_bit = bmesh.ops.create_cube(bm_key, size=1.0)
    for v in res_bit['verts']:
        v.co.x *= 0.012
        v.co.y = v.co.y * 0.045 + 0.026
        v.co.z = v.co.z * 0.048 - klen + 0.032
    link_mesh(
        f'Desk_Key_{idx}',
        bm_key,
        kmat,
        location=(ring_loc[0], ring_loc[1] + dy, ring_loc[2] - 0.07),
        rotation=(kang, 0, 0),
    )

# --- 5. Hooded Brass Inquisitor Lantern Glowing Warm Amber (Left Corner, top ~1.66m) ---
lan_x, lan_y, lan_base_z = -0.50, 0.16, 1.21
# Heavy lantern pedestal & crooked iron/brass gallows arm
bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.085, depth=0.05, location=(lan_x, lan_y, lan_base_z + 0.015))
lb = bpy.context.active_object
lb.name = 'Desk_Lantern_Base'
lb.data.materials.append(BRASS)

# Vertical post rising behind lantern
bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.018, depth=0.46, location=(lan_x - 0.06, lan_y + 0.06, lan_base_z + 0.25))
lpost = bpy.context.active_object
lpost.name = 'Desk_Lantern_Post'
lpost.data.materials.append(IRON)

# Overhanging iron hanger bracket
add_box('Desk_Lantern_Arm', (0.14, 0.025, 0.025), (lan_x, lan_y + 0.02, lan_base_z + 0.47), IRON)

# Lantern lower brass pan
bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.095, depth=0.035, location=(lan_x + 0.02, lan_y - 0.02, lan_base_z + 0.11))
lpan = bpy.context.active_object
lpan.name = 'Desk_Lantern_Pan'
lpan.data.materials.append(BRASS)

# Warm translucent hexagonal lantern glass chamber
bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.082, depth=0.20, location=(lan_x + 0.02, lan_y - 0.02, lan_base_z + 0.22))
lglass = bpy.context.active_object
lglass.name = 'Desk_Lantern_Glass'
lglass.data.materials.append(LANTERN_GLASS)

# Glowing warm amber inquisitor flame core inside glass
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.048, location=(lan_x + 0.02, lan_y - 0.02, lan_base_z + 0.21))
lflame = bpy.context.active_object
lflame.name = 'Desk_Lantern_Flame'
lflame.scale = (0.85, 0.85, 1.38)
lflame.data.materials.append(LANTERN_GLOW)

# 6 slender brass cage ribs around the glass
for i in range(6):
    ang = (i / 6.0) * math.tau
    rx = lan_x + 0.02 + math.cos(ang) * 0.086
    ry = lan_y - 0.02 + math.sin(ang) * 0.086
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.009, depth=0.22, location=(rx, ry, lan_base_z + 0.22))
    rib = bpy.context.active_object
    rib.name = f'Desk_Lantern_Rib_{i}'
    rib.data.materials.append(BRASS)

# Tall peaked Victorian brass inquisitor hood + chimney finial
bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.145, radius2=0.028, depth=0.14, location=(lan_x + 0.02, lan_y - 0.02, lan_base_z + 0.38))
lhood = bpy.context.active_object
lhood.name = 'Desk_Lantern_Hood'
lhood.data.materials.append(BRASS)

bpy.ops.mesh.primitive_torus_add(
    major_radius=0.032,
    minor_radius=0.008,
    major_segments=14,
    minor_segments=6,
    location=(lan_x + 0.02, lan_y - 0.02, lan_base_z + 0.46),
    rotation=(math.radians(90), 0, 0),
)
lring = bpy.context.active_object
lring.name = 'Desk_Lantern_Ring'
lring.data.materials.append(BRASS)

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
