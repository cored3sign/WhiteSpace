class_name Grabber
extends Node3D
## Picking strokes. Touch one with the pen tip and it turns blue, with a small X beside
## it. Hold the grip button to move it, or pull the trigger on the X to delete it.

const REACH := 0.02  # metres from the pen tip to a line
const BADGE_SIZE := 0.026
const BADGE_REACH := 0.02  # from the pen tip to the middle of the X
const BADGE_KEEP := 0.06  # the stroke stays blue while the tip is this close to its X
const BLUE := Color(0.05, 0.36, 1.0)
const ORANGE := Color(1.0, 0.45, 0.0)  # for lines that are blue already

var canvas: StrokeCanvas
var link: RelayLink
var history: DrawingHistory

var _holds := {}  # hand -> Hold
var _turn := 0


class Hold:
	var group := -1
	var held := false
	var start := Transform3D()  # the hand when it took hold
	var node := MeshInstance3D.new()
	var halo := MeshInstance3D.new()
	var badge := MeshInstance3D.new()
	var hot := false  # the tip is on the X
	var wait := 0.0


func add_hand(hand: Hand) -> void:
	var hold := Hold.new()
	var blue := preload("res://shaders/ink.tres").duplicate() as ShaderMaterial
	blue.set_shader_parameter("grow", 0.0008)
	hold.node.material_override = blue
	hold.halo.material_override = preload("res://shaders/halo.tres")
	hold.node.add_child(hold.halo)
	var quad := QuadMesh.new()
	quad.size = Vector2.ONE * BADGE_SIZE
	hold.badge.mesh = quad
	var badge := ShaderMaterial.new()
	badge.shader = preload("res://shaders/badge.gdshader")
	hold.badge.material_override = badge
	for node: MeshInstance3D in [hold.node, hold.halo, hold.badge]:
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	hold.node.visible = false
	hold.badge.visible = false
	add_child(hold.node)
	add_child(hold.badge)
	_holds[hand] = hold


func is_holding(hand: Hand) -> bool:
	return _holds[hand].held


func is_touching(hand: Hand) -> bool:
	return _holds[hand].group != -1


## True while the pen tip is on the X of a touched stroke.
func on_badge(hand: Hand) -> bool:
	return _holds[hand].hot


func badge_of(hand: Hand) -> Node3D:
	return _holds[hand].badge


func update(hand: Hand, free: bool, eye: Vector3, delta: float) -> void:
	var hold: Hold = _holds[hand]
	if hold.held:
		if hand.tracked and hand.gripped:
			hold.node.global_transform = _by(hand, hold)
		else:
			_let_go(hand, hold)
		return
	if not free or not hand.tracked:
		hold.wait = 0.35  # don't light up the line that was only just drawn
		_touch(hold, -1, eye)
		return
	hold.wait -= delta
	if hold.wait > 0.0:
		return
	var to_badge := hand.tip.distance_to(hold.badge.global_position) if hold.group != -1 else INF
	var hot := to_badge < BADGE_REACH
	if hot != hold.hot:
		hold.hot = hot
		(hold.badge.material_override as ShaderMaterial).set_shader_parameter("hot", 1.0 if hot else 0.0)
		if hot:
			hand.pulse(0.3, 0.015)
	_turn += 1
	if not hot and (_turn % 3 == 0 or hand.just_gripped):
		var group := canvas.near(hand.tip, REACH)
		if group == -1 and to_badge < BADGE_KEEP:
			group = hold.group  # on its way to the X
		if group != hold.group:
			_touch(hold, group, eye)
			if group != -1:
				hand.pulse(0.2, 0.012)
		elif group != -1 and to_badge > 0.12:
			_place_badge(hold, eye)  # further along the same line
	if hold.group != -1:
		hold.badge.look_at(hold.badge.global_position * 2.0 - eye)
	if hold.group != -1 and hand.just_gripped:
		canvas.lift(hold.group)
		for other: Hold in _holds.values():
			if other != hold and other.group == hold.group:
				_touch(other, -1, eye)
		hold.held = true
		hold.badge.visible = false
		hold.start = hand.aim.global_transform
		hand.pulse(0.6, 0.03)


## Deletes the touched stroke. Undo brings it back.
func delete(hand: Hand) -> void:
	var group: int = _holds[hand].group
	if group == -1:
		return
	release()
	history.remove(group)
	hand.pulse(0.6, 0.04)


## Shows a move in progress on the phones. Called when a bundle is about to go out.
func send() -> void:
	for hand: Hand in _holds:
		var hold: Hold = _holds[hand]
		if hold.held:
			link.send(DrawingHistory.message("drag", hold.group, DrawingHistory.rounded(_by(hand, hold))))


## Puts down and forgets everything, before the drawing changes another way.
func release() -> void:
	for hand: Hand in _holds:
		var hold: Hold = _holds[hand]
		if hold.held:
			_let_go(hand, hold)
		_touch(hold, -1, Vector3.ZERO)


func _by(hand: Hand, hold: Hold) -> Transform3D:
	return (hand.aim.global_transform if hand.tracked else hand.last_aim) * hold.start.affine_inverse()


func _let_go(hand: Hand, hold: Hold) -> void:
	var by := DrawingHistory.rounded(_by(hand, hold))
	canvas.land(hold.group, by)
	link.send(DrawingHistory.message("move", hold.group, by))
	history.moved(hold.group, by)
	hold.held = false
	hold.wait = 0.2
	_touch(hold, -1, Vector3.ZERO)
	hand.pulse(0.3, 0.02)


func _touch(hold: Hold, group: int, eye: Vector3) -> void:
	if group == hold.group:
		return
	hold.group = group
	hold.hot = false
	(hold.badge.material_override as ShaderMaterial).set_shader_parameter("hot", 0.0)
	hold.node.visible = group != -1
	hold.badge.visible = group != -1
	hold.node.global_transform = Transform3D()
	hold.node.mesh = canvas.mesh_of(group) if group != -1 else null
	hold.halo.mesh = hold.node.mesh
	if group != -1:
		var glow := ORANGE if canvas.has_color(group, "blue") else BLUE
		(hold.node.material_override as ShaderMaterial).set_shader_parameter("dark", glow)
		(hold.node.material_override as ShaderMaterial).set_shader_parameter("light", glow.lightened(0.35))
		_place_badge(hold, eye)


## Just off the line, toward the player and a little up: 4 cm away.
func _place_badge(hold: Hold, eye: Vector3) -> void:
	var toward := (eye - canvas.near_point).normalized()
	hold.badge.global_position = canvas.near_point + (toward + Vector3.UP * 0.9).normalized() * 0.04
