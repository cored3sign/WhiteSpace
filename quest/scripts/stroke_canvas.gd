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
var _lifted := {}  # groups being carried
var _material: Material
var near_point := Vector3.ZERO  # on the line that near() found last


class Stroke:
	var id: int
	var group: int
	var color := ""  # a name from Tints.STROKES, or "" for the ink of the space
	var wire := PackedInt32Array()
	var tube := InkTube.new()
	var live: Array[MeshInstance3D] = []  # finished pieces, then the growing one
	var piece_start := 0
	var done := false
	var box := AABB()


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


func begin(id: int, group: int = id, color := "") -> void:
	var s := Stroke.new()
	s.id = id
	s.group = group
	s.color = color if Tints.STROKES.has(color) else ""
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
		var p := Vector3(wire[i], wire[i + 1], wire[i + 2]) / 10000.0
		s.box = AABB(p, Vector3.ZERO) if s.wire.size() == wire.size() and i == 0 else s.box.expand(p)
		s.tube.add(p, wire[i + 3] / 100.0 * InkTube.MAX_RADIUS)


## Redraws the growing end of a stroke, reaching to the pen itself.
func show_live(id: int, tip: Vector3, width: float) -> void:
	var s: Stroke = _strokes.get(id)
	if s == null or s.done or s.tube.rings == 0:
		return
	while s.tube.rings - s.piece_start > LIVE_RINGS:
		_fill(_live_node(s).mesh, s, s.piece_start, s.piece_start + LIVE_RINGS + 1)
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
	_upload(_live_node(s).mesh, verts, normals, _paint(s, verts.size()))


func end(id: int) -> void:
	var s: Stroke = _strokes.get(id)
	if s == null or s.done:
		return
	s.done = true
	s.tube.finish()
	_drop_live(s)
	_bake(s)


## Takes a group out of the drawing. give() puts it back.
func take(group: int) -> Array[Stroke]:
	var out: Array[Stroke] = []
	for id in _group_ids(group):
		out.append(_strokes[id])
		_drop_live(_strokes[id])
		_unbake(id)
		_strokes.erase(id)
		_order.erase(id)
	return out


func take_all() -> Array[Stroke]:
	var out: Array[Stroke] = []
	for id in _order:
		if _strokes[id].done:
			out.append(_strokes[id])
	clear()
	return out


func give(strokes: Array) -> void:
	for s: Stroke in strokes:
		_strokes[s.id] = s
		_order.append(s.id)
		_bake(s)


## Hides a group's strokes while they're carried. land() puts them down again.
func lift(group: int) -> void:
	for id in _group_ids(group):
		_unbake(id)
	_lifted[group] = true


func land(group: int, by: Transform3D) -> void:
	_lifted.erase(group)
	for id in _group_ids(group):
		_shift(_strokes[id], by)
		_bake(_strokes[id])


func move(group: int, by: Transform3D) -> void:
	lift(group)
	land(group, by)


## The group of the line closest to a point, or -1 if none is within reach.
func near(point: Vector3, reach: float) -> int:
	var best := -1
	var closest := reach
	for id in _order:
		var s: Stroke = _strokes[id]
		if not s.done or not s.box.grow(reach).has_point(point) or _lifted.has(s.group):
			continue
		var before := Vector3.INF
		for i in range(0, s.wire.size(), 4):
			var p := Vector3(s.wire[i], s.wire[i + 1], s.wire[i + 2]) / 10000.0
			var on := p if before == Vector3.INF else Geometry3D.get_closest_point_to_segment(point, before, p)
			before = p
			if on.distance_to(point) < closest:
				closest = on.distance_to(point)
				near_point = on
				best = s.group
	return best


## Keeps the ink from covering a panel, by leaving out what's in front of it. Pass
## null when the panel closes.
func part_for(panel: Node3D, half_size := Vector2.ZERO) -> void:
	var parted: ShaderMaterial = null
	if panel:
		parted = preload("res://shaders/ink_parted.tres")
		parted.set_shader_parameter("to_panel", Projection(panel.global_transform.affine_inverse()))
		parted.set_shader_parameter("half_size", half_size)
	for b in _batches:
		b.node.material_override = parted


## True if any of a group's lines has this color.
func has_color(group: int, color: String) -> bool:
	return _group_ids(group).any(func(id: int) -> bool: return _strokes[id].color == color)


## One mesh with all of a group's lines, for painting in one color.
func mesh_of(group: int) -> ArrayMesh:
	var verts := PackedVector3Array()
	var normals := PackedVector3Array()
	for id in _group_ids(group):
		verts.append_array(_strokes[id].tube.verts)
		normals.append_array(_strokes[id].tube.normals)
	var out := ArrayMesh.new()
	if not verts.is_empty():
		_upload(out, verts, normals)
	return out


## The middle of the latest stroke, or INF if nothing is drawn.
func latest_spot() -> Vector3:
	return Vector3.INF if _order.is_empty() else _strokes[_order.back()].box.get_center()


func clear() -> void:
	for id in _strokes:
		_drop_live(_strokes[id])
	for b in _batches:
		b.node.queue_free()
	_batches.clear()
	_strokes.clear()
	_order.clear()
	_lifted.clear()


func is_empty() -> bool:
	return _order.is_empty()


## Finished strokes in drawing order, as [id, group, points in network format, color].
func finished() -> Array:
	var out := []
	for id in _order:
		var s: Stroke = _strokes[id]
		if s.done:
			out.append([s.id, s.group, s.wire, s.color])
	return out


func ids() -> Array[int]:
	return _order


func _group_ids(group: int) -> Array[int]:
	var out: Array[int] = []
	for id in _order:
		if _strokes[id].group == group:
			out.append(id)
	return out


## Moves a finished stroke. The mesh arrays are moved by native code, which is much
## faster than building the tube again.
func _shift(s: Stroke, by: Transform3D) -> void:
	s.tube.verts = by * s.tube.verts
	s.tube.normals = Transform3D(by.basis, Vector3.ZERO) * s.tube.normals
	s.box = by * s.box
	for i in range(0, s.wire.size(), 4):
		var p := by.basis * Vector3(s.wire[i], s.wire[i + 1], s.wire[i + 2]) + by.origin * 10000.0
		s.wire[i] = roundi(p.x)
		s.wire[i + 1] = roundi(p.y)
		s.wire[i + 2] = roundi(p.z)


func _unbake(id: int) -> void:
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
	var colors := PackedColorArray()
	for id in b.ids:
		var tube: InkTube = _strokes[id].tube
		verts.append_array(tube.verts)
		normals.append_array(tube.normals)
		colors.append_array(_paint(_strokes[id], tube.verts.size()))
	b.rings = verts.size() / InkTube.SIDES
	_upload(b.mesh, verts, normals, colors)


func _new_node(mesh: ArrayMesh) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(node)
	return node


func _fill(mesh: ArrayMesh, s: Stroke, from: int, to: int) -> void:
	var a := from * InkTube.SIDES
	var b := to * InkTube.SIDES
	_upload(mesh, s.tube.verts.slice(a, b), s.tube.normals.slice(a, b), _paint(s, b - a))


## The number of a stroke's color, for each corner. See shaders/ink.gdshader.
func _paint(s: Stroke, corners: int) -> PackedColorArray:
	var out := PackedColorArray()
	out.resize(corners)
	out.fill(Color8(Tints.stroke_index(s.color), 0, 0))
	return out


func _upload(mesh: ArrayMesh, verts: PackedVector3Array, normals: PackedVector3Array, colors := PackedColorArray()) -> void:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = normals
	if not colors.is_empty():
		arrays[Mesh.ARRAY_COLOR] = colors
	arrays[Mesh.ARRAY_INDEX] = InkTube.indices(verts.size() / InkTube.SIDES)
	mesh.clear_surfaces()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	mesh.surface_set_material(0, _material)
