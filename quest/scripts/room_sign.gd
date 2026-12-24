class_name RoomSign
extends Floater
## A small sign overhead, while doodling alone, that says a room is open. It can't be
## pressed, so that it never gets in the way of drawing; the pad has the button.

const SIZE := Vector2(0.44, 0.1)
const GREEN := Color("#14702e")

var wanted := false  # there's a room to tell about

var _title := Label3D.new()


func _init() -> void:
	distance = 1.25
	height = 0.42
	visible = false
	for def in [[SIZE + Vector2.ONE * 0.006, Color(0.04, 0.04, 0.04), -0.002], [SIZE, Color.WHITE, 0.0]]:
		var card := MeshInstance3D.new()
		var quad := QuadMesh.new()
		quad.size = def[0]
		card.mesh = quad
		var material := ShaderMaterial.new()
		material.shader = preload("res://shaders/button.gdshader")
		material.set_shader_parameter("size", quad.size)
		material.set_shader_parameter("fill", def[1])
		card.material_override = material
		card.position.z = def[2]
		add_child(card)
	var door := MeshInstance3D.new()
	door.mesh = _door()
	var ink := StandardMaterial3D.new()
	ink.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	ink.cull_mode = BaseMaterial3D.CULL_DISABLED
	ink.albedo_color = GREEN
	door.material_override = ink
	door.position = Vector3(-0.178, 0, 0.0015)
	add_child(door)
	var hint := Label3D.new()
	for def in [[_title, 56, 0.018, Color(0.04, 0.04, 0.04)], [hint, 38, -0.022, Color(0.36, 0.36, 0.39)]]:
		def[0].font_size = def[1]
		def[0].pixel_size = 0.0005
		def[0].outline_size = 0
		def[0].horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
		def[0].position = Vector3(-0.135, def[2], 0.0015)
		def[0].modulate = def[3]
		add_child(def[0])
	hint.text = "Hold grip to go there"


## Returns true if there was none before.
func show_rooms(rooms: Array) -> bool:
	var before := wanted
	wanted = not rooms.is_empty()
	if wanted:
		_title.text = "%s is open" % title_of(rooms[0].name) if rooms.size() == 1 else "%d rooms are open" % rooms.size()
		_title.pixel_size = 0.0005 * minf(1.0, 23.0 / _title.text.length())
	return wanted and not before


## Shows it unless something else is there, such as a message.
func update(free: bool, cam: Transform3D, delta: float) -> void:
	if (wanted and free) != visible:
		visible = not visible
		reset()
	if visible:
		follow(cam, delta)


func text() -> String:
	return _title.text


static func title_of(host: String) -> String:
	return host + ("’ room" if host.ends_with("s") else "’s room")


## A door standing open in its frame.
static func _door() -> ArrayMesh:
	var v := PackedVector3Array()
	for q: Array in [
		[Vector2(-0.018, 0.030), Vector2(0.018, 0.030), Vector2(0.018, 0.026), Vector2(-0.018, 0.026)],
		[Vector2(-0.018, 0.030), Vector2(-0.014, 0.030), Vector2(-0.014, -0.026), Vector2(-0.018, -0.026)],
		[Vector2(0.014, 0.030), Vector2(0.018, 0.030), Vector2(0.018, -0.026), Vector2(0.014, -0.026)],
		[Vector2(-0.026, -0.022), Vector2(-0.014, -0.022), Vector2(-0.014, -0.026), Vector2(-0.026, -0.026)],
		[Vector2(0.014, -0.022), Vector2(0.026, -0.022), Vector2(0.026, -0.026), Vector2(0.014, -0.026)],
		[Vector2(-0.014, 0.026), Vector2(0.004, 0.019), Vector2(0.004, -0.033), Vector2(-0.014, -0.026)],
	]:
		for i in [0, 1, 2, 0, 2, 3]:
			v.append(Vector3(q[i].x, q[i].y, 0))
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = v
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return out
