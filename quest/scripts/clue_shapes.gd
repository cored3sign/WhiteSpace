class_name ClueShapes
## The ready-made clue shapes, as pen paths. They're sent as ordinary strokes, so
## phones need nothing special to show them.

const SIZE := 0.24  # metres across
const WIDTH := 0.62
const NAMES: Array[String] = ["ear", "movie", "book", "arrow", "song", "plus"]
const HINTS := {
	"ear": "Sounds like", "movie": "Movie", "book": "Book",
	"arrow": "This one", "song": "Song", "plus": "Plus",
}
const STEP := 0.035


## The lines of a shape, in a box from -0.5 to 0.5, facing the viewer.
static func paths(shape: String) -> Array[PackedVector2Array]:
	match shape:
		"ear":
			return [
				_soft([-0.12, -0.33, -0.05, -0.47, 0.08, -0.45, 0.14, -0.28, 0.25, -0.12, 0.34, 0.08, 0.34, 0.3, 0.2, 0.46, 0.0, 0.51, -0.2, 0.43, -0.31, 0.25, -0.29, 0.04]),
				_soft([-0.15, 0.1, -0.15, 0.27, 0.0, 0.35, 0.16, 0.28, 0.2, 0.12, 0.1, -0.02, -0.01, -0.07, 0.04, -0.2, -0.04, -0.27]),
			]
		"movie":
			return [
				_sharp([-0.45, 0.08, 0.15, 0.08, 0.15, -0.34, -0.45, -0.34, -0.45, 0.08]),
				_sharp([0.15, -0.08, 0.46, 0.06, 0.46, -0.32, 0.15, -0.18]),
				_circle(-0.3, 0.24, 0.15),
				_circle(0.02, 0.24, 0.15),
			]
		"book":
			return [
				_sharp([0.0, 0.24, 0.0, -0.28]),
				_page(-1.0),
				_page(1.0),
				_sharp([-0.36, 0.1, -0.12, 0.1]), _sharp([-0.36, -0.04, -0.12, -0.04]),
				_sharp([0.12, 0.1, 0.36, 0.1]), _sharp([0.12, -0.04, 0.36, -0.04]),
			]
		"arrow":
			return [_sharp([-0.48, 0.0, 0.46, 0.0]), _sharp([0.2, 0.26, 0.48, 0.0, 0.2, -0.26])]
		"song":
			return [
				_sharp([-0.2, -0.32, -0.2, 0.36, 0.34, 0.48, 0.34, -0.2]),
				_sharp([-0.2, 0.22, 0.34, 0.34]),
				_blob(-0.31, -0.34),
				_blob(0.23, -0.22),
			]
		_:
			return [_sharp([-0.42, 0.0, 0.42, 0.0]), _sharp([0.0, 0.42, 0.0, -0.42])]


## A shape placed in space, as one list of points per line in the network format.
static func wire(shape: String, at: Transform3D, size := SIZE) -> Array[PackedInt32Array]:
	var out: Array[PackedInt32Array] = []
	for path in paths(shape):
		var w := PackedInt32Array()
		for p in path:
			w.append_array(StrokeCanvas.to_wire(at * Vector3(p.x * size, p.y * size, 0.0), WIDTH))
		out.append(w)
	return out


## A shape as a mesh, for the menu and the preview at the pen tip.
static func mesh(shape: String, size: float, radius: float) -> ArrayMesh:
	var verts := PackedVector3Array()
	var normals := PackedVector3Array()
	for path in paths(shape):
		var tube := InkTube.new()
		for p in path:
			tube.add(Vector3(p.x * size, p.y * size, 0.0), radius)
		tube.finish()
		verts.append_array(tube.verts)
		normals.append_array(tube.normals)
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_INDEX] = InkTube.indices(verts.size() / InkTube.SIDES)
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return out


static func _points(flat: Array) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in range(0, flat.size(), 2):
		out.append(Vector2(flat[i], flat[i + 1]))
	return out


static func _soft(flat: Array) -> PackedVector2Array:
	return _points(flat)


## Straight lines with sharp corners: a repeated point keeps its corner. Points are
## added along the way so the ends taper evenly.
static func _sharp(flat: Array) -> PackedVector2Array:
	var pts := _points(flat)
	var out := PackedVector2Array([pts[0]])
	for i in range(1, pts.size()):
		var n := maxi(ceili(pts[i - 1].distance_to(pts[i]) / STEP), 1)
		for k in range(1, n + 1):
			out.append(pts[i - 1].lerp(pts[i], float(k) / n))
		if i < pts.size() - 1:
			out.append(pts[i])
	return out


static func _circle(x: float, y: float, r: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in 19:
		out.append(Vector2(x, y) + Vector2.from_angle(-PI / 2.0 + i * TAU / 16.0) * r)
	return out


## A filled note head, drawn as a tight spiral.
static func _blob(x: float, y: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in 34:
		var p := Vector2.from_angle(i * TAU / 11.0) * (0.02 + 0.095 * i / 33.0)
		out.append(Vector2(x, y) + Vector2(p.x * 1.15, p.y * 0.8).rotated(0.35))
	return out


static func _page(side: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in 9:
		var t := i / 8.0
		out.append(Vector2(side * 0.47 * t, 0.24 + 0.09 * sin(t * PI)))
	var corner := out[-1]
	out.append(corner)
	for i in range(1, 9):
		out.append(corner + Vector2(0.0, -0.52 * i / 8.0))
	out.append(out[-1])
	for i in range(1, 9):
		var t := 1.0 - i / 8.0
		out.append(Vector2(side * 0.47 * t, -0.28 + 0.09 * sin(t * PI)))
	return out
