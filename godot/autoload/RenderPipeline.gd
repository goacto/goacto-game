extends Node
## RenderPipeline - Godot 2D canvas upgrade for Mindscape.
## Maps HDRI/IBL, PBR canvas materials, contact shadows, fog, ACES, and bloom
## onto the project's Polygon2D / Mobile renderer stack without changing gameplay.

const PBR_SHADER := preload("res://shaders/pbr_canvas.gdshader")
const SKY_SHADER := preload("res://shaders/sky_hdri.gdshader")
const SHADOW_SHADER := preload("res://shaders/contact_shadow.gdshader")
const POST_SHADER := preload("res://shaders/post_cinematic.gdshader")

const SKIP_SCENE_MARKERS := ["settings", "daily_rituals", "focus_mode", "focus_chamber", "script_lab"]

var quality: float = 1.0
var is_low_power: bool = false
var hdri_texture: ImageTexture
var white_texture: ImageTexture
var shadow_texture: ImageTexture
var pbr_material: ShaderMaterial
var sky_material: ShaderMaterial
var post_material: ShaderMaterial

var _last_scene: Node = null
var _enhanced_scene_id: int = 0


func _ready() -> void:
	_detect_quality()
	_build_hdri()
	_build_materials()
	get_tree().node_added.connect(_on_node_added)
	get_tree().root.size_changed.connect(_fit_active_overlays)
	print("[RenderPipeline] ready quality=", quality, " low_power=", is_low_power)


func _process(_delta: float) -> void:
	var scene := get_tree().current_scene
	if scene != _last_scene:
		_last_scene = scene
		call_deferred("_enhance_scene", scene)


func _detect_quality() -> void:
	is_low_power = OS.has_feature("mobile") or OS.has_feature("web_android") or OS.has_feature("web_ios")
	var mobile_ui := get_node_or_null("/root/MobileUIManager")
	if mobile_ui and bool(mobile_ui.get("is_mobile")):
		is_low_power = true
	var hud := get_node_or_null("/root/HudOverlay")
	if hud and bool(hud.get("is_touch_layout")):
		is_low_power = true
	if OS.has_feature("web"):
		var size := Vector2(DisplayServer.window_get_size())
		if minf(size.x, size.y) <= 900.0:
			is_low_power = true
	quality = 0.0 if is_low_power else 1.0


func _build_hdri() -> void:
	# Procedural studio/sky equirect so lighting never depends on an external HDR file.
	var width := 512
	var height := 256
	var img := Image.create(width, height, false, Image.FORMAT_RGBA8)
	for y in height:
		var v := float(y) / float(height - 1)
		var elev := (0.5 - v) * PI
		for x in width:
			var u := float(x) / float(width - 1)
			var az := (u - 0.5) * TAU
			var dir := Vector3(cos(elev) * cos(az), sin(elev), cos(elev) * sin(az))
			img.set_pixel(x, y, _sample_procedural_sky(dir, u, v))
	hdri_texture = ImageTexture.create_from_image(img)
	var white := Image.create(2, 2, false, Image.FORMAT_RGBA8)
	white.fill(Color.WHITE)
	white_texture = ImageTexture.create_from_image(white)
	shadow_texture = _make_shadow_texture(64)


func _sample_procedural_sky(dir: Vector3, u: float, v: float) -> Color:
	var zenith := Color(0.18, 0.22, 0.42)
	var horizon := Color(0.42, 0.32, 0.48)
	var ground := Color(0.08, 0.07, 0.12)
	var t := clampf(dir.y * 0.5 + 0.5, 0.0, 1.0)
	var sky := horizon.lerp(zenith, smoothstep(0.45, 1.0, t))
	sky = ground.lerp(sky, smoothstep(0.0, 0.48, t))

	# Warm key from upper-left, cool fill from the right: studio HDRI, no asset load.
	var key_dir := Vector3(-0.45, 0.72, 0.52).normalized()
	var fill_dir := Vector3(0.7, 0.15, -0.4).normalized()
	var key := pow(clampf(dir.dot(key_dir), 0.0, 1.0), 12.0)
	var fill := pow(clampf(dir.dot(fill_dir), 0.0, 1.0), 6.0)
	sky += Color(1.0, 0.86, 0.62) * key * 0.85
	sky += Color(0.45, 0.62, 1.0) * fill * 0.28

	# Soft nebula bands.
	var nebula := 0.5 + 0.5 * sin(u * TAU * 2.0 + v * 6.0)
	sky += Color(0.18, 0.08, 0.28) * nebula * (1.0 - absf(dir.y)) * 0.35
	return sky


func _build_materials() -> void:
	pbr_material = ShaderMaterial.new()
	pbr_material.shader = PBR_SHADER
	pbr_material.set_shader_parameter("hdri", hdri_texture)
	pbr_material.set_shader_parameter("quality", quality)
	pbr_material.set_shader_parameter("sun_energy", 1.02 if is_low_power else 1.08)
	pbr_material.set_shader_parameter("normal_strength", 0.28 if is_low_power else 0.42)
	pbr_material.set_shader_parameter("exposure", 1.06 if is_low_power else 1.1)

	sky_material = ShaderMaterial.new()
	sky_material.shader = SKY_SHADER
	sky_material.set_shader_parameter("hdri", hdri_texture)
	sky_material.set_shader_parameter("quality", quality)
	sky_material.set_shader_parameter("star_amount", 0.35 if is_low_power else 0.55)

	post_material = ShaderMaterial.new()
	post_material.shader = POST_SHADER
	post_material.set_shader_parameter("quality", quality)
	post_material.set_shader_parameter("bloom_intensity", 0.10 if is_low_power else 0.16)
	post_material.set_shader_parameter("fog_density", 0.04 if is_low_power else 0.055)
	post_material.set_shader_parameter("exposure", 1.03 if is_low_power else 1.05)
	post_material.set_shader_parameter("vignette", 0.16 if is_low_power else 0.22)


func _on_node_added(node: Node) -> void:
	if _enhanced_scene_id == 0:
		return
	var scene := get_tree().current_scene
	if scene == null or scene.get_instance_id() != _enhanced_scene_id:
		return
	if _is_world_item(node, scene):
		_shade_item(node)


func _enhance_scene(scene: Node) -> void:
	if scene == null:
		_enhanced_scene_id = 0
		return
	if _should_skip(scene):
		_enhanced_scene_id = 0
		return

	_enhanced_scene_id = scene.get_instance_id()
	var world := scene.get_node_or_null("GameWorld")
	if world:
		_shade_tree(world, scene)
		_ensure_world_lights(world)
		_ensure_post_overlay(world, "WorldPostProcess")
		var background := scene.get_node_or_null("Background")
		if background is ColorRect:
			_apply_sky(background as ColorRect, _sky_brightness_for(scene))
	elif scene.scene_file_path.contains("main_menu") or scene.scene_file_path.contains("combat") or scene.scene_file_path.contains("cutscene"):
		var background := scene.get_node_or_null("Background")
		if background is ColorRect:
			_apply_sky(background as ColorRect, 1.0)
		_ensure_post_overlay(scene, "MenuPostProcess")


func _should_skip(scene: Node) -> bool:
	var path := scene.scene_file_path
	for marker in SKIP_SCENE_MARKERS:
		if path.contains(marker):
			return true
	return false


func _shade_tree(node: Node, scene: Node) -> void:
	if _is_world_item(node, scene):
		_shade_item(node)
	for child in node.get_children():
		_shade_tree(child, scene)


func _is_world_item(node: Node, scene: Node) -> bool:
	if not (node is Polygon2D or node is Sprite2D or node is Line2D):
		return false
	var world := scene.get_node_or_null("GameWorld")
	if world == null:
		return false
	return world.is_ancestor_of(node)


func _shade_item(node: Node) -> void:
	if node.has_meta("render_pipeline_shaded"):
		return
	if node is CanvasItem:
		var canvas := node as CanvasItem
		if canvas.material is ShaderMaterial:
			# Keep authored shaders such as locked-zone silhouettes.
			return

	if String(node.name).contains("Shadow") or String(node.name) == "Shadow":
		_expand_shadow_quad(node)
		if node is CanvasItem:
			(node as CanvasItem).material = null
			(node as CanvasItem).modulate = Color(0, 0, 0, 0.42 if is_low_power else 0.5)
			node.set_meta("render_pipeline_shaded", true)
		return

	_ensure_normalized_uv(node)
	if node is CanvasItem:
		(node as CanvasItem).material = pbr_material
		node.set_meta("render_pipeline_shaded", true)


func _expand_shadow_quad(node: Node) -> void:
	if not (node is Polygon2D):
		return
	var poly := node as Polygon2D
	if poly.polygon.is_empty():
		return
	var min_p := poly.polygon[0]
	var max_p := poly.polygon[0]
	for p in poly.polygon:
		min_p = Vector2(minf(min_p.x, p.x), minf(min_p.y, p.y))
		max_p = Vector2(maxf(max_p.x, p.x), maxf(max_p.y, p.y))
	var pad := (max_p - min_p) * 0.28
	min_p -= pad
	max_p += pad
	poly.polygon = PackedVector2Array([
		Vector2(min_p.x, min_p.y),
		Vector2(max_p.x, min_p.y),
		Vector2(max_p.x, max_p.y),
		Vector2(min_p.x, max_p.y),
	])
	poly.uv = PackedVector2Array([
		Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)
	])
	poly.texture = shadow_texture
	poly.color = Color(1, 1, 1, 1)


func _ensure_normalized_uv(node: Node) -> void:
	if not (node is Polygon2D):
		return
	var poly := node as Polygon2D
	if poly.polygon.is_empty():
		return
	if poly.uv.size() == poly.polygon.size():
		return
	var min_p := poly.polygon[0]
	var max_p := poly.polygon[0]
	for p in poly.polygon:
		min_p = Vector2(minf(min_p.x, p.x), minf(min_p.y, p.y))
		max_p = Vector2(maxf(max_p.x, p.x), maxf(max_p.y, p.y))
	var size := max_p - min_p
	if size.x < 0.001:
		size.x = 1.0
	if size.y < 0.001:
		size.y = 1.0
	var uvs := PackedVector2Array()
	for p in poly.polygon:
		uvs.append(Vector2((p.x - min_p.x) / size.x, (p.y - min_p.y) / size.y))
	poly.uv = uvs
	if poly.texture == null:
		poly.texture = white_texture


func _sky_brightness_for(scene: Node) -> float:
	var path := scene.scene_file_path
	# Ship interiors already have dark walls; keep the HDRI backdrop dim so those walls stay readable.
	if path.contains("/ship/") or path.contains("bedroom"):
		return 0.58 if is_low_power else 0.64
	return 0.82 if is_low_power else 0.9


func _apply_sky(background: ColorRect, brightness: float) -> void:
	var mat := sky_material.duplicate() as ShaderMaterial
	mat.set_shader_parameter("brightness", brightness)
	background.material = mat
	background.color = Color.WHITE
	background.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	background.mouse_filter = Control.MOUSE_FILTER_IGNORE


func _ensure_world_lights(world: Node) -> void:
	if world.get_node_or_null("RenderLights"):
		return
	var lights := Node2D.new()
	lights.name = "RenderLights"
	world.add_child(lights)

	var key := DirectionalLight2D.new()
	key.name = "KeyLight"
	key.color = Color(1.0, 0.94, 0.84)
	key.energy = 0.35 if is_low_power else 0.55
	key.shadow_enabled = not is_low_power
	key.shadow_color = Color(0.02, 0.02, 0.05, 0.35)
	lights.add_child(key)

	if is_low_power:
		return

	var fill := PointLight2D.new()
	fill.name = "FillLight"
	fill.color = Color(0.55, 0.68, 1.0)
	fill.energy = 0.45
	fill.texture = _make_light_cookie(128)
	fill.position = Vector2(420, 180)
	lights.add_child(fill)

	var rim := PointLight2D.new()
	rim.name = "RimLight"
	rim.color = Color(0.95, 0.78, 0.45)
	rim.energy = 0.38
	rim.texture = _make_light_cookie(128)
	rim.position = Vector2(900, 520)
	lights.add_child(rim)


func _make_shadow_texture(size: int) -> ImageTexture:
	var img := Image.create(size, size, false, Image.FORMAT_RGBA8)
	var center := Vector2(size, size) * 0.5
	for y in size:
		for x in size:
			var p := Vector2(float(x) + 0.5, float(y) + 0.5) - center
			p.y /= 0.55
			var d := p.length() / (float(size) * 0.5)
			var a := clampf(1.0 - d, 0.0, 1.0)
			a = a * a * (3.0 - 2.0 * a)
			img.set_pixel(x, y, Color(1, 1, 1, a))
	return ImageTexture.create_from_image(img)


func _make_light_cookie(size: int) -> Texture2D:
	var img := Image.create(size, size, false, Image.FORMAT_RGBA8)
	var center := Vector2(size, size) * 0.5
	var radius := float(size) * 0.5
	for y in size:
		for x in size:
			var d := Vector2(x, y).distance_to(center) / radius
			var a := clampf(1.0 - d, 0.0, 1.0)
			a *= a
			img.set_pixel(x, y, Color(1, 1, 1, a))
	return ImageTexture.create_from_image(img)


func _ensure_post_overlay(host: Node, overlay_name: String) -> void:
	if host.get_node_or_null(overlay_name):
		return
	var overlay := ColorRect.new()
	overlay.name = overlay_name
	overlay.material = post_material
	overlay.color = Color.WHITE
	overlay.mouse_filter = Control.MOUSE_FILTER_IGNORE
	# Keep the grade inside the world layer so later UI siblings stay sharp and uncovered.
	overlay.z_index = 0
	overlay.z_as_relative = true
	host.add_child(overlay)
	_fit_control_rect(overlay)
	if host is Control:
		(host as Control).resized.connect(_fit_active_overlays)


func _fit_control_rect(control: Control) -> void:
	control.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	control.offset_left = 0.0
	control.offset_top = 0.0
	control.offset_right = 0.0
	control.offset_bottom = 0.0


func _fit_active_overlays() -> void:
	var scene := get_tree().current_scene
	if scene == null:
		return
	var background := scene.get_node_or_null("Background")
	if background is ColorRect:
		_fit_control_rect(background as ColorRect)
	for overlay_name in ["WorldPostProcess", "MenuPostProcess"]:
		var overlay := scene.find_child(overlay_name, true, false)
		if overlay is Control:
			_fit_control_rect(overlay as Control)
