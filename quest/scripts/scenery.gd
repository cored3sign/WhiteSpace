class_name Scenery
extends MeshInstance3D
## The white background scene. tools/make-scenes.mjs builds the files, and the
## phones show the same ones. "room" is the real room, seen through the headset's
## cameras. The headset adds it behind our picture, so the app never receives it.

const NAMES: Array[String] = ["blank", "park", "city", "office", "home", "room"]
const TITLES := {"blank": "Blank", "park": "Park", "city": "City", "office": "Office", "home": "Home", "room": "My room"}
const LOOKS := 5  # versions of each scene, see LOOKS in server/rooms.js
const HEADER := 20

static var see_through := false  # whether this headset can show the real room
static var _last := {}  # scene -> the version shown last

var current := "blank"
var material := ShaderMaterial.new()
var _shadows := ShaderMaterial.new()
var look := 1
var _room := Vector2.ZERO
var _task := -1  # the file being read, on another thread
var _arrays: Array


func _init() -> void:
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	material.shader = preload("res://shaders/scenery.gdshader")
	_shadows.shader = preload("res://shaders/scenery_shadow.gdshader")
	_shadows.render_priority = Material.RENDER_PRIORITY_MIN  # before menus and labels
	set_process(false)


func _exit_tree() -> void:
	_drop_task()


static func can_show_room() -> bool:
	return see_through


## The scenes to choose from on this headset.
static func offered() -> Array[String]:
	return NAMES.filter(func(s: String) -> bool: return s != "room" or can_show_room())


## Shows a scene, in another version than last time. `which` asks for a certain one.
func change(to: String, which := 0) -> void:
	if not to in offered():
		return
	_drop_task()
	current = to
	look = 1
	_room = Vector2.ZERO
	if to in ["blank", "room"]:
		mesh = null
		return
	look = which if which > 0 else _another(to)
	_last[to] = look
	var data := FileAccess.get_file_as_bytes("res://scenes/%s-%d.bin" % [to, look])
	_room = Vector2(data.decode_u16(16), data.decode_u16(18)) * 0.002
	# Unpacking takes a moment. The old scene stays until the new one is ready.
	_task = WorkerThreadPool.add_task(func() -> void: _arrays = _unpack(data))
	set_process(true)


static func _another(scene: String) -> int:
	var others := range(1, LOOKS + 1).filter(func(n: int) -> bool: return n != _last.get(scene, 0))
	return others.pick_random()


func is_loading() -> bool:
	return _task != -1


func _process(_delta: float) -> void:
	if _task != -1 and WorkerThreadPool.is_task_completed(_task):
		finish()


## Shows the new scene, waiting for it if it isn't ready.
func finish() -> void:
	if _task == -1:
		return
	_drop_task()
	var out := ArrayMesh.new()
	for i in 2:
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, _arrays[i])
		out.surface_set_material(i, [material, _shadows][i])
	mesh = out
	_arrays = []


func _drop_task() -> void:
	if _task != -1:
		WorkerThreadPool.wait_for_task_completion(_task)
	_task = -1
	set_process(false)


## How far the player may go, or zero for an open space.
func room() -> Vector2:
	return _room


## The solid things, and the shadows under them.
static func _unpack(data: PackedByteArray) -> Array:
	var count := data.decode_u32(0)
	var verts := PackedVector3Array()
	var normals := PackedVector3Array()
	var tones := PackedColorArray()
	var index := PackedInt32Array()
	verts.resize(count)
	normals.resize(count)
	tones.resize(count)
	index.resize(data.decode_u32(8))
	var o := HEADER
	for i in count:
		verts[i] = Vector3(data.decode_s16(o), data.decode_s16(o + 2), data.decode_s16(o + 4)) * 0.002
		o += 6
	for i in count:
		var n := Vector3(data.decode_s8(o), data.decode_s8(o + 1), data.decode_s8(o + 2))
		var mark := n == Vector3.ZERO  # on the floor, in the color of the space
		normals[i] = Vector3.UP if mark else n.normalized()
		tones[i] = Color(data.decode_s8(o + 3) / 127.0, 1.0 if mark else 0.0, 0.0)
		o += 4
	# Godot's front faces run clockwise; the file's run the other way.
	for i in range(0, index.size(), 3):
		index[i] = data.decode_u16(o)
		index[i + 1] = data.decode_u16(o + 4)
		index[i + 2] = data.decode_u16(o + 2)
		o += 6
	# The shadows come last, with corners of their own.
	var split := data.decode_u32(4)
	var solid := data.decode_u32(12)
	var shadow_index := index.slice(solid)
	for i in shadow_index.size():
		shadow_index[i] -= split
	return [
		_surface(verts.slice(0, split), normals.slice(0, split), tones.slice(0, split), index.slice(0, solid)),
		_surface(verts.slice(split), normals.slice(split), tones.slice(split), shadow_index),
	]


static func _surface(verts: PackedVector3Array, normals: PackedVector3Array, tones: PackedColorArray, index: PackedInt32Array) -> Array:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_COLOR] = tones
	arrays[Mesh.ARRAY_INDEX] = index
	return arrays
