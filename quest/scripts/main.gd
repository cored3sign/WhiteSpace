extends Node3D
## WhiteSpace for Quest.
##
## Flow: the lobby (room, scene and color) -> take turns drawing. Without a room, the
## player can doodle alone, and is told when one opens.
## Hold a trigger to draw, and press harder for a thicker line. Hold grip for the pad.
## Strokes, the head and the hands go to the server, which passes them to the phones
## and runs the game.
##
## It looks for rooms on the same Wi-Fi and on a server on the internet: the one the
## player typed in, or else "whitespace/relay_url" in the project settings.

const SPACING := 0.004  # metres between pen points
const LOST_DISTANCE := 2.5  # metres from the latest stroke before the way back appears
const REFRESH_RATE := 90.0

enum State { LOBBY, CONNECTING, DRAWING }

var state := State.LOBBY
var origin := XROrigin3D.new()
var camera := XRCamera3D.new()
var canvas := StrokeCanvas.new()
var teleporter := Teleporter.new()
var shape := ShapeInHand.new()
var pad := Pad.new()
var chimes := Chimes.new()
var ambience := Ambience.new()
var link := RelayLink.new()
var finder := RoomFinder.new()
var history := DrawingHistory.new(canvas, link)
var grabber := Grabber.new()
var scenery := Scenery.new()
var ground := MeshInstance3D.new()
var lobby := HeadsetLobby.new()
var room_sign := RoomSign.new()
var turns := Turns.new()
var dimmer := Dimmer.new()
var way_back := Floater.new()  # holds the "Back to drawing" button
var way_back_button: RayButton
var hands: Array[Hand] = []
var status := Label3D.new()
var laser: MeshInstance3D

var alone := false  # there's a doodle that belongs to no room
var tint := "white"
var stroke := ""  # the pen's color, or "" for the ink of the space

var _hovered: RayButton
var _env := Environment.new()
var _floor_material := ShaderMaterial.new()
var _poke_wait := 0.0  # after touching a button
var _status_left := 0.0  # seconds before the message goes
var _people := []
var _parted := false
var _pressing: Hand  # the hand whose press is being handled
var _pens := {}  # hand -> { id, last, width, wire }
var _next_id := int(Time.get_unix_time_from_system() * 1000.0)
var _drawn_from := Vector3.INF  # where the player stood for the latest stroke
var _pose_t := 0.0
var _last_pose := Transform3D(Basis(), Vector3.INF)
var _last_hands: Array[Transform3D] = [Transform3D(), Transform3D()]
var _touching := {}  # hand -> whether its tip is on a line, for the callouts
var _fresh := true  # in this room for the first time, so the server's drawing counts
var _server_strokes := []
var _first_round := {}  # as it stood on arrival

var _checker := HTTPRequest.new()  # for a server address someone typed
var _checking := ""
var _drops := 0  # connections lost in a row, while in a room
var _troubled := false  # the message on show is about the servers

var _refresh := 0.0
var _slow_for := 0.0


func _ready() -> void:
	_start_xr()
	_build_world()
	link.received.connect(_on_message)
	link.refused.connect(func(why: String, reason: String) -> void:
		if state != State.CONNECTING:
			_back_to_lobby(reason)
		else:
			finder.try_next(link, why, reason))
	link.lost.connect(_on_lost)
	add_child(link)
	finder.rooms.connect(_on_rooms)
	finder.knocking.connect(lobby.show_number)
	finder.refused.connect(func(why: String) -> void:
		lobby.show_page("rooms")
		_set_status("They didn’t let you in.\nTry again in half a minute, or enter the code." if why == "no" else "Nobody could let you in just now.\nTry again, or enter the code."))
	finder.let_in.connect(_enter)
	finder.joining_failed.connect(_on_joining_failed)
	finder.trouble.connect(_on_trouble)
	add_child(finder)
	_checker.timeout = 8.0
	_checker.request_completed.connect(func(result: int, code: int, headers: PackedStringArray, body: PackedByteArray) -> void:
		_on_server_checked(result, code, headers, body, _checking))
	add_child(_checker)
	_open_lobby("")


# ------------------------------------------------------------------ headset

func _start_xr() -> void:
	var xr := XRServer.find_interface("OpenXR") as OpenXRInterface
	if xr == null or not xr.is_initialized():
		push_warning("OpenXR is not running; showing a flat preview.")
		return
	get_viewport().use_xr = true
	Scenery.see_through = XRInterface.XR_ENV_BLEND_MODE_ALPHA_BLEND in xr.get_supported_environment_blend_modes()
	xr.pose_recentered.connect(func() -> void:
		lobby.reset()
		turns.reset())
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
	var env := _env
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
	_floor_material.shader = preload("res://shaders/floor.gdshader")
	plane.material = _floor_material
	ground.mesh = plane
	add_child(ground)

	add_child(scenery)
	add_child(canvas)
	add_child(shape)
	add_child(chimes)
	add_child(ambience)
	SpeakerButton.restore()
	grabber.canvas = canvas
	grabber.link = link
	grabber.history = history
	add_child(grabber)
	lobby.join.connect(_join)
	lobby.knock.connect(finder.knock)
	lobby.gave_up.connect(func() -> void:
		finder.cancel()
		lobby.show_page("rooms"))
	lobby.server_typed.connect(_check_server)
	lobby.server_dropped.connect(func() -> void:
		_checker.cancel_request()
		Servers.forget()
		_find_rooms()
		lobby.show_page("rooms"))
	lobby.server_left.connect(_checker.cancel_request)
	lobby.doodle.connect(_doodle)
	lobby.scene_chosen.connect(_change_scene)
	lobby.tint_chosen.connect(_change_tint)
	add_child(lobby)
	turns.asked.connect(_ask_game)
	turns.opened.connect(_on_card_opened)
	add_child(turns)
	add_child(dimmer)
	add_child(turns.card)  # not inside the panel, which is closed while drawing
	add_child(turns.party)
	add_child(room_sign)
	pad.asked.connect(_ask_game)
	pad.scene_chosen.connect(_change_scene)
	pad.tint_chosen.connect(_change_tint)
	pad.stroke_chosen.connect(_change_stroke)
	pad.shape_chosen.connect(_take_shape)
	pad.leaving.connect(_leave_room)
	pad.card_wanted.connect(_close_pad)
	pad.menu_wanted.connect(_pause_doodle)
	add_child(pad)
	_change_tint("white")
	way_back.distance = 1.0
	way_back.height = 0.2
	way_back.visible = false
	way_back_button = RayButton.new().setup("Back to drawing", "back", 0.26, true)
	way_back_button.pressed.connect(_go_back)
	way_back.add_child(way_back_button)
	add_child(way_back)
	teleporter.moved.connect(_on_moved)
	add_child(teleporter)

	for side in ["left", "right"]:
		var hand := Hand.new().setup(side)
		origin.add_child(hand)
		hands.append(hand)
		_pens[hand] = {"id": -1, "last": Vector3.ZERO, "width": 0.0, "wire": PackedInt32Array()}
		hand.undo_pressed.connect(_undo)
		hand.undo_held.connect(_clear)
		hand.redo_pressed.connect(_redo)
		grabber.add_hand(hand)
	_mark_place()

	status.font_size = 40
	status.pixel_size = 0.0008
	status.modulate = Color(0.07, 0.07, 0.07)
	status.outline_size = 12
	status.outline_modulate = Color.WHITE
	status.width = 900
	status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(status)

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


## Places a panel in front of the player, facing them.
func _place_in_front(node: Node3D, distance: float, drop: float) -> void:
	var cam := camera.global_transform
	var forward := -cam.basis.z
	forward.y = 0.0
	forward = forward.normalized() if forward.length() > 0.01 else Vector3.FORWARD
	var at := cam.origin + forward * distance + Vector3.DOWN * drop
	node.global_transform = Transform3D(Basis.looking_at(at - cam.origin), at)


## Says something in the distance. In a room it goes away after a few seconds, unless
## `seconds` is zero.
func _set_status(text: String, seconds := 4.0) -> void:
	_troubled = false
	status.text = text
	status.visible = text != ""
	_status_left = seconds if state == State.DRAWING else 0.0
	_place_status()


## Under the open menu, or else in the distance.
func _place_status() -> void:
	var menu: Floater = _menu()
	if menu:
		status.global_transform = menu.global_transform * Transform3D(Basis(), Vector3(0, -0.37, 0))
	else:
		_place_in_front(status, 1.6, -0.55)


## The menu that's open and follows the player, or null.
func _menu() -> Floater:
	return lobby if lobby.visible else turns if turns.visible else null


## Menus stay in front of the player, but hold still while they're being used.
func _follow(delta: float) -> void:
	var menu := _menu()
	dimmer.update(menu != null, camera.global_position, delta)
	if menu == null:
		return
	var busy := _hovered != null
	for hand in hands:
		var at := menu.global_transform.affine_inverse() * hand.tip
		busy = busy or hand.tracked and absf(at.z) < 0.12 and Vector2(at.x, at.y).length() < 0.5
	menu.follow(camera.global_transform, delta, busy)
	if status.visible:
		_place_status()


# ------------------------------------------------------------------ lobby

func _open_lobby(text: String) -> void:
	state = State.LOBBY
	lobby.open(alone)
	lobby.place(camera.global_transform)
	_set_status(text)
	if finder.is_running():
		_on_rooms(finder.found())
		_on_trouble(finder.trouble_kind, RoomFinder.reopens())
	else:
		_find_rooms()
	_update_callouts()


func _on_rooms(list: Array) -> void:
	lobby.show_rooms(list, finder.address())
	if alone and state == State.DRAWING:
		pad.show_alone(true, list)
		if room_sign.show_rooms(list):
			chimes.play("join")


## Draws without a room. It goes on looking for one.
func _doodle() -> void:
	state = State.DRAWING
	alone = true
	lobby.visible = false
	_set_status("Doodle away! Hold grip for colors and scenes.")
	_update_callouts()
	_on_rooms(finder.found())


## Back to the menu. The doodle is kept until the player is in a room.
func _pause_doodle() -> void:
	_settle()
	pad.close()
	shape.drop()
	way_back.visible = false
	_open_lobby("")


func _end_doodle() -> void:
	if not alone:
		return
	alone = false
	canvas.clear()
	history.forget()
	_drawn_from = Vector3.INF
	pad.show_alone(false)


func _find_rooms() -> void:
	# Tests bring their own servers, so they never meet one that's really in use.
	var home := OS.get_environment("WHITESPACE_HOME") if OS.is_debug_build() else ""
	var relay := Servers.saved()
	if relay == "":
		relay = _usual_server()
	lobby.has_server = relay != ""
	lobby.show_rooms([])
	_on_trouble("", 0)
	finder.start(relay, home, home == "")


func _usual_server() -> String:
	var test := OS.get_environment("WHITESPACE_RELAY") if OS.is_debug_build() else ""
	return test if test != "" else Servers.clean(ProjectSettings.get_setting("whitespace/relay_url", ""))


func _on_trouble(kind: String, until: int) -> void:
	if state != State.LOBBY:
		return
	match kind:
		"offline":
			if finder.internet == "":
				_set_status("No server found yet. Choose “Use another server” and type its address.")
			else:
				_set_status("This headset isn’t online.\nConnect it to Wi-Fi or a phone’s hotspot.")
		"full-today": _set_status(_full_today(until))
		"update-app": _set_status("Update WhiteSpace on the headset to play here.")
		"update-server": _set_status("This server needs updating before this app can use it.")
		_:
			if _troubled:
				_set_status("")
	_troubled = kind != ""


static func _full_today(until: int) -> String:
	return "The free server is full for today. It opens again at %s, or play on home Wi-Fi." % clock_time(until, Time.get_time_zone_from_system().bias)


## A Unix time as "5:00 PM", so many minutes from UTC.
static func clock_time(unix: int, minutes: int) -> String:
	var t := Time.get_time_dict_from_unix_time(unix + minutes * 60)
	return "%d:%02d %s" % [(t.hour + 11) % 12 + 1, t.minute, "AM" if t.hour < 12 else "PM"]


func _on_lost() -> void:
	_drops += 1
	_set_status("Connection lost. Reconnecting…", 0.0)
	if _drops % 4 == 3:
		finder.ask_if_full(link._base, func() -> void:
			if state == State.DRAWING and _drops > 0:
				_set_status(_full_today(RoomFinder.reopens()), 0.0))


## Uses a typed address only once a WhiteSpace server has answered there.
func _check_server(text: String) -> void:
	_checker.cancel_request()
	_checking = Servers.clean(text)
	if _checking == "":
		lobby.show_server_note("That isn’t a web address")
		return
	lobby.show_server_note("Checking…")
	if _checker.request(_checking.replace("wss://", "https://") + "/api/hello") != OK:
		lobby.show_server_note("Couldn’t reach that server")


func _on_server_checked(result: int, code: int, _headers: PackedStringArray, body: PackedByteArray, base: String) -> void:
	var hello: Variant = JSON.parse_string(body.get_string_from_utf8()) if code == 200 else null
	if result != HTTPRequest.RESULT_SUCCESS:
		lobby.show_server_note("Couldn’t reach that server")
	elif code == 429:
		lobby.show_server_note("That server is full for today")
	elif not hello is Dictionary or hello.get("app") != "whitespace":
		lobby.show_server_note("That isn’t a WhiteSpace server")
	elif int(hello.get("v", 0)) < RelayLink.PROTOCOL:
		lobby.show_server_note("That server needs updating")
	else:
		Servers.save(base)
		_find_rooms()
		lobby.show_page("rooms")


func _change_scene(scene: String) -> void:
	scenery.change(scene)
	ambience.change(scenery.current)
	_show_room(scenery.current == "room")
	dimmer.peek()
	teleporter.room = scenery.room()
	_mark_place()
	if state == State.DRAWING:
		link.send({"t": "scene", "name": scenery.current, "look": scenery.look})


## Shows the real room in place of the white space, or puts the white space back.
func _show_room(on: bool) -> void:
	ground.visible = not on
	_env.background_color = Color(0, 0, 0, 0) if on else Tints.ALL[tint].space
	get_viewport().transparent_bg = on
	var xr := XRServer.find_interface("OpenXR") as OpenXRInterface
	if xr and xr.is_initialized():
		xr.environment_blend_mode = XRInterface.XR_ENV_BLEND_MODE_ALPHA_BLEND if on else XRInterface.XR_ENV_BLEND_MODE_OPAQUE


func _change_tint(to: String) -> void:
	if not Tints.ALL.has(to):
		return
	tint = to
	Tints.apply(tint, _env, _floor_material, scenery.material)
	_show_room(scenery.current == "room")
	dimmer.peek()
	_mark_place()
	if state == State.DRAWING:
		link.send({"t": "tint", "name": tint})


func _change_stroke(to: String) -> void:
	stroke = to
	_mark_place()


func _mark_place() -> void:
	lobby.mark(scenery.current, tint)
	pad.mark(scenery.current, tint, stroke)
	for hand in hands:
		hand.paint_tip(Tints.ink_of(tint, stroke), Tints.ALL[tint].space)


func _join(code: String) -> void:
	_connecting()
	finder.join_code(link, code)


## Let in to a room by its creator.
func _enter(base: String, room: String, resume: String) -> void:
	finder.stop()
	_connecting()
	link.rejoin(base, room, resume)


func _connecting() -> void:
	state = State.CONNECTING
	lobby.visible = false
	_fresh = true
	_set_status("Joining the room…")


func _on_joining_failed(_why: String, reason: String) -> void:
	if state == State.LOBBY:
		lobby.show_page("rooms")
		_set_status(reason)
	elif alone:
		_open_lobby(reason)  # with the doodle still there
	else:
		_back_to_lobby(reason)


func _leave_room() -> void:
	_pens_up()
	grabber.release()
	link.send({"t": "game", "do": "skip"})  # nobody is left to draw it
	link.send({"t": "game", "do": "doodle"})
	_back_to_lobby("You left the room.")


func _back_to_lobby(reason: String) -> void:
	for hand in hands:
		_pens[hand].id = -1
	grabber.release()
	_close_pad()
	shape.drop()
	turns.start_over()
	pad.show_round(false)
	chimes.reset()
	canvas.clear()
	history.forget()
	way_back.visible = false
	_drawn_from = Vector3.INF
	_change_stroke("")
	_drops = 0
	link.leave()
	# Back to the middle, facing the same way as at the start.
	teleporter.go_to(camera.global_transform, Vector3.ZERO, Vector3.FORWARD)
	_open_lobby(reason)


# ------------------------------------------------------------------ messages

func _on_message(m: Dictionary) -> void:
	match m.get("t"):
		"joined":
			_drops = 0
			if state != State.DRAWING:
				_end_doodle()
				lobby.visible = false
				_fresh = true
			state = State.DRAWING
			_server_strokes.clear()
			_last_pose = Transform3D(Basis(), Vector3.INF)
			_set_status("You’re in")
			_update_callouts()
		"snapshot":
			_server_strokes.append_array(m.get("strokes", []))
			if int(m.get("part", 0)) == 0:
				_first_round = m.get("round", {})
			if int(m.get("part", 0)) == int(m.get("of", 1)) - 1:
				_agree_on_drawing()
		"room":
			if state == State.DRAWING:
				_people = m.get("viewers", [])
				pad.show_people(_people)
				chimes.people(_people)
		"round": _show_round(m.get("round", {}))


## After joining, the headset and the server must hold the same drawing. On the first
## visit the headset takes the server's copy. After a dropped connection its own copy
## wins, because the player may have kept drawing.
func _agree_on_drawing() -> void:
	link.send({"t": "scene", "name": scenery.current, "look": scenery.look})
	link.send({"t": "tint", "name": tint})
	if _fresh:
		_fresh = false
		for s in _server_strokes:
			var id := int(s.id)
			canvas.begin(id, int(s.get("g", id)), str(s.get("c", "")))
			canvas.add_points(id, PackedInt32Array(s.p))
			canvas.end(id)
		if _first_round.get("state", "idle") == "idle":
			_ask_game("new")  # offer a word straight away
	else:
		_pens_up()
		link.send({"t": "clear"})
		for s in canvas.finished():
			link.send_stroke(s[0], s[1], s[2], s[3])
	_server_strokes.clear()
	_show_round(_first_round)


func _send_pose(delta: float) -> void:
	_pose_t -= delta
	if _pose_t > 0.0:
		return
	_pose_t = 1.0 / RelayLink.RATE
	var g := camera.global_transform
	var still := true
	var holding := []
	for i in 2:
		var at := hands[i].aim.global_transform if hands[i].tracked else Transform3D()
		still = still and at.origin.distance_to(_last_hands[i].origin) < 0.002 and at.basis.z.dot(_last_hands[i].basis.z) > 0.9999
		holding.append(_seven(at) if hands[i].tracked else null)
	# A player who keeps still sends nothing.
	if still and g.origin.distance_to(_last_pose.origin) < 0.001 and g.basis.z.dot(_last_pose.basis.z) > 0.999995 and g.basis.x.dot(_last_pose.basis.x) > 0.999995:
		return
	_last_pose = g
	for i in 2:
		_last_hands[i] = hands[i].aim.global_transform if hands[i].tracked else Transform3D()
	var q := g.basis.get_rotation_quaternion()
	link.send({
		"t": "pose",
		"p": [snappedf(g.origin.x, 0.001), snappedf(g.origin.y, 0.001), snappedf(g.origin.z, 0.001)],
		"q": [snappedf(q.x, 0.0001), snappedf(q.y, 0.0001), snappedf(q.z, 0.0001), snappedf(q.w, 0.0001)],
		"h": holding,
	})


## A place and a turn as seven numbers.
static func _seven(at: Transform3D) -> Array:
	var q := at.basis.get_rotation_quaternion()
	return [snappedf(at.origin.x, 0.001), snappedf(at.origin.y, 0.001), snappedf(at.origin.z, 0.001), snappedf(q.x, 0.001), snappedf(q.y, 0.001), snappedf(q.z, 0.001), snappedf(q.w, 0.001)]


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
		canvas.begin(pen.id, pen.id, stroke)
		link.begin_stroke(pen.id, pen.id, stroke)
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
	history.added(pen.id)
	_drawn_from = camera.global_position
	pen.id = -1


func _send_points(pen: Dictionary) -> void:
	if pen.id != -1 and not pen.wire.is_empty():
		link.send({"t": "pts", "id": pen.id, "p": pen.wire})
		pen.wire = PackedInt32Array()


func _pens_up() -> void:
	for hand in hands:
		_pen_up(hand)


## Ends anything in progress, before the drawing changes another way.
func _settle() -> void:
	_pens_up()
	grabber.release()


func _undo() -> void:
	if shape.hand:
		shape.drop()
		_update_callouts()
	elif state == State.DRAWING:
		_settle()
		if not history.undo():
			_set_status("Nothing to undo")


func _redo() -> void:
	if state == State.DRAWING:
		_settle()
		if not history.redo():
			_set_status("Nothing to redo")


func _clear() -> void:
	if shape.hand:
		_undo()  # the button says Cancel
	elif state == State.DRAWING:
		_settle()
		history.clear()


## A new round starts on a clean page. The server cleans its copy itself.
func _clean_page() -> void:
	_settle()
	canvas.clear()
	history.forget()  # the next artist can't undo into the last drawing
	_drawn_from = Vector3.INF
	_set_status("Draw it! No letters or numbers.")


# ------------------------------------------------------------------ the pad and clue shapes

func _open_pad(hand: Hand) -> void:
	_settle()
	shape.drop()
	turns.close_card()
	pad.open(hand, camera.global_transform)
	chimes.play("open")
	hand.pulse(0.3, 0.02)


func _close_pad() -> void:
	if pad.hand:
		pad.close()
		if state == State.DRAWING:
			turns.open_card()  # if there's a word waiting


func _take_shape(which: String) -> void:
	var hand := _pressing if _pressing else pad.hand
	pad.close()
	shape.take(which, hand, Tints.ink_of(tint, stroke), Tints.ALL[tint].space)
	_update_callouts()


func _place_shape() -> void:
	var group := _next_id
	for wire in ClueShapes.wire(shape.shape, shape.placement(camera.global_transform)):
		canvas.begin(_next_id, group, stroke)
		canvas.add_points(_next_id, wire)
		canvas.end(_next_id)
		link.send_stroke(_next_id, group, wire, stroke)
		_next_id += 1
	history.added(group)
	_drawn_from = camera.global_position
	shape.hand.pulse(0.6, 0.04)
	chimes.play("place")
	shape.drop()
	_update_callouts()


# ------------------------------------------------------------------ the game

func _ask_game(action: String) -> void:
	if not link.is_open():
		_set_status("Reconnecting… try again in a moment.")
		return
	if action == "start":
		_clean_page()  # now, so nothing drawn from here on is lost
	link.send({"t": "game", "do": action})


func _show_round(round: Dictionary) -> void:
	if round.is_empty():
		return
	var before := turns.state
	turns.show_round(round)
	pad.show_round(turns.playing())
	if turns.playing() and before != "on":
		shape.drop()
		pad.close()
	if before == "on" and turns.state == "won":
		_settle()
		pad.close()
		chimes.play("correct")
		_place_in_front(turns.party, 1.1, -0.05)
	_update_callouts()


## The card may open by itself, when a round ends.
func _on_card_opened() -> void:
	_settle()
	pad.close()
	shape.drop()
	turns.place(camera.global_transform)


## Ink never hides an open panel.
func _part_ink() -> void:
	var panel: Node3D = pad if pad.visible else turns if turns.visible else null
	if panel:
		canvas.part_for(panel, (Pad.SIZE if panel == pad else Turns.SIZE) / 2.0 + Vector2.ONE * 0.03)
	elif _parted:
		canvas.part_for(null)
	_parted = panel != null


# ------------------------------------------------------------------ finding the way back

## Offers a way back once the player has wandered off from the drawing.
func _watch_distance(cam: Transform3D, delta: float) -> void:
	var spot := canvas.latest_spot()
	var lost := state == State.DRAWING and spot != Vector3.INF and not turns.visible and not pad.visible and Vector2(spot.x - cam.origin.x, spot.z - cam.origin.z).length() > LOST_DISTANCE
	if lost and not way_back.visible:
		way_back.reset()
	way_back.visible = lost
	if lost:
		way_back.follow(cam, delta)


## Returns to the side the drawing was made from, about an arm's length away.
func _go_back(_value: String) -> void:
	var spot := canvas.latest_spot()
	if spot == Vector3.INF:
		return
	var from := _drawn_from if _drawn_from != Vector3.INF else camera.global_position
	var away := Vector3(from.x - spot.x, 0, from.z - spot.z)
	away = away.normalized() * clampf(away.length(), 0.8, 1.4) if away.length() > 0.05 else Vector3.BACK
	teleporter.go_to(camera.global_transform, spot + away, spot)


# ------------------------------------------------------------------ pointing at panels

func _press(hand: Hand, button: RayButton) -> void:
	hand.pulse(0.5, 0.02)
	_pressing = hand
	button.pressed.emit(button.value)
	_pressing = null
	chimes.press(button)  # last, so that turning the sound on is heard


## Lets a hand point at buttons, or touch them. Returns true if it's at one.
func _point(hand: Hand) -> bool:
	if _poke_wait <= 0.0:
		for b in RayButton.all:
			if b.poke(hand.last_tip, hand.tip):
				_poke_wait = 0.35
				_press(hand, b)
				return true
	var pose := hand.aim.global_transform
	var best: RayButton = null
	var near := INF
	for b in RayButton.all:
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
		if not best.quiet:
			hand.pulse(0.15, 0.01)
			chimes.play("hover")
	laser.visible = true
	var start := pose * Hand.TIP
	var end := pose.origin - pose.basis.z * near
	if start.distance_to(end) > 0.01:
		laser.global_transform = Transform3D(Basis.looking_at(end - start) * Basis.from_scale(Vector3(1, 1, start.distance_to(end))), (start + end) / 2.0)
	if hand.just_pulled and not best.quiet and _poke_wait <= 0.0:
		_press(hand, best)
	return true


# ------------------------------------------------------------------ callouts

func _update_callouts() -> void:
	for hand in hands:
		var texts := {"trigger": "Select"}
		if state == State.DRAWING:
			var right := hand.side == "right"
			texts = {
				"trigger": "Hold to draw", "stick": "Move and turn", "grip": "Hold for the pad,\nor to move a line",
				"ax": "A  Redo" if right else "X  Redo", "by": "%s  Undo (hold: clear)" % ("B" if right else "Y"),
			}
			if shape.hand == hand:
				texts = {"trigger": "Place it", "by": "%s  Cancel" % ("B" if right else "Y")}
			elif grabber.is_touching(hand):
				texts.trigger = ""  # the X is there
				texts.grip = "Hold to move it"
		hand.set_callouts(texts)


# ------------------------------------------------------------------ every frame

func _on_moved(by: Transform3D) -> void:
	_pens_up()
	origin.global_transform = by * origin.global_transform
	for hand in hands:
		hand.jump(by)
	if _menu():
		_menu().place(camera.global_transform)
	_place_status()
	if turns.party.visible:
		_place_in_front(turns.party, 1.1, -0.05)


func _process(delta: float) -> void:
	_watch_speed(delta)

	if _status_left > 0.0:
		_status_left -= delta
		status.visible = _status_left > 0.0
	_poke_wait -= delta

	var cam := camera.global_transform
	_follow(delta)
	laser.visible = false
	var pointing := false
	for hand in hands:
		hand.update(delta)
		var drawing := state == State.DRAWING  # a press may change it halfway through
		var carrying := shape.hand == hand
		teleporter.update(hand, camera.global_transform, drawing and _pens[hand].id == -1 and not pad.visible)
		var holding := grabber.is_holding(hand)
		var busy := false
		if pad.hand == hand and not (hand.tracked and hand.gripped):
			chimes.play("close")
			_close_pad()
		if hand.tracked and _pens[hand].id == -1 and not holding and _point(hand):
			pointing = true
			busy = true
		elif not drawing or holding or pad.visible:
			pass
		elif carrying:
			if hand.just_pulled:
				_place_shape()
		elif hand.just_pulled and grabber.on_badge(hand):
			grabber.delete(hand)
			busy = true
		else:
			_draw_with(hand, delta)
			busy = _pens[hand].id != -1
		drawing = state == State.DRAWING
		grabber.update(hand, drawing and not busy and not carrying and not pad.visible, cam.origin, delta)
		if drawing and hand.just_gripped and not pad.visible and not grabber.is_touching(hand) and _pens[hand].id == -1:
			_open_pad(hand)
		var touching := grabber.is_touching(hand)
		if touching != _touching.get(hand, false):
			_touching[hand] = touching
			_update_callouts()
		if _pens[hand].id != -1:
			hand.show_tip("ball", _pens[hand].width)
		else:
			hand.show_tip("" if shape.hand == hand or grabber.is_holding(hand) else "arrow")
		hand.update_callouts(_pens[hand].id == -1 and not grabber.is_holding(hand) and not pad.visible, delta)
	if _hovered and not pointing:
		_hovered.hover(false)
		_hovered = null
	shape.update(camera.global_transform)
	turns.tick(delta, camera.global_transform)
	room_sign.update(alone and state == State.DRAWING and not status.visible, camera.global_transform, delta)
	if turns.playing():
		pad.show_clock(turns.clock_text())
	_part_ink()
	_watch_distance(camera.global_transform, delta)

	if state == State.DRAWING and link.is_open():
		_send_pose(delta)
		if link.sending_soon():
			for hand in hands:
				_send_points(_pens[hand])
			grabber.send()
