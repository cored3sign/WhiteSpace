extends Node3D
## WhiteSpace for Quest.
##
## Flow: reach the server -> enter the 6-digit room code -> draw. Hold a trigger to
## draw, and press harder for a thicker line. Strokes and the head pose go to the
## server, which passes them to the phones.
##
## With "whitespace/relay_url" set in the project settings, the app uses that
## public relay. Otherwise it looks for a local server on the same Wi-Fi.

const HTTP_PORT := 8787
const DISCOVERY_PORT := 8788
const DISCOVER_MSG := "WHITESPACE_DISCOVER"
const HERE_MSG := "WHITESPACE_HERE"
const CODE_LENGTH := 6

const SPACING := 0.004  # metres between pen points
const ROUND_SECONDS := 90
const REFRESH_RATE := 90.0

enum State { DISCOVERING, ENTER_CODE, CONNECTING, DRAWING }

var state := State.DISCOVERING
var origin := XROrigin3D.new()
var camera := XRCamera3D.new()
var canvas := StrokeCanvas.new()
var teleporter := Teleporter.new()
var shapes := ShapeMenu.new()
var link := RelayLink.new()
var hands: Array[Hand] = []
var status := Label3D.new()
var keypad := Node3D.new()
var code_label: Label3D
var game_panel := Node3D.new()
var game_title: Label3D
var game_buttons := {}  # name -> RayButton
var word_card := Label3D.new()
var laser: MeshInstance3D

var _buttons: Array[RayButton] = []
var _hovered: RayButton
var _pens := {}  # hand -> { id, last, width, wire }
var _next_id := int(Time.get_unix_time_from_system() * 1000.0)
var _typed := ""
var _code := ""
var _pose_t := 0.0
var _last_pose := Transform3D(Basis(), Vector3.INF)
var _server_ids := {}  # stroke ids in the server's snapshot, after joining
var _server_strokes := []

var _words := Words.new()
var _word: Array[String] = ["", ""]
var _round_left := -1.0  # seconds; below zero means no round
var _shown_seconds := -1

var _udp := PacketPeerUDP.new()
var _probe := HTTPRequest.new()
var _base := ""
var _discover_t := 0.0
var _discovering_for := 0.0

var _refresh := 0.0
var _slow_for := 0.0


func _ready() -> void:
	_start_xr()
	_build_world()
	_build_keypad()
	_build_game_panel()
	link.received.connect(_on_message)
	link.refused.connect(_back_to_code)
	link.lost.connect(func() -> void: _set_status("Connection lost. Reconnecting…"))
	add_child(link)
	_probe.timeout = 1.5
	_probe.request_completed.connect(_on_probe)
	add_child(_probe)

	var relay: String = ProjectSettings.get_setting("whitespace/relay_url", "")
	if relay != "":
		_found_server(relay.trim_suffix("/").replace("https://", "wss://"))
	else:
		_udp.set_broadcast_enabled(true)
		_udp.bind(0)
		_set_status("Looking for the WhiteSpace server on your Wi-Fi…")


# ------------------------------------------------------------------ headset

func _start_xr() -> void:
	var xr := XRServer.find_interface("OpenXR") as OpenXRInterface
	if xr == null or not xr.is_initialized():
		push_warning("OpenXR is not running; showing a flat preview.")
		return
	get_viewport().use_xr = true
	xr.session_begun.connect(func() -> void:
		var rates := xr.get_available_display_refresh_rates()
		if REFRESH_RATE in rates:
			xr.display_refresh_rate = REFRESH_RATE
			_refresh = REFRESH_RATE)


## If the headset can't hold 90 frames a second, 72 steady ones look better.
func _watch_speed(delta: float) -> void:
	if _refresh <= 72.0:
		return
	_slow_for = maxf(_slow_for + (delta if delta > 1.35 / _refresh else -delta * 0.5), 0.0)
	if _slow_for > 2.0:
		_refresh = 72.0
		(XRServer.find_interface("OpenXR") as OpenXRInterface).display_refresh_rate = 72.0


# ------------------------------------------------------------------ world

func _build_world() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.WHITE
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.WHITE
	env.ambient_light_energy = 0.65
	var world := WorldEnvironment.new()
	world.environment = env
	add_child(world)

	# Only the controllers are lit. Everything else has its own simple shading.
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-60, 30, 0)
	sun.light_energy = 0.7
	add_child(sun)

	add_child(origin)
	camera.position = Vector3(0, 1.6, 0)  # replaced by the headset once tracking starts
	camera.near = 0.03
	camera.far = 60.0
	origin.add_child(camera)

	var plane := PlaneMesh.new()
	plane.size = Vector2(24, 24)
	var floor_material := ShaderMaterial.new()
	floor_material.shader = preload("res://shaders/floor.gdshader")
	plane.material = floor_material
	var ground := MeshInstance3D.new()
	ground.mesh = plane
	add_child(ground)

	add_child(canvas)
	add_child(shapes)
	teleporter.moved.connect(_on_moved)
	add_child(teleporter)

	for side in ["left", "right"]:
		var hand := Hand.new().setup(side)
		origin.add_child(hand)
		hands.append(hand)
		_pens[hand] = {"id": -1, "last": Vector3.ZERO, "width": 0.0, "wire": PackedInt32Array()}
		hand.shapes_pressed.connect(_toggle_shapes.bind(hand))
		hand.undo_pressed.connect(_undo)
		hand.undo_held.connect(_clear)
		hand.menu_pressed.connect(_toggle_game_panel)

	_style(status, 40, 0.0008)
	status.width = 900
	status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(status)

	_style(word_card, 56, 0.0005)
	word_card.outline_size = 16
	word_card.outline_modulate = Color.WHITE
	word_card.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	word_card.position = Vector3(0, 0.12, -0.06)
	word_card.visible = false
	hands[0].grip.add_child(word_card)

	var beam := BoxMesh.new()
	beam.size = Vector3(0.0015, 0.0015, 1.0)
	var beam_material := StandardMaterial3D.new()
	beam_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	beam_material.albedo_color = Color(0.45, 0.45, 0.48)
	beam.material = beam_material
	laser = MeshInstance3D.new()
	laser.mesh = beam
	laser.visible = false
	add_child(laser)


func _style(label: Label3D, font_size: int, pixel: float) -> void:
	label.font_size = font_size
	label.pixel_size = pixel
	label.modulate = Color(0.07, 0.07, 0.07)
	label.outline_size = 0


func _title(parent: Node3D, font_size: int, y: float) -> Label3D:
	var label := Label3D.new()
	_style(label, font_size, 0.0006)
	label.position.y = y
	parent.add_child(label)
	return label


func _button(parent: Node3D, text: String, value: String, at: Vector2, width: float, strong: bool, on_press: Callable) -> RayButton:
	var b := RayButton.new().setup(text, value, width, strong)
	b.position = Vector3(at.x, at.y, 0)
	b.pressed.connect(on_press)
	parent.add_child(b)
	_buttons.append(b)
	return b


func _build_keypad() -> void:
	keypad.visible = false
	add_child(keypad)
	code_label = _title(keypad, 96, 0.17)
	var keys := ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Del", "0", "OK"]
	for i in keys.size():
		var at := Vector2((i % 3 - 1) * 0.105, 0.075 - (i / 3) * 0.075)
		_button(keypad, keys[i], keys[i], at, 0.095, keys[i] == "OK", _on_key)


func _build_game_panel() -> void:
	game_panel.visible = false
	add_child(game_panel)
	game_title = _title(game_panel, 72, 0.11)
	for def in [
		["start", "Start", -0.105, 0.0, true], ["another", "Another word", 0.105, 0.0, false],
		["won", "They got it!", -0.105, 0.0, true], ["stop", "End round", 0.105, 0.0, false],
		["close", "Close", 0.0, -0.075, false],
	]:
		game_buttons[def[0]] = _button(game_panel, def[1], def[0], Vector2(def[2], def[3]), 0.2, def[4], _on_game)


## Places a panel in front of the player, facing them.
func _place_in_front(node: Node3D, distance: float, drop: float) -> void:
	var cam := camera.global_transform
	var forward := -cam.basis.z
	forward.y = 0.0
	forward = forward.normalized() if forward.length() > 0.01 else Vector3.FORWARD
	var at := cam.origin + forward * distance + Vector3.DOWN * drop
	node.global_transform = Transform3D(Basis.looking_at(at - cam.origin), at)


func _set_status(text: String) -> void:
	status.text = text
	_place_in_front(status, 1.6, -0.55)


# ------------------------------------------------------------------ finding a local server

func _discover(delta: float) -> void:
	_discover_t -= delta
	_discovering_for += delta
	if _discover_t <= 0.0:
		_discover_t = 1.0
		_udp.set_dest_address("255.255.255.255", DISCOVERY_PORT)
		_udp.put_packet(DISCOVER_MSG.to_utf8_buffer())
		# For networks that block broadcasts: a server reached over the USB cable
		# with `adb reverse tcp:8787 tcp:8787`.
		if _discovering_for > 3.0 and _probe.get_http_client_status() == HTTPClient.STATUS_DISCONNECTED:
			_probe.request("http://127.0.0.1:%d/privacy" % HTTP_PORT)
		if _discovering_for > 6.0:
			_set_status("Still looking for the server…\nIs it running on a computer on the same Wi-Fi?")
	while _udp.get_available_packet_count() > 0:
		var text := _udp.get_packet().get_string_from_utf8().strip_edges()
		if text.begins_with(HERE_MSG):
			var parts := text.split(" ")
			var port := int(parts[1]) if parts.size() > 1 else HTTP_PORT
			_found_server("ws://%s:%d" % [_udp.get_packet_ip(), port])
			return


func _on_probe(result: int, code: int, _h: PackedStringArray, _b: PackedByteArray) -> void:
	if state == State.DISCOVERING and result == HTTPRequest.RESULT_SUCCESS and code == 200:
		_found_server("ws://127.0.0.1:%d" % HTTP_PORT)


func _found_server(base: String) -> void:
	_base = base
	_udp.close()
	_ask_code("Open the lobby page and create a room.\nThen enter its code here.")


# ------------------------------------------------------------------ room code

func _ask_code(text: String) -> void:
	state = State.ENTER_CODE
	_typed = ""
	_show_code()
	_place_in_front(keypad, 0.75, 0.2)
	keypad.visible = true
	_set_status(text)
	_update_callouts()


func _on_key(key: String) -> void:
	if state != State.ENTER_CODE:
		return
	if key == "Del":
		_typed = _typed.left(-1)
	elif key != "OK" and _typed.length() < CODE_LENGTH:
		_typed += key
	elif key == "OK" and _typed.length() == CODE_LENGTH:
		_code = _typed
		state = State.CONNECTING
		keypad.visible = false
		_set_status("Joining the room…")
		link.join(_base, _code)
	_show_code()


func _show_code() -> void:
	var shown := _typed.rpad(CODE_LENGTH, "–")
	code_label.text = shown.left(3) + " " + shown.right(3)


func _back_to_code(reason: String) -> void:
	_close_shapes()
	game_panel.visible = false
	_end_round("")
	_ask_code(reason)


# ------------------------------------------------------------------ messages

func _on_message(m: Dictionary) -> void:
	match m.get("t"):
		"joined":
			state = State.DRAWING
			_server_ids.clear()
			_server_strokes.clear()
			_last_pose = Transform3D(Basis(), Vector3.INF)
			_set_status("You're in. Hold a trigger to draw.")
			_update_callouts()
		"snapshot":
			for s in m.get("strokes", []):
				_server_ids[int(s.id)] = true
				_server_strokes.append(s)
			if int(m.get("part", 0)) == int(m.get("of", 1)) - 1:
				_agree_on_drawing()
		"room":
			if state == State.DRAWING:
				var n: int = m.get("viewers", []).size()
				_set_status("Nobody is watching yet" if n == 0 else "%d watching" % n)


## After joining, the headset and the server must hold the same drawing. A headset
## with nothing drawn takes the server's copy. Otherwise the headset's copy wins,
## because the player may have kept drawing while the connection was down.
func _agree_on_drawing() -> void:
	if canvas.is_empty():
		for s in _server_strokes:
			var id := int(s.id)
			canvas.begin(id, int(s.get("g", id)))
			canvas.add_points(id, PackedInt32Array(s.p))
			canvas.end(id)
	else:
		var mine := canvas.finished()
		if mine.size() != _server_ids.size() or not mine.all(func(s: Array) -> bool: return _server_ids.has(s[0])):
			link.send({"t": "clear"})
			for s in mine:
				_send_stroke(s[0], s[1], s[2])
			for hand in hands:
				var pen: Dictionary = _pens[hand]
				if pen.id != -1:
					_pen_up(hand)
	if _round_left > 0.0:
		link.send({"t": "round", "state": "on", "secs": ceili(_round_left)})
	_server_strokes.clear()


func _send_stroke(id: int, group: int, wire: PackedInt32Array) -> void:
	link.send({"t": "begin", "id": id, "g": group})
	for i in range(0, wire.size(), 4000):
		link.send({"t": "pts", "id": id, "p": wire.slice(i, i + 4000)})
	link.send({"t": "end", "id": id})


func _send_pose(delta: float) -> void:
	_pose_t -= delta
	if _pose_t > 0.0:
		return
	_pose_t = 1.0 / RelayLink.RATE
	var g := camera.global_transform
	# A still head sends nothing.
	if g.origin.distance_to(_last_pose.origin) < 0.001 and g.basis.z.dot(_last_pose.basis.z) > 0.999995 and g.basis.x.dot(_last_pose.basis.x) > 0.999995:
		return
	_last_pose = g
	var q := g.basis.get_rotation_quaternion()
	link.send({
		"t": "pose",
		"p": [snappedf(g.origin.x, 0.001), snappedf(g.origin.y, 0.001), snappedf(g.origin.z, 0.001)],
		"q": [snappedf(q.x, 0.0001), snappedf(q.y, 0.0001), snappedf(q.z, 0.0001), snappedf(q.w, 0.0001)],
	})


# ------------------------------------------------------------------ drawing

func _draw_with(hand: Hand, delta: float) -> void:
	var pen: Dictionary = _pens[hand]
	if pen.id == -1:
		if not hand.just_pulled:
			return
		pen.id = _next_id
		_next_id += 1
		pen.width = 0.0
		pen.last = Vector3.INF
		canvas.begin(pen.id)
		link.send({"t": "begin", "id": pen.id})
	if not hand.pulled:
		_pen_up(hand)
		return
	# Press harder for a thicker line. The width eases, so it swells like a pencil line.
	var want := lerpf(0.3, 1.0, smoothstep(Hand.PULL_ON, 0.95, hand.pull))
	pen.width = want if pen.width == 0.0 else lerpf(pen.width, want, 1.0 - exp(-14.0 * delta))
	if hand.tip.distance_to(pen.last) >= SPACING:
		_add_point(pen, hand.tip)
	canvas.show_live(pen.id, hand.tip, pen.width)


func _add_point(pen: Dictionary, p: Vector3) -> void:
	var wire := StrokeCanvas.to_wire(p, pen.width)
	canvas.add_points(pen.id, wire)
	pen.wire.append_array(wire)
	pen.last = p


func _pen_up(hand: Hand) -> void:
	var pen: Dictionary = _pens[hand]
	if pen.id == -1:
		return
	if hand.tracked and hand.tip.distance_to(pen.last) > 0.001 and hand.tip.distance_to(pen.last) < 0.05:
		_add_point(pen, hand.tip)
	_send_points(pen)
	link.send({"t": "end", "id": pen.id})
	canvas.end(pen.id)
	pen.id = -1


func _send_points(pen: Dictionary) -> void:
	if pen.id != -1 and not pen.wire.is_empty():
		link.send({"t": "pts", "id": pen.id, "p": pen.wire})
		pen.wire = PackedInt32Array()


func _pens_up() -> void:
	for hand in hands:
		_pen_up(hand)


func _undo() -> void:
	if state == State.DRAWING:
		_pens_up()
		if canvas.undo():
			link.send({"t": "undo"})


func _clear() -> void:
	if state == State.DRAWING:
		_pens_up()
		canvas.clear()
		link.send({"t": "clear"})


# ------------------------------------------------------------------ clue shapes

func _toggle_shapes(hand: Hand) -> void:
	if state != State.DRAWING:
		return
	if shapes.hand == hand:
		_close_shapes()
		return
	_pens_up()
	shapes.open(hand)
	_update_callouts()


func _close_shapes() -> void:
	shapes.close()
	_update_callouts()


func _place_shape() -> void:
	var group := _next_id
	for wire in ClueShapes.wire(ClueShapes.NAMES[shapes.chosen], shapes.placement(camera.global_transform)):
		canvas.begin(_next_id, group)
		canvas.add_points(_next_id, wire)
		canvas.end(_next_id)
		_send_stroke(_next_id, group, wire)
		_next_id += 1
	shapes.hand.pulse(0.6, 0.04)
	_close_shapes()


# ------------------------------------------------------------------ rounds

func _toggle_game_panel() -> void:
	if state != State.DRAWING:
		return
	if game_panel.visible:
		game_panel.visible = false
		return
	_pens_up()
	_close_shapes()
	if _round_left <= 0.0:
		_word = _words.draw()
	_show_game_panel()
	_place_in_front(game_panel, 0.8, 0.15)
	game_panel.visible = true


func _show_game_panel() -> void:
	var playing := _round_left > 0.0
	game_title.text = "%s:  %s" % _word
	for key in ["start", "another"]:
		game_buttons[key].visible = not playing
	for key in ["won", "stop"]:
		game_buttons[key].visible = playing


func _on_game(action: String) -> void:
	match action:
		"another":
			_word = _words.draw()
			_show_game_panel()
			return
		"start":
			_clear()
			_round_left = ROUND_SECONDS
			_shown_seconds = -1
			word_card.visible = true
			link.send({"t": "round", "state": "on", "secs": ROUND_SECONDS})
			_set_status("Draw it! No letters or numbers.")
		"won":
			_end_round("won")
		"stop":
			_end_round("over")
	game_panel.visible = false


func _end_round(result: String) -> void:
	_round_left = -1.0
	word_card.visible = false
	if result != "":
		link.send({"t": "round", "state": result})
		_set_status("They got it!" if result == "won" else "Time's up! It was “%s”." % _word[1])


func _run_round(delta: float) -> void:
	if _round_left < 0.0:
		return
	_round_left -= delta
	if _round_left <= 0.0:
		_end_round("over")
		for hand in hands:
			hand.pulse(0.9, 0.25)
		return
	var seconds := ceili(_round_left)
	if seconds != _shown_seconds:
		_shown_seconds = seconds
		word_card.text = "%s\n%s\n%d:%02d" % [_word[0], _word[1], seconds / 60, seconds % 60]
		word_card.modulate = Color(0.7, 0.1, 0.08) if seconds <= 10 else Color(0.07, 0.07, 0.07)


# ------------------------------------------------------------------ pointing at panels

## Lets a hand point at buttons. Returns true if it's pointing at one.
func _point(hand: Hand) -> bool:
	var pose := hand.aim.global_transform
	var best: RayButton = null
	var near := INF
	for b in _buttons:
		var t := b.hit(pose.origin, -pose.basis.z)
		if t > 0.0 and t < near:
			near = t
			best = b
	if best == null:
		return false
	if best != _hovered:
		if _hovered:
			_hovered.hover(false)
		best.hover(true)
		_hovered = best
		hand.pulse(0.15, 0.01)
	laser.visible = true
	var start := pose * Hand.TIP
	var end := pose.origin - pose.basis.z * near
	if start.distance_to(end) > 0.01:
		laser.global_transform = Transform3D(Basis.looking_at(end - start) * Basis.from_scale(Vector3(1, 1, start.distance_to(end))), (start + end) / 2.0)
	if hand.just_pulled:
		hand.pulse(0.5, 0.02)
		best.pressed.emit(best.value)
	return true


# ------------------------------------------------------------------ callouts

func _update_callouts() -> void:
	for hand in hands:
		var a := "X" if hand.side == "left" else "A"
		var b := "Y" if hand.side == "left" else "B"
		var texts := {"trigger": "Select"}
		if state == State.DRAWING:
			if shapes.hand == hand:
				texts = {"trigger": "Place it", "stick": "Choose a shape", "ax": a + "  Close"}
			else:
				texts = {
					"trigger": "Hold to draw", "stick": "Forward: move\nSideways: turn",
					"ax": a + "  Clue shapes", "by": b + "  Undo\nHold: clear all", "menu": "Secret word",
				}
		hand.set_callouts(texts)


# ------------------------------------------------------------------ every frame

func _on_moved(by: Transform3D) -> void:
	_pens_up()
	origin.global_transform = by * origin.global_transform
	for hand in hands:
		hand.jump(by)
	_place_in_front(status, 1.6, -0.55)
	if keypad.visible:
		_place_in_front(keypad, 0.75, 0.2)
	if game_panel.visible:
		_place_in_front(game_panel, 0.8, 0.15)


func _process(delta: float) -> void:
	_watch_speed(delta)
	if state == State.DISCOVERING:
		_discover(delta)

	var drawing := state == State.DRAWING
	var cam := camera.global_transform
	laser.visible = false
	var pointing := false
	for hand in hands:
		hand.update(delta)
		teleporter.update(hand, camera.global_transform, drawing and shapes.hand != hand and _pens[hand].id == -1)
		var busy := false
		if hand.tracked and _pens[hand].id == -1 and _point(hand):
			pointing = true
			busy = true
		elif drawing and shapes.hand == hand:
			if hand.just_pulled:
				_place_shape()
		elif drawing:
			_draw_with(hand, delta)
			busy = _pens[hand].id != -1
		hand.show_nib(drawing and hand.tracked and not busy and shapes.hand != hand, 0.5)
		hand.update_callouts(cam, busy, delta)
	if _hovered and not pointing:
		_hovered.hover(false)
		_hovered = null
	shapes.update(camera.global_transform)
	_run_round(delta)

	if drawing and link.is_open():
		_send_pose(delta)
		if link.sending_soon():
			for hand in hands:
				_send_points(_pens[hand])
