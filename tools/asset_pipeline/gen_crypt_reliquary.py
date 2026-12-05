"""
Generate a production-ready VEILKEEP prop: Undercrypt Gothic Reliquary.

Used by the Undercrypt rooms (U1-U4). A gothic marble & verdigris bronze
ossuary shrine with four corner lancet columns, pointed gothic arches, a tall
pointed spire canopy with corner pinnacles, and a suspended glowing cyan
soul-urn lantern hanging inside.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_crypt_reliquary.py -- public/assets/models/props/crypt_reliquary.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'crypt_reliquary.glb')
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


MARBLE = material('Reliquary_Marble', (0.58, 0.56, 0.52), 0.58, 0.02)
DARK_STONE = material('Reliquary_CatacombStone', (0.14, 0.15, 0.18), 0.84, 0.04)
VERDIGRIS = material('Reliquary_VerdigrisBronze', (0.16, 0.37, 0.32), 0.48, 0.74)
BRONZE = material('Reliquary_AntiqueBronze', (0.28, 0.21, 0.12), 0.40, 0.84)
SOUL_CYAN = material('Reliquary_SoulCyan', (0.12, 0.74, 0.86), 0.15, 0.0, (0.15, 0.85, 1.0), 1.2)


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


def add_cylinder(name, radius, depth, location, mat, vertices=12, rotation=(0, 0, 0), smooth=True):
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


def add_sphere(name, radius, location, mat, scale=(1, 1, 1), subdiv=2, smooth=True):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_tube(name, points_radii, mat, segments=8, cap_ends=True, smooth=True):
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
        ref = Vector((1, 0, 0)) if abs(tangent.dot(prev_up)) > 0.92 else prev_up
        side = tangent.cross(ref).normalized()
        up = side.cross(tangent).normalized()
        prev_up = up
        ring = []
        for s in range(segments):
            ang = (s / segments) * math.tau
            ring.append(bm.verts.new(p + (side * math.cos(ang) + up * math.sin(ang)) * rad))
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


# --- 1. Stepped Marble & Catacomb-Stone Ossuary Base (Z = 0.00 to 0.72) -----
add_box('Reliquary_Base_Step1', (1.22, 1.22, 0.12), (0, 0, 0.06), DARK_STONE, taper=0.95)
add_box('Reliquary_Base_Step2', (1.06, 1.06, 0.12), (0, 0, 0.18), MARBLE, taper=0.94)
add_box('Reliquary_Altar_Chest', (0.88, 0.88, 0.36), (0, 0, 0.42), MARBLE, taper=0.98)
add_box('Reliquary_Altar_Cornice', (0.98, 0.98, 0.08), (0, 0, 0.64), DARK_STONE, taper=1.04)
add_box('Reliquary_Shrine_Floor', (0.86, 0.86, 0.04), (0, 0, 0.70), VERDIGRIS)

# Recessed gothic bronze relief panels on all 4 sides of the ossuary chest
for i in range(4):
    ang = i * (math.pi / 2)
    rx = math.sin(ang) * 0.445
    ry = math.cos(ang) * 0.445
    add_box(f'Reliquary_Chest_Panel_{i}', (0.46, 0.035, 0.24), (rx, ry, 0.42), DARK_STONE, rotation=(0, 0, ang))
    add_box(f'Reliquary_Chest_CrossV_{i}', (0.04, 0.048, 0.20), (rx, ry, 0.42), VERDIGRIS, rotation=(0, 0, ang))
    add_box(f'Reliquary_Chest_CrossH_{i}', (0.14, 0.048, 0.036), (rx, ry, 0.45), VERDIGRIS, rotation=(0, 0, ang))

# --- 2. Four Corner Lancet Columns (Z = 0.72 to 1.66) ------------------------
col_offset = 0.36
corners = [(-col_offset, -col_offset), (col_offset, -col_offset), (col_offset, col_offset), (-col_offset, col_offset)]
for i, (cx, cy) in enumerate(corners):
    add_box(f'Reliquary_ColBase_{i}', (0.14, 0.14, 0.07), (cx, cy, 0.755), DARK_STONE, taper=0.82)
    add_cylinder(f'Reliquary_Column_{i}', 0.048, 0.82, (cx, cy, 1.20), MARBLE, vertices=10)
    add_cylinder(f'Reliquary_ColBand_{i}', 0.056, 0.045, (cx, cy, 1.18), VERDIGRIS, vertices=10)
    add_box(f'Reliquary_ColCap_{i}', (0.14, 0.14, 0.075), (cx, cy, 1.635), VERDIGRIS, taper=1.22)

# --- 3. Four Pointed Gothic Lancet Arches (Z = 1.62 to 1.88) -----------------
arch_sides = [
    (0, (0, -col_offset), (1, 0)),
    (1, (col_offset, 0), (0, 1)),
    (2, (0, col_offset), (-1, 0)),
    (3, (-col_offset, 0), (0, -1)),
]
for idx, (cx, cy), (dx, dy) in arch_sides:
    # Left & right half-arches meeting at a pointed gothic apex
    pts_left = []
    pts_right = []
    steps = 6
    for s in range(steps + 1):
        t = s / steps
        # Ease into a pointed gothic apex at t=1
        span = col_offset * (1.0 - t)
        height = 1.63 + 0.25 * math.sin(t * math.pi * 0.5) ** 0.85
        pts_left.append(((cx - dx * span, cy - dy * span, height), 0.036))
        pts_right.append(((cx + dx * span, cy + dy * span, height), 0.036))
    add_tube(f'Reliquary_Arch_L_{idx}', pts_left, BRONZE, segments=8)
    add_tube(f'Reliquary_Arch_R_{idx}', pts_right, BRONZE, segments=8)
    # Trefoil/keystone ornament at apex
    add_sphere(f'Reliquary_Arch_Apex_{idx}', 0.042, (cx, cy, 1.88), VERDIGRIS, subdiv=1)

# --- 4. Pointed Spire Canopy & Corner Pinnacles (Z = 1.67 to 2.58) -----------
add_box('Reliquary_Canopy_Eaves', (0.96, 0.96, 0.07), (0, 0, 1.70), DARK_STONE, taper=0.92)
# 4-sided gothic spire rotated 45 deg so edges align with corners
add_cone(
    'Reliquary_Canopy_Roof',
    0.66,
    0.16,
    0.42,
    (0, 0, 1.94),
    VERDIGRIS,
    vertices=4,
    rotation=(0, 0, math.radians(45)),
    smooth=False,
)
add_cone(
    'Reliquary_Spire_Upper',
    0.17,
    0.012,
    0.34,
    (0, 0, 2.31),
    BRONZE,
    vertices=4,
    rotation=(0, 0, math.radians(45)),
    smooth=False,
)

# Four bronze corner ribs climbing the roof
for i, (cx, cy) in enumerate(corners):
    add_tube(
        f'Reliquary_Roof_Rib_{i}',
        [
            ((cx * 1.24, cy * 1.24, 1.73), 0.022),
            ((cx * 0.30, cy * 0.30, 2.15), 0.016),
            ((0, 0, 2.46), 0.010),
        ],
        BRONZE,
        segments=6,
    )
    # Corner gothic pinnacles
    add_box(f'Reliquary_Pinnacle_Base_{i}', (0.10, 0.10, 0.14), (cx * 1.12, cy * 1.12, 1.80), MARBLE)
    add_cone(
        f'Reliquary_Pinnacle_Spire_{i}',
        0.068,
        0.008,
        0.24,
        (cx * 1.12, cy * 1.12, 1.99),
        VERDIGRIS,
        vertices=4,
        rotation=(0, 0, math.radians(45)),
    )

# Gothic finial cross at apex (Z = 2.46 to 2.60)
add_cylinder('Reliquary_Finial_Post', 0.018, 0.16, (0, 0, 2.52), BRONZE, vertices=8)
add_box('Reliquary_Finial_Cross', (0.12, 0.024, 0.024), (0, 0, 2.54), BRONZE)
add_sphere('Reliquary_Finial_Orb', 0.032, (0, 0, 2.46), VERDIGRIS, subdiv=1)

# --- 5. Suspended Glowing Cyan Soul-Urn Lantern (inside shrine) --------------
# Hanging bronze chain from canopy ceiling down to urn cap
add_cylinder('Reliquary_Urn_Chain', 0.014, 0.34, (0, 0, 1.66), BRONZE, vertices=8)
for k in range(4):
    add_sphere(f'Reliquary_Chain_Link_{k}', 0.022, (0, 0, 1.54 + k * 0.075), BRONZE, scale=(0.8, 1.1, 1.3), subdiv=1)

# Glowing cyan soul-urn core (Z = 1.00 to 1.46)
add_sphere('Reliquary_SoulUrn_Core', 0.155, (0, 0, 1.24), SOUL_CYAN, scale=(0.92, 0.92, 1.38), subdiv=3)
# Ornate bronze urn crown cap & tapered foot
add_cone('Reliquary_SoulUrn_Cap', 0.145, 0.035, 0.12, (0, 0, 1.45), BRONZE, vertices=12, smooth=True)
add_cone('Reliquary_SoulUrn_Foot', 0.03, 0.135, 0.14, (0, 0, 1.01), BRONZE, vertices=12, smooth=True)
add_cylinder('Reliquary_SoulUrn_RimMid', 0.158, 0.03, (0, 0, 1.24), VERDIGRIS, vertices=16)

# 4 curved bronze cage ribs cradling the glowing soul-urn
for i in range(4):
    ang = i * (math.pi / 2) + math.radians(45)
    ca, sa = math.cos(ang), math.sin(ang)
    pts = [
        ((ca * 0.04, sa * 0.04, 1.49), 0.012),
        ((ca * 0.16, sa * 0.16, 1.37), 0.013),
        ((ca * 0.18, sa * 0.18, 1.24), 0.014),
        ((ca * 0.15, sa * 0.15, 1.10), 0.013),
        ((ca * 0.04, sa * 0.04, 0.96), 0.011),
    ]
    add_tube(f'Reliquary_Urn_CageRib_{i}', pts, BRONZE, segments=6)

# Small glowing cyan offering crystal sitting directly beneath on the shrine floor
add_cone('Reliquary_Floor_Focus', 0.085, 0.02, 0.09, (0, 0, 0.765), SOUL_CYAN, vertices=6)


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
