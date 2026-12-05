"""
Generate a production-ready VEILKEEP story prop: the Belfry Pendulum.

Used by the Belfry of the Void (BT1). A gothic arched wrought-iron frame on a
stone footing, hanging bronze rod with an ornate crescent-moon pendulum bob,
and a cracked crowned resonant bell above with a soft amber arcane core.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_belfry_pendulum.py -- public/assets/models/props/belfry_pendulum.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Matrix, Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'belfry_pendulum.glb')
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


STONE = make_material('Belfry_Stone', (0.19, 0.20, 0.23), 0.90, 0.04)
STONE_DARK = make_material('Belfry_Stone_Dark', (0.13, 0.14, 0.17), 0.92, 0.03)
IRON = make_material('Belfry_Iron', (0.11, 0.11, 0.13), 0.48, 0.84)
BRONZE = make_material('Belfry_Bronze', (0.44, 0.31, 0.16), 0.34, 0.88)
BRASS = make_material('Belfry_Brass', (0.60, 0.45, 0.18), 0.26, 0.90)
AMBER_CORE = make_material('Belfry_Amber_Core', (0.98, 0.60, 0.14), 0.22, 0.05, (1.0, 0.56, 0.12), 1.15)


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


def add_swept_beam(name, points, half_w, half_d, mat, smooth=False):
    """Sweep a rectangular iron cross-section along a 3D polyline in the XZ plane."""
    bm = bmesh.new()
    rings = []
    n = len(points)
    for idx, p in enumerate(points):
        p_vec = Vector(p)
        if idx == 0:
            t = (Vector(points[1]) - p_vec).normalized()
        elif idx == n - 1:
            t = (p_vec - Vector(points[idx - 1])).normalized()
        else:
            t = (Vector(points[idx + 1]) - Vector(points[idx - 1])).normalized()
        # Normal inside XZ plane
        in_plane = Vector((-t.z, 0.0, t.x)).normalized()
        out_y = Vector((0.0, 1.0, 0.0))
        ring = [
            bm.verts.new(p_vec - in_plane * half_w - out_y * half_d),
            bm.verts.new(p_vec + in_plane * half_w - out_y * half_d),
            bm.verts.new(p_vec + in_plane * half_w + out_y * half_d),
            bm.verts.new(p_vec - in_plane * half_w + out_y * half_d),
        ]
        rings.append(ring)

    for idx in range(len(rings) - 1):
        r0, r1 = rings[idx], rings[idx + 1]
        for i in range(4):
            ni = (i + 1) % 4
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    return link_mesh(name, bm, mat, smooth=smooth)


# --- 1. Heavy Gothic Stone Footing (grounded at Z=0) ---
add_box('Belfry_Footing_Base', (1.76, 0.94, 0.16), (0, 0, 0.08), STONE_DARK, taper=0.94)
add_box('Belfry_Footing_Step', (1.54, 0.76, 0.14), (0, 0, 0.23), STONE, taper=0.95)

# Twin carved stone pier plinths supporting the iron arch legs
for side, sx in [('L', -0.62), ('R', 0.62)]:
    add_box(f'Belfry_Stone_Pier_{side}', (0.28, 0.34, 0.26), (sx, 0, 0.43), STONE, taper=0.86)

# --- 2. Gothic Pointed Arched Iron Frame ---
# Left and right lancet arch curves meeting at apex (0, 0, 2.42)
def build_arch_side(sign):
    pts = []
    # Vertical post from Z=0.52 to Z=1.55
    pts.append((sign * 0.62, 0.0, 0.52))
    pts.append((sign * 0.62, 0.0, 1.48))
    # Pointed gothic curve from (sign*0.62, 1.48) to apex (0, 2.42)
    steps = 10
    for i in range(1, steps + 1):
        t = i / steps
        # Quadratic Bezier toward shoulder (sign*0.58, 2.08) -> apex (0, 2.42)
        u = 1.0 - t
        x = u * u * (sign * 0.62) + 2 * u * t * (sign * 0.56) + t * t * 0.0
        z = u * u * 1.48 + 2 * u * t * 2.12 + t * t * 2.42
        pts.append((x, 0.0, z))
    return pts

add_swept_beam('Belfry_Arch_L', build_arch_side(-1.0), 0.052, 0.065, IRON)
add_swept_beam('Belfry_Arch_R', build_arch_side(1.0), 0.052, 0.065, IRON)

# Inner decorative tracery sub-arch
def build_inner_arch(sign):
    pts = [(sign * 0.50, 0.0, 0.52), (sign * 0.50, 0.0, 1.44)]
    for i in range(1, 9):
        t = i / 8.0
        u = 1.0 - t
        x = u * u * (sign * 0.50) + 2 * u * t * (sign * 0.44)
        z = u * u * 1.44 + 2 * u * t * 1.98 + t * t * 2.26
        pts.append((x, 0.0, z))
    return pts

add_swept_beam('Belfry_Tracery_L', build_inner_arch(-1.0), 0.022, 0.032, IRON)
add_swept_beam('Belfry_Tracery_R', build_inner_arch(1.0), 0.022, 0.032, IRON)

# Side iron cross-struts & finials
for side, sx in [('L', -0.56), ('R', 0.56)]:
    add_box(f'Belfry_Strut_Low_{side}', (0.12, 0.04, 0.04), (sx, 0, 1.02), IRON)
    add_box(f'Belfry_Strut_High_{side}', (0.12, 0.04, 0.04), (sx, 0, 1.46), IRON)

# Heavy horizontal iron bell-yoke beam & apex spire finial (height ~2.56m)
add_box('Belfry_Yoke_Beam', (1.16, 0.14, 0.11), (0, 0, 2.08), IRON)
add_box('Belfry_Crown_Spire', (0.10, 0.10, 0.24), (0, 0, 2.48), IRON, taper=0.10)
bpy.ops.mesh.primitive_torus_add(
    major_radius=0.10,
    minor_radius=0.018,
    major_segments=20,
    minor_segments=8,
    location=(0, 0, 2.24),
    rotation=(math.radians(90), 0, 0),
)
apex_ring = bpy.context.active_object
apex_ring.name = 'Belfry_Apex_Quatrefoil'
apex_ring.data.materials.append(BRASS)

# --- 3. Cracked Crowned Resonant Bell (Z=1.50 to 2.08) ---
# Build bell as a thick-walled open-bottom revolved shell with a jagged fissure gap!
bm_bell = bmesh.new()
bell_profile = [
    (0.32, 1.50),  # outer flared lip (sound bow)
    (0.28, 1.56),
    (0.22, 1.66),
    (0.19, 1.80),
    (0.17, 1.92),
    (0.13, 1.98),
    (0.06, 2.01),
]
bell_segs = 28
# Leave a subtle jagged crack notch along angle ~ -pi/2 (facing front -Y)
rings_out = []
rings_in = []
for p_idx, (r, z) in enumerate(bell_profile):
    ro = []
    ri = []
    thickness = 0.036 if p_idx < 2 else 0.026
    for i in range(bell_segs):
        ang = (i / bell_segs) * math.tau
        # Slight flare & crack indentation at front face (ang near 3*pi/2)
        crack_dist = abs((ang - 1.5 * math.pi + math.pi) % math.tau - math.pi)
        r_mod = r
        if crack_dist < 0.16 and p_idx < 5:
            # Jagged split displacement
            r_mod += 0.012 if (p_idx % 2 == 0) else -0.008
        ro.append(bm_bell.verts.new((math.cos(ang) * r_mod, math.sin(ang) * r_mod, z)))
        ri.append(bm_bell.verts.new((math.cos(ang) * max(0.02, r_mod - thickness), math.sin(ang) * max(0.02, r_mod - thickness), z)))
    rings_out.append(ro)
    rings_in.append(ri)

for idx in range(len(bell_profile) - 1):
    for i in range(bell_segs):
        ni = (i + 1) % bell_segs
        # Skip one thin jagged vertical slice on the front face (i == 21) for a dramatic crack!
        crack_col = 21 if (idx % 2 == 0) else 20
        if idx < 4 and i == crack_col:
            # Cap the crack edges so the shell stays solid
            bm_bell.faces.new((rings_out[idx][i], rings_in[idx][i], rings_in[idx + 1][i], rings_out[idx + 1][i]))
            bm_bell.faces.new((rings_out[idx][ni], rings_out[idx + 1][ni], rings_in[idx + 1][ni], rings_in[idx][ni]))
            continue
        bm_bell.faces.new((rings_out[idx][i], rings_out[idx][ni], rings_out[idx + 1][ni], rings_out[idx + 1][i]))
        bm_bell.faces.new((rings_in[idx][ni], rings_in[idx][i], rings_in[idx + 1][i], rings_in[idx + 1][ni]))

# Bottom lip cap
for i in range(bell_segs):
    ni = (i + 1) % bell_segs
    if i == 21:
        continue
    bm_bell.faces.new((rings_in[0][i], rings_out[0][i], rings_out[0][ni], rings_in[0][ni]))
# Top crown closure
bm_bell.faces.new(rings_out[-1])
bm_bell.faces.new(list(reversed(rings_in[-1])))
link_mesh('Belfry_Bell_Body', bm_bell, BRONZE, smooth=True)

# Ornamental brass crown loops atop the bell
for idx in range(3):
    ang = idx * (math.pi / 3.0)
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.075,
        minor_radius=0.016,
        major_segments=16,
        minor_segments=8,
        location=(0, 0, 2.02),
        rotation=(math.radians(90), 0, ang),
    )
    loop = bpy.context.active_object
    loop.name = f'Belfry_Bell_Crown_{idx}'
    loop.data.materials.append(BRASS)

# Soft amber arcane core glowing inside the cracked bell & visible through the fissure!
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.145, location=(0, -0.02, 1.66))
core = bpy.context.active_object
core.name = 'Belfry_Bell_Amber_Core'
core.scale = (1.0, 1.0, 1.25)
core.data.materials.append(AMBER_CORE)

# Glowing jagged fissure ribbon tucked right inside the bell crack
add_box('Belfry_Bell_Crack_Glow', (0.028, 0.045, 0.34), (0.0, -0.22, 1.68), AMBER_CORE, rotation=(math.radians(-16), 0, 0))

# --- 4. Hanging Bronze Pendulum Rod & Ornate Crescent-Moon Bob ---
pivot = Vector((0.0, 0.0, 1.66))
swing_angle = math.radians(11.0)  # subtle arrested swing for unmistakable pendulum read!
rot_swing = Matrix.Rotation(swing_angle, 4, 'Y')


def swung(local_pt):
    return pivot + (rot_swing @ Vector(local_pt))


# Bronze pendulum rod descending from bell core down to crescent bob
rod_len = 0.96
bpy.ops.mesh.primitive_cylinder_add(
    vertices=12,
    radius=0.020,
    depth=rod_len,
    location=swung((0, 0, -rod_len * 0.5)),
    rotation=(0, swing_angle, 0),
)
rod = bpy.context.active_object
rod.name = 'Belfry_Pendulum_Rod'
rod.data.polygons.foreach_set('use_smooth', [True] * len(rod.data.polygons))
rod.data.materials.append(BRONZE)

# Decorative turned brass collars along the rod
for idx, dz in enumerate([-0.30, -0.62, -0.84]):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.042,
        minor_radius=0.014,
        major_segments=16,
        minor_segments=8,
        location=swung((0, 0, dz)),
        rotation=(0, swing_angle, 0),
    )
    col = bpy.context.active_object
    col.name = f'Belfry_Rod_Collar_{idx}'
    col.data.materials.append(BRASS)

# Ornate Crescent-Moon Pendulum Bob built via bmesh (in XZ plane, extruded along Y)
bm_moon = bmesh.new()
moon_steps = 20
r_outer = 0.25
r_inner = 0.205
inner_offset_z = 0.088
half_thick = 0.036

outer_pts = []
inner_pts = []
# Crescent opens upward with two sharp horns curving around the rod
start_ang = math.radians(-162)
end_ang = math.radians(-18)
for i in range(moon_steps + 1):
    t = i / moon_steps
    a = start_ang + t * (end_ang - start_ang)
    # Outer lower belly arc
    ox = math.cos(a) * r_outer
    oz = math.sin(a) * r_outer
    # Inner concave arc tapering to meet horns at t=0 and t=1
    pinch = math.sin(t * math.pi)  # 0 at tips, 1 at center
    ix = ox * (1.0 - 0.14 * pinch)
    iz = oz + 0.125 * (pinch ** 0.85)
    outer_pts.append((ox, oz))
    inner_pts.append((ix, iz))

# Build clean extruded crescent strip from outer_pts and inner_pts
front_out = []
back_out = []
front_in = []
back_in = []
for i in range(moon_steps + 1):
    t = i / moon_steps
    th = half_thick * (0.35 + 0.65 * math.sin(t * math.pi))
    ox, oz = outer_pts[i]
    ix, iz = inner_pts[i]
    front_out.append(bm_moon.verts.new((ox, -th, oz)))
    back_out.append(bm_moon.verts.new((ox, th, oz)))
    front_in.append(bm_moon.verts.new((ix, -th * 0.7, iz)))
    back_in.append(bm_moon.verts.new((ix, th * 0.7, iz)))

for i in range(moon_steps):
    # Front face, back face, outer rim, inner rim
    bm_moon.faces.new((front_out[i], front_out[i + 1], front_in[i + 1], front_in[i]))
    bm_moon.faces.new((back_in[i], back_in[i + 1], back_out[i + 1], back_out[i]))
    bm_moon.faces.new((back_out[i], back_out[i + 1], front_out[i + 1], front_out[i]))
    bm_moon.faces.new((front_in[i], front_in[i + 1], back_in[i + 1], back_in[i]))

bob_center = swung((0, 0, -0.84))
link_mesh('Belfry_Pendulum_Crescent', bm_moon, BRASS, smooth=True, location=bob_center, rotation=(0, swing_angle, 0))

# Glowing amber jewel cradled inside the crescent moon horns
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.068, location=swung((0, 0, -0.88)))
gem = bpy.context.active_object
gem.name = 'Belfry_Pendulum_Gem'
gem.data.materials.append(AMBER_CORE)

# Lower pointed bronze plumb tip beneath the crescent belly
bpy.ops.mesh.primitive_cone_add(
    vertices=12,
    radius1=0.042,
    radius2=0.0,
    depth=0.14,
    location=swung((0, 0, -1.15)),
    rotation=(math.radians(180), -swing_angle, 0),
)
plumb = bpy.context.active_object
plumb.name = 'Belfry_Pendulum_Tip'
plumb.data.materials.append(BRONZE)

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
