"""
Generate a production-ready VEILKEEP story prop: the Alchemy Alembic.

Used by the Alchemy Wing (AL1-AL3). A stepped stone and brass furnace pedestal
with glowing embers, ribbed copper boiler vessel, blown-glass retort dome with
swan-neck beak, coiled helical brass condenser tube, and a glowing
emerald-violet distillation receiving flask.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_alchemy_alembic.py -- public/assets/models/props/alchemy_alembic.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'alchemy_alembic.glb')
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


STONE = make_material('Alchemy_Stone', (0.16, 0.17, 0.20), 0.90, 0.04)
STONE_TRIM = make_material('Alchemy_Stone_Trim', (0.24, 0.25, 0.28), 0.84, 0.06)
COPPER = make_material('Alchemy_Copper', (0.64, 0.28, 0.13), 0.28, 0.92)
BRASS = make_material('Alchemy_Brass', (0.58, 0.44, 0.16), 0.26, 0.92)
IRON = make_material('Alchemy_Iron', (0.12, 0.12, 0.14), 0.52, 0.84)
GLASS = make_material('Alchemy_Glass', (0.76, 0.90, 0.92), 0.08, 0.04, alpha=0.34)
EMBER = make_material('Alchemy_Ember', (0.96, 0.34, 0.08), 0.35, 0.0, (1.0, 0.34, 0.06), 1.05)
ELIXIR_EMERALD = make_material('Alchemy_Elixir_Emerald', (0.10, 0.84, 0.46), 0.18, 0.0, (0.10, 0.92, 0.48), 1.15)
ELIXIR_VIOLET = make_material('Alchemy_Elixir_Violet', (0.58, 0.18, 0.92), 0.18, 0.0, (0.64, 0.20, 0.98), 1.25)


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


def add_lathe(name, profile, segments, mat, smooth=True, location=(0, 0, 0), phase=0.0):
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r <= 1e-5:
            rings.append([bm.verts.new((0.0, 0.0, z))])
        else:
            rings.append([
                bm.verts.new((math.cos(phase + i / segments * math.tau) * r, math.sin(phase + i / segments * math.tau) * r, z))
                for i in range(segments)
            ])
    for idx in range(len(rings) - 1):
        r0, r1 = rings[idx], rings[idx + 1]
        if len(r0) == 1 and len(r1) > 1:
            for i in range(segments):
                bm.faces.new((r0[0], r1[(i + 1) % segments], r1[i]))
        elif len(r1) == 1 and len(r0) > 1:
            for i in range(segments):
                bm.faces.new((r0[i], r0[(i + 1) % segments], r1[0]))
        else:
            for i in range(segments):
                ni = (i + 1) % segments
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    if len(rings[0]) > 1:
        bm.faces.new(list(reversed(rings[0])))
    if len(rings[-1]) > 1:
        bm.faces.new(rings[-1])
    return link_mesh(name, bm, mat, smooth=smooth, location=location)


def add_tube(name, points, radius, sides, mat, smooth=True):
    """Sweep a circular cross-section along an arbitrary 3D polyline."""
    bm = bmesh.new()
    rings = []
    n = len(points)
    prev_n = None
    for idx, pt in enumerate(points):
        p = Vector(pt)
        if idx == 0:
            t = (Vector(points[1]) - p).normalized()
        elif idx == n - 1:
            t = (p - Vector(points[idx - 1])).normalized()
        else:
            t = (Vector(points[idx + 1]) - Vector(points[idx - 1])).normalized()

        if prev_n is None:
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            normal = t.cross(ref).normalized()
        else:
            # Parallel transport frame to prevent twisting along helix
            normal = (prev_n - t * prev_n.dot(t))
            if normal.length < 1e-5:
                normal = t.cross(Vector((1, 0, 0))).normalized()
            else:
                normal.normalize()
        binormal = t.cross(normal).normalized()
        prev_n = normal

        ring = []
        for s in range(sides):
            ang = (s / sides) * math.tau
            offset = (normal * math.cos(ang) + binormal * math.sin(ang)) * radius
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for idx in range(len(rings) - 1):
        r0, r1 = rings[idx], rings[idx + 1]
        for s in range(sides):
            ns = (s + 1) % sides
            bm.faces.new((r0[s], r0[ns], r1[ns], r1[s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    return link_mesh(name, bm, mat, smooth=smooth)


# --- 1. Stepped Stone & Brass Furnace Pedestal (grounded at Z=0) ---
furnace_x = -0.26
flask_x = 0.44

# Broad stepped workbench hearth plinth spanning furnace & receiving flask
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.06, 0.0, 0.08))
plinth = bpy.context.active_object
plinth.name = 'Alembic_Plinth_Base'
plinth.scale = (1.68, 1.06, 0.16)
plinth.data.materials.append(STONE)

bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.06, 0.0, 0.21))
plinth_step = bpy.context.active_object
plinth_step.name = 'Alembic_Plinth_Step'
plinth_step.scale = (1.48, 0.88, 0.10)
plinth_step.data.materials.append(STONE_TRIM)

# Octagonal stone furnace drum on left side (Z=0.26 to 0.82)
add_lathe(
    'Alembic_Furnace_Drum',
    [
        (0.46, 0.26),
        (0.44, 0.72),
        (0.47, 0.78),
        (0.42, 0.82),
    ],
    segments=8,
    mat=STONE,
    smooth=False,
    location=(furnace_x, 0.0, 0.0),
    phase=math.pi / 8,
)

# Brass furnace hoops
for idx, hz in enumerate([0.34, 0.75]):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.455,
        minor_radius=0.022,
        major_segments=24,
        minor_segments=8,
        location=(furnace_x, 0.0, hz),
    )
    hoop = bpy.context.active_object
    hoop.name = f'Alembic_Furnace_Hoop_{idx}'
    hoop.data.materials.append(BRASS)

# Glowing firebox ember window facing front (-Y)
bpy.ops.mesh.primitive_cylinder_add(
    vertices=12,
    radius=0.14,
    depth=0.08,
    location=(furnace_x, -0.41, 0.49),
    rotation=(math.radians(90), 0, 0),
)
ember = bpy.context.active_object
ember.name = 'Alembic_Furnace_Embers'
ember.data.materials.append(EMBER)

# Iron firebox grate bars across the glowing embers
for i in range(-2, 3):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(furnace_x + i * 0.048, -0.45, 0.49))
    bar = bpy.context.active_object
    bar.name = f'Alembic_Grate_Bar_{i + 2}'
    bar.scale = (0.014, 0.018, 0.24)
    bar.data.materials.append(IRON)

# --- 2. Ribbed Copper Boiler Vessel (Z=0.82 to 1.46) ---
add_lathe(
    'Alembic_Copper_Boiler',
    [
        (0.32, 0.82),
        (0.42, 0.94),
        (0.46, 1.12),
        (0.43, 1.28),
        (0.32, 1.40),
        (0.24, 1.46),
    ],
    segments=24,
    mat=COPPER,
    smooth=True,
    location=(furnace_x, 0.0, 0.0),
)

# 8 raised vertical copper/brass ribs clasping the boiler belly
for i in range(8):
    ang = (i / 8.0) * math.tau
    rib_pts = []
    for r, z in [(0.34, 0.84), (0.44, 0.96), (0.48, 1.12), (0.45, 1.28), (0.34, 1.40), (0.26, 1.46)]:
        rib_pts.append((furnace_x + math.cos(ang) * r, math.sin(ang) * r, z))
    add_tube(f'Alembic_Boiler_Rib_{i}', rib_pts, 0.018, 6, BRASS)

# Equatorial riveted brass flange around boiler & neck collar
bpy.ops.mesh.primitive_torus_add(
    major_radius=0.47,
    minor_radius=0.026,
    major_segments=28,
    minor_segments=8,
    location=(furnace_x, 0.0, 1.12),
)
flange = bpy.context.active_object
flange.name = 'Alembic_Boiler_Flange'
flange.data.materials.append(BRASS)

bpy.ops.mesh.primitive_torus_add(
    major_radius=0.25,
    minor_radius=0.028,
    major_segments=24,
    minor_segments=8,
    location=(furnace_x, 0.0, 1.46),
)
neck_ring = bpy.context.active_object
neck_ring.name = 'Alembic_Neck_Collar'
neck_ring.data.materials.append(BRASS)

# Pressure gauge dial sticking out front-left of boiler
bpy.ops.mesh.primitive_cylinder_add(
    vertices=16,
    radius=0.075,
    depth=0.04,
    location=(furnace_x - 0.36, -0.34, 1.24),
    rotation=(math.radians(90), 0, math.radians(-42)),
)
gauge = bpy.context.active_object
gauge.name = 'Alembic_Pressure_Gauge'
gauge.data.materials.append(BRASS)

# --- 3. Blown-Glass Retort Dome & Glowing Arcane Vapor Core (Z=1.46 to 1.98) ---
add_lathe(
    'Alembic_Retort_Dome',
    [
        (0.22, 1.46),
        (0.27, 1.58),
        (0.29, 1.72),
        (0.24, 1.86),
        (0.14, 1.95),
        (0.06, 2.02),
    ],
    segments=24,
    mat=GLASS,
    smooth=True,
    location=(furnace_x, 0.0, 0.0),
)

# Swirling glowing violet vapor orb inside the glass retort dome
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.14, location=(furnace_x, 0.0, 1.70))
vapor = bpy.context.active_object
vapor.name = 'Alembic_Retort_Vapor'
vapor.scale = (1.05, 1.05, 1.18)
vapor.data.materials.append(ELIXIR_VIOLET)

# --- 4. Swan-Neck Beak & Coiled Helical Brass Condenser Tube ---
# Arching swan-neck brass pipe from dome apex (furnace_x, 0, 2.02) over to condenser top (flask_x, 0, 1.62)
swan_pts = []
for i in range(15):
    t = i / 14.0
    # Smooth parabolic arch peaking around Z=2.16
    x = furnace_x + (flask_x - furnace_x) * t
    z = 2.02 * (1 - t) + 1.62 * t + math.sin(t * math.pi) * 0.30
    swan_pts.append((x, 0.0, z))
add_tube('Alembic_Swan_Neck', swan_pts, 0.030, 10, BRASS)

# Helical coiled brass condenser tube descending above the receiving flask (Z=1.62 down to Z=0.92)
coil_pts = []
turns = 4.5
coil_steps = 68
coil_r = 0.14
z_top_coil = 1.60
z_bot_coil = 0.94
# Lead-in from center to coil radius
coil_pts.append((flask_x, 0.0, 1.62))
for i in range(coil_steps + 1):
    t = i / coil_steps
    ang = t * turns * math.tau
    cx = flask_x + math.cos(ang) * coil_r
    cy = math.sin(ang) * coil_r
    cz = z_top_coil - t * (z_top_coil - z_bot_coil)
    coil_pts.append((cx, cy, cz))
# Lead-out spout dropping vertically into flask mouth
coil_pts.append((flask_x, 0.0, 0.90))
coil_pts.append((flask_x, 0.0, 0.78))
add_tube('Alembic_Condenser_Coil', coil_pts, 0.020, 8, BRASS)

# Vertical brass condenser frame pillars holding the helix
for side, sy in [('Back', 0.175), ('Front', -0.175)]:
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=8,
        radius=0.015,
        depth=1.42,
        location=(flask_x + 0.14, sy, 0.97),
    )
    post = bpy.context.active_object
    post.name = f'Alembic_Condenser_Post_{side}'
    post.data.materials.append(IRON)

# --- 5. Glowing Emerald-Violet Distillation Receiving Flask (Right Side) ---
# Raised stone & brass cradle for receiving flask
add_lathe(
    'Alembic_Flask_Cradle',
    [(0.28, 0.26), (0.26, 0.34), (0.22, 0.38)],
    segments=12,
    mat=BRASS,
    smooth=False,
    location=(flask_x, 0.0, 0.0),
)

# Blown-glass Florence receiving flask (Z=0.38 to 0.86)
add_lathe(
    'Alembic_Flask_Glass',
    [
        (0.14, 0.38),
        (0.24, 0.46),
        (0.26, 0.58),
        (0.20, 0.69),
        (0.08, 0.76),
        (0.075, 0.86),
        (0.095, 0.88),
    ],
    segments=24,
    mat=GLASS,
    smooth=True,
    location=(flask_x, 0.0, 0.0),
)

# Glowing emerald distillate liquid filling lower half of flask
add_lathe(
    'Alembic_Elixir_Emerald',
    [
        (0.12, 0.40),
        (0.215, 0.47),
        (0.23, 0.57),
        (0.205, 0.62),
        (0.00, 0.625),
    ],
    segments=20,
    mat=ELIXIR_EMERALD,
    smooth=True,
    location=(flask_x, 0.0, 0.0),
)

# Swirling violet arcane heart & rising bubbles inside the emerald flask
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.095, location=(flask_x, 0.0, 0.54))
v_heart = bpy.context.active_object
v_heart.name = 'Alembic_Elixir_Violet_Core'
v_heart.data.materials.append(ELIXIR_VIOLET)

for idx, (bx, by, bz, br, bmat) in enumerate([
    (0.05, -0.04, 0.66, 0.028, ELIXIR_EMERALD),
    (-0.04, 0.03, 0.72, 0.022, ELIXIR_VIOLET),
    (0.01, 0.01, 0.77, 0.018, ELIXIR_EMERALD),
]):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=br, location=(flask_x + bx, by, bz))
    bub = bpy.context.active_object
    bub.name = f'Alembic_Elixir_Bubble_{idx}'
    bub.data.materials.append(bmat)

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
