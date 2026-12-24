class_name DrawingHistory
extends RefCounted
## Undo and redo. It changes the drawing and tells the server, which only sees
## plain edits and keeps no history of its own.

const LIMIT := 300

var _canvas: StrokeCanvas
var _link: RelayLink
var _done: Array[Dictionary] = []
var _undone: Array[Dictionary] = []


func _init(canvas: StrokeCanvas, link: RelayLink) -> void:
	_canvas = canvas
	_link = link


func forget() -> void:
	_done.clear()
	_undone.clear()


func added(group: int) -> void:
	_push({"did": "add", "group": group})


func moved(group: int, by: Transform3D) -> void:
	_push({"did": "move", "group": group, "by": by})


## Deletes one stroke or clue shape.
func remove(group: int) -> void:
	_push({"did": "remove", "strokes": _canvas.take(group), "group": group})
	_link.send({"t": "remove", "g": group})


func clear() -> void:
	if _canvas.is_empty():
		return
	_push({"did": "clear", "strokes": _canvas.take_all()})
	_link.send({"t": "clear"})


func undo() -> bool:
	if _done.is_empty():
		return false
	var e: Dictionary = _done.pop_back()
	match e.did:
		"add":
			e.strokes = _canvas.take(e.group)
			_link.send({"t": "remove", "g": e.group})
		"move": _move(e.group, e.by.affine_inverse())
		"clear", "remove": _give(e.strokes)
	_undone.append(e)
	return true


func redo() -> bool:
	if _undone.is_empty():
		return false
	var e: Dictionary = _undone.pop_back()
	match e.did:
		"add": _give(e.strokes)
		"move": _move(e.group, e.by)
		"remove":
			_canvas.take(e.group)
			_link.send({"t": "remove", "g": e.group})
		"clear":
			_canvas.take_all()
			_link.send({"t": "clear"})
	_done.append(e)
	return true


## A move as a message. The numbers are rounded, so use rounded() on this side too.
static func message(kind: String, group: int, by: Transform3D) -> Dictionary:
	var q := by.basis.get_rotation_quaternion()
	return {"t": kind, "g": group, "p": [by.origin.x, by.origin.y, by.origin.z], "q": [q.x, q.y, q.z, q.w]}


static func rounded(by: Transform3D) -> Transform3D:
	var q := by.basis.get_rotation_quaternion()
	q = Quaternion(snappedf(q.x, 0.00001), snappedf(q.y, 0.00001), snappedf(q.z, 0.00001), snappedf(q.w, 0.00001)).normalized()
	return Transform3D(Basis(q), by.origin.snappedf(0.0001))


func _push(entry: Dictionary) -> void:
	_undone.clear()
	_done.append(entry)
	if _done.size() > LIMIT:
		_done.pop_front()


func _move(group: int, by: Transform3D) -> void:
	_canvas.move(group, by)
	_link.send(message("move", group, by))


func _give(strokes: Array) -> void:
	_canvas.give(strokes)
	for s: StrokeCanvas.Stroke in strokes:
		_link.send_stroke(s.id, s.group, s.wire, s.color)
