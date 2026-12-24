shader_type spatial;
// A flat rounded rectangle.
render_mode unshaded, shadows_disabled, ambient_light_disabled, fog_disabled;

uniform vec2 size = vec2(0.07, 0.055);
uniform float radius = 0.014;
uniform vec3 fill : source_color = vec3(0.93);

void fragment() {
	vec2 q = abs((UV - 0.5) * size) - size * 0.5 + radius;
	float d = length(max(q, 0.0)) - radius;
	if (d > 0.0) {
		discard;
	}
	ALBEDO = fill;
}
