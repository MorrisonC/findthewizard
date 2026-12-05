"""
Generate the Orrery of Last Light centerpiece for OW9: a brass armillary on a
stone plinth with a glowing star core and five orbiting planets.

Ring/planet nodes are named so the runtime can spin them:
    Orrery_Ring_0..2, Orrery_Planet_0..4, Orrery_Star

    npm run blender -- -b --factory-startup -P tools/asset_pipeline/gen_orrery.py -- <out.glb>
"""
import bpy
import math
import os
import sys

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'orrery_armillary.glb')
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


BRASS = material('Orrery_Brass', (0.44, 0.33, 0.13), 0.32, 0.88)
STONE = material('Orrery_Stone', (0.17, 0.18, 0.22), 0.92)
STAR = material('Orrery_Star', (0.55, 0.85, 1.0), 0.2, 0.0, (0.45, 0.85, 1.0), 3.0)
PLANET = material('Orrery_Planet', (0.35, 0.42, 0.55), 0.55, 0.35)

# plinth
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.95, depth=0.34, location=(0, 0, 0.17))
base = bpy.context.active_object
base.name = 'Orrery_Plinth'
base.data.materials.append(STONE)

bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.72, depth=0.10, location=(0, 0, 0.39))
cap = bpy.context.active_object
cap.name = 'Orrery_Plinth_Cap'
cap.data.materials.append(BRASS)

# column
bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.10, depth=1.05, location=(0, 0, 0.96))
column = bpy.context.active_object
column.name = 'Orrery_Column'
column.data.materials.append(BRASS)

# star core
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.17, location=(0, 0, 1.62))
star = bpy.context.active_object
star.name = 'Orrery_Star'
star.data.materials.append(STAR)

# three gimbal rings on different axes
ring_specs = [
    (0.62, (math.radians(90), 0, 0)),
    (0.80, (math.radians(90), 0, math.radians(62))),
    (0.98, (math.radians(24), math.radians(18), 0)),
]
for index, (radius, rot) in enumerate(ring_specs):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=radius,
        minor_radius=0.028,
        major_segments=36,
        minor_segments=8,
        location=(0, 0, 1.62),
        rotation=rot,
    )
    ring = bpy.context.active_object
    ring.name = f'Orrery_Ring_{index}'
    ring.data.materials.append(BRASS)

# five planets on short brass arms, spread around the star
for index in range(5):
    angle = index * (math.pi * 2 / 5) + 0.4
    orbit = 1.02 + (index % 3) * 0.16
    x = math.cos(angle) * orbit
    y = math.sin(angle) * orbit
    z = 1.62 + math.sin(angle * 1.7) * 0.30
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.016, depth=orbit, location=(x * 0.5, y * 0.5, z * 0.5 + 0.81), rotation=(math.radians(90), 0, -angle))
    arm = bpy.context.active_object
    arm.name = f'Orrery_Arm_{index}'
    arm.data.materials.append(BRASS)

    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.085 + (index % 2) * 0.03, location=(x, y, z))
    planet = bpy.context.active_object
    planet.name = f'Orrery_Planet_{index}'
    planet.data.materials.append(PLANET)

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
