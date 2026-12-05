"""
Generate a production-ready VEILKEEP story prop: the Void Monolith.

Used by the Void Realm (VR1-VR3) and Sanctum (SAN1). A stepped obsidian base
supporting a fractured tapered obsidian monolith split horizontally by a
hovering violet rift crystal core, orbited by two canted floating obsidian
shard rings.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_void_monolith.py -- public/assets/models/props/void_monolith.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Matrix, Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'void_monolith.glb')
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


OBSIDIAN = make_material('Void_Obsidian', (0.045, 0.04, 0.068), 0.22, 0.20)
OBSIDIAN_BASE = make_material('Void_Obsidian_Base', (0.085, 0.08, 0.115), 0.72, 0.10)
VOID_TRIM = make_material('Void_Arcane_Trim', (0.20, 0.13, 0.34), 0.36, 0.78)
RIFT_VIOLET = make_material('Void_Rift_Violet', (0.50, 0.14, 0.90), 0.18, 0.05, (0.58, 0.18, 0.98), 1.25)
RIFT_HEART = make_material('Void_Rift_Heart', (0.76, 0.34, 1.0), 0.15, 0.0, (0.82, 0.34, 1.0), 1.35)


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


def add_faceted_tier(name, radius_bot, radius_top, z0, z1, sides, mat, phase=0.0):
    bm = bmesh.new()
    bot = [bm.verts.new((math.cos(phase + i / sides * math.tau) * radius_bot, math.sin(phase + i / sides * math.tau) * radius_bot, z0)) for i in range(sides)]
    top = [bm.verts.new((math.cos(phase + i / sides * math.tau) * radius_top, math.sin(phase + i / sides * math.tau) * radius_top, z1)) for i in range(sides)]
    for i in range(sides):
        ni = (i + 1) % sides
        bm.faces.new((bot[i], bot[ni], top[ni], top[i]))
    bm.faces.new(list(reversed(bot)))
    bm.faces.new(top)
    return link_mesh(name, bm, mat, smooth=False)


# --- 1. Stepped Chiseled Obsidian Base (grounded at Z=0) ---
add_faceted_tier('Monolith_Base_Tier0', 1.02, 0.94, 0.00, 0.16, 6, OBSIDIAN_BASE, phase=math.pi / 6)
add_faceted_tier('Monolith_Base_Tier1', 0.78, 0.70, 0.16, 0.30, 6, OBSIDIAN, phase=math.pi / 6)

# Recessed glowing violet rune collar on the stepped base
bpy.ops.mesh.primitive_torus_add(
    major_radius=0.73,
    minor_radius=0.022,
    major_segments=6,
    minor_segments=6,
    location=(0, 0, 0.30),
    rotation=(0, 0, math.pi / 6),
)
base_rune = bpy.context.active_object
base_rune.name = 'Monolith_Base_Rune_Ring'
base_rune.data.materials.append(RIFT_VIOLET)

# --- 2. Fractured Tapered Obsidian Monolith (Split Horizontally!) ---
# Hexagonal asymmetric cross-section for razor-sharp dark gothic silhouette
MONOLITH_SIDES = 6
RADII_MULT = [1.12, 0.84, 1.05, 1.10, 0.86, 1.04]


def build_fractured_lower():
    """Lower monolith shaft from Z=0.30 up to a jagged diagonal fracture around Z=1.18."""
    bm = bmesh.new()
    z_bot = 0.30
    r_bot = 0.48
    r_top = 0.36
    bot_ring = []
    mid_ring = []
    top_ring = []
    for i in range(MONOLITH_SIDES):
        ang = (i / MONOLITH_SIDES) * math.tau + 0.18
        m = RADII_MULT[i]
        # Diagonal jagged break heights around Z = 1.14
        z_frac = 1.12 + math.cos(ang + 0.4) * 0.11 + (0.04 if i % 2 == 0 else -0.03)
        z_mid = (z_bot + z_frac) * 0.5
        r_mid = (r_bot + r_top) * 0.51
        bot_ring.append(bm.verts.new((math.cos(ang) * r_bot * m, math.sin(ang) * r_bot * m, z_bot)))
        mid_ring.append(bm.verts.new((math.cos(ang) * r_mid * m, math.sin(ang) * r_mid * m, z_mid)))
        top_ring.append(bm.verts.new((math.cos(ang) * r_top * m, math.sin(ang) * r_top * m, z_frac)))
    for i in range(MONOLITH_SIDES):
        ni = (i + 1) % MONOLITH_SIDES
        bm.faces.new((bot_ring[i], bot_ring[ni], mid_ring[ni], mid_ring[i]))
        bm.faces.new((mid_ring[i], mid_ring[ni], top_ring[ni], top_ring[i]))
    bm.faces.new(list(reversed(bot_ring)))
    # Recessed jagged fracture center vertex
    c_frac = bm.verts.new((0.0, 0.0, 1.04))
    for i in range(MONOLITH_SIDES):
        ni = (i + 1) % MONOLITH_SIDES
        bm.faces.new((top_ring[i], top_ring[ni], c_frac))
    return link_mesh('Monolith_Lower_Shard', bm, OBSIDIAN, smooth=False)


def build_fractured_upper():
    """Floating upper monolith spire hovering above the rift gap (Z~1.62 to 2.58)."""
    bm = bmesh.new()
    r_bot = 0.34
    r_mid = 0.22
    bot_ring = []
    mid_ring = []
    for i in range(MONOLITH_SIDES):
        ang = (i / MONOLITH_SIDES) * math.tau + 0.18
        m = RADII_MULT[i]
        # Matching fracture contour lifted across the rift gap
        z_frac = 1.62 + math.cos(ang + 0.4) * 0.11 + (0.04 if i % 2 == 0 else -0.03)
        z_mid = 2.18 + (0.03 if i % 2 == 0 else -0.02)
        bot_ring.append(bm.verts.new((math.cos(ang) * r_bot * m, math.sin(ang) * r_bot * m, z_frac)))
        mid_ring.append(bm.verts.new((math.cos(ang) * r_mid * m, math.sin(ang) * r_mid * m, z_mid)))
    apex = bm.verts.new((0.03, -0.02, 2.58))
    c_frac = bm.verts.new((0.0, 0.0, 1.72))

    for i in range(MONOLITH_SIDES):
        ni = (i + 1) % MONOLITH_SIDES
        bm.faces.new((bot_ring[i], bot_ring[ni], mid_ring[ni], mid_ring[i]))
        bm.faces.new((mid_ring[i], mid_ring[ni], apex))
        bm.faces.new((bot_ring[ni], bot_ring[i], c_frac))
    return link_mesh('Monolith_Upper_Shard', bm, OBSIDIAN, smooth=False)


build_fractured_lower()
build_fractured_upper()

# Glowing violet rift energy seams lining the fractured upper & lower edges
for idx, (rz, rr) in enumerate([(1.12, 0.26), (1.64, 0.24)]):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=rr,
        minor_radius=0.020,
        major_segments=6,
        minor_segments=6,
        location=(0, 0, rz),
        rotation=(math.radians(8), math.radians(-10), 0.18),
    )
    seam = bpy.context.active_object
    seam.name = f'Monolith_Fracture_Glow_{idx}'
    seam.data.materials.append(RIFT_VIOLET)

# --- 3. Hovering Violet Rift Crystal Core in the Split Gap (Z=1.38) ---
rift_z = 1.38
bm_core = bmesh.new()
# Elongated crystalline bipyramid (8-sided faceted arcane crystal)
c_sides = 8
mid_verts = []
for i in range(c_sides):
    ang = (i / c_sides) * math.tau
    r = 0.20 if i % 2 == 0 else 0.14
    mid_verts.append(bm_core.verts.new((math.cos(ang) * r, math.sin(ang) * r, 0.0)))
v_top = bm_core.verts.new((0.0, 0.0, 0.30))
v_bot = bm_core.verts.new((0.0, 0.0, -0.30))
for i in range(c_sides):
    ni = (i + 1) % c_sides
    bm_core.faces.new((mid_verts[i], mid_verts[ni], v_top))
    bm_core.faces.new((mid_verts[ni], mid_verts[i], v_bot))
link_mesh('Monolith_Rift_Crystal', bm_core, RIFT_VIOLET, smooth=False, location=(0, 0, rift_z), rotation=(0, 0, 0.3))

# Bright magenta-violet rift nucleus pulsing at the heart
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.11, location=(0, 0, rift_z))
heart = bpy.context.active_object
heart.name = 'Monolith_Rift_Heart'
heart.data.materials.append(RIFT_HEART)

# --- 4. Two Canted Floating Obsidian Shard Rings ---
def build_shard_ring(ring_name, energy_name, radius, num_shards, tilt_euler, shard_scale, z_center):
    """Create a canted orbiting ring of jagged obsidian shards + subtle violet tether."""
    rot_m = (
        Matrix.Rotation(tilt_euler[2], 4, 'Z')
        @ Matrix.Rotation(tilt_euler[1], 4, 'Y')
        @ Matrix.Rotation(tilt_euler[0], 4, 'X')
    )
    bm = bmesh.new()
    for i in range(num_shards):
        ang = (i / num_shards) * math.tau
        # Tangent orientation along ring
        local_center = Vector((math.cos(ang) * radius, math.sin(ang) * radius, math.sin(ang * 3.0) * 0.035))
        radial = Vector((math.cos(ang), math.sin(ang), 0.0))
        tangent = Vector((-math.sin(ang), math.cos(ang), 0.0))
        up = Vector((0.0, 0.0, 1.0))

        # Jagged diamond-prism shard stretched along the ring tangent
        l_half = shard_scale * (0.14 + (i % 3) * 0.032)
        w_half = shard_scale * (0.055 + ((i + 1) % 2) * 0.018)
        h_half = shard_scale * (0.068 + (i % 2) * 0.025)

        pts = [
            local_center - tangent * l_half,
            local_center + tangent * l_half,
            local_center + radial * w_half + up * (h_half * 0.3),
            local_center - radial * w_half - up * (h_half * 0.2),
            local_center + up * h_half,
            local_center - up * h_half,
        ]
        # Transform to tilted world ring frame
        w_pts = [Vector((0, 0, z_center)) + (rot_m @ p) for p in pts]
        vs = [bm.verts.new(p) for p in w_pts]
        # Octahedral shard faces connecting ends (vs[0], vs[1]) to equatorial quad (2,4,3,5)
        eq = [vs[2], vs[4], vs[3], vs[5]]
        for k in range(4):
            nk = (k + 1) % 4
            bm.faces.new((vs[0], eq[nk], eq[k]))
            bm.faces.new((vs[1], eq[k], eq[nk]))

    link_mesh(ring_name, bm, OBSIDIAN, smooth=False)

    # Subtle glowing violet rift filament tying the floating shard ring together
    bpy.ops.mesh.primitive_torus_add(
        major_radius=radius,
        minor_radius=0.011,
        major_segments=32,
        minor_segments=6,
        location=(0, 0, z_center),
        rotation=tilt_euler,
    )
    tether = bpy.context.active_object
    tether.name = energy_name
    tether.data.materials.append(RIFT_VIOLET)


build_shard_ring(
    'Monolith_Shard_Ring_0',
    'Monolith_Energy_Ring_0',
    radius=0.66,
    num_shards=9,
    tilt_euler=(math.radians(24), math.radians(14), math.radians(12)),
    shard_scale=1.0,
    z_center=rift_z + 0.04,
)

build_shard_ring(
    'Monolith_Shard_Ring_1',
    'Monolith_Energy_Ring_1',
    radius=0.88,
    num_shards=11,
    tilt_euler=(math.radians(-28), math.radians(18), math.radians(-22)),
    shard_scale=1.12,
    z_center=rift_z - 0.04,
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
