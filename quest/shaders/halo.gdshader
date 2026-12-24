shader_type spatial;
// A thin edge around a touched stroke, in the color of the space, so the blue stands
// out from ink of any color.
render_mode unshaded, shadows_disabled, ambient_light_disabled, fog_disabled, cull_front;

uniform vec3 color : source_color = vec3(1.0);
uniform float grow = 0.0026;

void vertex() {
	VERTEX += NORMAL * grow;
}

void fragment() {
	ALBEDO = color;
}
