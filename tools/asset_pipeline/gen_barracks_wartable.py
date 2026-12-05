"""
Generate a production-ready VEILKEEP prop: Barracks Tactical War-Table.

Used by the Barracks, Guardhouse & Servant Quarters (B1, GH1-GH4, SQ1). A heavy
oak war-room table reinforced with bolted iron corner brackets, inset with a
carved slate fortress relief map slab, 5 miniature brass citadel towers, a
pinned iron tactical dagger marker, and a glowing warm brass oil lamp.

    npm run blender -- -b --factory-startup -P ../tools/asset_pipeline/gen_barracks_wartable.py -- public/assets/models/props/barracks_wartable.glb
"""
import bpy
import math
import os
import sys

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'barracks_wartable.glb')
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


OAK = material('WarTable_HeavyOak', (0.19, 0.105, 0.055), 0.72, 0.02)
OAK_DARK = material('WarTable_DarkOak', (0.12, 0.065, 0.035), 0.78, 0.02)
IRON = material('WarTable_ForgedIron', (0.13, 0.14, 0.16), 0.44, 0.88)
SLATE = material('WarTable_MapSlate', (0.16, 0.19, 0.23), 0.78, 0.05)
SLATE_LIGHT = material('WarTable_ReliefSlate', (0.26, 0.30, 0.35), 0.72, 0.04)
BRASS = material('WarTable_CitadelBrass', (0.66, 0.48, 0.16), 0.28, 0.90)
LEATHER = material('WarTable_DaggerLeather', (0.28, 0.08, 0.05), 0.80, 0.0)
LAMP_GLOW = material('WarTable_OilLampGlow', (0.98, 0.74, 0.28), 0.18, 0.0, (1.0, 0.68, 0.22), 1.25)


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


def add_cone(name, r1, r2, depth, location, mat, vertices=12, rotation=(0, 0, 0), smooth=True):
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


def add_torus(name, major_r, minor_r, location, mat, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=18,
        minor_segments=8,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    set_smooth(obj, True)
    return obj


# --- 1. Heavy Oak War-Room Table Base (Z = 0.00 to 0.92) ---------------------
# Four stout oak legs with iron foot-shoes grounded at Z = 0.0
leg_positions = [(-0.74, -0.46), (0.74, -0.46), (0.74, 0.46), (-0.74, 0.46)]
for i, (lx, ly) in enumerate(leg_positions):
    add_box(f'WarTable_FootShoe_{i}', (0.145, 0.145, 0.09), (lx, ly, 0.045), IRON)
    add_box(f'WarTable_Leg_{i}', (0.125, 0.125, 0.78), (lx, ly, 0.47), OAK)

# Heavy trestle stretchers connecting the legs
add_box('WarTable_Stretcher_L', (0.09, 0.96, 0.09), (-0.74, 0, 0.22), OAK_DARK)
add_box('WarTable_Stretcher_R', (0.09, 0.96, 0.09), (0.74, 0, 0.22), OAK_DARK)
add_box('WarTable_Stretcher_Center', (1.52, 0.11, 0.09), (0, 0, 0.22), OAK_DARK)

# Recessed apron & heavy oak tabletop frame
add_box('WarTable_Apron', (1.56, 1.00, 0.13), (0, 0, 0.80), OAK_DARK)
add_box('WarTable_Top_Slab', (1.80, 1.20, 0.09), (0, 0, 0.895), OAK)

# Raised oak border rails framing the recessed slate map
add_box('WarTable_Rail_Front', (1.82, 0.09, 0.045), (0, -0.565, 0.96), OAK)
add_box('WarTable_Rail_Back', (1.82, 0.09, 0.045), (0, 0.565, 0.96), OAK)
add_box('WarTable_Rail_Left', (0.09, 1.06, 0.045), (-0.865, 0, 0.96), OAK)
add_box('WarTable_Rail_Right', (0.09, 1.06, 0.045), (0.865, 0, 0.96), OAK)

# --- 2. Forged Iron Corner Brackets & Bolts ----------------------------------
for i, (sx, sy) in enumerate([(-1, -1), (1, -1), (1, 1), (-1, 1)]):
    add_box(f'WarTable_BracketX_{i}', (0.24, 0.04, 0.14), (sx * 0.80, sy * 0.60, 0.91), IRON)
    add_box(f'WarTable_BracketY_{i}', (0.04, 0.24, 0.14), (sx * 0.90, sy * 0.50, 0.91), IRON)
    add_box(f'WarTable_BracketTop_{i}', (0.22, 0.22, 0.022), (sx * 0.81, sy * 0.51, 0.985), IRON)
    add_sphere(f'WarTable_Bolt_{i}', 0.018, (sx * 0.84, sy * 0.54, 1.00), IRON, subdiv=1)

# --- 3. Slate Fortress Relief Map Slab (Z = 0.94 to 1.06) --------------------
add_box('WarTable_Map_BaseSlab', (1.64, 1.04, 0.04), (0, 0, 0.96), SLATE)
# Sculpted tiered hilltop topography & fortress plateau
add_box('WarTable_Relief_OuterPlateau', (1.16, 0.74, 0.032), (-0.08, 0.02, 0.994), SLATE_LIGHT, taper=0.88)
add_box('WarTable_Relief_CitadelHill', (0.76, 0.52, 0.038), (-0.10, 0.02, 1.028), SLATE_LIGHT, taper=0.84)
add_box('WarTable_Relief_RidgeEast', (0.34, 0.48, 0.028), (0.52, 0.18, 0.992), SLATE_LIGHT, taper=0.75)

# Miniature carved bastion curtain walls enclosing the citadel courtyard
add_box('WarTable_CurtainWall_N', (0.54, 0.035, 0.065), (-0.10, 0.22, 1.072), SLATE)
add_box('WarTable_CurtainWall_S', (0.54, 0.035, 0.065), (-0.10, -0.18, 1.072), SLATE)
add_box('WarTable_CurtainWall_W', (0.035, 0.40, 0.065), (-0.36, 0.02, 1.072), SLATE)
add_box('WarTable_CurtainWall_E', (0.035, 0.40, 0.065), (0.16, 0.02, 1.072), SLATE)

# --- 4. Five Miniature Brass Citadel Towers (Z = 1.04 to 1.38) ---------------
# Central grand citadel keep
add_cylinder('WarTable_Tower_Keep_Base', 0.088, 0.19, (-0.10, 0.02, 1.135), BRASS, vertices=8, smooth=False)
add_cylinder('WarTable_Tower_Keep_Turret', 0.098, 0.035, (-0.10, 0.02, 1.24), BRASS, vertices=8, smooth=False)
add_cone('WarTable_Tower_Keep_Spire', 0.092, 0.006, 0.14, (-0.10, 0.02, 1.325), BRASS, vertices=8, smooth=False)

# Four flanking miniature brass bastion towers
tower_coords = [
    (-0.36, -0.18, 0.13),
    (0.16, -0.18, 0.13),
    (0.16, 0.22, 0.14),
    (-0.36, 0.22, 0.14),
]
for i, (tx, ty, th) in enumerate(tower_coords):
    z0 = 1.045
    add_cylinder(f'WarTable_Tower_{i}_Shaft', 0.052, th, (tx, ty, z0 + th * 0.5), BRASS, vertices=8, smooth=False)
    add_cylinder(f'WarTable_Tower_{i}_Crown', 0.060, 0.024, (tx, ty, z0 + th + 0.012), BRASS, vertices=8, smooth=False)
    add_cone(f'WarTable_Tower_{i}_Roof', 0.056, 0.005, 0.085, (tx, ty, z0 + th + 0.065), BRASS, vertices=8, smooth=False)

# --- 5. Pinned Iron Tactical Dagger Marker -----------------------------------
# Stabbed at a commanding angle into the eastern approach ridge
dag_pos = (0.44, -0.14, 1.05)
dag_rot = (math.radians(16), math.radians(-18), math.radians(24))
# Blade entering the map
add_cone(
    'WarTable_Dagger_Blade',
    0.026,
    0.004,
    0.16,
    (dag_pos[0], dag_pos[1], dag_pos[2] + 0.03),
    IRON,
    vertices=4,
    rotation=(dag_rot[0] + math.pi, dag_rot[1], dag_rot[2]),
    smooth=False,
)
# Brass crossguard, leather grip, and brass pommel rising above blade
add_box(
    'WarTable_Dagger_Guard',
    (0.135, 0.024, 0.022),
    (dag_pos[0] - 0.028, dag_pos[1] - 0.025, dag_pos[2] + 0.105),
    BRASS,
    rotation=dag_rot,
)
add_cylinder(
    'WarTable_Dagger_Grip',
    0.018,
    0.13,
    (dag_pos[0] - 0.052, dag_pos[1] - 0.048, dag_pos[2] + 0.175),
    LEATHER,
    vertices=10,
    rotation=dag_rot,
)
add_sphere(
    'WarTable_Dagger_Pommel',
    0.028,
    (dag_pos[0] - 0.074, dag_pos[1] - 0.068, dag_pos[2] + 0.245),
    BRASS,
    subdiv=1,
)

# --- 6. Glowing Warm Brass Oil Lamp (NE Corner of Table) ---------------------
lx, ly, lz = 0.62, 0.32, 0.98
add_cylinder('WarTable_Lamp_Base', 0.105, 0.04, (lx, ly, lz + 0.02), BRASS, vertices=16)
add_cone('WarTable_Lamp_Font', 0.095, 0.062, 0.08, (lx, ly, lz + 0.08), BRASS, vertices=16)
add_cylinder('WarTable_Lamp_Burner', 0.066, 0.026, (lx, ly, lz + 0.13), IRON, vertices=14)
# Glowing warm oil lamp globe & chimney
add_sphere('WarTable_Lamp_GlassGlow', 0.082, (lx, ly, lz + 0.225), LAMP_GLOW, scale=(1.0, 1.0, 1.32), subdiv=3)
add_cone('WarTable_Lamp_Hood', 0.095, 0.036, 0.075, (lx, ly, lz + 0.355), BRASS, vertices=16)
add_cylinder('WarTable_Lamp_Vent', 0.032, 0.045, (lx, ly, lz + 0.405), IRON, vertices=12)
# Carry ring handle on top of oil lamp
add_torus('WarTable_Lamp_Ring', 0.042, 0.008, (lx, ly, lz + 0.455), BRASS, rotation=(math.radians(90), 0, math.radians(30)))
# Two vertical brass protective cage struts around lamp glass
for s in (-1, 1):
    add_cylinder(f'WarTable_Lamp_Strut_{s}', 0.008, 0.22, (lx + s * 0.088, ly, lz + 0.24), BRASS, vertices=6)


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
