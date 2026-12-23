shader_type canvas_item;
render_mode unshaded, blend_mix;

// Physically based canvas lighting for Polygon2D / Sprite2D world geometry.
// Procedural normals + roughness, studio/sky HDRI (IBL), and a soft key light.

uniform sampler2D hdri : filter_linear, repeat_enable;
uniform vec3 sun_dir = vec3(0.38, -0.42, 0.82);
uniform vec3 sun_color : source_color = vec3(1.0, 0.93, 0.82);
uniform float sun_energy = 1.12;
uniform float exposure = 1.08;
uniform float quality = 1.0;
uniform float normal_strength = 0.42;
uniform float ibl_diffuse = 0.48;
uniform float ibl_specular = 0.55;

float hash21(vec2 p) {
	p = fract(p * vec2(123.34, 456.21));
	p += dot(p, p + 45.32);
	return fract(p.x * p.y);
}

float value_noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	float a = hash21(i);
	float b = hash21(i + vec2(1.0, 0.0));
	float c = hash21(i + vec2(0.0, 1.0));
	float d = hash21(i + vec2(1.0, 1.0));
	return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
	float v = 0.0;
	float a = 0.5;
	v += a * value_noise(p);
	p = p * 2.03 + vec2(17.1, 9.2);
	a *= 0.5;
	v += a * value_noise(p);
	if (quality > 0.5) {
		p = p * 2.11 + vec2(3.7, 11.4);
		a *= 0.5;
		v += a * value_noise(p);
	}
	return v;
}

vec3 srgb_to_linear(vec3 c) {
	return pow(max(c, vec3(0.0)), vec3(2.2));
}

vec3 linear_to_srgb(vec3 c) {
	return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
}

vec3 sample_hdri(vec3 dir) {
	dir = normalize(dir);
	float u = atan(dir.z, dir.x) / 6.28318530718 + 0.5;
	float v = acos(clamp(dir.y, -1.0, 1.0)) / 3.14159265359;
	return texture(hdri, vec2(u, v)).rgb;
}

void fragment() {
	vec4 src = COLOR;
	if (src.a < 0.004) {
		COLOR = src;
	} else {
		vec2 nuv = UV;
		if (abs(nuv.x) + abs(nuv.y) < 0.0001) {
			nuv = SCREEN_UV * 8.0;
		}

		vec3 albedo_srgb = src.rgb;
		vec3 albedo = srgb_to_linear(albedo_srgb);

		float height = fbm(nuv * 2.2 + albedo_srgb.rg * 1.1);
		float hx = fbm((nuv + vec2(0.035, 0.0)) * 2.2 + albedo_srgb.rg * 1.1);
		float hy = fbm((nuv + vec2(0.0, 0.035)) * 2.2 + albedo_srgb.rg * 1.1);
		vec3 n = normalize(vec3((height - hx) * normal_strength * 6.0, (height - hy) * normal_strength * 6.0, 1.0));

		float rough_n = fbm(nuv * 3.4 + vec2(4.2, 1.7));
		float roughness = clamp(0.38 + rough_n * 0.38, 0.16, 0.94);

		float lum = dot(albedo_srgb, vec3(0.2126, 0.7152, 0.0722));
		float sat = max(albedo_srgb.r, max(albedo_srgb.g, albedo_srgb.b)) - min(albedo_srgb.r, min(albedo_srgb.g, albedo_srgb.b));
		float metallic = clamp((lum - 0.42) * 0.9 + sat * 0.25, 0.0, 0.72);
		// Keep floors and large matte shapes rough so the world stays readable.
		if (lum < 0.28) {
			metallic *= 0.25;
			roughness = max(roughness, 0.62);
		}

		vec3 V = vec3(0.0, 0.0, 1.0);
		vec3 L = normalize(sun_dir);
		vec3 H = normalize(L + V);
		float ndotl = max(dot(n, L), 0.0);
		float ndotv = max(dot(n, V), 0.04);
		float ndoth = max(dot(n, H), 0.0);
		float vdoth = max(dot(V, H), 0.0);

		vec3 irradiance = srgb_to_linear(sample_hdri(n));
		vec3 R = reflect(-V, n);
		vec3 prefiltered = srgb_to_linear(sample_hdri(mix(R, n, roughness)));

		vec3 F0 = mix(vec3(0.04), albedo, metallic);
		vec3 F = F0 + (1.0 - F0) * pow(1.0 - vdoth, 5.0);

		float wrap = ndotl * 0.72 + 0.28;
		vec3 diffuse = albedo * (1.0 - metallic) * (irradiance * ibl_diffuse + sun_color * wrap * sun_energy);

		float spec_power = mix(96.0, 6.0, roughness);
		float spec = pow(ndoth, spec_power) * (1.0 - roughness * 0.65);
		vec3 specular = prefiltered * F * ibl_specular * (1.0 - roughness) + sun_color * spec * F * sun_energy;

		// Soft contact darkening toward the lower edge of each shape.
		float contact = mix(0.88, 1.0, clamp(n.z, 0.0, 1.0));
		vec3 lit = (diffuse + specular) * contact * exposure;
		lit += albedo * 0.18;

		// Preserve original hue so zone colors and the gold player stay recognizable.
		vec3 original = albedo;
		lit = mix(original * (0.78 + 0.32 * wrap), lit, 0.48);
		// Keep dark architecture readable against the brighter HDRI backdrop.
		if (lum < 0.32) {
			lit = max(lit, original * 1.35 + vec3(0.035, 0.03, 0.05));
		} else {
			lit = max(lit, original * 0.78);
		}

		COLOR = vec4(linear_to_srgb(lit), src.a);
	}
}
