"""
Generate the Jester's Court centerpiece: a painted juggling plinth with five
glass orbs. Orbs stay separate objects (`Jester_Orb_0..4`) so the runtime can
animate the cascade itself.

    npm run blender -- -b --factory-startup -P tools/asset_pipeline/gen_jester_plinth.py -- <out.glb>
"""
import bpy
import math
import os
import sys

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'jester_plinth.glb')
OUT = os.path.abspath(OUT)

bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, base, rough, metal=0.0, emissive=None, strength=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*base, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emissive:
        bsdf.inputs['Emission Color'].default_value = (*emissive, 1.0)
        bsdf.inputs['Emission Strength'].default_value = strength
    if alpha < 1.0:
        bsdf.inputs['Alpha'].default_value = alpha
        mat.blend_method = 'BLEND'
    return mat


WOOD = material('Jester_Wood', (0.16, 0.09, 0.05), 0.72)
PAINT = material('Jester_Paint', (0.42, 0.08, 0.16), 0.55)
GOLD = material('Jester_Gilt', (0.55, 0.42, 0.12), 0.32, 0.85)
GLASS = material('Jester_Orb_Glass', (0.55, 0.85, 0.95), 0.12, 0.0, (0.25, 0.75, 0.95), 0.8)

# --- dais -------------------------------------------------------------------
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=1.15, depth=0.28, location=(0, 0, 0.14))
dais = bpy.context.active_object
dais.name = 'Jester_Plinth'
dais.data.materials.append(WOOD)

bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=1.02, depth=0.06, location=(0, 0, 0.31))
top = bpy.context.active_object
top.name = 'Jester_Plinth_Top'
top.data.materials.append(PAINT)

# gilt band around the rim
bpy.ops.mesh.primitive_torus_add(major_radius=1.1, minor_radius=0.035, major_segments=24, minor_segments=8, location=(0, 0, 0.295))
band = bpy.context.active_object
band.name = 'Jester_Plinth_Band'
band.data.materials.append(GOLD)

# --- five juggling orbs ------------------------------------------------------
for index in range(5):
    angle = (index / 5.0) * math.pi * 2
    radius = 0.55
    x = math.cos(angle) * radius
    y = math.sin(angle) * radius * 0.5
    z = 1.05 + math.sin(angle * 2) * 0.18
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.15, location=(x, y, z))
    orb = bpy.context.active_object
    orb.name = f'Jester_Orb_{index}'
    orb.data.materials.append(GLASS)

# small gilt finial in the middle of the dais
bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.12, radius2=0.02, depth=0.35, location=(0, 0, 0.5))
finial = bpy.context.active_object
finial.name = 'Jester_Finial'
finial.data.materials.append(GOLD)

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
