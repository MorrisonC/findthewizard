"""
Generate a production-ready VEILKEEP prop: Rooftop Gardens Windvane.

Used by the Rooftop Gardens rooms (RG1-RG4). A carved stone finial base
supporting a fluted verdigris copper mast, cardinal compass cross-arms, a
starlight-tipped directional arrow vane, and a three-cup brass anemometer
rotor on top.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_rooftop_windvane.py -- public/assets/models/props/rooftop_windvane.glb
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'rooftop_windvane.glb')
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


STONE = material('Windvane_RooftopStone', (0.35, 0.36, 0.38), 0.86, 0.02)
STONE_DARK = material('Windvane_StonePlinth', (0.20, 0.21, 0.24), 0.88, 0.03)
VERDIGRIS = material('Windvane_VerdigrisCopper', (0.17, 0.42, 0.36), 0.44, 0.78)
COPPER = material('Windvane_AgedCopper', (0.56, 0.28, 0.14), 0.35, 0.86)
BRASS = material('Windvane_Brass', (0.68, 0.50, 0.17), 0.26, 0.90)
STARLIGHT = material('Windvane_StarlightTip', (0.82, 0.92, 1.0), 0.15, 0.0, (0.68, 0.86, 1.0), 1.25)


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


def add_cone(name, r1, r2, depth, location, mat, vertices=16, rotation=(0, 0, 0), smooth=True):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=location, rotation=rotation
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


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


def add_sphere(name, radius, location, mat, scale=(1, 1, 1), subdiv=2, smooth=True):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=radius, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_fluted_mast(name, r_bot, r_top, z0, z1, mat, flutes=12, segs_z=6):
    bm = bmesh.new()
    rings = []
    rad_seg = flutes * 2
    for iz in range(segs_z + 1):
        t = iz / segs_z
        z = z0 + (z1 - z0) * t
        base_r = r_bot * (1.0 - t) + r_top * t
        flute_amp = 0.008 * (1.0 - 0.35 * t)
        ring = []
        for s in range(rad_seg):
            ang = (s / rad_seg) * math.tau
            r = base_r + math.cos(ang * flutes) * flute_amp
            ring.append(bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, z)))
        rings.append(ring)
    for iz in range(segs_z):
        r0, r1 = rings[iz], rings[iz + 1]
        for s in range(rad_seg):
            sn = (s + 1) % rad_seg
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


def add_hemisphere_cup(name, radius, location, mat, facing_angle=0.0):
    """Build a hollow hemispherical brass anemometer wind-cup."""
    bm = bmesh.new()
    rings_out = []
    rings_in = []
    u_seg = 12
    v_seg = 5
    thickness = 0.012
    for iv in range(1, v_seg + 1):
        phi = (iv / v_seg) * (math.pi * 0.5)
        ro = radius * math.sin(phi)
        zo = -radius * math.cos(phi)
        ri = max(0.006, (radius - thickness) * math.sin(phi))
        zi = -(radius - thickness) * math.cos(phi)
        r_out = []
        r_in = []
        for iu in range(u_seg):
            th = (iu / u_seg) * math.tau
            r_out.append(bm.verts.new((math.cos(th) * ro, zo, math.sin(th) * ro)))
            r_in.append(bm.verts.new((math.cos(th) * ri, zi, math.sin(th) * ri)))
        rings_out.append(r_out)
        rings_in.append(r_in)

    pole_out = bm.verts.new((0, -radius, 0))
    pole_in = bm.verts.new((0, -(radius - thickness), 0))

    for iu in range(u_seg):
        iun = (iu + 1) % u_seg
        bm.faces.new((pole_out, rings_out[0][iu], rings_out[0][iun]))
        bm.faces.new((pole_in, rings_in[0][iun], rings_in[0][iu]))
    for iv in range(v_seg - 1):
        for iu in range(u_seg):
            iun = (iu + 1) % u_seg
            bm.faces.new((rings_out[iv][iu], rings_out[iv + 1][iu], rings_out[iv + 1][iun], rings_out[iv][iun]))
            bm.faces.new((rings_in[iv][iun], rings_in[iv + 1][iun], rings_in[iv + 1][iu], rings_in[iv][iu]))
    # Rim
    for iu in range(u_seg):
        iun = (iu + 1) % u_seg
        bm.faces.new((rings_out[-1][iu], rings_in[-1][iu], rings_in[-1][iun], rings_out[-1][iun]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = (0, 0, facing_angle)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    set_smooth(obj, True)
    return obj


# --- 1. Carved Stone Finial Base (Z = 0.00 to 0.72) --------------------------
add_cylinder('Windvane_Base_Plinth', 0.44, 0.14, (0, 0, 0.07), STONE_DARK, vertices=8, smooth=False)
add_cone('Windvane_Base_Step', 0.38, 0.28, 0.18, (0, 0, 0.23), STONE, vertices=8, smooth=False)
add_cylinder('Windvane_Base_Pedestal', 0.25, 0.26, (0, 0, 0.45), STONE, vertices=8, smooth=False)
add_cone('Windvane_Base_Cap', 0.28, 0.17, 0.12, (0, 0, 0.64), STONE_DARK, vertices=8, smooth=False)
add_cone('Windvane_Copper_Flange', 0.16, 0.085, 0.08, (0, 0, 0.73), COPPER, vertices=12, smooth=True)

# --- 2. Fluted Verdigris Copper Mast (Z = 0.75 to 2.28) ----------------------
add_fluted_mast('Windvane_Fluted_Mast', 0.072, 0.036, 0.75, 2.28, VERDIGRIS, flutes=12, segs_z=6)
add_sphere('Windvane_Mast_Knop_Low', 0.095, (0, 0, 1.05), COPPER, scale=(1.0, 1.0, 0.72), subdiv=2)
add_sphere('Windvane_Mast_Knop_Mid', 0.082, (0, 0, 1.56), BRASS, scale=(1.0, 1.0, 0.70), subdiv=2)
add_cylinder('Windvane_Mast_Collar_Top', 0.064, 0.055, (0, 0, 1.98), COPPER, vertices=12)

# --- 3. Cardinal Compass Cross-Arms (Z = 1.56) -------------------------------
add_cylinder('Windvane_Compass_Arm_NS', 0.016, 0.88, (0, 0, 1.56), BRASS, vertices=8, rotation=(math.radians(90), 0, 0))
add_cylinder('Windvane_Compass_Arm_EW', 0.016, 0.88, (0, 0, 1.56), BRASS, vertices=8, rotation=(0, math.radians(90), 0))

# Ornate cardinal directional finials (N, E, S, W)
cardinals = [
    ('N', (0, 0.46, 1.56), (math.radians(-90), 0, 0), True),
    ('E', (0.46, 0, 1.56), (0, math.radians(90), 0), False),
    ('S', (0, -0.46, 1.56), (math.radians(90), 0, 0), False),
    ('W', (-0.46, 0, 1.56), (0, math.radians(-90), 0), False),
]
for label, pos, rot, is_north in cardinals:
    add_cone(
        f'Windvane_Cardinal_Point_{label}',
        0.042 if is_north else 0.032,
        0.004,
        0.11 if is_north else 0.085,
        pos,
        STARLIGHT if is_north else BRASS,
        vertices=4,
        rotation=rot,
        smooth=False,
    )
    add_sphere(f'Windvane_Cardinal_Ring_{label}', 0.026, (pos[0] * 0.82, pos[1] * 0.82, 1.56), COPPER, subdiv=1)

# --- 4. Starlight-Tipped Directional Arrow Vane (Z = 1.98) -------------------
vane_yaw = math.radians(28)
cv, sv = math.cos(vane_yaw), math.sin(vane_yaw)

add_cylinder(
    'Windvane_Arrow_Shaft',
    0.016,
    1.04,
    (0, 0, 1.98),
    COPPER,
    vertices=10,
    rotation=(0, math.radians(90), vane_yaw),
)
# Glowing starlight directional arrowhead (+local X along vane_yaw)
add_cone(
    'Windvane_Starlight_Arrowhead',
    0.075,
    0.005,
    0.26,
    (cv * 0.56, sv * 0.56, 1.98),
    STARLIGHT,
    vertices=4,
    rotation=(0, math.radians(90), vane_yaw),
    smooth=False,
)
add_sphere('Windvane_Starlight_Collar', 0.042, (cv * 0.43, sv * 0.43, 1.98), BRASS, subdiv=1)

# Ornate twin-fin Victorian gothic tail vane (-local X along vane_yaw)
add_box(
    'Windvane_Tail_UpperFin',
    (0.30, 0.014, 0.14),
    (-cv * 0.36, -sv * 0.36, 2.04),
    VERDIGRIS,
    rotation=(0, math.radians(-16), vane_yaw),
)
add_box(
    'Windvane_Tail_LowerFin',
    (0.30, 0.014, 0.14),
    (-cv * 0.36, -sv * 0.36, 1.92),
    VERDIGRIS,
    rotation=(0, math.radians(16), vane_yaw),
)
add_box(
    'Windvane_Tail_TrimBar',
    (0.34, 0.022, 0.026),
    (-cv * 0.36, -sv * 0.36, 1.98),
    BRASS,
    rotation=(0, 0, vane_yaw),
)
# Starlight bead accent inside tail notch
add_sphere('Windvane_Tail_StarBead', 0.028, (-cv * 0.24, -sv * 0.24, 1.98), STARLIGHT, subdiv=1)

# --- 5. Brass Anemometer Rotor & 3 Wind-Cups (Z = 2.34 to 2.54) --------------
add_cylinder('Windvane_Anemometer_Spindle', 0.024, 0.16, (0, 0, 2.34), BRASS, vertices=12)
add_sphere('Windvane_Anemometer_Hub', 0.058, (0, 0, 2.40), BRASS, subdiv=2)
add_cone('Windvane_Anemometer_Spire', 0.032, 0.004, 0.14, (0, 0, 2.49), STARLIGHT, vertices=6, smooth=False)

for i in range(3):
    ang = i * (math.tau / 3.0) + math.radians(15)
    ca, sa = math.cos(ang), math.sin(ang)
    arm_len = 0.29
    # Horizontal radial rotor arm
    add_cylinder(
        f'Windvane_Anemometer_Arm_{i}',
        0.011,
        arm_len,
        (ca * arm_len * 0.5, sa * arm_len * 0.5, 2.40),
        BRASS,
        vertices=8,
        rotation=(0, math.radians(90), ang),
    )
    # Hemispherical brass wind-cup facing tangentially to catch wind
    add_hemisphere_cup(
        f'Windvane_WindCup_{i}',
        0.072,
        (ca * arm_len, sa * arm_len, 2.40),
        BRASS,
        facing_angle=ang,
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
