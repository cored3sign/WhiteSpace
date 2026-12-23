class_name StrokeCanvas
extends Node3D
## The drawing. A stroke in progress grows a small mesh; when it's finished it's
## packed into a shared batch, so hundreds of strokes cost only a few draw calls.
##
## Points are kept in the network format (see add_point), so the drawing looks the
## same here and on the phones and can be sent again after a lost connection.

const LIVE_RINGS := 64  # a growing stroke is split into fixed pieces of this size
const BATCH_RINGS := 2048

var _strokes := {}  # id -> Stroke
var _order: Array[int] = []
var _batches: Array[Batch] = []
var _material: Material


class Stroke:
	var id: int
	var group: int
	var wire := PackedInt32Array()
	var tube := InkTube.new()
	var live: Array[MeshInstance3D] = []  # finished pieces, then the growing one
	var piece_start := 0
	var done := false


class Batch:
	var node := MeshInstance3D.new()
	var mesh := ArrayMesh.new()
	var ids: Array[int] = []
	var rings := 0


func _init() -> void:
	_material = preload("res://shaders/ink.tres")


static func to_wire(p: Vector3, width: float) -> PackedInt32Array:
	return PackedInt32Array([
		roundi(p.x * 10000.0), roundi(p.y * 10000.0), roundi(p.z * 10000.0), clampi(roundi(width * 100.0), 1, 100),
	])


func begin(id: int, group: int = id) -> void:
	var s := Stroke.new()
	s.id = id
	s.group = group
	_strokes[id] = s
	_order.append(id)


## Adds points in the network format: x, y, z in tenths of a millimetre and the
## width in percent, four numbers per point.
func add_points(id: int, wire: PackedInt32Array) -> void:
	var s: Stroke = _strokes.get(id)
	if s == null or s.done:
		return
	s.wire.append_array(wire)
	for i in range(0, wire.size(), 4):
		s.tube.add(Vector3(wire[i], wire[i + 1], wire[i + 2]) / 10000.0, wire[i + 3] / 100.0 * InkTube.MAX_RADIUS)


## Redraws the growing end of a stroke, reaching to the pen itself.
func show_live(id: int, tip: Vector3, width: float) -> void:
	var s: Stroke = _strokes.get(id)
	if s == null or s.done or s.tube.rings == 0:
		return
	while s.tube.rings - s.piece_start > LIVE_RINGS:
		_fill(_live_node(s).mesh, s.tube, s.piece_start, s.piece_start + LIVE_RINGS + 1)
		s.piece_start += LIVE_RINGS
		s.live.append(null)
	var from := s.piece_start * InkTube.SIDES
	var verts := s.tube.verts.slice(from)
	var normals := s.tube.normals.slice(from)
	# Two extra rings carry the line to the pen tip and close it.
	var end := verts.size() - InkTube.SIDES
	var r := width * InkTube.MAX_RADIUS * 0.6
	for i in InkTube.SIDES:
		verts.append(tip + normals[end + i] * r)
		normals.append(normals[end + i])
	for i in InkTube.SIDES:
		verts.append(tip)
		normals.append(normals[end + i])
	_upload(_live_node(s).mesh, verts, normals)


func end(id: int) -> void:
	var s: Stroke = _strokes.get(id)
	if s == null or s.done:
		return
	s.done = true
	s.tube.finish()
	_drop_live(s)
	_bake(s)


func undo() -> bool:
	if _order.is_empty():
		return false
	var group: int = _strokes[_order.back()].group
	for id in _order.duplicate():
		if _strokes[id].group == group:
			_remove(id)
	return true


func clear() -> void:
	for id in _strokes:
		_drop_live(_strokes[id])
	for b in _batches:
		b.node.queue_free()
	_batches.clear()
	_strokes.clear()
	_order.clear()


func is_empty() -> bool:
	return _order.is_empty()


func has(id: int) -> bool:
	return _strokes.has(id)


## Finished strokes in drawing order, as [id, group, points in network format].
func finished() -> Array:
	var out := []
	for id in _order:
		var s: Stroke = _strokes[id]
		if s.done:
			out.append([s.id, s.group, s.wire])
	return out


func ids() -> Array[int]:
	return _order


func _remove(id: int) -> void:
	_drop_live(_strokes[id])
	_strokes.erase(id)
	_order.erase(id)
	for b: Batch in _batches.duplicate():
		if id in b.ids:
			b.ids.erase(id)
			_rebuild(b)


func _live_node(s: Stroke) -> MeshInstance3D:
	if s.live.is_empty() or s.live.back() == null:
		var node := _new_node(ArrayMesh.new())
		if s.live.is_empty():
			s.live.append(node)
		else:
			s.live[-1] = node
	return s.live.back()


func _drop_live(s: Stroke) -> void:
	for node in s.live:
		if node:
			node.queue_free()
	s.live.clear()


func _bake(s: Stroke) -> void:
	var b: Batch = _batches.back() if not _batches.is_empty() else null
	if b == null or b.rings + s.tube.rings > BATCH_RINGS and b.rings > 0:
		b = Batch.new()
		b.node = _new_node(b.mesh)
		_batches.append(b)
	b.ids.append(s.id)
	_rebuild(b)


## Joins the batch's tubes into one mesh. Appending arrays is native code, so this
## stays fast.
func _rebuild(b: Batch) -> void:
	if b.ids.is_empty():
		b.node.queue_free()
		_batches.erase(b)
		return
	var verts := PackedVector3Array()
	var normals := PackedVector3Array()
	for id in b.ids:
		var tube: InkTube = _strokes[id].tube
		verts.append_array(tube.verts)
		normals.append_array(tube.normals)
	b.rings = verts.size() / InkTube.SIDES
	_upload(b.mesh, verts, normals)


func _new_node(mesh: ArrayMesh) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(node)
	return node


func _fill(mesh: ArrayMesh, tube: InkTube, from: int, to: int) -> void:
	_upload(mesh, tube.verts.slice(from * InkTube.SIDES, to * InkTube.SIDES), tube.normals.slice(from * InkTube.SIDES, to * InkTube.SIDES))


func _upload(mesh: ArrayMesh, verts: PackedVector3Array, normals: PackedVector3Array) -> void:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_INDEX] = InkTube.indices(verts.size() / InkTube.SIDES)
	mesh.clear_surfaces()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	mesh.surface_set_material(0, _material)
