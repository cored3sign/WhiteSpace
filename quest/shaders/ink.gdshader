shader_type spatial;
// Near-black ink, with just enough shading to read as a solid line in space.
render_mode unshaded, shadows_disabled, ambient_light_disabled, fog_disabled;

uniform vec3 dark : source_color = vec3(0.035);
uniform vec3 light : source_color = vec3(0.27, 0.27, 0.29);
// The stroke colors, by the number in the red channel of each corner (see tints.gd).
// Corners without a number are white, and get dark and light, like number 0.
uniform vec3 inks[8] : source_color;
uniform vec3 lights[8] : source_color;
uniform float grow = 0.0;  // metres, to stand out from the same line underneath
varying vec3 tone;

void vertex() {
	VERTEX += NORMAL * grow;
	float shade = max(dot(mat3(MODEL_MATRIX) * NORMAL, vec3(0.36, 0.86, 0.36)), 0.0);
	int n = COLOR.r > 0.5 ? 0 : int(COLOR.r * 255.0 + 0.5);
	tone = n == 0 ? mix(dark, light, shade * shade) : mix(inks[n], lights[n], shade * shade);
}

void fragment() {
	ALBEDO = tone;
}
