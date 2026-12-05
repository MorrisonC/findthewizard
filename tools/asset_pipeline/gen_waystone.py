"""
Generate a production-ready VEILKEEP prop: the Runic Waystone.

Used by the Arcane Hedge Maze (MZ1). A weathered basalt obelisk on a stepped
plinth, with four recessed rune plates that glow cyan. Exported as a single GLB
with named parts so the runtime can pulse the emissive materials on solve.

    npm run blender -- -b --factory-startup -P tools/asset_pipeline/gen_waystone.py -- <out.glb>
"""
import bpy
import math
import os
import sys

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'waystone_runic.glb')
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


STONE = material('Waystone_Basalt', (0.16, 0.18, 0.22), 0.92, 0.02)
STONE_LIGHT = material('Waystone_Plinth', (0.26, 0.28, 0.33), 0.85, 0.04)
RUNE = material('Waystone_Rune', (0.02, 0.22, 0.30), 0.4, 0.0, (0.05, 0.55, 0.85), 0.55)


def add_box(name, size, location, mat, rotation=(0, 0, 0), taper=1.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0] * 0.5, size[1] * 0.5, size[2] * 0.5)
    if taper != 1.0:
        # Taper the top face inward for an obelisk silhouette.
        for vertex in obj.data.vertices:
            if vertex.co.z > 0:
                vertex.co.x *= taper
                vertex.co.y *= taper
    obj.data.materials.append(mat)
    return obj


def add_cylinder(name, radius, depth, location, mat, vertices=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


# --- geometry -------------------------------------------------------------
base = add_cylinder('Waystone_Base', 1.05, 0.22, (0, 0, 0.11), STONE_LIGHT, vertices=8)
step = add_cylinder('Waystone_Step', 0.78, 0.18, (0, 0, 0.31), STONE, vertices=8)
shaft = add_box('Waystone_Shaft', (0.86, 0.86, 2.05), (0, 0, 1.42), STONE, taper=0.72)
cap = add_box('Waystone_Cap', (0.42, 0.42, 0.22), (0, 0, 2.56), STONE_LIGHT, taper=0.5)

runes = []
for index in range(4):
    angle = index * (math.pi / 2)
    radius = 0.47
    x = math.sin(angle) * radius
    y = math.cos(angle) * radius
    plate = add_box(
        f'Waystone_Rune_{index}',
        (0.30, 0.06, 0.62),
        (x, y, 1.55),
        RUNE,
        rotation=(0, 0, angle),
    )
    runes.append(plate)

# A small arcane lens crowning the cap so the prop reads at a distance.
lens = add_cylinder('Waystone_Lens', 0.17, 0.12, (0, 0, 2.72), RUNE, vertices=12)

# --- join by material? keep parts separate but named for runtime control ---
bpy.ops.object.select_all(action='SELECT')

os.makedirs(os.path.dirname(OUT) or '.', exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format='GLB',
    export_apply=True,
    export_yup=True,
    use_selection=True,
)
print('EXPORTED', OUT, os.path.getsize(OUT), 'bytes')
