extends SceneTree
## Headless Godot 4.7.2 exporter: extracts Master V4.5 robots from res://Base.scn
## into clean GLBs with exact shader parameters encoded in StandardMaterial3D names
## so Three.js can reconstruct the exact Aurora candy, aquarium goggles, and LED visor shaders.

const OUT_DIR := "C:/Users/PLN/HYBRID-X/billbot-motion-runner/public/models/robots"
const TARGETS := [
	{"name": "Billy", "slug": "billy", "kind": "classic"},
	{"name": "Si Per", "slug": "si_per", "kind": "classic"},
	{"name": "DJ", "slug": "dj", "kind": "classic"},
	{"name": "Anjing", "slug": "anjing", "kind": "puppy"},
	{"name": "Bunny", "slug": "bunny", "kind": "astro"},
	{"name": "Rocket", "slug": "rocket", "kind": "astro"},
]

func _hex(c: Color) -> String:
	return c.to_html(false).to_lower()

func _convert_shader_to_std(mat: ShaderMaterial, kind: String, mesh_name: String) -> StandardMaterial3D:
	var std := StandardMaterial3D.new()
	var sp := ""
	if mat.shader:
		sp = mat.shader.resource_path
	var gloss_val := float(mat.get_shader_parameter("gloss")) if mat.get_shader_parameter("gloss") != null else 0.85
	var gloss_int := clampi(roundi(gloss_val * 100.0), 0, 100)

	if sp.ends_with("wajah.gdshader") or sp.ends_with("wajah_astro.gdshader"):
		if sp.ends_with("wajah_astro.gdshader"):
			std.resource_name = "v45_visor_astro"
		elif kind == "puppy":
			std.resource_name = "v45_visor_puppy"
		else:
			std.resource_name = "v45_visor_classic"
		std.albedo_color = Color("0a2244")
		std.roughness = 0.08
		std.metallic = 0.05
		return std

	if sp.ends_with("air.gdshader"):
		var layer_val := int(mat.get_shader_parameter("layer")) if mat.get_shader_parameter("layer") != null else 0
		std.resource_name = "v45_air_%d" % layer_val
		std.albedo_color = Color("25d0ff")
		std.roughness = 0.06
		std.metallic = 0.0
		return std

	if sp.ends_with("tangan.gdshader"):
		std.resource_name = "v45_glove"
		std.albedo_color = Color("fff8ed")
		std.roughness = 0.35
		std.metallic = 0.0
		return std

	if sp.ends_with("permen.gdshader"):
		var candy_p = mat.get_shader_parameter("candy")
		var candy: Color = candy_p if candy_p is Color else Color("ffffff")
		var is_aurora := bool(mat.get_shader_parameter("aurora")) if mat.get_shader_parameter("aurora") != null else false
		var is_stripe := bool(mat.get_shader_parameter("stripe")) if mat.get_shader_parameter("stripe") != null else false
		var light_val := float(mat.get_shader_parameter("lightness")) if mat.get_shader_parameter("lightness") != null else 0.0
		var light_int := clampi(roundi(light_val * 100.0), 0, 100)
		var sc_p = mat.get_shader_parameter("stripe_color")
		var sc: Color = sc_p if sc_p is Color else Color("ffffff")

		if is_aurora:
			var sig_p = mat.get_shader_parameter("signature")
			var sec_p = mat.get_shader_parameter("second")
			var sig: Color = sig_p if sig_p is Color else candy
			var sec: Color = sec_p if sec_p is Color else candy
			std.resource_name = "v45_aurora_%s_%s_%s_g%d_s%d_%s" % [
				_hex(candy), _hex(sig), _hex(sec), gloss_int, 1 if is_stripe else 0, _hex(sc)
			]
			std.albedo_color = sig
		else:
			std.resource_name = "v45_candy_%s_g%d_l%d_s%d_%s" % [
				_hex(candy), gloss_int, light_int, 1 if is_stripe else 0, _hex(sc)
			]
			std.albedo_color = candy
		std.roughness = clampf(1.0 - gloss_val * 0.78, 0.12, 0.92)
		std.metallic = 0.04
		if light_val > 0.35:
			std.emission_enabled = true
			std.emission = candy
			std.emission_energy_multiplier = 1.4
		return std

	if sp.ends_with("rantai.gdshader"):
		std.resource_name = "v45_candy_303258_g35_l0_s0_ffffff"
		std.albedo_color = Color("303258")
		std.roughness = 0.72
		return std

	# Fallback using raw material name or mesh name
	var fallback := mat.resource_name if mat.resource_name != "" else mesh_name
	std.resource_name = "v45_raw_" + fallback
	std.albedo_color = Color("ffffff")
	std.roughness = 0.35
	return std

func _prepare_robot(node: Node3D, kind: String) -> Dictionary:
	var stats := {
		"meshes": 0,
		"hidden_meshes": 0,
		"materials": [],
		"clips": [],
	}
	var seen_mats := {}
	var shader_cache := {}
	var to_remove: Array[Node] = []

	for mi_raw in node.find_children("*", "MeshInstance3D", true, false):
		var mi := mi_raw as MeshInstance3D
		if not mi or not mi.mesh:
			continue
		var mname := str(mi.name)
		# Match vinil.gd & astro.gd visibility rules: hide baked eyes/blush petals and opaque Visor_Glass
		if kind != "astro":
			if "_Eye_" in mname or mname.ends_with("_Blush"):
				to_remove.append(mi)
				stats["hidden_meshes"] += 1
				continue
		else:
			if "Visor_Glass" in mname:
				to_remove.append(mi)
				stats["hidden_meshes"] += 1
				continue

		stats["meshes"] += 1
		var dup_mesh := mi.mesh.duplicate() as Mesh
		mi.mesh = dup_mesh

		for s in dup_mesh.get_surface_count():
			var mat: Material = mi.get_surface_override_material(s)
			if mat == null:
				mat = mi.material_override
			if mat == null:
				mat = dup_mesh.surface_get_material(s)

			if mat is ShaderMaterial:
				var sm := mat as ShaderMaterial
				var cache_key := "%d_%s_%s" % [sm.get_instance_id(), kind, mname]
				var sp := sm.shader.resource_path if sm.shader else ""
				var is_visor := sp.ends_with("wajah.gdshader") or sp.ends_with("wajah_astro.gdshader")
				if not is_visor:
					cache_key = "%d_%s" % [sm.get_instance_id(), kind]
				var std: StandardMaterial3D
				if shader_cache.has(cache_key):
					std = shader_cache[cache_key]
				else:
					std = _convert_shader_to_std(sm, kind, mname)
					shader_cache[cache_key] = std
				dup_mesh.surface_set_material(s, std)
				mi.set_surface_override_material(s, null)
				if not seen_mats.has(std.resource_name):
					seen_mats[std.resource_name] = true
					stats["materials"].append(std.resource_name)
			elif mat != null:
				var raw_name := mat.resource_name
				if raw_name == "Mat_Visor_Glass" or raw_name == "Visor_Glass":
					to_remove.append(mi)
					stats["hidden_meshes"] += 1
					break
				if not seen_mats.has(raw_name):
					seen_mats[raw_name] = true
					stats["materials"].append(raw_name)
		mi.material_override = null

	for rm in to_remove:
		if rm.get_parent():
			rm.get_parent().remove_child(rm)
			rm.free()

	var ap := node.find_child("AnimationPlayer", true, false) as AnimationPlayer
	if ap:
		# Keep only locomotion + celebration clips needed by the runner game so GLBs stay lean for mobile web!
		var keep_prefixes := [
			"01_Loco_HoverIdle", "01_Loco_Idle",
			"02_Loco_CruiseForward", "02_Loco_Walk", "02_Loco_DriveRoll",
			"03_Loco_TurboBoost", "03_Loco_Run", "03_Loco_TurboDrive",
			"05_Loco_SuperLaunch", "05_Loco_Jump", "05_Loco_BoostJump",
			"10_Dance_WaveAndSpin", "12_Dance_VictoryParty",
		]
		for lib_name in ap.get_animation_library_list():
			var lib := ap.get_animation_library(lib_name)
			var remove_list: Array[StringName] = []
			for anim_name in lib.get_animation_list():
				var sname := str(anim_name)
				var keep := false
				for kp in keep_prefixes:
					if sname == kp:
						keep = true
						break
				if not keep:
					remove_list.append(anim_name)
			for rn in remove_list:
				lib.remove_animation(rn)
		for clip_name in ap.get_animation_list():
			var anim := ap.get_animation(clip_name)
			stats["clips"].append("%s(%.2fs)" % [str(clip_name), anim.length if anim else 0.0])
	return stats

func _compute_aabb(node: Node3D) -> AABB:
	var combined := AABB()
	var first := true
	for mi_raw in node.find_children("*", "MeshInstance3D", true, false):
		var mi := mi_raw as MeshInstance3D
		if not mi or not mi.mesh or not mi.visible:
			continue
		var aabb := mi.mesh.get_aabb()
		if first:
			combined = aabb
			first = false
		else:
			combined = combined.merge(aabb)
	return combined

func _init() -> void:
	DirAccess.make_dir_recursive_absolute(OUT_DIR)
	var packed := load("res://Base.scn") as PackedScene
	if not packed:
		push_error("FAILED to load res://Base.scn")
		quit(2)
		return
	var base := packed.instantiate()
	print("=== BASE.SCN MASTER V4.5 ROOT CHILDREN ===")
	for c in base.get_children():
		print("  - ", c.name, " (", c.get_class(), ")")

	for t in TARGETS:
		var rname: String = t["name"]
		var slug: String = t["slug"]
		var kind: String = t["kind"]
		var node := base.get_node_or_null(rname) as Node3D
		if not node:
			push_warning("Node not found: " + rname)
			continue
		base.remove_child(node)
		node.owner = null
		node.transform = Transform3D.IDENTITY
		node.visible = true
		var stats := _prepare_robot(node, kind)
		var box := _compute_aabb(node)

		var out_path := OUT_DIR + "/" + slug + ".glb"
		var gltf := GLTFDocument.new()
		var state := GLTFState.new()
		var err := gltf.append_from_scene(node, state)
		if err != OK:
			push_error("append_from_scene failed for %s: %d" % [rname, err])
			node.free()
			continue
		err = gltf.write_to_filesystem(state, out_path)
		if err != OK:
			push_error("write_to_filesystem failed for %s: %d" % [rname, err])
			node.free()
			continue

		var f := FileAccess.open(out_path, FileAccess.READ)
		var sz := f.get_length() if f else 0
		if f:
			f.close()
		print("=== EXPORTED %s -> %s (%.2f MB) ===" % [rname, out_path, sz / (1024.0 * 1024.0)])
		print("  meshes=%d hidden=%d bounds_size=%s" % [stats["meshes"], stats["hidden_meshes"], str(box.size.snapped(Vector3(0.01,0.01,0.01)))])
		print("  materials(%d): %s" % [stats["materials"].size(), ", ".join(stats["materials"])])
		print("  clips(%d): %s" % [stats["clips"].size(), ", ".join(stats["clips"])])
		node.free()

	base.free()
	print("=== EXPORT COMPLETE ===")
	quit(0)
