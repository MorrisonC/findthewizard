"""
Generate a production-ready VEILKEEP prop: Veil Colosseum Brazier.

Used by the Veil Colosseum & Crystal Theater (CO1, CO3). Three splayed
wrought-iron tripod legs bound with riveted brass rings, supporting a deep
fluted iron fire-bowl heaped with coals and crowned by a faceted crystal
veil-flame prism glowing violet-gold.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_colosseum_brazier.py -- public/assets/models/props/colosseum_brazier.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'colosseum_brazier.glb')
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


IRON = material('Brazier_WroughtIron', (0.09, 0.095, 0.11), 0.50, 0.86)
BRASS = material('Brazier_Brass', (0.64, 0.46, 0.15), 0.28, 0.90)
COAL = material('Brazier_CharredCoal', (0.055, 0.042, 0.05), 0.92, 0.02)
EMBER = material('Brazier_EmberGlow', (0.78, 0.36, 0.14), 0.55, 0.0, (0.95, 0.42, 0.14), 0.95)
VEIL_VIOLET = material('Brazier_VeilPrism', (0.52, 0.22, 0.85), 0.14, 0.05, (0.68, 0.30, 0.98), 1.25)
VEIL_GOLD = material('Brazier_GoldFlame', (0.95, 0.72, 0.18), 0.18, 0.0, (1.0, 0.74, 0.22), 1.35)


def set_smooth(obj, smooth=True):
    for poly in obj.data.polygons:
        poly.use_smooth = smooth


def add_cylinder(name, radius, depth, location, mat, vertices=16, rotation=(0, 0, 0), smooth=True):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices, radius=radius, depth=depth, location=location, rotation=rotation
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_torus(name, major_r, minor_r, location, mat, major_seg=28, minor_seg=10, rotation=(0, 0, 0), smooth=True):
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


def add_tube(name, points_radii, mat, segments=10, cap_ends=True, smooth=True):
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


def add_fluted_bowl(name, z_bottom, z_top, mat, radial_seg=24, flutes=12):
    """Build a deep fluted wrought-iron fire-bowl with thick walls."""
    bm = bmesh.new()
    profile = [
        (0.00, 0.16),
        (0.08, 0.31),
        (0.20, 0.43),
        (0.35, 0.50),
        (0.46, 0.54),
        (0.50, 0.58),  # flared outer rim
    ]
    h = z_top - z_bottom
    outer_rings = []
    inner_rings = []

    for frac, rad in profile:
        z = z_bottom + frac * (h / 0.50)
        flute_amp = 0.022 if 0.08 <= frac <= 0.46 else 0.006
        o_ring = []
        i_ring = []
        for s in range(radial_seg):
            ang = (s / radial_seg) * math.tau
            flute = math.cos(ang * flutes) * flute_amp
            ro = rad + flute
            ri = max(0.08, rad - 0.055 + flute * 0.35)
            o_ring.append(bm.verts.new((math.cos(ang) * ro, math.sin(ang) * ro, z)))
            i_ring.append(bm.verts.new((math.cos(ang) * ri, math.sin(ang) * ri, z + 0.045 if frac < 0.46 else z)))
        outer_rings.append(o_ring)
        inner_rings.append(i_ring)

    # Outer wall
    for r in range(len(outer_rings) - 1):
        r0, r1 = outer_rings[r], outer_rings[r + 1]
        for s in range(radial_seg):
            sn = (s + 1) % radial_seg
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    # Inner wall
    for r in range(len(inner_rings) - 1):
        r0, r1 = inner_rings[r], inner_rings[r + 1]
        for s in range(radial_seg):
            sn = (s + 1) % radial_seg
            bm.faces.new((r0[sn], r0[s], r1[s], r1[sn]))
    # Rim bridge
    for s in range(radial_seg):
        sn = (s + 1) % radial_seg
        bm.faces.new((outer_rings[-1][s], outer_rings[-1][sn], inner_rings[-1][sn], inner_rings[-1][s]))
    # Bottom caps
    bm.faces.new(list(reversed(outer_rings[0])))
    bm.faces.new(inner_rings[0])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    set_smooth(obj, False)
    return obj


def add_prism_crystal(name, radius, height, location, mat, sides=6, rotation=(0, 0, 0)):
    """Build a sharp faceted bipyramidal arcane crystal prism."""
    bm = bmesh.new()
    v_bot = bm.verts.new((0, 0, -height * 0.30))
    v_top = bm.verts.new((0, 0, height * 0.70))
    mid_low = []
    mid_hi = []
    for s in range(sides):
        ang = (s / sides) * math.tau
        mid_low.append(bm.verts.new((math.cos(ang) * radius * 0.88, math.sin(ang) * radius * 0.88, -height * 0.05)))
        mid_hi.append(bm.verts.new((math.cos(ang) * radius, math.sin(ang) * radius, height * 0.18)))
    for s in range(sides):
        sn = (s + 1) % sides
        bm.faces.new((v_bot, mid_low[sn], mid_low[s]))
        bm.faces.new((mid_low[s], mid_low[sn], mid_hi[sn], mid_hi[s]))
        bm.faces.new((mid_hi[s], mid_hi[sn], v_top))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    set_smooth(obj, False)
    return obj


# --- 1. Three Splayed Wrought-Iron Tripod Legs (Z = 0.00 to 1.24) -----------
for i in range(3):
    ang = i * (math.tau / 3.0) + math.radians(30)
    ca, sa = math.cos(ang), math.sin(ang)

    # Clawed foot pad grounded cleanly at Z = 0.0
    add_cylinder(f'Brazier_Foot_{i}', 0.085, 0.05, (ca * 0.54, sa * 0.54, 0.025), IRON, vertices=8, smooth=False)
    add_cylinder(f'Brazier_FootCap_{i}', 0.062, 0.03, (ca * 0.54, sa * 0.54, 0.06), BRASS, vertices=8, smooth=False)

    # Sweeping curved wrought-iron tripod leg rising to cradle the bowl rim
    leg_pts = [
        ((ca * 0.54, sa * 0.54, 0.05), 0.044),
        ((ca * 0.44, sa * 0.44, 0.34), 0.038),
        ((ca * 0.33, sa * 0.33, 0.68), 0.036),
        ((ca * 0.45, sa * 0.45, 0.98), 0.038),
        ((ca * 0.58, sa * 0.58, 1.20), 0.034),
        ((ca * 0.63, sa * 0.63, 1.30), 0.022),  # curled scroll finial at rim
    ]
    add_tube(f'Brazier_TripodLeg_{i}', leg_pts, IRON, segments=8)

    # Decorative inward brace scroll to center boss
    brace_pts = [
        ((ca * 0.42, sa * 0.42, 0.38), 0.020),
        ((ca * 0.22, sa * 0.22, 0.48), 0.022),
        ((0.0, 0.0, 0.52), 0.024),
    ]
    add_tube(f'Brazier_LegBrace_{i}', brace_pts, IRON, segments=6)

# Center wrought-iron & brass boss joining the lower braces
add_cylinder('Brazier_Center_Boss', 0.09, 0.08, (0, 0, 0.52), BRASS, vertices=12)
add_cylinder('Brazier_Center_Drop', 0.045, 0.14, (0, 0, 0.43), IRON, vertices=8)

# --- 2. Brass Binding Rings & Rivets -----------------------------------------
add_torus('Brazier_BrassRing_Lower', 0.44, 0.026, (0, 0, 0.34), BRASS)
add_torus('Brazier_BrassRing_Upper', 0.34, 0.028, (0, 0, 0.68), BRASS)
add_torus('Brazier_BrassRing_Rim', 0.575, 0.028, (0, 0, 1.24), BRASS)

for i in range(6):
    ang = i * (math.tau / 6.0)
    add_sphere(f'Brazier_Rim_Stud_{i}', 0.026, (math.cos(ang) * 0.60, math.sin(ang) * 0.60, 1.24), BRASS, subdiv=1)

# --- 3. Deep Fluted Wrought-Iron Fire-Bowl (Z = 0.74 to 1.24) ----------------
add_fluted_bowl('Brazier_FireBowl', 0.74, 1.24, IRON, radial_seg=24, flutes=12)

# --- 4. Glowing Coal Bed & Embers --------------------------------------------
add_sphere('Brazier_Coal_Mound', 0.42, (0, 0, 1.15), COAL, scale=(1.0, 1.0, 0.34), subdiv=2, smooth=False)
for i in range(7):
    ang = i * (math.tau / 7.0) + 0.3
    r = 0.24 if i % 2 == 0 else 0.14
    add_sphere(
        f'Brazier_Ember_{i}',
        0.075,
        (math.cos(ang) * r, math.sin(ang) * r, 1.24 + (i % 3) * 0.02),
        EMBER,
        scale=(1.2, 0.9, 0.65),
        subdiv=1,
        smooth=False,
    )

# --- 5. Faceted Crystal Veil-Flame Prism Glowing Violet-Gold (Z = 1.28 to 2.08)
add_prism_crystal('Brazier_VeilPrism_Main', 0.175, 0.80, (0, 0, 1.54), VEIL_VIOLET, sides=6)
add_prism_crystal('Brazier_VeilFlame_Core', 0.115, 0.56, (0, 0, 1.48), VEIL_GOLD, sides=5, rotation=(0, 0, 0.4))

# Three angled flanking violet-gold crystal shards rising like arcane tongues of fire
for i in range(3):
    ang = i * (math.tau / 3.0) + math.radians(15)
    ca, sa = math.cos(ang), math.sin(ang)
    mat_choice = VEIL_VIOLET if i != 1 else VEIL_GOLD
    add_prism_crystal(
        f'Brazier_VeilShard_{i}',
        0.085,
        0.46,
        (ca * 0.17, sa * 0.17, 1.42),
        mat_choice,
        sides=5,
        rotation=(sa * math.radians(-18), ca * math.radians(18), ang),
    )

# Tilted brass arcane containment halo floating around the crystal flame
add_torus(
    'Brazier_Arcane_Halo',
    0.31,
    0.015,
    (0, 0, 1.62),
    BRASS,
    major_seg=24,
    minor_seg=8,
    rotation=(math.radians(18), math.radians(-12), 0),
)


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
