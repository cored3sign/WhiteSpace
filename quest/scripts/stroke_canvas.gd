class_name StrokeCanvas
extends Node3D
## Draws strokes as chains of small black spheres, which read as a smooth tube.
## Each stroke uses MultiMeshes, so thousands of points cost only a few draw calls.

const RADIUS := 0.004  # 8 mm thick line
const SPACING := 0.003  # place a sphere every 3 mm
const CHUNK := 2048  # spheres per MultiMesh

var _sphere: SphereMesh
var _strokes := {}  # id -> { chunks: Array, count: int, last: Vector3, has_last: bool }
var _order: Array[int] = []


func _ready() -> void:
	_sphere = SphereMesh.new()
	_sphere.radius = RADIUS
	_sphere.height = RADIUS * 2.0
	_sphere.radial_segments = 8
	_sphere.rings = 4
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(0.07, 0.07, 0.07)
	_sphere.material = mat


func begin(id: int) -> void:
	_strokes[id] = {"chunks": [], "count": 0, "last": Vector3.ZERO, "has_last": false}
	_order.append(id)


## Adds a point to a stroke, filling the gap from the last point so the line
## looks continuous. Returns true if the point was kept (far enough from the last).
func add_point(id: int, p: Vector3) -> bool:
	if not _strokes.has(id):
		return false
	var s: Dictionary = _strokes[id]
	if s.has_last:
		var d: float = (s.last as Vector3).distance_to(p)
		if d < SPACING:
			return false
		var steps := int(d / SPACING)
		for i in range(1, steps + 1):
			_place(s, (s.last as Vector3).lerp(p, float(i) / steps))
	else:
		_place(s, p)
	s.last = p
	s.has_last = true
	return true


func remove(id: int) -> void:
	if not _strokes.has(id):
		return
	for mmi in _strokes[id].chunks:
		mmi.queue_free()
	_strokes.erase(id)
	_order.erase(id)


func remove_last() -> int:
	if _order.is_empty():
		return -1
	var id: int = _order.back()
	remove(id)
	return id


func clear() -> void:
	for id in _order.duplicate():
		remove(id)


func is_empty() -> bool:
	return _order.is_empty()


func _place(s: Dictionary, p: Vector3) -> void:
	var idx: int = s.count % CHUNK
	if idx == 0:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = _sphere
		mm.instance_count = CHUNK
		mm.visible_instance_count = 0
		var mmi := MultiMeshInstance3D.new()
		mmi.multimesh = mm
		add_child(mmi)
		s.chunks.append(mmi)
	var mm: MultiMesh = (s.chunks.back() as MultiMeshInstance3D).multimesh
	mm.set_instance_transform(idx, Transform3D(Basis(), p))
	mm.visible_instance_count = idx + 1
	s.count += 1
