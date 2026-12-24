shader_type spatial;
// The shadows under the scenery darken whatever they fall on. web/stage.js does the same.
render_mode unshaded, blend_mul, depth_draw_never, shadows_disabled, ambient_light_disabled, fog_disabled;

varying float tone;

void vertex() {
	tone = mix(COLOR.r, 1.0, smoothstep(10.0, 46.0, length(VERTEX.xz)) * 0.85);
}

void fragment() {
	ALBEDO = vec3(pow(tone, 2.2)); // colors are linear here but not on the phones
}
