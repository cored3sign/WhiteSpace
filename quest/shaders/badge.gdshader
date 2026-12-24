shader_type spatial;
// The delete badge: a white X in a black circle with a white outline.
render_mode unshaded, shadows_disabled, ambient_light_disabled, fog_disabled;

uniform float hot = 0.0;  // 1 while the pen tip is on it

void fragment() {
	vec2 p = (UV - 0.5) * 2.0;
	float r = length(p);
	if (r > 1.0) {
		discard;
	}
	float edge = fwidth(r);
	float x = min(abs(p.x - p.y), abs(p.x + p.y)) / 1.4142;
	float cross_shape = (1.0 - smoothstep(0.1, 0.1 + edge, x)) * (1.0 - smoothstep(0.46, 0.46 + edge, r));
	float ring = smoothstep(0.84 - edge, 0.84, r);
	ALBEDO = mix(mix(vec3(0.0), vec3(0.03, 0.2, 1.0), hot), vec3(1.0), max(cross_shape, ring));
}
