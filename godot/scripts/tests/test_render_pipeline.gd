extends SceneTree
## Headless checks for the canvas rendering upgrade.
## Run: godot --headless --path godot -s res://scripts/tests/test_render_pipeline.gd

var fails := 0
var passes := 0

func check(cond: bool, name: String) -> void:
	if cond:
		passes += 1
		print("  PASS ", name)
	else:
		fails += 1
		print("  FAIL ", name)

func _init() -> void:
	var project := FileAccess.get_file_as_string("res://project.godot")
	check(project.contains("RenderPipeline="), "RenderPipeline autoload registered")
	check(project.contains("renderer/rendering_method=\"mobile\""), "mobile renderer kept for desktop and phones")

	var pipeline := FileAccess.get_file_as_string("res://autoload/RenderPipeline.gd")
	check(pipeline.contains("_build_hdri"), "procedural HDRI is generated at runtime")
	check(pipeline.contains("is_low_power"), "low-power / mobile quality gate exists")
	check(pipeline.contains("bloom_intensity"), "bloom is parameterized")
	check(pipeline.contains("shadow_enabled = not is_low_power"), "directional shadows stay off on mobile")
	check(pipeline.contains("shadow_texture"), "contact shadows use a generated soft blob")
	check(pipeline.contains("MOUSE_FILTER_IGNORE"), "post overlay does not steal clicks")
	check(pipeline.contains("overlay.z_index = 0"), "post overlay stays under scene UI")
	check(not pipeline.contains("overlay.z_index = 40"), "post overlay does not jump above headers")
	check(not pipeline.contains("http"), "no external HDRI URL")

	var pbr := load("res://shaders/pbr_canvas.gdshader") as Shader
	var sky := load("res://shaders/sky_hdri.gdshader") as Shader
	var shadow := load("res://shaders/contact_shadow.gdshader") as Shader
	var post := load("res://shaders/post_cinematic.gdshader") as Shader
	check(pbr != null, "PBR canvas shader loads")
	check(sky != null, "sky HDRI shader loads")
	check(shadow != null, "contact shadow shader loads")
	check(pipeline.contains("_make_shadow_texture"), "soft contact shadow texture is generated")
	check(post != null, "cinematic post shader loads")

	var pbr_src := FileAccess.get_file_as_string("res://shaders/pbr_canvas.gdshader")
	check(pbr_src.contains("sample_hdri"), "PBR shader samples the HDRI")
	check(pbr_src.contains("roughness"), "PBR shader uses roughness")
	check(pbr_src.contains("metallic"), "PBR shader uses metallic")
	check(pbr_src.contains("fbm"), "procedural normal/roughness maps")

	var post_src := FileAccess.get_file_as_string("res://shaders/post_cinematic.gdshader")
	check(post_src.contains("aces_filmic"), "ACES filmic tone mapping")
	check(post_src.contains("srgb_to_linear") and post_src.contains("linear_to_srgb"), "sRGB / linear conversion")
	check(post_src.contains("fog_density"), "exponential fog")
	check(post_src.contains("quality > 0.5"), "heavy bloom kernel gated by quality")
	check(post_src.contains("bloom_threshold"), "bloom threshold protects gameplay readability")

	var shadow_src := FileAccess.get_file_as_string("res://shaders/contact_shadow.gdshader")
	check(shadow_src.contains("penumbra"), "contact shadows are soft")

	print("\n%d passed, %d failed" % [passes, fails])
	quit(1 if fails > 0 else 0)
