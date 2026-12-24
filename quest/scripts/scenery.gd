class_name Scenery
extends MeshInstance3D
## The white background scene. tools/make-scenes.mjs builds the files, and the
## phones show the same ones. "room" is the real room, seen through the headset's
## cameras. The headset adds it behind our picture, so the app never receives it.

const NAMES: Array[String] = ["blank", "park", "city", "office", "home", "room"]
const TITLES := {"blank": "Blank", "park": "Park", "city": "City", "office": "Office", "home": "Home", "room": "My room"}
const ROOMS := {"office": Vector2(5.9, 4.9), "home": Vector2(4.9, 4.4)}  # half sizes, inside the walls

static var see_through := false  # whether this headset can show the real room

var current := "blank"


func _init() -> void:
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var material := ShaderMaterial.new()
	material.shader = preload("res://shaders/scenery.gdshader")
	material_override = material


static func can_show_room() -> bool:
	return see_through


## The scenes to choose from on this headset.
static func offered() -> Array[String]:
	return NAMES.filter(func(s: String) -> bool: return s != "room" or can_show_room())


func change(to: String) -> void:
	if to == current or not to in offered():
		return
	current = to
	mesh = null
	if not to in ["blank", "room"]:
		mesh = _load("res://scenes/%s.bin" % to)


## How far the player may go, or zero for an open space.
func room() -> Vector2:
	return ROOMS.get(current, Vector2.ZERO)


static func _load(path: String) -> ArrayMesh:
	var data := FileAccess.get_file_as_bytes(path)
	var count := data.size() / 6
	var verts := PackedVector3Array()
	var normals := PackedVector3Array()
	verts.resize(count)
	normals.resize(count)
	for i in range(0, count, 3):
		var o := i * 6
		var a := Vector3(data.decode_s16(o), data.decode_s16(o + 2), data.decode_s16(o + 4)) * 0.002
		var b := Vector3(data.decode_s16(o + 6), data.decode_s16(o + 8), data.decode_s16(o + 10)) * 0.002
		var c := Vector3(data.decode_s16(o + 12), data.decode_s16(o + 14), data.decode_s16(o + 16)) * 0.002
		var n := (b - a).cross(c - a).normalized()
		# Godot's front faces run clockwise; the file's run the other way.
		verts[i] = a
		verts[i + 1] = c
		verts[i + 2] = b
		normals[i] = n
		normals[i + 1] = n
		normals[i + 2] = n
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = normals
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return out
