class_name InkTube
extends RefCounted
## Turns the points of a pen stroke into one smooth, continuous tube.
##
## The path is a quadratic B-spline: it runs from midpoint to midpoint, with each
## pen point as the curve's control. That removes jitter, and each new point only
## adds geometry; nothing already drawn changes. Repeating a point makes a sharp corner.
##
## The phones do the same in web/ink.js. Keep the two in step.

const SIDES := 8
const MAX_RADIUS := 0.005  # metres, for a point with width 100
const TAPER := 0.014  # metres over which each end narrows
const TAPER_MIN := 0.2
const STEP_ANGLE := 0.21  # radians of turn per ring, about 12 degrees
const JOINT_ANGLE := 0.35

static var _cos: PackedFloat32Array = []
static var _sin: PackedFloat32Array = []
static var _indices := PackedInt32Array()

var verts := PackedVector3Array()
var normals := PackedVector3Array()
var rings := 0
var length := 0.0

var _centres := PackedVector3Array()
var _radii := PackedFloat32Array()
var _at := PackedFloat32Array()  # distance of each ring along the stroke
var _count := 0  # pen points so far
var _last := Vector3.ZERO
var _last_r := 0.0
var _mid := Vector3.ZERO
var _mid_r := 0.0
var _tangent := Vector3.ZERO
var _u := Vector3.ZERO
var _ball := false
var _done := false


static func _static_init() -> void:
	for i in SIDES:
		_cos.append(cos(i * TAU / SIDES))
		_sin.append(sin(i * TAU / SIDES))


## The triangles for a run of rings. Every tube starts and ends with a zero-size
## ring, so tubes placed one after another in the same arrays stay visually
## separate and share this one list.
static func indices(ring_count: int) -> PackedInt32Array:
	var per := SIDES * 6
	var want := maxi(ring_count - 1, 0) * per
	if _indices.size() < want:
		var r := _indices.size() / per
		_indices.resize(want)
		while r * per < want:
			for i in SIDES:
				var a := r * SIDES + i
				var b := r * SIDES + (i + 1) % SIDES
				var k := r * per + i * 6
				_indices[k] = a
				_indices[k + 1] = a + SIDES
				_indices[k + 2] = b
				_indices[k + 3] = b
				_indices[k + 4] = a + SIDES
				_indices[k + 5] = b + SIDES
			r += 1
	return _indices.slice(0, want)


## Adds a pen point, in metres.
func add(p: Vector3, r: float) -> void:
	if _count == 0:
		_last = p
		_last_r = r
		_count = 1
		return
	if _count == 1:
		if p.is_equal_approx(_last):
			return
		var dir := (p - _last).normalized()
		_mid = (_last + p) * 0.5
		_mid_r = (_last_r + r) * 0.5
		_ring(_last, dir, 0.0)
		_ring(_last, dir, _last_r)
		_ring(_mid, dir, _mid_r)
	else:
		var next := (_last + p) * 0.5
		var next_r := (_last_r + r) * 0.5
		_curve(_mid, _mid_r, _last, _last_r, next, next_r)
		_mid = next
		_mid_r = next_r
	_last = p
	_last_r = r
	_count += 1


## Ends the stroke: draws the last piece, narrows the end and closes it.
func finish() -> void:
	if _count == 0 or _done:
		return
	_done = true
	if _count == 1:
		_dot()
		return
	_line(_mid, _last, _last_r)
	var i := rings - 1
	while i >= 0 and length - _at[i] < TAPER:
		var r := _radii[i] * _taper(length - _at[i])
		for k in range(i * SIDES, (i + 1) * SIDES):
			verts[k] = _centres[i] + normals[k] * r
		i -= 1
	_ring(_last, _tangent, 0.0)


func _line(a: Vector3, b: Vector3, br: float) -> void:
	if a.is_equal_approx(b):
		return
	var dir := (b - a).normalized()
	_joint(a, dir, br)
	_ring(b, dir, br)


func _curve(a: Vector3, ar: float, c: Vector3, cr: float, b: Vector3, br: float) -> void:
	var ac := c - a
	var cb := b - c
	if ac.length_squared() < 1e-12 or cb.length_squared() < 1e-12:
		_line(a, b, br)
		return
	var d0 := ac.normalized()
	var d1 := cb.normalized()
	_joint(a, d0, ar)
	var n := clampi(ceili(d0.angle_to(d1) / STEP_ANGLE), 1, 8)
	for i in range(1, n + 1):
		var t := float(i) / n
		var p := a.lerp(c, t).lerp(c.lerp(b, t), t)
		var r := lerpf(lerpf(ar, cr, t), lerpf(cr, br, t), t)
		var dir := ac.lerp(cb, t)
		_ring(p, dir.normalized() if dir.length_squared() > 1e-12 else d1, r)


## Rounds off a sharp corner with extra rings at the same spot.
func _joint(p: Vector3, dir: Vector3, r: float) -> void:
	var from := _tangent
	var turn := from.angle_to(dir)
	if turn < JOINT_ANGLE:
		return
	var n := ceili(turn / 0.5)
	for i in range(1, n + 1):
		var d := from.lerp(dir, float(i) / n)
		_ring(p, d.normalized() if d.length_squared() > 1e-12 else dir, r)


func _ring(c: Vector3, dir: Vector3, radius: float) -> void:
	if rings > 0:
		length += c.distance_to(_centres[rings - 1])
	# Carry the previous ring's orientation along, so the tube doesn't twist.
	var u := _u - dir * _u.dot(dir)
	if u.length_squared() < 1e-8:
		u = (Vector3.UP if absf(dir.y) < 0.9 else Vector3.RIGHT).cross(dir)
	u = u.normalized()
	var v := dir.cross(u)
	_u = u
	_tangent = dir
	var r := radius if _ball else radius * _taper(length)
	for i in SIDES:
		var n := u * _cos[i] + v * _sin[i]
		normals.append(n)
		verts.append(c + n * r)
	_centres.append(c)
	_radii.append(r)
	_at.append(length)
	rings += 1


## A tap without movement leaves a round dot.
func _dot() -> void:
	_ball = true
	for i in 7:
		var a := i / 6.0 * PI
		_ring(_last + Vector3.DOWN * cos(a) * _last_r, Vector3.UP, 0.0 if i % 6 == 0 else sin(a) * _last_r)


static func _taper(distance: float) -> float:
	return TAPER_MIN + (1.0 - TAPER_MIN) * sin(minf(distance / TAPER, 1.0) * PI / 2.0)
