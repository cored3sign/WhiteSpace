class_name Hand
extends Node3D
## One Touch controller: its input, its model, the pen tip and the callouts that
## name the buttons. Both controllers do the same things.

signal redo_pressed  # A or X
signal undo_pressed  # B or Y
signal undo_held

const TIP := Vector3(0, 0, -0.035)  # the pen tip, just ahead of the controller
const PULL_ON := 0.12
const PULL_OFF := 0.07
const HOLD_SECONDS := 0.8

# Where the buttons are, in metres from the grip, for the right hand. The left hand
# mirrors them. Measured from the open WebXR models of each controller.
const BUTTONS_TOUCH := {  # Quest 2, with the ring
	"stick": Vector3(0.0094, 0.002, -0.0285), "ax": Vector3(-0.0042, 0.0075, -0.0148),
	"by": Vector3(-0.0118, -0.002, -0.0245), "trigger": Vector3(-0.0033, -0.0301, -0.0337),
	"menu": Vector3(0.010, 0.0085, -0.0095), "grip": Vector3(-0.011, -0.012, 0.008),
}
const BUTTONS_TOUCH_PLUS := {  # Quest 3 and 3S, without the ring
	"stick": Vector3(0.0092, 0.002, -0.0332), "ax": Vector3(-0.0021, 0.0095, -0.0184),
	"by": Vector3(-0.0127, 0.0015, -0.0285), "trigger": Vector3(-0.0096, -0.0245, -0.0352),
	"menu": Vector3(0.010, 0.0105, -0.013), "grip": Vector3(-0.011, -0.012, 0.008),
}
# Where the labels stand, from the middle of the button group: a column on the outer
# side of each hand, so the two hands' labels never cross.
const LABEL_AT := {
	"trigger": Vector3(-0.002, -0.012, -0.090), "by": Vector3(0.057, 0.012, -0.055), "stick": Vector3(0.064, 0.014, -0.025),
	"ax": Vector3(0.064, 0.024, 0.006), "grip": Vector3(0.058, 0.006, 0.058), "menu": Vector3(0.060, 0.034, 0.034),
}

var side := "right"
var aim := XRController3D.new()
var grip := XRController3D.new()
var pull := 0.0  # trigger, 0 to 1
var pulled := false
var just_pulled := false
var gripped := false
var just_gripped := false
var squeeze := 0.0  # grip button, 0 to 1
var stick := Vector2.ZERO
var last_aim := Transform3D()  # where the hand was last seen
var tip := Vector3.ZERO  # smoothed, global
var last_tip := Vector3.ZERO  # a frame ago
var tracked := false
var simulated := false  # set by tools that run without a headset

var _was_tracked := false
var _raw := Vector3.ZERO
var _velocity := Vector3.ZERO
var _undo_t := -1.0
var _labels := {}
var _spots := {}  # button -> position from the grip
var _lines: Node3D
var _line_material: StandardMaterial3D
var _shown := 0.0
var _fallback: Node3D
var _nib: MeshInstance3D  # the round end of a line being drawn
var _arrow := Node3D.new()  # what the hand points and touches with, the rest of the time
var _nib_ink := ShaderMaterial.new()
var _arrow_ink := StandardMaterial3D.new()
var _arrow_rim := StandardMaterial3D.new()


func setup(which: String) -> Hand:
	side = which
	name = which.capitalize() + "Hand"
	for c: XRController3D in [aim, grip]:
		c.tracker = StringName(which + "_hand")
		add_child(c)
	aim.pose = &"aim"
	grip.pose = &"grip"
	aim.button_pressed.connect(_on_button)
	aim.button_released.connect(_on_release)
	_add_model()
	_add_nib()
	_add_callouts()
	return self


func pulse(strength := 0.35, seconds := 0.02) -> void:
	aim.trigger_haptic_pulse("haptic", 0.0, strength, seconds, 0.0)


func update(delta: float) -> void:
	tracked = simulated or aim.get_is_active() and aim.get_has_tracking_data()
	visible = tracked
	if not simulated:
		pull = aim.get_float("trigger") if tracked else 0.0
		stick = aim.get_vector2("primary") if tracked else Vector2.ZERO
		squeeze = aim.get_float("grip") if tracked else 0.0
	var was := pulled
	pulled = tracked and pull > (PULL_OFF if pulled else PULL_ON)
	just_pulled = pulled and not was
	was = gripped
	gripped = tracked and squeeze > (0.35 if gripped else 0.6)
	just_gripped = gripped and not was
	last_tip = tip
	if tracked:
		last_aim = aim.global_transform
		_smooth_tip(aim.global_transform * TIP, delta)
	_was_tracked = tracked
	if _undo_t >= 0.0:
		_undo_t += delta
		if _undo_t > HOLD_SECONDS:
			_undo_t = -1.0
			pulse(0.7, 0.06)
			undo_held.emit()


## Steady when the hand moves slowly, quick when it moves fast ("one euro" filter).
func _smooth_tip(raw: Vector3, delta: float) -> void:
	if not _was_tracked or raw.distance_to(_raw) > 0.4 or delta <= 0.0:
		_raw = raw
		tip = raw
		_velocity = Vector3.ZERO
		return
	_velocity = _velocity.lerp((raw - _raw) / delta, _alpha(1.0, delta))
	_raw = raw
	tip = tip.lerp(raw, _alpha(4.0 + 40.0 * _velocity.length(), delta))


static func _alpha(cutoff: float, delta: float) -> float:
	return 1.0 / (1.0 + 1.0 / (TAU * cutoff * delta))


func jump(by: Transform3D) -> void:
	tip = by * tip
	last_tip = tip
	_raw = by * _raw


## Shows an "arrow", a "ball" as wide as the line being drawn, or nothing.
func show_tip(kind: String, width := 1.0) -> void:
	_arrow.visible = tracked and kind == "arrow"
	_nib.visible = tracked and kind == "ball"
	if _arrow.visible:
		_arrow.global_transform = Transform3D(aim.global_basis, tip)
	elif _nib.visible:
		_nib.global_position = tip
		_nib.scale = Vector3.ONE * maxf(width, 0.01)


## The arrow and the ball have the color of the next line. The rim keeps the arrow
## visible on any panel.
func paint_tip(ink: Color, space: Color) -> void:
	_nib_ink.set_shader_parameter("dark", ink)
	_nib_ink.set_shader_parameter("light", ink.lerp(Color.WHITE, 0.25))
	_arrow_ink.albedo_color = ink
	_arrow_rim.albedo_color = space


# ------------------------------------------------------------------ buttons

func _on_button(button: String) -> void:
	match button:
		"ax_button": redo_pressed.emit()
		"by_button": _undo_t = 0.0


func _on_release(button: String) -> void:
	if button == "by_button" and _undo_t >= 0.0:
		_undo_t = -1.0
		undo_pressed.emit()


# ------------------------------------------------------------------ callouts

## Names the buttons. An empty text hides that callout.
func set_callouts(texts: Dictionary) -> void:
	for key in _labels:
		var text: String = texts.get(key, "")
		_labels[key].text = text
		_lines.get_node(NodePath(key)).visible = text != ""


## Callouts are always there, except while the controller is busy.
func update_callouts(on: bool, delta: float) -> void:
	var before := _shown
	_shown = move_toward(_shown, 1.0 if on and tracked else 0.0, delta * 6.0)
	if _shown == before:
		return
	_lines.visible = _shown > 0.01
	_line_material.albedo_color.a = _shown * 0.7
	for key in _labels:
		_labels[key].modulate.a = _shown
		_labels[key].outline_modulate.a = _shown


func _add_callouts() -> void:
	var plus := OS.get_model_name().contains("Quest 3")
	var places: Dictionary = BUTTONS_TOUCH_PLUS if plus else BUTTONS_TOUCH
	var flip := Vector3(1 if side == "right" else -1, 1, 1)
	_line_material = StandardMaterial3D.new()
	_line_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_line_material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_line_material.albedo_color = Color(0.1, 0.1, 0.1, 0.0)
	_line_material.no_depth_test = true  # the line's end sits inside the button
	_lines = Node3D.new()
	_lines.visible = false
	grip.add_child(_lines)
	for key in LABEL_AT:
		if key == "menu" and side == "right":
			continue  # that button belongs to the system
		_spots[key] = places[key] * flip
		var line := MeshInstance3D.new()
		var box := BoxMesh.new()
		box.size = Vector3(0.0009, 0.0009, 1.0)
		box.material = _line_material
		line.mesh = box
		line.name = key
		_lines.add_child(line)
		var label := Label3D.new()
		label.font_size = 40
		label.pixel_size = 0.00032
		label.outline_size = 14
		label.outline_modulate = Color.WHITE
		label.modulate = Color(0.05, 0.05, 0.05)
		label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		if key == "trigger":
			label.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM  # its line comes from below
		else:
			label.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT if side == "right" else HORIZONTAL_ALIGNMENT_RIGHT
		_lines.add_child(label)
		_labels[key] = label
	_lay_out()


## Draws each line from its button to its label.
func _lay_out() -> void:
	var flip := Vector3(1 if side == "right" else -1, 1, 1)
	var middle: Vector3 = (_spots.stick + _spots.ax + _spots.by) / 3.0
	for key in _labels:
		var from: Vector3 = _spots[key]
		var to: Vector3 = middle + LABEL_AT[key] * flip
		_lines.get_node(NodePath(key)).transform = Transform3D(Basis.looking_at(to - from) * Basis.from_scale(Vector3(1, 1, from.distance_to(to))), (from + to) / 2.0)
		_labels[key].position = to + Vector3(flip.x * 0.003, 0, 0)


## Points the callouts at the buttons of the model that's really on screen.
func use_model(model: Node3D) -> void:
	var found := ButtonFinder.find(model, grip)
	print("WhiteSpace %s controller: buttons %s, parts %s" % [side, found, ButtonFinder.names(model)])
	for key in found:
		if _spots.has(key) and found[key].length() < 0.15:
			_spots[key] = found[key]
	_lay_out()


# ------------------------------------------------------------------ looks

## Asks the headset for the 3D model of the controller that's really in use, so
## Quest 2 and Quest 3 players each see their own. Until it loads, or if it can't,
## a plain stand-in is shown.
func _add_model() -> void:
	_fallback = _stand_in()
	grip.add_child(_fallback)
	var xr := XRServer.find_interface("OpenXR")
	if xr and xr.is_initialized() and ClassDB.class_exists(&"OpenXRFbRenderModel"):
		var model: Node3D = ClassDB.instantiate(&"OpenXRFbRenderModel")
		model.set("render_model_type", 0 if side == "left" else 1)
		model.connect("openxr_fb_render_model_loaded", func() -> void:
			_fallback.visible = false
			# Its parts are in place one frame later.
			use_model.call_deferred(model))
		grip.add_child(model)


func _stand_in() -> Node3D:
	var root := Node3D.new()
	var flip := 1.0 if side == "right" else -1.0
	var body := StandardMaterial3D.new()
	body.albedo_color = Color(0.9, 0.9, 0.91)
	body.roughness = 0.6
	var dark := StandardMaterial3D.new()
	dark.albedo_color = Color(0.13, 0.13, 0.14)
	dark.roughness = 0.5
	var handle := CapsuleMesh.new()
	handle.radius = 0.0155
	handle.height = 0.098
	_part(root, handle, body, Vector3(-0.003 * flip, -0.012, 0.024), Vector3(90, 0, 0))
	var face := CylinderMesh.new()
	face.top_radius = 0.024
	face.bottom_radius = 0.021
	face.height = 0.022
	face.radial_segments = 32
	# The face with the buttons leans away from the handle, like the real one.
	var lean := Vector3(-44, 0, 0)
	_part(root, face, body, Vector3(-0.002 * flip, -0.0105, -0.030), lean)
	var knob := CylinderMesh.new()
	knob.top_radius = 0.0085
	knob.bottom_radius = 0.0065
	knob.height = 0.009
	_part(root, knob, dark, BUTTONS_TOUCH.stick * Vector3(flip, 1, 1), lean)
	var cap := CylinderMesh.new()
	cap.top_radius = 0.0048
	cap.bottom_radius = 0.0052
	cap.height = 0.005
	for key in ["ax", "by"]:
		_part(root, cap, dark, BUTTONS_TOUCH[key] * Vector3(flip, 1, 1) + Vector3(0, -0.001, 0), lean)
	var trigger := CapsuleMesh.new()
	trigger.radius = 0.0085
	trigger.height = 0.030
	_part(root, trigger, dark, BUTTONS_TOUCH.trigger * Vector3(flip, 1, 1), Vector3(50, 0, 0))
	return root


func _part(root: Node3D, mesh: Mesh, material: Material, at: Vector3, turn: Vector3) -> void:
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.material_override = material
	node.position = at
	node.rotation_degrees = turn
	root.add_child(node)


func _add_nib() -> void:
	var ball := SphereMesh.new()
	ball.radius = InkTube.MAX_RADIUS
	ball.height = InkTube.MAX_RADIUS * 2.0
	ball.radial_segments = 12
	ball.rings = 6
	_nib_ink.shader = preload("res://shaders/ink.gdshader")
	ball.material = _nib_ink
	_nib = MeshInstance3D.new()
	_nib.mesh = ball
	_nib.top_level = true
	_nib.visible = false
	add_child(_nib)
	# Its point is at the middle of the node, and it's always drawn on top, so a line or
	# a button never hides where the hand is aiming.
	for part in [[_arrow_rim, 0.0068, 0.027, 0.0105, 20], [_arrow_ink, 0.005, 0.022, 0.011, 21]]:
		var cone := CylinderMesh.new()
		cone.top_radius = 0.0
		cone.bottom_radius = part[1]
		cone.height = part[2]
		cone.radial_segments = 16
		cone.rings = 1
		var material: StandardMaterial3D = part[0]
		material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		material.no_depth_test = true
		material.render_priority = part[4]
		cone.material = material
		var node := MeshInstance3D.new()
		node.mesh = cone
		node.rotation.x = -PI / 2.0
		node.position.z = part[3]
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_arrow.add_child(node)
	_arrow.top_level = true
	_arrow.visible = false
	add_child(_arrow)
