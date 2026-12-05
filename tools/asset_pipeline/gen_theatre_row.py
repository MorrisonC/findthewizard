"""
Generate a theatre seat row (four seats) for the Jester's Court (JC1).

Merged into two materials so each row costs two draw calls; the runtime clones
the row three times to dress the auditorium.

    npm run blender -- -b --factory-startup -P tools/asset_pipeline/gen_theatre_row.py -- <out.glb>
"""
import bpy
import math
import os
import sys

OUT = next((a for a in reversed(sys.argv) if a.lower().endswith('.glb')), 'theatre_seat_row.glb')
OUT = os.path.abspath(OUT)

bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, base, rough, metal=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*base, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    return mat


VELVET = material('Seat_Velvet', (0.32, 0.04, 0.07), 0.88)
GILT = material('Seat_Gilt', (0.42, 0.32, 0.12), 0.38, 0.8)

SEATS = 4
SPACING = 0.92

parts = []
for index in range(SEATS):
    x = (index - (SEATS - 1) / 2) * SPACING

    # seat cushion
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, 0.06, 0.46))
    cushion = bpy.context.active_object
    cushion.name = f'Seat_Cushion_{index}'
    cushion.scale = (0.30, 0.26, 0.07)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    cushion.data.materials.append(VELVET)
    parts.append(cushion)

    # back rest, tilted slightly
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, 0.24, 0.86), rotation=(math.radians(-8), 0, 0))
    back = bpy.context.active_object
    back.name = f'Seat_Back_{index}'
    back.scale = (0.30, 0.06, 0.30)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    back.data.materials.append(VELVET)
    parts.append(back)

    # gilt legs
    for side, sign in (('L', -1), ('R', 1)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.035, depth=0.42, location=(x + sign * 0.22, 0.06, 0.21))
        leg = bpy.context.active_object
        leg.name = f'Seat_Leg_{index}_{side}'
        leg.data.materials.append(GILT)
        parts.append(leg)

    # gilt frame rail under the cushion
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, 0.06, 0.40))
    rail = bpy.context.active_object
    rail.name = f'Seat_Rail_{index}'
    rail.scale = (0.31, 0.27, 0.025)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    rail.data.materials.append(GILT)
    parts.append(rail)

# join into one object
bpy.ops.object.select_all(action='DESELECT')
for obj in parts:
    obj.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
root = bpy.context.active_object
root.name = 'Theatre_Seat_Row'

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
