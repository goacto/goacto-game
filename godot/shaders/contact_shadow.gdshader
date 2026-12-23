shader_type canvas_item;
render_mode unshaded, blend_mix;

// Soft contact shadow blob. Replaces hard diamond silhouettes.

uniform float softness = 0.42;
uniform float opacity = 0.48;
uniform vec2 stretch = vec2(1.0, 0.55);

void fragment() {
	vec2 p = (UV - vec2(0.5)) / stretch;
	float d = length(p) * 2.0;
	float core = 1.0 - smoothstep(1.0 - softness, 1.0, d);
	float penumbra = 1.0 - smoothstep(0.15, 1.2, d);
	float a = mix(penumbra * 0.5, core, 0.62) * opacity;
	COLOR = vec4(0.02, 0.02, 0.04, a);
}
