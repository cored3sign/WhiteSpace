class_name RayButton
extends MeshInstance3D
## A floating button. Point a controller at it and pull the trigger, or touch it with
## the pen tip.

signal pressed(value: String)

static var all: Array[RayButton] = []  # every button in the scene, for pointing

var value := ""
var note := -1  # its place in a row of choices, for its sound
var quiet := false  # a panel's backing: it stops the ray, and does nothing
var size := Vector2(0.07, 0.055)

var _material: ShaderMaterial
var _label := Label3D.new()
var _strong := false
var _paint: Variant = null  # its own [fill, text] colors, instead of black and white


func setup(text: String, v: String, width := 0.07, strong := false, height := 0.055) -> RayButton:
	value = v
	size = Vector2(width, height)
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


## The white card behind a panel's buttons. Pointing at it doesn't draw.
static func backing(area: Vector2, at: Vector2) -> RayButton:
	var card := RayButton.new().setup("", "", area.x, false, area.y)
	card.quiet = true
	card._material.set_shader_parameter("fill", Color.WHITE)
	card.position = Vector3(at.x, at.y, -0.006)
	var edge := MeshInstance3D.new()
	var quad := QuadMesh.new()
	quad.size = area + Vector2.ONE * 0.005
	edge.mesh = quad
	var material := card._material.duplicate() as ShaderMaterial
	material.set_shader_parameter("size", quad.size)
	material.set_shader_parameter("fill", Color(0.04, 0.04, 0.04))
	edge.material_override = material
	edge.position.z = -0.002
	card.add_child(edge)
	return card


## Gives a button its own colors, for choosing a color.
func paint(fill: Color, text: Color) -> void:
	_paint = [fill, text]
	hover(false)


func say(text: String) -> void:
	_label.text = text


## True if the pen tip has just gone through the front of this button.
func poke(from: Vector3, to: Vector3) -> bool:
	if quiet or not is_visible_in_tree():
		return false
	var inv := global_transform.affine_inverse()
	var a := inv * from
	var b := inv * to
	if a.z <= 0.0 or b.z > 0.0:
		return false
	var p := a.lerp(b, a.z / (a.z - b.z))
	return absf(p.x) < size.x / 2.0 and absf(p.y) < size.y / 2.0


func _enter_tree() -> void:
	all.append(self)


func _exit_tree() -> void:
	all.erase(self)


func is_strong() -> bool:
	return _strong


func set_strong(on: bool) -> void:
	_strong = on
	hover(false)


func hover(on: bool) -> void:
	if quiet:
		return
	var fill := Color(0.07, 0.07, 0.07) if _strong else Color(0.93, 0.93, 0.93)
	var text := Color.WHITE if _strong else Color(0.05, 0.05, 0.05)
	if _paint:
		fill = _paint[0]
		text = _paint[1]
	if on:
		fill = Grabber.BLUE  # blue always means "you're touching this"
		text = Color.WHITE
	_label.modulate = text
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
