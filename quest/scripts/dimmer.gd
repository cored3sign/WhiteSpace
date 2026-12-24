class_name Dimmer
extends MeshInstance3D
## Darkens the scene behind an open menu: the inside of a ball around the head, just
## beyond the menu's reach. The menu and the controllers are nearer, so they stay bright.

const RADIUS := 1.15
const DARK := 0.45
const PEEK_SECONDS := 1.5

var _shown := 0.0
var _peek := 0.0
var _material := StandardMaterial3D.new()


func _init() -> void:
	var ball := SphereMesh.new()
	ball.radius = RADIUS
	ball.height = RADIUS * 2.0
	ball.radial_segments = 24
	ball.rings = 12
	_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_material.cull_mode = BaseMaterial3D.CULL_FRONT
	_material.render_priority = -10  # labels and see-through things come later
	ball.material = _material
	mesh = ball
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	visible = false


## Lifts for a moment, to show a new scene or color.
func peek() -> void:
	_peek = PEEK_SECONDS


func update(on: bool, eyes: Vector3, delta: float) -> void:
	_peek = maxf(_peek - delta, 0.0)
	_shown = move_toward(_shown, (0.0 if _peek > 0.0 else 1.0) if on else 0.0, delta * 5.0)
	visible = on or _shown > 0.0
	if not visible:
		return
	global_position = eyes
	_material.albedo_color = Color(0, 0, 0, DARK * _shown)
