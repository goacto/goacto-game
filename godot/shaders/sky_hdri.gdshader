shader_type canvas_item;
render_mode unshaded, blend_mix;

// Procedural studio / night-sky HDRI used as the scene clear and IBL source.

uniform sampler2D hdri : filter_linear, repeat_enable;
uniform float time_scale = 0.015;
uniform float star_amount = 0.55;
uniform float quality = 1.0;
uniform float brightness = 1.0;

float hash21(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}

void fragment() {
	vec2 uv = UV;
	vec3 sky = texture(hdri, uv).rgb;

	// Slow studio drift so the sky feels alive without costing a particle system.
	vec2 drift = vec2(TIME * time_scale, TIME * time_scale * 0.35);
	vec3 sky_b = texture(hdri, uv + drift).rgb;
	sky = mix(sky, sky_b, 0.18);

	if (quality > 0.25) {
		vec2 grid = uv * vec2(420.0, 220.0);
		vec2 cell = floor(grid);
		vec2 local = fract(grid) - vec2(0.5);
		float star = hash21(cell);
		float sparkle = smoothstep(0.993, 1.0, star) * smoothstep(0.45, 0.0, length(local));
		float twinkle = 0.55 + 0.45 * sin(TIME * 1.7 + star * 40.0);
		sky += vec3(0.75, 0.82, 1.0) * sparkle * twinkle * star_amount;
	}

	// Depth cue: slightly darker toward the bottom of the frame.
	sky *= mix(1.08, 0.82, uv.y);
	COLOR = vec4(sky * brightness, 1.0);
}
