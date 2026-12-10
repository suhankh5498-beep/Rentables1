"""
Blender 5.1+ bpy script to procedurally construct a stylized seated Cat
and export it to public/models/cat.glb for Rentables & the Agent Playground.

Usage inside Blender / via /blender-mcp:
  blender --background --python public/models/make_cat.py
"""

import math
import os
import bpy
from mathutils import Euler


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, rgba, roughness=0.55, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def add_uv_sphere(name, location, scale, mat, segments=20, rings=14):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments, ring_count=rings, radius=1.0, location=location
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    obj.data.materials.append(mat)
    return obj


def add_cone(name, location, rotation, radius1, depth, mat, vertices=4):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices,
        radius1=radius1,
        radius2=0.01,
        depth=depth,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def add_cylinder(name, location, rotation, radius, depth, mat, vertices=16):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices,
        radius=radius,
        depth=depth,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def build_cat():
    clear_scene()

    coat = make_material("CatCoat", (0.91, 0.545, 0.22, 1.0), roughness=0.62)
    cream = make_material("CatCream", (0.98, 0.96, 0.925, 1.0), roughness=0.68)
    pink = make_material("CatInnerEar", (0.90, 0.55, 0.54, 1.0), roughness=0.5)
    eyes = make_material("CatEyes", (0.22, 0.72, 0.42, 1.0), roughness=0.18)
    dark = make_material("CatDark", (0.12, 0.16, 0.18, 1.0), roughness=0.25)
    collar = make_material("CatCollar", (0.078, 0.314, 0.36, 1.0), roughness=0.45)
    bell = make_material("CatBell", (0.95, 0.69, 0.20, 1.0), roughness=0.22, metallic=0.85)

    # Blender uses Z-up; export script handles glTF Y-up conversion automatically
    # Torso & chest bib
    add_uv_sphere("CatTorso", (0.0, 0.0, 0.45), (0.36, 0.42, 0.48), coat)
    add_uv_sphere("CatChest", (0.0, 0.24, 0.46), (0.24, 0.24, 0.32), cream)

    # Hind haunches & paws
    for sx, label in [(-1, "L"), (1, "R")]:
        add_uv_sphere(f"Haunch_{label}", (sx * 0.26, -0.10, 0.28), (0.20, 0.26, 0.26), coat)
        add_uv_sphere(f"HindPaw_{label}", (sx * 0.25, 0.14, 0.08), (0.11, 0.14, 0.08), cream)
        add_cylinder(
            f"FrontLeg_{label}",
            (sx * 0.15, 0.24, 0.26),
            Euler((0.08, 0.0, 0.0)),
            0.095,
            0.42,
            coat,
        )
        add_uv_sphere(f"FrontPaw_{label}", (sx * 0.15, 0.28, 0.07), (0.105, 0.12, 0.07), cream)

    # Head, cheeks, nose, eyes, ears, whiskers
    add_uv_sphere("Head", (0.0, 0.18, 1.02), (0.34, 0.32, 0.31), coat)
    add_uv_sphere("Cheek_L", (-0.085, 0.44, 0.94), (0.11, 0.09, 0.085), cream)
    add_uv_sphere("Cheek_R", (0.085, 0.44, 0.94), (0.11, 0.09, 0.085), cream)
    add_uv_sphere("Chin", (0.0, 0.42, 0.89), (0.09, 0.09, 0.07), cream)
    add_uv_sphere("Nose", (0.0, 0.51, 0.98), (0.048, 0.04, 0.036), pink)

    for sx, label in [(-1, "L"), (1, "R")]:
        add_uv_sphere(f"Eye_{label}", (sx * 0.135, 0.43, 1.06), (0.062, 0.048, 0.065), eyes)
        add_uv_sphere(f"Pupil_{label}", (sx * 0.135, 0.47, 1.06), (0.028, 0.025, 0.046), dark)
        add_cone(
            f"EarOuter_{label}",
            (sx * 0.21, 0.16, 1.32),
            Euler((0.0, sx * -0.24, math.radians(45))),
            0.14,
            0.28,
            coat,
            vertices=4,
        )
        add_cone(
            f"EarInner_{label}",
            (sx * 0.21, 0.20, 1.30),
            Euler((0.0, sx * -0.24, math.radians(45))),
            0.085,
            0.19,
            pink,
            vertices=4,
        )
        for idx, z_off in enumerate((-0.02, 0.0, 0.02)):
            add_cylinder(
                f"Whisker_{label}_{idx}",
                (sx * 0.26, 0.44, 0.95 + z_off),
                Euler((0.0, math.radians(90) + sx * z_off * 3.0, sx * -0.15)),
                0.008,
                0.28,
                dark,
                vertices=8,
            )

    # Collar & bell
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.25,
        minor_radius=0.042,
        location=(0.0, 0.17, 0.78),
        rotation=Euler((0.18, 0.0, 0.0)),
    )
    collar_obj = bpy.context.active_object
    collar_obj.name = "Collar"
    collar_obj.data.materials.append(collar)
    add_uv_sphere("Bell", (0.0, 0.42, 0.70), (0.055, 0.055, 0.055), bell)

    # Curved tail
    curve_data = bpy.data.curves.new("CatTailCurve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 0.065
    curve_data.bevel_resolution = 4
    spline = curve_data.splines.new("NURBS")
    pts = [
        (0.0, -0.34, 0.14, 1.0),
        (0.10, -0.58, 0.22, 1.0),
        (0.28, -0.68, 0.52, 1.0),
        (0.32, -0.50, 0.86, 1.0),
        (0.22, -0.40, 0.98, 1.0),
    ]
    spline.points.add(len(pts) - 1)
    for i, pt in enumerate(pts):
        spline.points[i].co = pt
    spline.use_endpoint_u = True
    tail_obj = bpy.data.objects.new("Tail", curve_data)
    bpy.context.collection.objects.link(tail_obj)
    tail_obj.data.materials.append(coat)

    out_dir = os.path.dirname(os.path.abspath(__file__))
    out_path = os.path.join(out_dir, "cat.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True)
    print(f"Exported Blender Cat to {out_path}")


if __name__ == "__main__":
    build_cat()
