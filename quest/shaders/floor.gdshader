shader_type spatial;
// Faint dots that fade into the white, for a sense of up, down and distance.
render_mode unshaded, shadows_disabled, ambient_light_disabled, fog_disabled;

uniform vec3 space : source_color = vec3(1.0);
uniform vec3 ink : source_color = vec3(0.035);
varying vec2 at;

void vertex() {
	at = VERTEX.xz;
}

void fragment() {
	float spot = 1.0 - smoothstep(0.011, 0.012 + fwidth(length(at)), length((fract(at * 2.0) - 0.5) * 0.5));
	ALBEDO = mix(space, ink, 0.21 * spot * (1.0 - smoothstep(2.0, 9.0, length(at))));
}
