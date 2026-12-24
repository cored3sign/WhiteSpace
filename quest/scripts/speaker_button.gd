class_name SpeakerButton
extends RayButton
## Turns every sound on or off. The choice is kept on the headset.

static var path := "user://sound.cfg"  # tests use another file
static var on := true

var _icon := MeshInstance3D.new()
var _ink := StandardMaterial3D.new()


static func restore() -> void:
	var file := ConfigFile.new()
	_apply(file.get_value("sound", "on", true) == true if file.load(path) == OK else true)


static func turn(to: bool) -> void:
	_apply(to)
	var file := ConfigFile.new()
	file.set_value("sound", "on", on)
	file.save(path)


static func _apply(to: bool) -> void:
	on = to
	AudioServer.set_bus_mute(0, not on)
	for b in RayButton.all:
		if b is SpeakerButton:
			b.show_state()


func build() -> SpeakerButton:
	setup("", "sound", 0.058, false, 0.046)
	_ink.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_ink.cull_mode = BaseMaterial3D.CULL_DISABLED
	_icon.material_override = _ink
	_icon.position.z = 0.0015
	add_child(_icon)
	pressed.connect(func(_v: String) -> void: turn(not on))
	hover(false)
	return self


func _ready() -> void:
	show_state()


func show_state() -> void:
	_icon.mesh = _drawing(on)


func hover(over: bool) -> void:
	super(over)
	_ink.albedo_color = Color.WHITE if over else Color(0.05, 0.05, 0.05)


## A speaker with two sound waves, or with a cross when it's off.
static func _drawing(loud: bool) -> ArrayMesh:
	var v := PackedVector2Array()
	_quad(v, Vector2(-0.0165, 0.0048), Vector2(-0.0100, 0.0048), Vector2(-0.0100, -0.0048), Vector2(-0.0165, -0.0048))
	_quad(v, Vector2(-0.0100, 0.0048), Vector2(-0.0015, 0.0118), Vector2(-0.0015, -0.0118), Vector2(-0.0100, -0.0048))
	if loud:
		for r: float in [0.0068, 0.0128]:
			for i in 10:
				var a := deg_to_rad(-48.0 + i * 9.6)
				var b := deg_to_rad(-48.0 + (i + 1) * 9.6)
				var at := Vector2(0.0008, 0)
				_quad(v, at + Vector2.from_angle(a) * r, at + Vector2.from_angle(b) * r, at + Vector2.from_angle(b) * (r + 0.0024), at + Vector2.from_angle(a) * (r + 0.0024))
	else:
		for way: float in [1.0, -1.0]:
			var along := Vector2(1, way).normalized() * 0.0072
			var side := along.orthogonal().normalized() * 0.0013
			var at := Vector2(0.0095, 0)
			_quad(v, at - along - side, at - along + side, at + along + side, at + along - side)
	var points := PackedVector3Array()
	for p in v:
		points.append(Vector3(p.x, p.y, 0))
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = points
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return out


static func _quad(to: PackedVector2Array, a: Vector2, b: Vector2, c: Vector2, d: Vector2) -> void:
	to.append_array([a, b, c, a, c, d])
