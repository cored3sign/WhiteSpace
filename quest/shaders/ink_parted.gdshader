shader_type spatial;
// The ink while a panel is open: any that would hang in front of the panel is left out.
// Kept apart from ink.gdshader, because leaving things out is slow on the headset.
render_mode unshaded, shadows_disabled, ambient_light_disabled, fog_disabled;

uniform vec3 dark : source_color = vec3(0.035);
uniform vec3 light : source_color = vec3(0.27, 0.27, 0.29);
// The stroke colors, by the number in the red channel of each corner (see tints.gd).
// Corners without a number are white, and get dark and light, like number 0.
uniform vec3 inks[8] : source_color;
uniform vec3 lights[8] : source_color;
uniform mat4 to_panel;
uniform vec2 half_size;
varying vec3 tone;
varying vec3 at;

void vertex() {
	float shade = max(dot(mat3(MODEL_MATRIX) * NORMAL, vec3(0.36, 0.86, 0.36)), 0.0);
	int n = COLOR.r > 0.5 ? 0 : int(COLOR.r * 255.0 + 0.5);
	tone = n == 0 ? mix(dark, light, shade * shade) : mix(inks[n], lights[n], shade * shade);
	at = (to_panel * MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	if (at.z > -0.012 && at.z < 0.6 && abs(at.x) < half_size.x && abs(at.y) < half_size.y) {
		discard;
	}
	ALBEDO = tone;
}
