shader_type spatial;
// Matte scenery: darker sides, and everything fades into the space with distance.
// The phones use the same numbers in web/stage.js.
render_mode unshaded, shadows_disabled, ambient_light_disabled, fog_disabled;

uniform vec3 space : source_color = vec3(1.0);
uniform vec3 shade : source_color = vec3(0.75, 0.765, 0.8);
uniform vec3 lit : source_color = vec3(0.985);
varying vec3 tone;

void vertex() {
	// COLOR.r is how light this corner is. COLOR.g is 1 for marks on the floor, such as
	// shadows and roads, which take the color of the space.
	float k = dot(NORMAL, normalize(vec3(0.45, 0.8, 0.4))) * 0.5 + 0.5;
	float away = smoothstep(10.0, 46.0, length(VERTEX.xz));
	vec3 base = mix(mix(shade, lit, k), space, COLOR.g);
	// Colors are linear here but not on the phones, hence the power.
	tone = mix(base * pow(COLOR.r, 2.2), space, away * 0.85);
}

void fragment() {
	ALBEDO = tone;
}
