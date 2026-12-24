class_name Teleporter
extends Node3D
## Moving around. Push a stick forward to aim, let go to jump there. Flick it left
## or right to turn. Everything happens at once, without gliding, which is easier
## on the stomach.

signal moved(by: Transform3D)

const REACH := 8.0  # metres from the middle of the space
const TURN := deg_to_rad(45.0)
const DOTS := 22

var room := Vector2.ZERO  # half the size of the room we're in, or zero outdoors

var _aiming := {}  # hand side -> true while aiming
var _turned := {}
var _target := Vector3.ZERO
var _dots := MultiMeshInstance3D.new()
var _ring := MeshInstance3D.new()


func _ready() -> void:
	var material := StandardMaterial3D.new()
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.albedo_color = Color(0.25, 0.25, 0.27)
	var ball := SphereMesh.new()
	ball.radius = 0.006
	ball.height = 0.012
	ball.radial_segments = 8
	ball.rings = 4
	ball.material = material
	var multi := MultiMesh.new()
	multi.transform_format = MultiMesh.TRANSFORM_3D
	multi.mesh = ball
	multi.instance_count = DOTS
	_dots.multimesh = multi
	var torus := TorusMesh.new()
	torus.inner_radius = 0.17
	torus.outer_radius = 0.19
	torus.rings = 40
	torus.ring_segments = 6
	torus.material = material
	_ring.mesh = torus
	for node: Node3D in [_dots, _ring]:
		node.top_level = true
		node.visible = false
		add_child(node)


func update(hand: Hand, camera: Transform3D, allowed: bool) -> void:
	var s := hand.stick
	var side := hand.side
	if not allowed or not hand.tracked:
		if _aiming.erase(side):
			_show(false)
		_turned[side] = true  # wait for the stick to return before acting again
		return
	if _aiming.has(side):
		if s.length() < 0.35:
			_aiming.erase(side)
			_show(false)
			var by := _target - Vector3(camera.origin.x, 0.0, camera.origin.z)
			moved.emit(Transform3D(Basis(), by))
			hand.pulse()
		else:
			_aim(hand.aim.global_transform)
	elif s.length() < 0.35:
		_turned[side] = false
	elif not _turned.get(side, false):
		if s.y > 0.6 and _aiming.is_empty():
			_aiming[side] = true
		elif absf(s.x) > 0.7:
			_turned[side] = true
			var pivot := Transform3D(Basis(), camera.origin)
			moved.emit(pivot * Transform3D(Basis(Vector3.UP, -signf(s.x) * TURN), Vector3.ZERO) * pivot.affine_inverse())


## Takes the player to a spot on the floor, facing a point.
func go_to(camera: Transform3D, stand: Vector3, facing: Vector3) -> void:
	var ahead := -camera.basis.z
	if Vector2(ahead.x, ahead.z).length() < 0.2:
		ahead = camera.basis.y
	var turn := atan2(ahead.x, ahead.z)
	var want := atan2(facing.x - stand.x, facing.z - stand.z)
	var from := Transform3D(Basis(), Vector3(camera.origin.x, 0, camera.origin.z))
	moved.emit(Transform3D(Basis(Vector3.UP, want - turn), Vector3(stand.x, 0, stand.z)) * from.affine_inverse())


## Follows a thrown curve down to the floor.
func _aim(from: Transform3D) -> void:
	var start := from.origin
	var v := -from.basis.z * 5.5
	var fall := (v.y + sqrt(v.y * v.y + 2.0 * 9.8 * maxf(start.y, 0.05))) / 9.8
	_target = start + v * fall
	_target.y = 0.0
	_target = _target.limit_length(REACH)
	if room != Vector2.ZERO:
		_target = Vector3(clampf(_target.x, -room.x, room.x), 0.0, clampf(_target.z, -room.y, room.y))
	var across := Vector3(_target.x - start.x, 0, _target.z - start.z) / fall
	for i in DOTS:
		var t := fall * (i + 1.0) / (DOTS + 1.0)
		var p := start + across * t + Vector3.UP * (v.y * t - 4.9 * t * t)
		_dots.multimesh.set_instance_transform(i, Transform3D(Basis(), p))
	_ring.global_position = _target + Vector3.UP * 0.01
	_show(true)


func _show(on: bool) -> void:
	_dots.visible = on
	_ring.visible = on
