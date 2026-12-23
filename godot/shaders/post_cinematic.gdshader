shader_type canvas_item;
render_mode unshaded, blend_mix;

// Cinematic grade: linear lighting, subtle bloom, exponential fog, ACES filmic, sRGB out.
// Mobile / low-power skips the wider bloom kernel.

uniform sampler2D SCREEN_TEXTURE : hint_screen_texture, filter_linear_mipmap;
uniform float exposure = 1.04;
uniform float bloom_intensity = 0.16;
uniform float bloom_threshold = 0.78;
uniform float fog_density = 0.055;
uniform vec3 fog_color : source_color = vec3(0.10, 0.11, 0.18);
uniform float vignette = 0.22;
uniform float quality = 1.0;
uniform float saturation = 1.06;
uniform float contrast = 1.01;

vec3 srgb_to_linear(vec3 c) {
	return pow(max(c, vec3(0.0)), vec3(2.2));
}

vec3 linear_to_srgb(vec3 c) {
	return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
}

vec3 aces_filmic(vec3 x) {
	const float a = 2.51;
	const float b = 0.03;
	const float c = 2.43;
	const float d = 0.59;
	const float e = 0.14;
	return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 bright_sample(vec2 uv) {
	vec3 c = texture(SCREEN_TEXTURE, uv).rgb;
	float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
	float w = max(lum - bloom_threshold, 0.0);
	return c * w;
}

void fragment() {
	vec2 uv = SCREEN_UV;
	vec3 src = texture(SCREEN_TEXTURE, uv).rgb;
	vec2 px = 1.0 / vec2(textureSize(SCREEN_TEXTURE, 0));

	vec3 bloom = bright_sample(uv) * 0.28;
	bloom += bright_sample(uv + vec2(px.x * 2.0, 0.0));
	bloom += bright_sample(uv - vec2(px.x * 2.0, 0.0));
	bloom += bright_sample(uv + vec2(0.0, px.y * 2.0));
	bloom += bright_sample(uv - vec2(0.0, px.y * 2.0));
	if (quality > 0.5) {
		bloom += bright_sample(uv + px * 4.0);
		bloom += bright_sample(uv - px * 4.0);
		bloom += bright_sample(uv + vec2(px.x, -px.y) * 4.0);
		bloom += bright_sample(uv + vec2(-px.x, px.y) * 4.0);
		bloom *= 0.085;
	} else {
		bloom *= 0.14;
	}

	vec3 src_linear = srgb_to_linear(src);
	vec3 linear = src_linear * exposure;
	linear += srgb_to_linear(bloom) * bloom_intensity;

	// Exponential fog: top of the isometric frame reads as farther away.
	float depth = clamp(uv.y * 0.85 + length(uv - vec2(0.5)) * 0.35, 0.0, 1.0);
	float fog = 1.0 - exp(-fog_density * depth * 6.0);
	linear = mix(linear, srgb_to_linear(fog_color), fog * 0.42);

	// Cheap screen-space reflection cue on the lower floor band.
	if (quality > 0.5) {
		vec2 refl_uv = vec2(uv.x, clamp(uv.y - 0.08, 0.0, 1.0));
		vec3 refl = srgb_to_linear(texture(SCREEN_TEXTURE, refl_uv).rgb);
		float floor_mask = smoothstep(0.42, 0.78, uv.y) * 0.08;
		linear = mix(linear, linear + refl * 0.35, floor_mask);
	}

	float luma = dot(linear, vec3(0.2126, 0.7152, 0.0722));
	linear = mix(vec3(luma), linear, saturation);
	linear = (linear - 0.5) * contrast + 0.5;

	vec2 vc = uv * 2.0 - 1.0;
	float vig = 1.0 - dot(vc, vc) * vignette;
	linear *= clamp(vig, 0.72, 1.0);

	// Hold a floor under the grade so walls and floors stay visible.
	linear = max(linear, src_linear * 0.82);
	vec3 mapped = aces_filmic(max(linear, vec3(0.0)));
	COLOR = vec4(linear_to_srgb(mapped), 1.0);
}
