"""
Generate a production-ready VEILKEEP prop: Astronomy Constellation Table.

Used by the Astronomy Tower (AT1-AT3) and Relativity Staircase (RS1-RS6). An
octagonal carved basalt pedestal carrying a circular inlaid midnight-slate
celestial chart slab, arched overhead by an engraved brass meridian arc and
ecliptic ring, and studded with 7 glowing starlight pins linked by inlaid gold
constellation lines.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_constellation_table.py -- public/assets/models/props/constellation_table.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'constellation_table.glb')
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


BASALT = material('Const_CarvedBasalt', (0.12, 0.13, 0.17), 0.84, 0.04)
BASALT_TRIM = material('Const_BasaltTrim', (0.20, 0.22, 0.27), 0.76, 0.05)
MIDNIGHT_SLATE = material('Const_MidnightSlate', (0.04, 0.06, 0.15), 0.32, 0.12)
BRASS = material('Const_InstrumentBrass', (0.68, 0.50, 0.17), 0.25, 0.92)
BRONZE = material('Const_DarkBronze', (0.26, 0.20, 0.13), 0.42, 0.84)
STARLIGHT = material('Const_StarlightPin', (0.84, 0.93, 1.0), 0.14, 0.0, (0.65, 0.86, 1.0), 1.30)
GOLD_INLAY = material('Const_GoldInlay', (0.78, 0.58, 0.18), 0.24, 0.88, (0.72, 0.52, 0.14), 0.65)


def set_smooth(obj, smooth=True):
    for poly in obj.data.polygons:
        poly.use_smooth = smooth


def add_cylinder(name, radius, depth, location, mat, vertices=8, rotation=(0, 0, 0), smooth=False):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices, radius=radius, depth=depth, location=location, rotation=rotation
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_cone(name, r1, r2, depth, location, mat, vertices=8, rotation=(0, 0, 0), smooth=False):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=location, rotation=rotation
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_box(name, size, location, mat, rotation=(0, 0, 0), smooth=False):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_sphere(name, radius, location, mat, scale=(1, 1, 1), subdiv=2, smooth=True):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_torus(name, major_r, minor_r, location, mat, major_seg=32, minor_seg=10, rotation=(0, 0, 0)):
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
    obj.data.materials.append(mat)
    set_smooth(obj, True)
    return obj


def add_arc_band(name, radius, width, thickness, z_center, mat, segs=28, tilt_x=0.0, yaw_z=0.0):
    """Build a flat rectangular-profile brass meridian arc spanning 0..pi above the table."""
    bm = bmesh.new()
    rings = []
    half_w = width * 0.5
    half_t = thickness * 0.5
    ct, st = math.cos(tilt_x), math.sin(tilt_x)
    cy, sy = math.cos(yaw_z), math.sin(yaw_z)

    for i in range(segs + 1):
        ang = (i / segs) * math.pi  # 0 to pi (+X over +Z to -X)
        ca, sa = math.cos(ang), math.sin(ang)
        corners = [
            (ca * (radius - half_t), -half_w, sa * (radius - half_t)),
            (ca * (radius + half_t), -half_w, sa * (radius + half_t)),
            (ca * (radius + half_t), half_w, sa * (radius + half_t)),
            (ca * (radius - half_t), half_w, sa * (radius - half_t)),
        ]
        ring = []
        for x0, y0, z0 in corners:
            # Apply tilt around X, then yaw around Z, then translate Z
            y1 = y0 * ct - z0 * st
            z1 = y0 * st + z0 * ct
            x2 = x0 * cy - y1 * sy
            y2 = x0 * sy + y1 * cy
            ring.append(bm.verts.new((x2, y2, z1 + z_center)))
        rings.append(ring)

    for i in range(segs):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(4):
            sn = (s + 1) % 4
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    set_smooth(obj, False)
    return obj


def add_star_octahedron(name, radius, location, mat):
    """Build a crisp 8-faceted starlight crystal head for a constellation pin."""
    bm = bmesh.new()
    v_top = bm.verts.new((0, 0, radius * 1.45))
    v_bot = bm.verts.new((0, 0, -radius * 1.15))
    eq = [
        bm.verts.new((radius, 0, 0)),
        bm.verts.new((0, radius, 0)),
        bm.verts.new((-radius, 0, 0)),
        bm.verts.new((0, -radius, 0)),
    ]
    for i in range(4):
        inext = (i + 1) % 4
        bm.faces.new((v_top, eq[i], eq[inext]))
        bm.faces.new((v_bot, eq[inext], eq[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    set_smooth(obj, False)
    return obj


# --- 1. Octagonal Carved Basalt Pedestal (Z = 0.00 to 0.90) ------------------
add_cylinder('Const_Base_Step1', 0.66, 0.12, (0, 0, 0.06), BASALT, vertices=8)
add_cone('Const_Base_Step2', 0.56, 0.44, 0.14, (0, 0, 0.19), BASALT_TRIM, vertices=8)
add_cylinder('Const_Pedestal_Shaft', 0.36, 0.44, (0, 0, 0.48), BASALT, vertices=8)
add_torus('Const_Pedestal_BronzeRing', 0.365, 0.022, (0, 0, 0.48), BRONZE, major_seg=24, minor_seg=8)
add_cone('Const_Pedestal_Capital', 0.38, 0.62, 0.18, (0, 0, 0.79), BASALT_TRIM, vertices=8)

# 8 vertical carved bronze ribs hugging the octagonal pedestal facets
for i in range(8):
    ang = i * (math.tau / 8.0) + math.radians(22.5)
    add_box(
        f'Const_Pedestal_Rib_{i}',
        (0.036, 0.045, 0.44),
        (math.cos(ang) * 0.34, math.sin(ang) * 0.34, 0.48),
        BRONZE,
        rotation=(0, 0, ang),
    )

# --- 2. Circular Inlaid Midnight-Slate Celestial Chart Slab (Z = 0.88 to 0.99)
add_cylinder('Const_Table_BasaltRim', 0.74, 0.10, (0, 0, 0.93), BASALT, vertices=24, smooth=True)
add_cylinder('Const_Chart_MidnightSlate', 0.66, 0.025, (0, 0, 0.985), MIDNIGHT_SLATE, vertices=32, smooth=True)
add_torus('Const_Brass_DegreeRim', 0.70, 0.034, (0, 0, 0.985), BRASS, major_seg=36, minor_seg=10)

# Concentric inlaid brass celestial coordinate rings on the chart surface
add_torus('Const_Inlay_Ring_Outer', 0.54, 0.008, (0, 0, 0.998), GOLD_INLAY, major_seg=32, minor_seg=6)
add_torus('Const_Inlay_Ring_Inner', 0.28, 0.007, (0, 0, 0.998), GOLD_INLAY, major_seg=24, minor_seg=6)
add_cylinder('Const_Center_Astrolabe', 0.055, 0.014, (0, 0, 1.002), BRASS, vertices=16, smooth=True)

# --- 3. Brass Meridian Arc & Secondary Ecliptic Arc Overhead (Z = 0.98 to 2.08)
# Two opposing bronze trunnion mounts at the rim
for side, label in [(-1, 'W'), (1, 'E')]:
    add_box(f'Const_Trunnion_{label}', (0.09, 0.11, 0.12), (side * 0.71, 0, 1.04), BRONZE)
    add_cylinder(
        f'Const_Trunnion_Pivot_{label}',
        0.028,
        0.14,
        (side * 0.71, 0, 1.08),
        BRASS,
        vertices=12,
        rotation=(math.radians(90), 0, 0),
        smooth=True,
    )

# Primary overhead brass meridian arc (spanning +X to -X, rising to Z ~ 1.84)
add_arc_band('Const_Meridian_Arc', 0.72, 0.052, 0.028, 1.08, BRASS, segs=30, tilt_x=0.0, yaw_z=0.0)

# Secondary tilted ecliptic arc crossing at an angle for rich astronomical silhouette
add_arc_band(
    'Const_Ecliptic_Arc',
    0.65,
    0.030,
    0.018,
    1.08,
    BRONZE,
    segs=26,
    tilt_x=math.radians(28),
    yaw_z=math.radians(48),
)

# Degree graduation notches along the primary meridian arc
for k in range(1, 12):
    ang = (k / 12.0) * math.pi
    nx = math.cos(ang) * 0.742
    nz = 1.08 + math.sin(ang) * 0.742
    add_box(f'Const_Meridian_Tick_{k}', (0.018, 0.062, 0.028), (nx, 0, nz), BRONZE, rotation=(0, ang - math.pi * 0.5, 0))

# Zenith starlight pointer & brass finial crowning the meridian arc (Z = 1.81 to 2.08)
add_cylinder('Const_Zenith_Collar', 0.042, 0.06, (0, 0, 1.83), BRASS, vertices=12, smooth=True)
add_cone('Const_Zenith_Spire', 0.032, 0.004, 0.16, (0, 0, 1.94), BRASS, vertices=8, smooth=False)
add_star_octahedron('Const_Zenith_Star', 0.048, (0, 0, 2.03), STARLIGHT)

# --- 4. Seven Glowing Starlight Pins & Constellation Inlay Lines -------------
# 7 stars arranged in a recognizable sweeping arcane dipper / veil-crown pattern
stars = [
    (-0.42, -0.16, 0.13),
    (-0.24, -0.08, 0.15),
    (-0.07, -0.02, 0.14),
    (0.09, 0.07, 0.18),
    (0.28, 0.18, 0.16),
    (0.37, -0.02, 0.14),
    (0.18, -0.15, 0.15),
]
for i, (sx, sy, pin_h) in enumerate(stars):
    # Brass base ferrule & slender pin stem
    add_cylinder(f'Const_StarPin_Base_{i}', 0.024, 0.016, (sx, sy, 1.005), BRASS, vertices=10, smooth=True)
    add_cylinder(f'Const_StarPin_Stem_{i}', 0.007, pin_h, (sx, sy, 1.005 + pin_h * 0.5), BRASS, vertices=8, smooth=True)
    # Glowing starlight crystal head
    star_r = 0.036 if i in (0, 3, 4) else 0.027
    add_star_octahedron(f'Const_StarPin_{i}', star_r, (sx, sy, 1.01 + pin_h), STARLIGHT)

# Inlaid golden constellation lines connecting the 7 star positions on the slab
edges = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 6), (6, 3)]
for e_idx, (a, b) in enumerate(edges):
    ax, ay, _ = stars[a]
    bx, by, _ = stars[b]
    dx, dy = bx - ax, by - ay
    length = math.hypot(dx, dy)
    mid_x, mid_y = (ax + bx) * 0.5, (ay + by) * 0.5
    yaw = math.atan2(dy, dx)
    add_box(f'Const_StarLine_{e_idx}', (length, 0.012, 0.008), (mid_x, mid_y, 1.001), GOLD_INLAY, rotation=(0, 0, yaw))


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
