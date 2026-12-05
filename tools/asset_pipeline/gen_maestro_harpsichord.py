"""
Generate a production-ready VEILKEEP story prop: the Maestro Harpsichord.

Used by the Parquet of Resonant Harmonies (MS3). An ebony tapered bentside
harpsichord on four turned gilt legs, propped angled wing lid, gilded
soundboard with brass strings, stepped ivory/ebony keyboard, and a glowing
arcane musical scroll on a filigree brass rack.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_maestro_harpsichord.py -- public/assets/models/props/maestro_harpsichord.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'maestro_harpsichord.glb')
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


EBONY = make_material('Maestro_Ebony', (0.045, 0.04, 0.052), 0.24, 0.06)
EBONY_SATIN = make_material('Maestro_Ebony_Keys', (0.03, 0.03, 0.035), 0.18, 0.04)
GILT = make_material('Maestro_Gilt', (0.64, 0.47, 0.16), 0.25, 0.92)
SOUNDBOARD = make_material('Maestro_Soundboard', (0.52, 0.36, 0.14), 0.36, 0.22)
IVORY = make_material('Maestro_Ivory', (0.86, 0.81, 0.69), 0.28, 0.02)
STRINGS = make_material('Maestro_Strings', (0.78, 0.62, 0.24), 0.20, 0.96)
SCROLL_GLOW = make_material('Maestro_Scroll_Glow', (0.88, 0.78, 0.56), 0.42, 0.0, (0.90, 0.72, 0.30), 0.95)
RUNE_INK = make_material('Maestro_Rune_Ink', (0.20, 0.72, 0.92), 0.25, 0.0, (0.24, 0.80, 0.98), 1.25)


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


def add_extruded_poly(name, pts_2d, z0, z1, mat, location=(0, 0, 0), rotation=(0, 0, 0)):
    """Extrude a CCW 2D polygon [(x, y), ...] from z0 to z1."""
    bm = bmesh.new()
    bot = [bm.verts.new((x, y, z0)) for (x, y) in pts_2d]
    top = [bm.verts.new((x, y, z1)) for (x, y) in pts_2d]
    n = len(pts_2d)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((bot[i], bot[ni], top[ni], top[i]))
    bm.faces.new(list(reversed(bot)))
    bm.faces.new(top)
    return link_mesh(name, bm, mat, smooth=False, location=location, rotation=rotation)


def add_box(name, size, location, mat, rotation=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    return link_mesh(name, bm, mat, smooth=False, location=location, rotation=rotation)


def add_turned_leg(name, location, z0, z1, mat):
    """Baroque turned gilt leg grounded cleanly at z0."""
    profile = [
        (0.032, z0),
        (0.044, z0 + 0.04),
        (0.026, z0 + 0.09),
        (0.036, z0 + 0.16),
        (0.028, z0 + 0.28),
        (0.050, z0 + 0.44),
        (0.056, z0 + 0.54),
        (0.036, z0 + 0.64),
        (0.054, z0 + 0.72),
        (0.054, z1),
    ]
    bm = bmesh.new()
    segs = 14
    rings = []
    for r, z in profile:
        ring = [
            bm.verts.new((math.cos(i / segs * math.tau) * r, math.sin(i / segs * math.tau) * r, z))
            for i in range(segs)
        ]
        rings.append(ring)
    for idx in range(len(rings) - 1):
        r0, r1 = rings[idx], rings[idx + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    return link_mesh(name, bm, mat, smooth=True, location=location)


# --- Classic Asymmetric Harpsichord Outline (keyboard faces -Y) ---
# Spine along X = -0.52 from Y = -0.82 to Y = +1.12
# Curved bentside sweeps from right cheek (+0.52, -0.22) down to narrow tail (-0.12, +1.12)
OUTLINE = [
    (-0.52, -0.82),  # front left corner (spine front)
    (0.52, -0.82),   # front right corner (cheek front)
    (0.52, -0.22),   # end of straight cheek
    (0.42, 0.06),    # bentside curve 1
    (0.28, 0.34),    # bentside curve 2
    (0.14, 0.62),    # bentside curve 3
    (0.02, 0.88),    # bentside curve 4
    (-0.12, 1.12),   # tail right
    (-0.52, 1.12),   # tail left (spine end)
]

# Inset outline for inner soundboard cavity
INNER_OUTLINE = [
    (-0.46, -0.44),
    (0.46, -0.44),
    (0.46, -0.24),
    (0.36, 0.04),
    (0.22, 0.32),
    (0.09, 0.59),
    (-0.02, 0.84),
    (-0.15, 1.05),
    (-0.46, 1.05),
]

# --- 1. Four Turned Gilt Legs & Stretcher Frame (Z=0.00 to 0.78) ---
leg_positions = [
    (-0.42, -0.68),
    (0.42, -0.68),
    (-0.40, 0.88),
    (0.18, 0.24),
]
for idx, (lx, ly) in enumerate(leg_positions):
    add_turned_leg(f'Harpsichord_Leg_{idx}', (lx, ly, 0.0), 0.0, 0.78, GILT)

# Cross-stretchers joining the legs at Z=0.22
add_box('Harpsichord_Stretcher_Front', (0.84, 0.045, 0.045), (0.0, -0.68, 0.22), EBONY)
add_box('Harpsichord_Stretcher_Spine', (0.045, 1.56, 0.045), (-0.41, 0.10, 0.22), EBONY)
# Diagonal brace from front-right to tail-left leg
brace_v0 = Vector((0.42, -0.68, 0.22))
brace_v1 = Vector((-0.40, 0.88, 0.22))
brace_mid = (brace_v0 + brace_v1) * 0.5
brace_vec = brace_v1 - brace_v0
brace_ang = math.atan2(brace_vec.y, brace_vec.x)
add_box('Harpsichord_Stretcher_Diag', (brace_vec.length, 0.04, 0.04), brace_mid, GILT, rotation=(0, 0, brace_ang))

# --- 2. Ebony Tapered Body & Gilt Molding Trim (Z=0.78 to 1.06) ---
# Lower base plate of body
add_extruded_poly('Harpsichord_Case_Floor', OUTLINE, 0.78, 0.90, EBONY)

# Outer ebony walls around soundboard (leaving front keywell open)
bm_walls = bmesh.new()
wall_h0, wall_h1 = 0.90, 1.06
# Build walls along perimeter segments except front keyboard opening (-0.46..+0.46 at Y=-0.82)
# Use outer rim around the back/sides + cheek stubs
def add_wall_strip(bm, p0, p1, thick, z0, z1):
    v = Vector((p1[0] - p0[0], p1[1] - p0[1]))
    length = v.length
    if length < 1e-4:
        return
    # inward normal for CCW polygon is (-vy, vx)/len
    nx, ny = -v.y / length * thick, v.x / length * thick
    q = [
        (p0[0], p0[1]),
        (p1[0], p1[1]),
        (p1[0] + nx, p1[1] + ny),
        (p0[0] + nx, p0[1] + ny),
    ]
    bot = [bm.verts.new((x, y, z0)) for x, y in q]
    top = [bm.verts.new((x, y, z1)) for x, y in q]
    for i in range(4):
        ni = (i + 1) % 4
        bm.faces.new((bot[i], bot[ni], top[ni], top[i]))
    bm.faces.new(list(reversed(bot)))
    bm.faces.new(top)

# Add sides (segments 1..8 of OUTLINE, skipping segment 0 which is the keyboard front)
for i in range(1, len(OUTLINE)):
    p0 = OUTLINE[i]
    p1 = OUTLINE[(i + 1) % len(OUTLINE)]
    add_wall_strip(bm_walls, p0, p1, 0.055, wall_h0, wall_h1)
link_mesh('Harpsichord_Body_Walls', bm_walls, EBONY)

# Gilt exterior molding bands
def scale_poly(pts, s):
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    return [(cx + (x - cx) * s, cy + (y - cy) * s) for x, y in pts]

TRIM_OUTLINE = scale_poly(OUTLINE, 1.022)
add_extruded_poly('Harpsichord_Gilt_Trim_Lower', TRIM_OUTLINE, 0.785, 0.815, GILT)
add_extruded_poly('Harpsichord_Gilt_Trim_Upper', TRIM_OUTLINE, 1.035, 1.062, GILT)

# --- 3. Gilded Soundboard, Sound Rose & Brass Strings ---
add_extruded_poly('Harpsichord_Soundboard', INNER_OUTLINE, 0.90, 0.955, SOUNDBOARD)

# Ornate gilt soundboard rose medallion
bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.11, depth=0.016, location=(-0.10, 0.04, 0.962))
rose = bpy.context.active_object
rose.name = 'Harpsichord_Sound_Rose'
rose.data.materials.append(GILT)

# Soundboard bridge (curved gilt bar) & wrestplank bar
add_box('Harpsichord_Wrestplank', (0.90, 0.09, 0.045), (0.0, -0.43, 0.975), GILT)
add_box('Harpsichord_Jackrail', (0.92, 0.055, 0.035), (0.0, -0.34, 1.01), EBONY)

# 14 fine brass strings fanned across the gilded soundboard
for idx in range(14):
    t = idx / 13.0
    sx = -0.41 + t * 0.82
    y_start = -0.42
    # Longer strings along the spine (left), shorter strings toward the treble cheek (right)
    y_end = 0.98 * (1.0 - t) ** 1.18 - 0.16 * t
    if y_end < -0.18:
        y_end = -0.18
    length = y_end - y_start
    cy = (y_start + y_end) * 0.5
    add_box(f'Harpsichord_String_{idx}', (0.007, length, 0.007), (sx, cy, 0.972), STRINGS)

# --- 4. Stepped Double-Manual Ivory & Ebony Keyboard ---
# Lower manual (Y: -0.80 to -0.60, Z=0.92) & Upper manual (Y: -0.60 to -0.45, Z=0.96)
add_box('Harpsichord_Keybed_Lower', (0.92, 0.22, 0.025), (0.0, -0.69, 0.905), EBONY)
add_box('Harpsichord_Keybed_Upper', (0.92, 0.17, 0.032), (0.0, -0.52, 0.942), EBONY)

# Build combined ivory naturals and ebony sharps cleanly as 2 crisp meshes
bm_white = bmesh.new()
bm_black = bmesh.new()

def append_cube(bm, size, loc):
    res = bmesh.ops.create_cube(bm, size=1.0)
    for v in res['verts']:
        v.co.x = v.co.x * size[0] + loc[0]
        v.co.y = v.co.y * size[1] + loc[1]
        v.co.z = v.co.z * size[2] + loc[2]

num_naturals = 21
key_w = 0.88 / num_naturals
for manual, (y_ctr, k_len, z_top) in enumerate([(-0.695, 0.18, 0.930), (-0.535, 0.145, 0.968)]):
    for i in range(num_naturals):
        kx = -0.44 + (i + 0.5) * key_w
        append_cube(bm_white, (key_w * 0.88, k_len, 0.022), (kx, y_ctr, z_top))
        # Black sharp keys on standard 2-3 pattern
        note = i % 7
        if note in (0, 1, 3, 4, 5) and i < num_naturals - 1:
            bx = kx + key_w * 0.5
            append_cube(bm_black, (key_w * 0.56, k_len * 0.62, 0.024), (bx, y_ctr + k_len * 0.18, z_top + 0.015))

link_mesh('Harpsichord_Keys_Ivory', bm_white, IVORY)
link_mesh('Harpsichord_Keys_Ebony', bm_black, EBONY_SATIN)

# --- 5. Propped Angled Wing Lid (hinged along spine X = -0.52, Z = 1.06) ---
# Express lid outline relative to hinge at X = -0.52 so rotating around Y pivots cleanly!
LID_LOCAL = [(x - (-0.52), y) for (x, y) in OUTLINE]
lid_angle = math.radians(-38.0)  # rotates +X side upward around Y axis!
add_extruded_poly(
    'Harpsichord_Wing_Lid',
    LID_LOCAL,
    0.0,
    0.036,
    EBONY,
    location=(-0.52, 0.0, 1.06),
    rotation=(0.0, lid_angle, 0.0),
)

# Gilded painted panel inset on the underside of the open wing lid
LID_GILT_LOCAL = [(x - (-0.52), y) for (x, y) in INNER_OUTLINE]
add_extruded_poly(
    'Harpsichord_Lid_Gilt_Panel',
    LID_GILT_LOCAL,
    -0.008,
    0.002,
    GILT,
    location=(-0.52, 0.0, 1.06),
    rotation=(0.0, lid_angle, 0.0),
)

# Slender turned brass lid prop stick supporting the cheek edge
# Point on lid at local x = 0.96 (world x ~ +0.44), y = -0.26:
# after rotating around Y by -38 deg: world_x = -0.52 + 0.96*cos(38), world_z = 1.06 + 0.96*sin(38)
p_bot = Vector((0.46, -0.26, 1.04))
p_top = Vector((-0.52 + 0.96 * math.cos(math.radians(38)), -0.26, 1.06 + 0.96 * math.sin(math.radians(38))))
prop_vec = p_top - p_bot
prop_mid = (p_bot + p_top) * 0.5
bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.014, depth=prop_vec.length, location=prop_mid)
prop_obj = bpy.context.active_object
prop_obj.name = 'Harpsichord_Lid_Prop'
prop_obj.rotation_euler = prop_vec.to_track_quat('Z', 'Y').to_euler()
prop_obj.data.materials.append(GILT)

# --- 6. Filigree Brass Music Rack & Glowing Musical Scroll ---
rack_y = -0.34
rack_z = 1.05
rack_tilt = math.radians(24.0)

# Filigree brass stand frame
add_box('Harpsichord_Rack_Ledge', (0.58, 0.055, 0.018), (0.0, rack_y - 0.02, rack_z), GILT, rotation=(rack_tilt, 0, 0))
for side, sx in [('L', -0.24), ('C', 0.0), ('R', 0.24)]:
    add_box(f'Harpsichord_Rack_Strut_{side}', (0.022, 0.016, 0.36), (sx, rack_y + 0.06, rack_z + 0.16), GILT, rotation=(rack_tilt, 0, 0))
add_box('Harpsichord_Rack_Crest', (0.52, 0.018, 0.024), (0.0, rack_y + 0.13, rack_z + 0.32), GILT, rotation=(rack_tilt, 0, 0))

# Glowing unfurled musical scroll resting on the filigree rack
add_box('Harpsichord_Music_Scroll', (0.44, 0.014, 0.30), (0.0, rack_y + 0.045, rack_z + 0.155), SCROLL_GLOW, rotation=(rack_tilt, 0, 0))

# Rolled parchment scroll ends on left & right
for side, sx in [('L', -0.225), ('R', 0.225)]:
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=12,
        radius=0.024,
        depth=0.31,
        location=(sx, rack_y + 0.035, rack_z + 0.155),
        rotation=(rack_tilt, 0, 0),
    )
    roll = bpy.context.active_object
    roll.name = f'Harpsichord_Scroll_Roll_{side}'
    roll.data.polygons.foreach_set('use_smooth', [True] * len(roll.data.polygons))
    roll.data.materials.append(SCROLL_GLOW)

# Glowing arcane stave lines & harmonic note glyphs across the scroll face
for row in range(3):
    dz = (row - 1) * 0.075
    dy = dz * math.sin(rack_tilt)
    add_box(
        f'Harpsichord_Music_Stave_{row}',
        (0.36, 0.008, 0.012),
        (0.0, rack_y + 0.032 + dy, rack_z + 0.155 + dz * math.cos(rack_tilt)),
        RUNE_INK,
        rotation=(rack_tilt, 0, 0),
    )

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
