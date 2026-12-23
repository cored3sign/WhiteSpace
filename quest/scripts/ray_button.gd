class_name RayButton
extends MeshInstance3D
## A floating button. Point a controller at it and pull the trigger.

signal pressed(value: String)

var value := ""
var size := Vector2(0.07, 0.055)

var _material: ShaderMaterial
var _label := Label3D.new()
var _strong := false


func setup(text: String, v: String, width := 0.07, strong := false) -> RayButton:
	value = v
	size.x = width
	_strong = strong
	var quad := QuadMesh.new()
	quad.size = size
	mesh = quad
	_material = ShaderMaterial.new()
	_material.shader = preload("res://shaders/button.gdshader")
	_material.set_shader_parameter("size", size)
	material_override = _material
	_label.text = text
	_label.font_size = 52
	_label.pixel_size = 0.00045
	_label.outline_size = 0
	_label.modulate = Color.WHITE if strong else Color(0.05, 0.05, 0.05)
	_label.position.z = 0.001
	add_child(_label)
	hover(false)
	return self


func hover(on: bool) -> void:
	var fill := Color(0.07, 0.07, 0.07) if _strong else Color(0.93, 0.93, 0.93)
	if on:
		fill = Color(0.3, 0.3, 0.32) if _strong else Color(0.78, 0.78, 0.8)
	_material.set_shader_parameter("fill", fill)


## Distance along the ray to this button, or -1 if the ray misses it.
func hit(from: Vector3, dir: Vector3) -> float:
	if not is_visible_in_tree():
		return -1.0
	var inv := global_transform.affine_inverse()
	var o := inv * from
	var d := inv.basis * dir
	if o.z <= 0.0 or d.z >= -0.001:
		return -1.0
	var t := -o.z / d.z
	var p := o + d * t
	return t if absf(p.x) < size.x / 2.0 and absf(p.y) < size.y / 2.0 else -1.0
