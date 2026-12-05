"""
Generate a production-ready VEILKEEP prop: Trophy Hall Display Pedestal.

Used by the Trophy Hall rooms (TR1-TR4). A stepped obsidian & crimson velvet
display plinth with an angled brass nameplate and a sculpted spectral stag/beast
cranium crowned with sweeping branching gilt antlers and softly glowing amber
eye sockets.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_trophy_pedestal.py -- public/assets/models/props/trophy_pedestal.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'trophy_pedestal.glb')
OUT = os.path.abspath(OUT)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'


def material(name, base, rough, metal=0.0, emissive=None, strength=0.0):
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


OBSIDIAN = material('Trophy_Obsidian', (0.045, 0.05, 0.068), 0.36, 0.08)
SLATE = material('Trophy_StoneTrim', (0.12, 0.13, 0.16), 0.72, 0.04)
VELVET = material('Trophy_CrimsonVelvet', (0.38, 0.032, 0.055), 0.92, 0.0)
BRASS = material('Trophy_Brass', (0.62, 0.45, 0.14), 0.28, 0.88)
GILT = material('Trophy_GiltAntler', (0.78, 0.58, 0.18), 0.24, 0.92)
BONE = material('Trophy_SpectralBone', (0.72, 0.68, 0.60), 0.56, 0.02)
EYE_GLOW = material('Trophy_AmberEye', (0.92, 0.55, 0.10), 0.18, 0.0, (1.0, 0.62, 0.12), 1.15)


def set_smooth(obj, smooth=True):
    for poly in obj.data.polygons:
        poly.use_smooth = smooth


def add_box(name, size, location, mat, rotation=(0, 0, 0), taper=1.0, smooth=False):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    if taper != 1.0:
        for v in obj.data.vertices:
            if v.co.z > 0:
                v.co.x *= taper
                v.co.y *= taper
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_cylinder(name, radius, depth, location, mat, vertices=16, rotation=(0, 0, 0), smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices, radius=radius, depth=depth, location=location, rotation=rotation
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_cone(name, r1, r2, depth, location, mat, vertices=16, rotation=(0, 0, 0), smooth=True):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=location, rotation=rotation
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_sphere(name, radius, location, mat, scale=(1, 1, 1), rotation=(0, 0, 0), subdiv=2, smooth=True):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_tube(name, points_radii, mat, segments=10, cap_ends=True, smooth=True):
    """Build a swept tapered tube along [(Vector, radius), ...]."""
    bm = bmesh.new()
    rings = []
    n = len(points_radii)
    prev_up = Vector((0, 0, 1))

    for i, (pt, rad) in enumerate(points_radii):
        p = Vector(pt)
        if i == 0:
            tangent = (Vector(points_radii[1][0]) - p).normalized()
        elif i == n - 1:
            tangent = (p - Vector(points_radii[i - 1][0])).normalized()
        else:
            tangent = (Vector(points_radii[i + 1][0]) - Vector(points_radii[i - 1][0])).normalized()

        if abs(tangent.dot(prev_up)) > 0.92:
            ref = Vector((1, 0, 0))
        else:
            ref = prev_up
        side = tangent.cross(ref).normalized()
        up = side.cross(tangent).normalized()
        prev_up = up

        ring = []
        r = max(rad, 0.002)
        for s in range(segments):
            ang = (s / segments) * math.tau
            offset = (side * math.cos(ang) + up * math.sin(ang)) * r
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segments):
            sn = (s + 1) % segments
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    if cap_ends:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


# --- 1. Stepped Obsidian Pedestal (Z = 0.00 to 1.18) -------------------------
add_box('Trophy_Plinth_Base', (1.16, 0.96, 0.14), (0, 0, 0.07), SLATE, taper=0.96)
add_box('Trophy_Plinth_Step1', (1.02, 0.84, 0.14), (0, 0, 0.21), OBSIDIAN, taper=0.94)
add_box('Trophy_Plinth_Molding_Low', (0.86, 0.70, 0.07), (0, 0, 0.315), BRASS, taper=0.92)
add_box('Trophy_Pedestal_Body', (0.76, 0.62, 0.66), (0, 0, 0.68), OBSIDIAN, taper=0.95)
add_box('Trophy_Plinth_Molding_High', (0.86, 0.70, 0.06), (0, 0, 1.04), BRASS, taper=1.06)
add_box('Trophy_Plinth_Cap', (0.94, 0.78, 0.09), (0, 0, 1.115), SLATE, taper=1.03)

# Corner brass pilasters on pedestal body
for i, (sx, sy) in enumerate([(-1, -1), (1, -1), (1, 1), (-1, 1)]):
    add_box(
        f'Trophy_Corner_Pilaster_{i}',
        (0.065, 0.065, 0.66),
        (sx * 0.37, sy * 0.30, 0.68),
        BRASS,
    )

# --- 2. Crimson Velvet Cushion & Draped Runner -------------------------------
add_box('Trophy_Velvet_Cushion', (0.80, 0.64, 0.075), (0, 0, 1.195), VELVET, taper=0.90, smooth=True)
add_box('Trophy_Velvet_Trim', (0.82, 0.66, 0.025), (0, 0, 1.168), BRASS)
# Draped cloth falling down front (-Y) and back (+Y)
add_box('Trophy_Velvet_Drape_Front', (0.44, 0.04, 0.34), (0, -0.37, 1.02), VELVET)
add_box('Trophy_Velvet_Drape_Back', (0.44, 0.04, 0.26), (0, 0.37, 1.05), VELVET)
add_box('Trophy_Velvet_Fringe_Front', (0.45, 0.045, 0.03), (0, -0.372, 0.845), GILT)
add_box('Trophy_Velvet_Fringe_Back', (0.45, 0.045, 0.03), (0, 0.372, 0.915), GILT)

# --- 3. Angled Brass Nameplate (Front Face -Y) -------------------------------
add_box('Trophy_Nameplate_Frame', (0.48, 0.04, 0.19), (0, -0.34, 0.56), SLATE, rotation=(math.radians(14), 0, 0))
add_box('Trophy_Nameplate_Brass', (0.42, 0.025, 0.14), (0, -0.358, 0.562), BRASS, rotation=(math.radians(14), 0, 0))
for i, (rx, rz) in enumerate([(-0.18, 0.05), (0.18, 0.05), (-0.18, -0.05), (0.18, -0.05)]):
    add_sphere(f'Trophy_Nameplate_Rivet_{i}', 0.012, (rx, -0.37 + rz * 0.24, 0.562 + rz), GILT, subdiv=1)

# --- 4. Brass Mounting Cradle & Spectral Stag Cranium ------------------------
# Ornate brass neck stand holding the skull elevated above the velvet
add_cylinder('Trophy_Mount_Base', 0.14, 0.05, (0, 0.04, 1.255), BRASS, vertices=12)
add_tube(
    'Trophy_Mount_Neck',
    [
        ((0, 0.04, 1.27), 0.055),
        ((0, 0.06, 1.38), 0.042),
        ((0, 0.02, 1.50), 0.038),
    ],
    BRASS,
    segments=10,
)

# Stylized gothic stag/beast cranium facing -Y (front)
add_sphere('Trophy_Skull_Cranium', 0.175, (0, 0.03, 1.57), BONE, scale=(0.95, 1.15, 0.92), subdiv=3)
add_box(
    'Trophy_Skull_Snout',
    (0.16, 0.34, 0.145),
    (0, -0.18, 1.48),
    BONE,
    rotation=(math.radians(24), 0, 0),
    taper=0.58,
    smooth=True,
)
add_sphere(
    'Trophy_Skull_NasalRidge',
    0.075,
    (0, -0.20, 1.525),
    BONE,
    scale=(0.68, 2.2, 0.55),
    rotation=(math.radians(22), 0, 0),
    subdiv=2,
)
add_sphere(
    'Trophy_Skull_Muzzle',
    0.065,
    (0, -0.34, 1.41),
    BONE,
    scale=(1.05, 0.95, 0.65),
    rotation=(math.radians(22), 0, 0),
    subdiv=2,
)

# Cheekbones, brow arches, and recessed dark eye sockets + glowing amber eyes
for side, label in [(-1, 'L'), (1, 'R')]:
    add_sphere(
        f'Trophy_Skull_Brow_{label}',
        0.065,
        (side * 0.125, -0.055, 1.60),
        BONE,
        scale=(0.85, 1.35, 0.55),
        rotation=(math.radians(15), side * math.radians(-18), side * math.radians(12)),
        subdiv=2,
    )
    add_sphere(
        f'Trophy_Skull_Cheek_{label}',
        0.06,
        (side * 0.13, -0.11, 1.49),
        BONE,
        scale=(0.75, 1.4, 0.65),
        subdiv=2,
    )
    add_sphere(
        f'Trophy_Socket_{label}',
        0.046,
        (side * 0.118, -0.085, 1.545),
        OBSIDIAN,
        scale=(0.75, 1.0, 0.95),
        subdiv=2,
    )
    add_sphere(
        f'Trophy_AmberEye_{label}',
        0.032,
        (side * 0.126, -0.10, 1.545),
        EYE_GLOW,
        scale=(0.78, 0.95, 0.95),
        subdiv=2,
    )
    # Curved lower tusks/fang accents for arcane beast silhouette
    add_cone(
        f'Trophy_Fang_{label}',
        0.022,
        0.004,
        0.095,
        (side * 0.055, -0.29, 1.355),
        BONE,
        vertices=8,
        rotation=(math.radians(165), side * math.radians(12), 0),
    )

# Forehead brass relic sigil (diamond crest + amber jewel)
add_box(
    'Trophy_Brow_Crest',
    (0.095, 0.025, 0.095),
    (0, -0.135, 1.62),
    GILT,
    rotation=(math.radians(24), math.radians(45), 0),
)
add_sphere('Trophy_Brow_Gem', 0.024, (0, -0.15, 1.62), EYE_GLOW, subdiv=1)

# --- 5. Sweeping Branching Gilt Antlers (rising to Z ~ 2.38m) ----------------
for side, label in [(-1, 'L'), (1, 'R')]:
    # Brass burr coronet at antler base
    add_cylinder(
        f'Trophy_Antler_Burr_{label}',
        0.048,
        0.032,
        (side * 0.095, 0.015, 1.68),
        BRASS,
        vertices=10,
        rotation=(math.radians(-12), side * math.radians(25), 0),
    )
    # Main sweeping beam
    beam_pts = [
        ((side * 0.095, 0.015, 1.68), 0.036),
        ((side * 0.20, 0.06, 1.80), 0.032),
        ((side * 0.36, 0.09, 1.94), 0.028),
        ((side * 0.50, 0.04, 2.09), 0.023),
        ((side * 0.56, -0.05, 2.23), 0.016),
        ((side * 0.52, -0.13, 2.36), 0.006),
    ]
    add_tube(f'Trophy_Antler_Beam_{label}', beam_pts, GILT, segments=10)

    # Brow tine (sweeping forward & up)
    brow_pts = [
        ((side * 0.16, 0.04, 1.76), 0.022),
        ((side * 0.21, -0.09, 1.84), 0.016),
        ((side * 0.19, -0.21, 1.94), 0.006),
    ]
    add_tube(f'Trophy_Antler_BrowTine_{label}', brow_pts, GILT, segments=8)

    # Mid royal tine (curving upward & slightly inward)
    mid_pts = [
        ((side * 0.34, 0.085, 1.93), 0.022),
        ((side * 0.37, -0.01, 2.09), 0.016),
        ((side * 0.34, -0.08, 2.24), 0.006),
    ]
    add_tube(f'Trophy_Antler_MidTine_{label}', mid_pts, GILT, segments=8)

    # Upper crown fork tine (flaring outward & up)
    crown_pts = [
        ((side * 0.49, 0.04, 2.09), 0.019),
        ((side * 0.61, 0.02, 2.20), 0.013),
        ((side * 0.67, -0.03, 2.31), 0.005),
    ]
    add_tube(f'Trophy_Antler_CrownTine_{label}', crown_pts, GILT, segments=8)

    # Rear guard tine
    rear_pts = [
        ((side * 0.43, 0.07, 2.02), 0.017),
        ((side * 0.47, 0.16, 2.13), 0.012),
        ((side * 0.45, 0.21, 2.23), 0.005),
    ]
    add_tube(f'Trophy_Antler_RearTine_{label}', rear_pts, GILT, segments=8)


# --- Export GLB --------------------------------------------------------------
bpy.ops.object.select_all(action='SELECT')
os.makedirs(os.path.dirname(OUT) or '.', exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    export_apply=True,
    export_yup=True,
    use_selection=True,
)
meshes = [o for o in scene.objects if o.type == 'MESH']
print(f'EXPORTED {OUT} ({os.path.getsize(OUT)} bytes, {len(meshes)} parts, {len(bpy.data.materials)} materials)')
