"""
Generate the Tumbling Chamber's gravity lever: a basalt pedestal with a brass
lever arm and a glowing arcane gem. Placed four times around RC9.

    npm run blender -- -b --factory-startup -P tools/asset_pipeline/gen_gravity_lever.py -- <out.glb>
"""
import bpy
import math
import os
import sys

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'gravity_lever.glb')
OUT = os.path.abspath(OUT)

bpy.ops.wm.read_factory_settings(use_empty=True)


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


STONE = material('Lever_Basalt', (0.14, 0.15, 0.19), 0.94)
BRASS = material('Lever_Brass', (0.42, 0.31, 0.12), 0.34, 0.85)
GEM = material('Lever_Gem', (0.05, 0.25, 0.32), 0.25, 0.0, (0.15, 0.75, 0.95), 1.6)

# pedestal
bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.42, depth=0.55, location=(0, 0, 0.275))
base = bpy.context.active_object
base.name = 'Lever_Base'
base.data.materials.append(STONE)

bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.30, depth=0.10, location=(0, 0, 0.60))
collar = bpy.context.active_object
collar.name = 'Lever_Collar'
collar.data.materials.append(BRASS)

# lever arm, angled forward
bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.055, depth=0.95, location=(0, -0.22, 0.95), rotation=(math.radians(58), 0, 0))
arm = bpy.context.active_object
arm.name = 'Lever_Arm'
arm.data.materials.append(BRASS)

bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.12, location=(0, -0.52, 1.28))
grip = bpy.context.active_object
grip.name = 'Lever_Grip'
grip.data.materials.append(GEM)

# rune ring inset into the pedestal face
bpy.ops.mesh.primitive_torus_add(major_radius=0.30, minor_radius=0.025, major_segments=20, minor_segments=6, location=(0, 0, 0.53))
ring = bpy.context.active_object
ring.name = 'Lever_Rune_Ring'
ring.data.materials.append(GEM)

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
