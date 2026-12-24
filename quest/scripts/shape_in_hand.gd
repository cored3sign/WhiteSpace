class_name ShapeInHand
extends Node3D
## A clue shape on its way into the drawing: chosen on the pad, it hangs at the pen tip
## until the trigger places it.

var hand: Hand  # null when there's none
var shape := ""

var _preview := MeshInstance3D.new()
var _pale := ShaderMaterial.new()


func _ready() -> void:
	_pale.shader = preload("res://shaders/ink.gdshader")
	_preview.material_override = _pale
	_preview.top_level = true
	_preview.visible = false
	add_child(_preview)


func take(which: String, by: Hand, ink: Color, space: Color) -> void:
	hand = by
	shape = which
	_preview.mesh = ClueShapes.mesh(which, ClueShapes.SIZE, ClueShapes.WIDTH * InkTube.MAX_RADIUS)
	_pale.set_shader_parameter("dark", ink.lerp(space, 0.55))
	_pale.set_shader_parameter("light", ink.lerp(space, 0.7))
	_preview.visible = true


func drop() -> void:
	hand = null
	_preview.visible = false


func update(camera: Transform3D) -> void:
	if hand:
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
