class_name PokeButton
extends Node3D
## A floating button you press by pushing a fingertip into it.

signal pressed(value: String)

const SIZE := Vector3(0.07, 0.05, 0.02)
const IDLE := Color(0.92, 0.92, 0.92)
const LIT := Color(0.72, 0.72, 0.72)

var value := ""
var _mat: StandardMaterial3D
var _inside := false
var _flash := 0.0


func setup(text: String, v: String, width: float = SIZE.x) -> PokeButton:
	value = v
	_mat = StandardMaterial3D.new()
	_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_mat.albedo_color = IDLE
	var box := BoxMesh.new()
	box.size = Vector3(width, SIZE.y, SIZE.z)
	box.material = _mat
	var mesh := MeshInstance3D.new()
	mesh.mesh = box
	add_child(mesh)
	set_meta("width", width)

	var label := Label3D.new()
	label.text = text
	label.font_size = 48
	label.pixel_size = 0.0006
	label.modulate = Color.BLACK
	label.outline_size = 0
	label.position = Vector3(0, 0, SIZE.z / 2 + 0.001)
	add_child(label)
	return self


## Call every frame with fingertip positions in global space.
func poke(tips: Array[Vector3]) -> void:
	if not is_visible_in_tree():
		_inside = false
		return
	var half_w: float = get_meta("width") / 2.0
	var inside := false
	for tip in tips:
		var p := to_local(tip)
		if absf(p.x) < half_w and absf(p.y) < SIZE.y / 2 and p.z < SIZE.z / 2 + 0.01 and p.z > -SIZE.z:
			inside = true
	if inside and not _inside:
		_flash = 0.15
		pressed.emit(value)
	_inside = inside


func _process(delta: float) -> void:
	if _flash > 0.0:
		_flash -= delta
	if _mat:
		_mat.albedo_color = LIT if _flash > 0.0 else IDLE
