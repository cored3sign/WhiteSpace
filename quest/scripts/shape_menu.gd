class_name ShapeMenu
extends Node3D
## A ring of clue shapes beside one hand. Tilt the stick toward a shape to choose
## it; a preview shows at the pen tip; pull the trigger to place it.

const RADIUS := 0.08

var hand: Hand
var chosen := 0

var _items: Array[MeshInstance3D] = []
var _hint := Label3D.new()
var _preview := MeshInstance3D.new()
var _previews: Array[ArrayMesh] = []


func _ready() -> void:
	visible = false
	top_level = true
	var pale := preload("res://shaders/ink.tres").duplicate() as ShaderMaterial
	pale.set_shader_parameter("dark", Color(0.62, 0.62, 0.64))
	pale.set_shader_parameter("light", Color(0.8, 0.8, 0.82))
	for i in ClueShapes.NAMES.size():
		var item := MeshInstance3D.new()
		item.mesh = ClueShapes.mesh(ClueShapes.NAMES[i], 0.045, 0.0011)
		item.material_override = preload("res://shaders/ink.tres")
		var a := PI / 2.0 - i * TAU / ClueShapes.NAMES.size()
		item.position = Vector3(cos(a), sin(a), 0) * RADIUS
		add_child(item)
		_items.append(item)
		_previews.append(ClueShapes.mesh(ClueShapes.NAMES[i], ClueShapes.SIZE, ClueShapes.WIDTH * InkTube.MAX_RADIUS))
	var help := Label3D.new()
	help.text = "Tilt the stick to choose\nTrigger: place it"
	for label: Label3D in [_hint, help]:
		label.font_size = 48
		label.outline_modulate = Color.WHITE
		label.outline_size = 12
		add_child(label)
	_hint.pixel_size = 0.0003
	_hint.modulate = Color(0.05, 0.05, 0.05)
	help.pixel_size = 0.00024
	help.modulate = Color(0.4, 0.4, 0.42)
	help.position.y = -RADIUS - 0.055
	_preview.material_override = pale
	_preview.top_level = true
	add_child(_preview)


func open(at: Hand) -> void:
	hand = at
	visible = true


func close() -> void:
	visible = false
	hand = null


func update(camera: Transform3D) -> void:
	if hand == null:
		return
	if hand.stick.length() > 0.5:
		var turn := fposmod(PI / 2.0 - hand.stick.angle(), TAU)
		var pick := roundi(turn / TAU * _items.size()) % _items.size()
		if pick != chosen:
			chosen = pick
			hand.pulse(0.2, 0.01)
	var outward := camera.basis.x * (1.0 if hand.side == "right" else -1.0)
	var centre := hand.tip + outward * 0.24
	global_transform = Transform3D(Basis.looking_at(centre - camera.origin), centre)
	for i in _items.size():
		_items[i].scale = Vector3.ONE * (1.45 if i == chosen else 1.0)
	_hint.text = ClueShapes.HINTS[ClueShapes.NAMES[chosen]]
	_preview.mesh = _previews[chosen]
	_preview.global_transform = placement(camera)


## Shapes face the player. Rolling the wrist turns them, so an arrow can point anywhere.
func placement(camera: Transform3D) -> Transform3D:
	var at := hand.tip + (hand.tip - camera.origin).normalized() * 0.12
	var facing := Basis.looking_at(at - camera.origin)
	var up := hand.aim.global_basis.y
	var roll := atan2(-up.dot(facing.x), up.dot(facing.y)) if absf(up.dot(facing.z)) < 0.95 else 0.0
	if absf(roll) < 0.2:
		roll = 0.0  # easy to place straight
	return Transform3D(facing * Basis(Vector3.BACK, roll), at)
