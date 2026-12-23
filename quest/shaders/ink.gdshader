shader_type spatial;
// Near-black ink, with just enough shading to read as a solid line in space.
render_mode unshaded, shadows_disabled, ambient_light_disabled, fog_disabled;

uniform vec3 dark : source_color = vec3(0.035);
uniform vec3 light : source_color = vec3(0.27, 0.27, 0.29);
varying float shade;

void vertex() {
	shade = max(dot(mat3(MODEL_MATRIX) * NORMAL, vec3(0.36, 0.86, 0.36)), 0.0);
}

void fragment() {
	ALBEDO = mix(dark, light, shade * shade);
}
