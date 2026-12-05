"""
Generate a production-ready VEILKEEP story prop: the Chronos Hourglass.

Used by the Chronomantic Scriptorium (CR1). An octagonal weathered slate plinth
supporting four fluted brass pillars, twin tapered crystal cones meeting at a
brass waist, a glowing cyan/gold inverted sand core floating upward, and a
tilted celestial rune collar.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_chronos_hourglass.py -- public/assets/models/props/chronos_hourglass.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Matrix, Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'chronos_hourglass.glb')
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


SLATE = make_material('Chronos_Slate', (0.14, 0.16, 0.20), 0.88, 0.04)
SLATE_TRIM = make_material('Chronos_Slate_Trim', (0.24, 0.26, 0.31), 0.82, 0.06)
BRASS = make_material('Chronos_Brass', (0.52, 0.38, 0.14), 0.28, 0.90)
BRASS_DARK = make_material('Chronos_Brass_Aged', (0.34, 0.25, 0.10), 0.42, 0.86)
CRYSTAL = make_material('Chronos_Crystal', (0.72, 0.90, 0.96), 0.08, 0.05, alpha=0.34)
SAND_GOLD = make_material('Chronos_Sand_Gold', (0.90, 0.68, 0.22), 0.35, 0.15, (0.95, 0.72, 0.20), 0.95)
ARCANE_CYAN = make_material('Chronos_Arcane_Cyan', (0.14, 0.76, 0.92), 0.22, 0.05, (0.16, 0.84, 0.98), 1.25)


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


def add_lathe(name, profile, segments, mat, smooth=True, location=(0, 0, 0), rotation=(0, 0, 0), phase=0.0):
    """Create a solid of revolution around Z from [(r, z), ...] ordered bottom to top."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r <= 1e-5:
            v = bm.verts.new((0.0, 0.0, z))
            rings.append([v])
        else:
            ring = []
            for i in range(segments):
                ang = phase + (i / segments) * math.tau
                ring.append(bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, z)))
            rings.append(ring)

    for idx in range(len(rings) - 1):
        r0 = rings[idx]
        r1 = rings[idx + 1]
        if len(r0) == 1 and len(r1) > 1:
            c = r0[0]
            for i in range(segments):
                bm.faces.new((c, r1[(i + 1) % segments], r1[i]))
        elif len(r1) == 1 and len(r0) > 1:
            c = r1[0]
            for i in range(segments):
                bm.faces.new((r0[i], r0[(i + 1) % segments], c))
        elif len(r0) > 1 and len(r1) > 1:
            for i in range(segments):
                ni = (i + 1) % segments
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    if len(rings[0]) > 1:
        bm.faces.new(list(reversed(rings[0])))
    if len(rings[-1]) > 1:
        bm.faces.new(rings[-1])

    return link_mesh(name, bm, mat, smooth=smooth, location=location, rotation=rotation)


def add_fluted_pillar(name, location, z0, z1, r_base, mat):
    """Fluted column with scalloped cross-section and decorative collars."""
    bm = bmesh.new()
    flutes = 10
    pts_per_flute = 2
    segs = flutes * pts_per_flute
    z_steps = [
        (z0, r_base * 1.48, False),
        (z0 + 0.05, r_base * 1.48, False),
        (z0 + 0.09, r_base * 1.18, False),
        (z0 + 0.13, r_base, True),
        ((z0 + z1) * 0.5 - 0.04, r_base * 0.96, True),
        ((z0 + z1) * 0.5, r_base * 1.24, False),
        ((z0 + z1) * 0.5 + 0.04, r_base * 0.96, True),
        (z1 - 0.13, r_base, True),
        (z1 - 0.09, r_base * 1.18, False),
        (z1 - 0.05, r_base * 1.48, False),
        (z1, r_base * 1.48, False),
    ]
    rings = []
    for z, rad, fluted in z_steps:
        ring = []
        for i in range(segs):
            ang = (i / segs) * math.tau
            r = rad * (0.86 if (fluted and i % 2 == 1) else 1.0)
            ring.append(bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, z)))
        rings.append(ring)

    for idx in range(len(rings) - 1):
        r0, r1 = rings[idx], rings[idx + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    return link_mesh(name, bm, mat, smooth=True, location=location)


def add_torus_mesh(name, major_r, minor_r, major_seg, minor_seg, mat, location=(0, 0, 0), rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.polygons.foreach_set('use_smooth', [True] * len(obj.data.polygons))
    obj.data.materials.append(mat)
    return obj


# --- 1. Octagonal Slate Plinth (grounded cleanly at Z=0) ---
add_lathe(
    'Hourglass_Plinth_Base',
    [
        (0.92, 0.00),
        (0.92, 0.16),
        (0.84, 0.22),
    ],
    segments=8,
    mat=SLATE,
    smooth=False,
    phase=math.pi / 8,
)

add_lathe(
    'Hourglass_Plinth_Step',
    [
        (0.76, 0.22),
        (0.76, 0.34),
        (0.68, 0.40),
    ],
    segments=8,
    mat=SLATE_TRIM,
    smooth=False,
    phase=math.pi / 8,
)

# Brass collar between slate plinth and frame
add_lathe(
    'Hourglass_Lower_Cap',
    [
        (0.71, 0.40),
        (0.73, 0.44),
        (0.66, 0.50),
    ],
    segments=8,
    mat=BRASS,
    smooth=False,
    phase=math.pi / 8,
)

# Upper octagonal brass cap
add_lathe(
    'Hourglass_Upper_Cap',
    [
        (0.66, 2.06),
        (0.73, 2.12),
        (0.71, 2.18),
        (0.54, 2.24),
    ],
    segments=8,
    mat=BRASS,
    smooth=False,
    phase=math.pi / 8,
)

# Crowning chronomantic spire finial (top ~2.50m)
add_lathe(
    'Hourglass_Crown_Finial',
    [
        (0.28, 2.24),
        (0.18, 2.30),
        (0.10, 2.34),
        (0.13, 2.39),
        (0.05, 2.45),
        (0.00, 2.52),
    ],
    segments=16,
    mat=BRASS,
    smooth=True,
)

# --- 2. Four Fluted Brass Pillars ---
pillar_ring_r = 0.54
for idx in range(4):
    ang = idx * (math.pi / 2) + math.pi / 4
    px = math.cos(ang) * pillar_ring_r
    py = math.sin(ang) * pillar_ring_r
    add_fluted_pillar(f'Hourglass_Pillar_{idx}', (px, py, 0.0), 0.50, 2.06, 0.058, BRASS)

# --- 3. Twin Tapered Crystal Cones & Brass Waist ---
waist_z = 1.28

# Lower crystal cone (grounded on lower cap at Z=0.50 up to waist at Z=1.28)
add_lathe(
    'Hourglass_Crystal_Lower',
    [
        (0.42, 0.50),
        (0.44, 0.62),
        (0.39, 0.80),
        (0.27, 1.02),
        (0.13, 1.18),
        (0.065, waist_z),
    ],
    segments=24,
    mat=CRYSTAL,
    smooth=True,
)

# Upper crystal cone (waist Z=1.28 up to upper cap at Z=2.06)
add_lathe(
    'Hourglass_Crystal_Upper',
    [
        (0.065, waist_z),
        (0.13, 1.38),
        (0.27, 1.54),
        (0.39, 1.76),
        (0.44, 1.94),
        (0.42, 2.06),
    ],
    segments=24,
    mat=CRYSTAL,
    smooth=True,
)

# Brass mounts clasping the crystal ends and waist
add_lathe(
    'Hourglass_Lower_Bezel',
    [(0.48, 0.50), (0.46, 0.57), (0.43, 0.59)],
    segments=24,
    mat=BRASS_DARK,
    smooth=True,
)
add_lathe(
    'Hourglass_Upper_Bezel',
    [(0.43, 1.97), (0.46, 1.99), (0.48, 2.06)],
    segments=24,
    mat=BRASS_DARK,
    smooth=True,
)
add_torus_mesh('Hourglass_Waist_Ring', 0.095, 0.028, 24, 10, BRASS, location=(0, 0, waist_z))

# --- 4. Glowing Cyan/Gold Inverted Sand Core Floating Upward ---
# Depleting golden sand bed at bottom (small concave-ish mound)
add_lathe(
    'Hourglass_Sand_Lower',
    [
        (0.36, 0.52),
        (0.35, 0.58),
        (0.24, 0.68),
        (0.09, 0.78),
        (0.00, 0.84),
    ],
    segments=20,
    mat=SAND_GOLD,
    smooth=True,
)

# Inverted floating sand accumulation hovering inside upper cone
add_lathe(
    'Hourglass_Sand_Upper',
    [
        (0.00, 1.46),
        (0.11, 1.56),
        (0.26, 1.70),
        (0.36, 1.86),
        (0.37, 1.98),
        (0.00, 2.01),
    ],
    segments=20,
    mat=SAND_GOLD,
    smooth=True,
)

# Glowing cyan inverted time-stream rising through the waist
add_lathe(
    'Hourglass_Inverted_Stream',
    [
        (0.045, 0.80),
        (0.022, 1.06),
        (0.018, waist_z),
        (0.030, 1.42),
        (0.068, 1.54),
        (0.00, 1.62),
    ],
    segments=16,
    mat=ARCANE_CYAN,
    smooth=True,
)

# Rising glowing cyan/gold sand motes suspended upward inside the upper bulb
mote_specs = [
    (0.08, 0.04, 1.02, 0.026, ARCANE_CYAN),
    (-0.06, 0.07, 1.14, 0.022, SAND_GOLD),
    (0.03, -0.05, 1.24, 0.024, ARCANE_CYAN),
    (-0.09, -0.04, 1.40, 0.028, ARCANE_CYAN),
    (0.12, 0.06, 1.48, 0.030, SAND_GOLD),
    (-0.05, 0.13, 1.58, 0.026, ARCANE_CYAN),
    (0.07, -0.11, 1.64, 0.024, SAND_GOLD),
]
for idx, (mx, my, mz, mr, mmat) in enumerate(mote_specs):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=mr, location=(mx, my, mz))
    mote = bpy.context.active_object
    mote.name = f'Hourglass_Sand_Mote_{idx}'
    mote.data.materials.append(mmat)

# --- 5. Tilted Celestial Rune Collar ---
collar_tilt = (math.radians(22), math.radians(-14), 0.0)
rot_mat = Matrix.Rotation(collar_tilt[2], 4, 'Z') @ Matrix.Rotation(collar_tilt[1], 4, 'Y') @ Matrix.Rotation(collar_tilt[0], 4, 'X')

# Main broad flat brass celestial ring
bm_collar = bmesh.new()
segs_c = 36
r_in, r_out, half_h = 0.64, 0.78, 0.042
top_in, top_out, bot_in, bot_out = [], [], [], []
for i in range(segs_c):
    a = (i / segs_c) * math.tau
    ca, sa = math.cos(a), math.sin(a)
    top_in.append(bm_collar.verts.new((ca * r_in, sa * r_in, half_h)))
    top_out.append(bm_collar.verts.new((ca * r_out, sa * r_out, half_h * 0.72)))
    bot_in.append(bm_collar.verts.new((ca * r_in, sa * r_in, -half_h)))
    bot_out.append(bm_collar.verts.new((ca * r_out, sa * r_out, -half_h * 0.72)))
for i in range(segs_c):
    ni = (i + 1) % segs_c
    bm_collar.faces.new((top_in[i], top_out[i], top_out[ni], top_in[ni]))
    bm_collar.faces.new((bot_in[ni], bot_out[ni], bot_out[i], bot_in[i]))
    bm_collar.faces.new((top_out[i], bot_out[i], bot_out[ni], top_out[ni]))
    bm_collar.faces.new((bot_in[i], top_in[i], top_in[ni], bot_in[ni]))
link_mesh('Hourglass_Rune_Collar', bm_collar, BRASS, smooth=False, location=(0, 0, waist_z), rotation=collar_tilt)

# Outer delicate gimbal wire ring
add_torus_mesh('Hourglass_Celestial_Halo', 0.84, 0.016, 36, 8, BRASS_DARK, location=(0, 0, waist_z), rotation=collar_tilt)

# 8 glowing cyan celestial rune pips around the tilted collar
for idx in range(8):
    ang = (idx / 8.0) * math.tau
    local_pos = Vector((math.cos(ang) * 0.785, math.sin(ang) * 0.785, 0.0))
    world_pos = Vector((0, 0, waist_z)) + (rot_mat @ local_pos)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.036, location=world_pos)
    pip = bpy.context.active_object
    pip.name = f'Hourglass_Rune_Pip_{idx}'
    pip.scale = (1.0, 1.0, 1.35)
    pip.rotation_euler = collar_tilt
    pip.data.materials.append(ARCANE_CYAN if idx % 2 == 0 else SAND_GOLD)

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
