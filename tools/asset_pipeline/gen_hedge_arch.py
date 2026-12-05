"""
Generate the hedge archway gate for the Arcane Hedge Maze (MZ1).

Two clipped hedge pillars flanking a leafy semicircular arch, with a soil strip
under each pillar. Joined into one object with three materials so a clone costs
three draw calls.

    npm run blender -- -b --factory-startup -P tools/asset_pipeline/gen_hedge_arch.py -- <out.glb>
"""
import bpy
import math
import os
import random
import sys
from mathutils import Vector

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'hedge_arch_gate.glb')
OUT = os.path.abspath(OUT)

random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, base, rough):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*base, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    return mat


FOLIAGE = material('Hedge_Foliage', (0.045, 0.16, 0.06), 0.96)
FOLIAGE_DEEP = material('Hedge_Foliage_Deep', (0.02, 0.09, 0.035), 0.98)
SOIL = material('Hedge_Soil', (0.09, 0.07, 0.05), 0.99)

PILLAR_W = 0.95
PILLAR_H = 3.0
SPAN = 3.2  # clear width between pillar inner faces


def noisy_cube(name, size, location, mat, jitter=0.03):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0] * 0.5, size[1] * 0.5, size[2] * 0.5)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.subdivide(number_cuts=4)
    bpy.ops.object.mode_set(mode='OBJECT')
    for vertex in obj.data.vertices:
        n = (
            math.sin(vertex.co.x * 4.3) * jitter
            + math.cos(vertex.co.y * 6.1 + vertex.co.z * 2.0) * jitter
            + math.sin(vertex.co.z * 8.1) * jitter * 0.7
        )
        vertex.co += Vector((n, n * 0.8, n * 0.6))
    obj.data.materials.append(mat)
    return obj


parts = []
half = SPAN * 0.5 + PILLAR_W * 0.5
for side, label in ((-1, 'L'), (1, 'R')):
    parts.append(noisy_cube(f'HedgeArch_Pillar_{label}', (PILLAR_W, 1.0, PILLAR_H), (side * half, 0, PILLAR_H * 0.5), FOLIAGE))

    # soil strip under each pillar
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(side * half, 0, 0.05))
    soil = bpy.context.active_object
    soil.name = f'HedgeArch_Soil_{label}'
    soil.scale = (PILLAR_W * 0.6, 0.62, 0.05)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    soil.data.materials.append(SOIL)
    parts.append(soil)

# Arch: voussoir blocks along a semicircle (predictable silhouette, unlike a
# bisected torus which reads as a giant green ring).
ARCH_RADIUS = SPAN * 0.5 + 0.1
ARCH_CENTER_Z = PILLAR_H - 0.3
for index in range(11):
    angle = math.pi * (index / 10.0)
    x = math.cos(angle) * ARCH_RADIUS
    z = ARCH_CENTER_Z + math.sin(angle) * ARCH_RADIUS
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, 0, z), rotation=(0, -angle + math.pi / 2, 0))
    block = bpy.context.active_object
    block.name = f'HedgeArch_Voussoir_{index}'
    block.scale = (0.38, 0.56, 0.52)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for vertex in block.data.vertices:
        n = math.sin(vertex.co.x * 7.3 + vertex.co.z * 4.1) * 0.03
        vertex.co += Vector((n, n, n))
    block.data.materials.append(FOLIAGE)
    parts.append(block)

# Leaf clumps over the arch crown and the two spring points.
for index in range(14):
    angle = math.pi * (index / 13)
    x = math.cos(angle) * ARCH_RADIUS
    z = ARCH_CENTER_Z + math.sin(angle) * ARCH_RADIUS
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=random.uniform(0.10, 0.18), location=(x, random.uniform(-0.28, 0.28), z))
    clump = bpy.context.active_object
    clump.name = f'HedgeArch_Clump_{index}'
    clump.scale = (1.1, 0.8, 1.0)
    clump.data.materials.append(FOLIAGE_DEEP)
    parts.append(clump)

# Join everything into one object.
bpy.ops.object.select_all(action='DESELECT')
for obj in parts:
    obj.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
root = bpy.context.active_object
root.name = 'Hedge_Arch_Gate'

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
