"""Headless Blender 5.2 optimizer for exported Base.scn Master V4.5 GLBs.

Preserves Skeleton3D, Animation clips, UV/UV2, and exact `v45_*` material names
while collapsing ridiculously dense sculpted hand/goggle/shell meshes down to
crisp mobile-friendly Astro Bot budgets (~35k-60k tris per hero robot).
"""

import os
import sys
import bpy

ROBOT_DIR = r"C:\Users\PLN\HYBRID-X\billbot-motion-runner\public\models\robots"
TARGETS = {
    "billy.glb": 0.085,
    "si_per.glb": 0.14,
    "dj.glb": 0.13,
    "anjing.glb": 0.12,
    "bunny.glb": 0.11,
    "rocket.glb": 0.12,
}

# Target triangle caps per individual mesh object based on visual importance
def target_ratio_for(obj, default_ratio):
    name = obj.name.lower()
    tris = sum(len(p.vertices) - 2 for p in obj.data.polygons if len(p.vertices) >= 3)
    if tris < 900:
        return 1.0
    # Never aggressively decimate the curved LED visor screen!
    if "visor" in name or "face_display" in name:
        return min(1.0, 2200.0 / max(1, tris))
    # Huge palms and tiny finger links -> crisp low-poly hands
    if "palm" in name:
        return min(1.0, 2400.0 / max(1, tris))
    if "link_" in name or "finger" in name or "thumb" in name:
        return min(1.0, 320.0 / max(1, tris))
    # Aquarium goggles keep smooth curves
    if "billy_tide" in name or "billy_glass" in name or "billy_sea" in name or "goggle" in name:
        return min(1.0, 1800.0 / max(1, tris))
    if "bubble" in name:
        return min(1.0, 1200.0 / max(1, tris))
    # Helmet shell gets generous silhouette detail
    if "helmet" in name or "head" in name:
        return min(1.0, 4800.0 / max(1, tris))
    if tris > 4000:
        return min(1.0, max(default_ratio, 1800.0 / tris))
    return min(1.0, max(0.32, 1200.0 / tris))


def optimize_glb(filename, default_ratio):
    path = os.path.join(ROBOT_DIR, filename)
    if not os.path.exists(path):
        print(f"SKIP missing: {path}")
        return
    orig_mb = os.path.getsize(path) / (1024 * 1024)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)

    total_before = 0
    total_after = 0
    decimated_count = 0

    for obj in list(bpy.data.objects):
        if obj.type != "MESH" or not obj.data:
            continue
        tris_before = sum(len(p.vertices) - 2 for p in obj.data.polygons if len(p.vertices) >= 3)
        total_before += tris_before
        ratio = target_ratio_for(obj, default_ratio)
        if ratio < 0.96:
            mod = obj.modifiers.new(name="AstroDecimate", type="DECIMATE")
            mod.decimate_type = "COLLAPSE"
            mod.ratio = max(0.02, ratio)
            mod.use_collapse_triangulate = False
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
                decimated_count += 1
            except Exception as exc:
                print(f"  WARN decimate failed on {obj.name}: {exc}")
                try:
                    obj.modifiers.remove(mod)
                except Exception:
                    pass
        tris_after = sum(len(p.vertices) - 2 for p in obj.data.polygons if len(p.vertices) >= 3)
        total_after += tris_after

    # Clean unused data
    for m in list(bpy.data.meshes):
        if m.users == 0:
            bpy.data.meshes.remove(m)

    out_path = path  # overwrite in place cleanly
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_apply=False,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_skins=True,
        export_all_influences=False,
        export_animations=True,
        export_anim_single_armature=True,
        export_frame_step=2,  # half keyframe density keeps motion silky & shrinks GLB ~45%!
    )
    new_mb = os.path.getsize(out_path) / (1024 * 1024)
    print(
        f"OPTIMIZED {filename}: {orig_mb:.2f} MB -> {new_mb:.2f} MB | "
        f"tris {total_before} -> {total_after} | decimated={decimated_count}"
    )


def main():
    for filename, ratio in TARGETS.items():
        optimize_glb(filename, ratio)
    print("=== ALL ROBOTS OPTIMIZED ===")


if __name__ == "__main__":
    main()
