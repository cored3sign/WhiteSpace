class_name Pad
extends Node3D
## The floating pad. Hold grip away from any stroke and it opens in front of the player,
## staying put until grip is let go. It has the game controls, and the clue shapes.

signal asked(action: String)  # for the game, see server/game.js
signal scene_chosen(scene: String)
signal tint_chosen(tint: String)
signal stroke_chosen(stroke: String)
signal shape_chosen(shape: String)
signal leaving
signal menu_wanted  # from doodling alone, back to the first menu
signal card_wanted  # show the word card

const SIZE := Vector2(0.5, 0.36)
const COLORS := ["0b6e5a", "8a3fb0", "b8471b", "1f5fa8", "a32a55", "5a6b12", "6a4bd1", "8a5a00"]  # as in web/people.js

var hand: Hand  # the one holding it open

var _speaker := SpeakerButton.new()
var _pages := {}  # name -> Node3D
var _buttons := {}
var _faces: Array[MeshInstance3D] = []
var _watching := Label3D.new()
var _clock := Label3D.new()
var _question := Label3D.new()
var _question_for := ""
var _playing := false
var _alone := false


func _ready() -> void:
	visible = false
	add_child(RayButton.backing(SIZE, Vector2.ZERO))
	for page in ["main", "scene", "tint", "stroke", "ask"]:
		_pages[page] = Node3D.new()
		add_child(_pages[page])

	# Who's watching, and the clock
	for i in 3:
		var face := MeshInstance3D.new()
		var quad := QuadMesh.new()
		quad.size = Vector2.ONE * 0.036
		face.mesh = quad
		var material := ShaderMaterial.new()
		material.shader = preload("res://shaders/button.gdshader")
		material.set_shader_parameter("size", quad.size)
		material.set_shader_parameter("radius", 0.018)
		face.material_override = material
		face.position = Vector3(-0.215 + i * 0.042, 0.143, 0)
		var letter := _label(48, 0.00045)
		letter.name = "Letter"
		letter.modulate = Color.WHITE
		letter.position.z = 0.001
		face.add_child(letter)
		_pages.main.add_child(face)
		_faces.append(face)
	for def in [[_watching, -0.235, HORIZONTAL_ALIGNMENT_LEFT, 52], [_clock, 0.235, HORIZONTAL_ALIGNMENT_RIGHT, 72]]:
		_label(def[3], 0.00045, def[0])
		def[0].horizontal_alignment = def[2]
		def[0].position = Vector3(def[1], 0.143, 0)
		_pages.main.add_child(def[0])

	_speaker.build().position = Vector3(0.085, 0.143, 0)
	_pages.main.add_child(_speaker)

	# The game
	_button("main", "new", "New clue", Vector2(-0.18, 0.085), 0.115, true)
	_button("main", "scene", "Scene", Vector2(-0.06, 0.085), 0.115)
	_button("main", "tint", "Space", Vector2(0.06, 0.085), 0.115)
	_button("main", "stroke", "Stroke", Vector2(0.18, 0.085), 0.115)
	_button("main", "won", "They got it!", Vector2(-0.1, 0.02), 0.27, true)
	_button("main", "leave", "Leave room", Vector2(0.14, 0.02), 0.19)
	_button("main", "menu", "", Vector2(0, 0.02), 0.355)
	show_alone(false)

	# Clue shapes
	var line := MeshInstance3D.new()
	var bar := QuadMesh.new()
	bar.size = Vector2(0.47, 0.002)
	line.mesh = bar
	line.material_override = _flat(Color(0.8, 0.8, 0.82))
	line.position = Vector3(0, -0.025, 0)
	_pages.main.add_child(line)
	var black := ShaderMaterial.new()  # the pad is white whatever the color of the space
	black.shader = preload("res://shaders/ink.gdshader")
	for i in ClueShapes.NAMES.size():
		var shape := ClueShapes.NAMES[i]
		var x := -0.2 + i * 0.08
		var b := _button("main", shape, "", Vector2(x, -0.085), 0.074, false, 0.074)
		var icon := MeshInstance3D.new()
		icon.mesh = ClueShapes.mesh(shape, 0.046, 0.0012)
		icon.material_override = black
		icon.position.z = 0.004
		b.add_child(icon)
		b.note = i
		var hint := _label(34, 0.00036)
		hint.text = ClueShapes.HINTS[shape]
		hint.modulate = Color(0.36, 0.36, 0.39)
		hint.position = Vector3(x, -0.14, 0)
		_pages.main.add_child(hint)

	var scenes := Scenery.offered()
	for i in scenes.size():
		_button("scene", "scene:" + scenes[i], Scenery.TITLES[scenes[i]], Vector2(-0.155 + i % 3 * 0.155, 0.075 - i / 3 * 0.075), 0.145).note = i
	var tints := Tints.ALL.keys()
	for i in tints.size():
		var t: Dictionary = Tints.ALL[tints[i]]
		var b := _button("tint", "tint:" + tints[i], t.title, Vector2(-0.17 + i % 4 * 0.1133, 0.075 - i / 4 * 0.075), 0.105)
		b.note = i
		b.paint(t.space if tints[i] != "white" else Color(0.96, 0.96, 0.96), t.ink)
	var strokes := [""] + Tints.STROKES.keys()
	for i in strokes.size():
		_button("stroke", "stroke:" + strokes[i], "", Vector2(-0.17 + i % 4 * 0.1133, 0.075 - i / 4 * 0.075), 0.105).note = i
	for page in ["scene", "tint", "stroke"]:
		var title := _label(64, 0.0005)
		title.text = {"scene": "Scene", "tint": "Space color", "stroke": "Stroke color"}[page]
		title.position.y = 0.143
		_pages[page].add_child(title)
		_button(page, "back:" + page, "Back", Vector2(0, -0.125), 0.15)

	_label(68, 0.0005, _question)
	_question.position.y = 0.06
	_pages.ask.add_child(_question)
	_button("ask", "yes", "", Vector2(-0.1, -0.03), 0.18, true)
	_button("ask", "no", "", Vector2(0.1, -0.03), 0.18)
	_show("main")


func speaker() -> SpeakerButton:
	return _speaker


func button(which: String) -> RayButton:
	return _buttons[which]


## Opens in the line of sight, within arm's reach.
func open(by: Hand, cam: Transform3D) -> void:
	hand = by
	var ahead := -cam.basis.z
	var flat := Vector2(ahead.x, ahead.z)
	if flat.length() < 0.2:
		flat = Vector2(cam.basis.y.x, cam.basis.y.z)  # looking straight up or down
	flat = flat.normalized()
	var pitch := clampf(asin(clampf(ahead.y, -1.0, 1.0)), deg_to_rad(-35.0), deg_to_rad(15.0))
	var at := cam.origin + Vector3(flat.x * cos(pitch), sin(pitch), flat.y * cos(pitch)) * 0.47 + Vector3.DOWN * 0.04
	global_transform = Transform3D(Basis.looking_at(at - cam.origin), at)
	_show("main")
	visible = true


func close() -> void:
	visible = false
	hand = null


func mark(scene: String, tint: String, stroke: String) -> void:
	for s in Scenery.offered():
		_buttons["scene:" + s].set_strong(s == scene)
	for t in Tints.ALL:
		_buttons["tint:" + t].say(("• " if t == tint else "") + Tints.ALL[t].title)
	var space: Color = Tints.ALL[tint].space
	for s in [""] + Tints.STROKES.keys():  # painted as they'll look in this space
		_buttons["stroke:" + s].paint(Tints.ink_of(tint, s), space)
		_buttons["stroke:" + s].say(("• " if s == stroke else "") + (Tints.STROKES[s].title if s != "" else "Auto"))


## Doodling without a room: no game, and a way to the rooms instead.
func show_alone(alone: bool, rooms := []) -> void:
	_alone = alone
	_buttons.new.visible = not alone
	_buttons.leave.visible = not alone
	_buttons.won.visible = _playing and not alone
	_buttons.menu.visible = alone
	_buttons.menu.say("Main menu" if rooms.is_empty() else "Join a room")
	_buttons.menu.set_strong(not rooms.is_empty())
	var x := -0.12 if alone else -0.06
	for which in ["scene", "tint", "stroke"]:
		_buttons[which].position.x = x
		x += 0.12
	if alone:
		show_people([])


func show_people(names: Array) -> void:
	for i in 3:
		_faces[i].visible = names.size() <= 3 and i < names.size()
		if _faces[i].visible:
			var face := badge(names[i])
			(_faces[i].material_override as ShaderMaterial).set_shader_parameter("fill", face[1])
			_faces[i].get_node("Letter").text = face[0]
	_watching.text = "" if _alone else "Nobody is watching yet" if names.is_empty() else "%d watching" % names.size() if names.size() > 3 else ""


## A letter and a color for a name, the same as on the phones.
static func badge(who: String) -> Array:
	var n := 0
	for c in who:
		n = (n * 31 + c.unicode_at(0)) & 0xFFFFFFFF
	return [who.strip_edges().left(1).to_upper(), Color(COLORS[n % COLORS.size()])]


func show_round(playing: bool) -> void:
	_playing = playing
	_buttons.won.visible = playing
	_clock.visible = playing
	if not playing and _question_for == "skip" and _pages.ask.visible:
		_show("main")


func show_clock(text: String) -> void:
	_clock.text = text


func _show(page: String) -> void:
	for p in _pages:
		_pages[p].visible = p == page


func _ask(what: String, question: String, yes: String, no: String) -> void:
	_question_for = what
	_question.text = question
	_buttons.yes.say(yes)
	_buttons.no.say(no)
	_show("ask")


func _press(action: String) -> void:
	var parts := action.split(":")
	match parts[0]:
		"new":
			if _playing:
				_ask("skip", "Skip this word?", "Skip it", "Keep going")
			else:
				asked.emit("new")
				card_wanted.emit()
		"won": asked.emit("won")
		"menu": menu_wanted.emit()
		"leave": _ask("leave", "Leave this room?", "Leave", "Stay")
		"yes":
			if _question_for == "leave":
				leaving.emit()
			else:
				asked.emit("skip")
		"no", "back": _show("main")
		"scene":
			if parts.size() == 1:
				_show("scene")
			else:
				scene_chosen.emit(parts[1])
		"tint":
			if parts.size() == 1:
				_show("tint")
			else:
				tint_chosen.emit(parts[1])
		"stroke":
			if parts.size() == 1:
				_show("stroke")
			else:
				stroke_chosen.emit(parts[1])
		_: shape_chosen.emit(action)


func _button(page: String, value: String, text: String, at: Vector2, width: float, strong := false, height := 0.055) -> RayButton:
	var b := RayButton.new().setup(text, value, width, strong, height)
	b.position = Vector3(at.x, at.y, 0)
	b.pressed.connect(_press)
	_pages[page].add_child(b)
	_buttons[value] = b
	return b


static func _label(font_size: int, pixel: float, label := Label3D.new()) -> Label3D:
	label.font_size = font_size
	label.pixel_size = pixel
	label.outline_size = 0
	label.modulate = Color(0.04, 0.04, 0.04)
	return label


static func _flat(color: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = color
	return m
