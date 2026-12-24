class_name Turns
extends Floater
## Shows the game: the card with the next word, the clock during a round, and Correct!
## The server runs the game (server/game.js); this only asks, and shows the answer.

signal asked(action: String)
signal opened  # the word card is about to show, and needs a place

const SIZE := Vector2(0.56, 0.34)
const ENDED := ["won", "over", "skipped"]
const PARTY_SECONDS := 1.8

var state := "idle"
var turn := 0
var word := ""  # the round's word
var next := {}  # { cat, word }, for the next round
var left := 0.0  # seconds
var card := Floater.new()  # the word and the clock, during a round
var party := Node3D.new()  # Correct!

var _title := Label3D.new()
var _note := Label3D.new()
var _result := Label3D.new()
var _buttons := {}
var _card_word := Label3D.new()
var _card_clock := Label3D.new()
var _party_name := Label3D.new()
var _rays: Array[Node3D] = []
var _party_t := -1.0
var _shown := -1


func _ready() -> void:
	visible = false
	distance = 0.85
	height = -0.05
	loose = 0.4
	add_child(RayButton.backing(SIZE, Vector2(0, 0.02)))
	for def in [[_result, 40, 0.145, 0.0005], [_title, 84, 0.082, 0.00062], [_note, 40, 0.022, 0.0005]]:
		_label(def[0], def[1], def[3])
		def[0].position.y = def[2]
		add_child(def[0])
	_note.modulate = Color(0.36, 0.36, 0.39)
	for def in [["start", "Start", -0.17, true], ["shuffle", "Shuffle", 0.0, false], ["doodle", "Just doodle", 0.175, false]]:
		var b := RayButton.new().setup(def[1], def[0], 0.16 if def[0] != "doodle" else 0.18, def[3])
		b.position = Vector3(def[2], -0.075, 0)
		b.pressed.connect(func(action: String) -> void: asked.emit(action))
		add_child(b)
		_buttons[def[0]] = b
	card.distance = 1.25
	card.height = 0.42
	card.visible = false
	_label(_card_word, 72, 0.00075)
	_label(_card_clock, 72, 0.00075)
	_card_word.position.y = 0.045
	_card_clock.position.y = -0.035
	card.add_child(_card_word)
	card.add_child(_card_clock)
	_build_party()


func button(which: String) -> RayButton:
	return _buttons[which]


func playing() -> bool:
	return state == "on"


func clock_text() -> String:
	var s := ceili(maxf(left, 0.0))
	return "%d:%02d" % [s / 60, s % 60]


## Starts over, for a new room.
func start_over() -> void:
	state = "idle"
	turn = 0
	next = {}
	card.visible = false
	party.visible = false
	_party_t = -1.0
	visible = false


## The latest from the server.
func show_round(round: Dictionary) -> void:
	var before := state
	state = round.get("state", "idle")
	turn = int(round.get("turn", 0))
	word = round.get("word", "")
	next = round.get("next", {})
	card.visible = state == "on"
	if state == "on":
		left = float(round.get("left", 0))
		_shown = -1
		_card_word.text = word
		if before != "on":
			card.reset()
		visible = false
	elif state == "idle":
		visible = false
	else:
		if state == "won" and before == "on":
			_celebrate(round.get("by", ""))
		_fill(round)
		if _party_t < 0.0:
			open_card()


func wants_card() -> bool:
	return not next.is_empty() and state != "idle" and _party_t < 0.0


func open_card() -> void:
	if not wants_card():
		return
	if not visible:
		opened.emit()
	visible = true


func close_card() -> void:
	visible = false


func tick(delta: float, cam: Transform3D) -> void:
	if state == "on":
		card.follow(cam, delta)
		left -= delta
		var s := ceili(maxf(left, 0.0))
		if s != _shown:
			_shown = s
			_card_clock.text = clock_text()
			_card_clock.modulate = Color(0.75, 0.1, 0.08) if s <= 10 else Color(0.36, 0.36, 0.39)
	if _party_t >= 0.0:
		_party_t += delta
		_animate(_party_t)
		if _party_t > PARTY_SECONDS:
			_party_t = -1.0
			party.visible = false
			open_card()


func _fill(round: Dictionary) -> void:
	_title.text = next.get("word", "")
	# Long sayings shrink to fit the card.
	_title.pixel_size = 0.00062 * minf(1.0, 17.0 / maxf(_title.text.length(), 1.0))
	_note.text = "%s. Only you can see this." % next.get("cat", "")
	if state in ENDED:
		var how: String = {"won": "They got it!", "over": "Time’s up!", "skipped": "Skipped."}[state]
		if round.get("by", "") != "":
			how = "%s got it!" % round.by
		_result.text = "%s It was “%s”. Next word:" % [how, word]
		_result.pixel_size = 0.0005 * minf(1.0, 46.0 / _result.text.length())
	else:
		_result.text = "Your word:"


# ------------------------------------------------------------------ Correct!

func _build_party() -> void:
	party.visible = false
	var big := Label3D.new()
	_label(big, 160, 0.0011)
	big.text = "Correct!"
	big.outline_size = 36
	big.name = "Word"
	_label(_party_name, 64, 0.0009)
	_party_name.position.y = -0.13
	party.add_child(big)
	party.add_child(_party_name)
	var stroke := CapsuleMesh.new()
	stroke.radius = 0.006
	stroke.height = 0.11
	stroke.radial_segments = 8
	stroke.rings = 3
	for i in 14:
		var ray := MeshInstance3D.new()
		ray.mesh = stroke
		ray.material_override = preload("res://shaders/ink.tres")
		ray.rotation.z = i * TAU / 14.0
		party.add_child(ray)
		_rays.append(ray)


func _celebrate(by: String) -> void:
	_party_name.text = "%s got it!" % by if by != "" else "They got it!"
	_party_t = 0.0
	party.visible = true
	_animate(0.0)


func _animate(t: float) -> void:
	var pop := minf(t / 0.35, 1.0)
	var over := 1.0 + sin(pop * PI) * 0.18
	party.get_node("Word").scale = Vector3.ONE * maxf(pop * over, 0.01)
	var fly := 1.0 - pow(1.0 - minf(t / 0.6, 1.0), 3.0)
	var thin := clampf((PARTY_SECONDS - 0.5 - t) / 0.4, 0.001, 1.0)
	for i in _rays.size():
		var a := i * TAU / _rays.size()
		var out := (0.34 if i % 2 == 0 else 0.28) * fly
		_rays[i].position = Vector3(-sin(a) * out * 1.35, cos(a) * out, -0.02)
		_rays[i].scale = Vector3(thin, maxf(thin * fly, 0.001), thin)


static func _label(label: Label3D, font_size: int, pixel: float) -> void:
	label.font_size = font_size
	label.pixel_size = pixel
	label.modulate = Color(0.04, 0.04, 0.04)
	label.outline_size = 14
	label.outline_modulate = Color.WHITE
