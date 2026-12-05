"""
Generate the modular hedge kit piece used by the Arcane Hedge Maze (MZ1).

A 4 m x 2.2 m x 0.9 m clipped hedge with a noisy, leafy silhouette on a narrow
soil strip. Exported as GLB with two named parts so the runtime can shadow-cast
the foliage and keep the soil strip matte.

    npm run blender -- -b --factory-startup -P tools/asset_pipeline/gen_hedge.py -- <out.glb>
"""
import bpy
import math
import os
import random
import sys
from mathutils import Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'hedge_module_4m.glb')
OUT = os.path.abspath(OUT)

random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, base, rough, metal=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*base, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return mat


FOLIAGE = material('Hedge_Foliage', (0.045, 0.16, 0.06), 0.96)
FOLIAGE_DARK = material('Hedge_Foliage_Deep', (0.02, 0.09, 0.035), 0.98)
SOIL = material('Hedge_Soil', (0.09, 0.07, 0.05), 0.99)

LENGTH, HEIGHT, THICK = 4.0, 2.2, 0.9

# --- clipped body: a subdivided box with noise-displaced surface -------------
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, HEIGHT * 0.5 + 0.12))
body = bpy.context.active_object
body.name = 'Hedge_Body'
body.scale = (LENGTH * 0.5, THICK * 0.5, HEIGHT * 0.5)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.subdivide(number_cuts=6)
bpy.ops.object.mode_set(mode='OBJECT')

mesh = body.data
for vertex in mesh.vertices:
    co = vertex.co
    # Push the shell out a little with cheap deterministic noise; keep the base
    # flat so the hedge sits on the ground without gaps.
    if co.z > -HEIGHT * 0.5 + 0.05:
        n = (
            math.sin(co.x * 3.1) * 0.045
            + math.cos(co.y * 5.7 + co.z * 2.3) * 0.04
            + math.sin(co.z * 7.9 + co.x * 1.7) * 0.035
        )
        vertex.co = co + Vector((n * 0.5, n, n * 0.8))
mesh.materials.append(FOLIAGE)

# --- leaf clumps along the top and face -------------------------------------
for index in range(16):
    x = random.uniform(-LENGTH * 0.46, LENGTH * 0.46)
    z = random.uniform(HEIGHT * 0.45, HEIGHT * 0.98)
    y = random.choice([-1, 1]) * (THICK * 0.5 - 0.03)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=random.uniform(0.13, 0.24), location=(x, y, z + 0.12))
    clump = bpy.context.active_object
    clump.name = f'Hedge_Clump_{index}'
    clump.scale = (1.15, 0.75, 1.0)
    clump.data.materials.append(FOLIAGE_DARK)

# --- soil strip --------------------------------------------------------------
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.06))
soil = bpy.context.active_object
soil.name = 'Hedge_Soil'
soil.scale = (LENGTH * 0.52, THICK * 0.58, 0.06)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
soil.data.materials.append(SOIL)

# --- join into a single object: 8 hedge instances = 8 meshes, not 144 ------
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
for obj in bpy.context.scene.objects:
    if obj is not body and obj.type == 'MESH':
        obj.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
body.name = 'Hedge_Module'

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
