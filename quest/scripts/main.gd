extends Node3D
## WhiteSpace Quest app.
##
## Flow: find the server on the LAN -> type the 4-digit room code -> draw.
## Drawing: pinch thumb + middle finger; the line comes from the index fingertip.
## Strokes and head pose stream to the server, which relays them to the phones.

const HTTP_PORT := 8787
const DISCOVERY_PORT := 8788
const DISCOVER_MSG := "WHITESPACE_DISCOVER"
const HERE_MSG := "WHITESPACE_HERE"

const PINCH_ON := 0.018  # metres between thumb and middle fingertips to start drawing
const PINCH_OFF := 0.032  # ...and to stop (hysteresis avoids flicker)
const TIP_SMOOTHING := 0.5  # 0 = raw fingertip, closer to 1 = smoother but laggier
const POSE_HZ := 30.0

enum State { DISCOVERING, ENTER_CODE, CONNECTING, DRAWING }

var state := State.DISCOVERING
var origin: XROrigin3D
var camera: XRCamera3D
var canvas: StrokeCanvas
var status: Label3D
var keypad: Node3D
var code_label: Label3D
var toolbar: Node3D
var buttons: Array[PokeButton] = []
var tip_markers := {}  # hand name -> MeshInstance3D

var udp := PacketPeerUDP.new()
var probe: HTTPRequest
var server_host := ""
var server_port := HTTP_PORT
var discover_t := 0.0
var discover_elapsed := 0.0

var ws := WebSocketPeer.new()
var ws_was_open := false
var room_code := ""
var typed := ""
var reconnect_t := -1.0
var pose_t := 0.0
var next_id := int(Time.get_unix_time_from_system() * 1000.0)

# Per-hand pen state.
var pens := {
	"left": {"down": false, "id": -1, "tip": Vector3.ZERO, "has_tip": false, "pending": []},
	"right": {"down": false, "id": -1, "tip": Vector3.ZERO, "has_tip": false, "pending": []},
}


func _ready() -> void:
	var xr := XRServer.find_interface("OpenXR")
	if xr and xr.is_initialized():
		get_viewport().use_xr = true
	else:
		push_warning("OpenXR is not running; showing a flat preview.")

	_build_world()
	udp.set_broadcast_enabled(true)
	udp.bind(0)
	probe = HTTPRequest.new()
	probe.timeout = 1.5
	add_child(probe)
	probe.request_completed.connect(_on_probe)
	_set_status("Looking for the WhiteSpace server on your Wi-Fi…")


# ------------------------------------------------------------------ world

func _build_world() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color.WHITE
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.WHITE
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)

	origin = XROrigin3D.new()
	add_child(origin)
	camera = XRCamera3D.new()
	camera.position = Vector3(0, 1.6, 0)  # replaced by the headset once tracking starts
	origin.add_child(camera)

	# A faint floor disc, so up and down feel grounded in all that white.
	var floor_mat := StandardMaterial3D.new()
	floor_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	floor_mat.albedo_color = Color(0.95, 0.95, 0.95)
	var disc := CylinderMesh.new()
	disc.top_radius = 2.5
	disc.bottom_radius = 2.5
	disc.height = 0.002
	disc.material = floor_mat
	var floor_mesh := MeshInstance3D.new()
	floor_mesh.mesh = disc
	add_child(floor_mesh)

	canvas = StrokeCanvas.new()
	add_child(canvas)

	status = Label3D.new()
	status.font_size = 40
	status.pixel_size = 0.0008
	status.modulate = Color(0.2, 0.2, 0.2)
	status.outline_size = 0
	status.width = 900
	status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(status)

	for hand in ["left", "right"]:
		var m := MeshInstance3D.new()
		var s := SphereMesh.new()
		s.radius = 0.006
		s.height = 0.012
		var mat := StandardMaterial3D.new()
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.albedo_color = Color(0.55, 0.55, 0.55)
		s.material = mat
		m.mesh = s
		m.visible = false
		add_child(m)
		tip_markers[hand] = m

	_build_keypad()
	_build_toolbar()


func _build_keypad() -> void:
	keypad = Node3D.new()
	keypad.visible = false
	add_child(keypad)
	code_label = Label3D.new()
	code_label.font_size = 96
	code_label.pixel_size = 0.0006
	code_label.modulate = Color.BLACK
	code_label.outline_size = 0
	code_label.position = Vector3(0, 0.12, 0)
	keypad.add_child(code_label)
	var keys := ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Del", "0", "OK"]
	for i in keys.size():
		var b := PokeButton.new().setup(keys[i], keys[i])
		b.position = Vector3((i % 3 - 1) * 0.08, 0.05 - (i / 3) * 0.06, 0)
		b.pressed.connect(_on_key)
		keypad.add_child(b)
		buttons.append(b)


func _build_toolbar() -> void:
	toolbar = Node3D.new()
	toolbar.visible = false
	add_child(toolbar)
	var defs := [["Undo", "undo"], ["Clear", "clear"]]
	for i in defs.size():
		var b := PokeButton.new().setup(defs[i][0], defs[i][1], 0.1)
		b.position = Vector3(i * 0.12, 0, 0)
		b.pressed.connect(_on_tool)
		toolbar.add_child(b)
		buttons.append(b)


## Places a panel in front of the player, facing them.
func _place_in_front(node: Node3D, distance: float, drop: float, side: float = 0.0) -> void:
	var cam := camera.global_transform
	var fwd := -cam.basis.z
	fwd.y = 0
	fwd = fwd.normalized() if fwd.length() > 0.01 else Vector3.FORWARD
	var right := fwd.cross(Vector3.UP)
	var pos := cam.origin + fwd * distance + right * side + Vector3.DOWN * drop
	var away := pos - Vector3(cam.origin.x, pos.y, cam.origin.z)
	node.global_transform = Transform3D(Basis.looking_at(away, Vector3.UP), pos)


func _set_status(text: String) -> void:
	status.text = text
	_place_in_front(status, 1.2, -0.15)


# ------------------------------------------------------------------ discovery

func _discover(delta: float) -> void:
	discover_t -= delta
	discover_elapsed += delta
	if discover_t <= 0.0:
		discover_t = 1.0
		udp.set_dest_address("255.255.255.255", DISCOVERY_PORT)
		udp.put_packet(DISCOVER_MSG.to_utf8_buffer())
		# Fallback for networks that block broadcasts: the server reached over
		# the USB cable with `adb reverse tcp:8787 tcp:8787`.
		if discover_elapsed > 3.0 and probe.get_http_client_status() == HTTPClient.STATUS_DISCONNECTED:
			probe.request("http://127.0.0.1:%d/api/rooms/0000" % HTTP_PORT)
		if discover_elapsed > 6.0:
			_set_status("Still looking for the server…\nIs it running on the Mac, on the same Wi-Fi?\n(Or plug in USB and run: adb reverse tcp:8787 tcp:8787)")
	while udp.get_available_packet_count() > 0:
		var text := udp.get_packet().get_string_from_utf8().strip_edges()
		if text.begins_with(HERE_MSG):
			var parts := text.split(" ")
			if parts.size() > 1:
				server_port = int(parts[1])
			_found_server(udp.get_packet_ip())
			return


func _on_probe(result: int, code: int, _h: PackedStringArray, _b: PackedByteArray) -> void:
	if state == State.DISCOVERING and result == HTTPRequest.RESULT_SUCCESS and (code == 404 or code == 200):
		server_port = HTTP_PORT
		_found_server("127.0.0.1")


func _found_server(host: String) -> void:
	server_host = host
	state = State.ENTER_CODE
	typed = ""
	_update_code_label()
	_place_in_front(keypad, 0.42, 0.25)
	keypad.visible = true
	_set_status("Found the server. Enter the room code from the lobby.")


# ------------------------------------------------------------------ input

func _on_key(v: String) -> void:
	if state != State.ENTER_CODE:
		return
	if v == "Del":
		typed = typed.substr(0, max(typed.length() - 1, 0))
	elif v == "OK":
		if typed.length() == 4:
			_join(typed)
		return
	elif typed.length() < 4:
		typed += v
	_update_code_label()


func _update_code_label() -> void:
	var shown := ""
	for i in 4:
		shown += (typed[i] if i < typed.length() else "_") + " "
	code_label.text = shown.strip_edges()


func _on_tool(v: String) -> void:
	if state != State.DRAWING:
		return
	if v == "undo":
		if canvas.remove_last() != -1:
			_send({"t": "undo"})
	elif v == "clear":
		canvas.clear()
		_send({"t": "clear"})


func _hand_tracker(hand: String) -> XRHandTracker:
	return XRServer.get_tracker(StringName("/user/hand_tracker/" + hand)) as XRHandTracker


func _joint(t: XRHandTracker, joint: XRHandTracker.HandJoint) -> Variant:
	if not (t.get_hand_joint_flags(joint) & XRHandTracker.HAND_JOINT_FLAG_POSITION_VALID):
		return null
	return origin.global_transform * t.get_hand_joint_transform(joint).origin


func _update_hands() -> Array[Vector3]:
	var tips: Array[Vector3] = []
	for hand in pens:
		var pen: Dictionary = pens[hand]
		var marker: MeshInstance3D = tip_markers[hand]
		var t := _hand_tracker(hand)
		var index_tip: Variant = null
		var pinch := INF
		if t and t.has_tracking_data:
			index_tip = _joint(t, XRHandTracker.HAND_JOINT_INDEX_FINGER_TIP)
			var thumb: Variant = _joint(t, XRHandTracker.HAND_JOINT_THUMB_TIP)
			var middle: Variant = _joint(t, XRHandTracker.HAND_JOINT_MIDDLE_FINGER_TIP)
			if thumb != null and middle != null:
				pinch = (thumb as Vector3).distance_to(middle)
		if index_tip == null:
			marker.visible = false
			_pen_up(pen)
			pen.has_tip = false
			continue

		pen.tip = index_tip if not pen.has_tip else (pen.tip as Vector3).lerp(index_tip, 1.0 - TIP_SMOOTHING)
		pen.has_tip = true
		marker.visible = true
		marker.global_position = pen.tip
		tips.append(index_tip)

		if state != State.DRAWING:
			continue
		if not pen.down and pinch < PINCH_ON:
			pen.down = true
			pen.id = next_id
			next_id += 1
			canvas.begin(pen.id)
			_send({"t": "begin", "id": pen.id})
		elif pen.down and pinch > PINCH_OFF:
			_pen_up(pen)
		if pen.down and canvas.add_point(pen.id, pen.tip):
			var p: Vector3 = pen.tip
			pen.pending.append_array([snappedf(p.x, 0.001), snappedf(p.y, 0.001), snappedf(p.z, 0.001)])
	return tips


func _pen_up(pen: Dictionary) -> void:
	if not pen.down:
		return
	_flush(pen)
	_send({"t": "end", "id": pen.id})
	pen.down = false
	pen.id = -1


func _flush(pen: Dictionary) -> void:
	if pen.pending.size() > 0 and pen.id != -1:
		_send({"t": "pts", "id": pen.id, "p": pen.pending})
		pen.pending = []


# ------------------------------------------------------------------ network

func _join(code: String) -> void:
	room_code = code
	state = State.CONNECTING
	keypad.visible = false
	_set_status("Joining room %s…" % code)
	_open_socket()


func _open_socket() -> void:
	ws = WebSocketPeer.new()
	ws_was_open = false
	var url := "ws://%s:%d/ws?role=quest&room=%s" % [server_host, server_port, room_code]
	if ws.connect_to_url(url) != OK:
		_back_to_code("Couldn't reach the server. Check the Wi-Fi and try again.")


func _send(msg: Dictionary) -> void:
	if ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
		ws.send_text(JSON.stringify(msg))


func _poll_socket() -> void:
	ws.poll()
	var st := ws.get_ready_state()
	if st == WebSocketPeer.STATE_OPEN:
		ws_was_open = true
		while ws.get_available_packet_count() > 0:
			var msg: Variant = JSON.parse_string(ws.get_packet().get_string_from_utf8())
			if msg is Dictionary:
				_handle(msg)
	elif st == WebSocketPeer.STATE_CLOSED and state in [State.CONNECTING, State.DRAWING] and reconnect_t < 0.0:
		var code := ws.get_close_code()
		if code == 4000 or not ws_was_open and state == State.CONNECTING:
			_back_to_code(ws.get_close_reason() if ws.get_close_reason() != "" else "Couldn't join that room.")
		else:
			_set_status("Connection lost. Reconnecting…")
			reconnect_t = 2.0


func _handle(msg: Dictionary) -> void:
	match msg.get("t"):
		"joined":
			state = State.DRAWING
			_set_status("Room %s · pinch thumb and middle finger to draw" % room_code)
			_place_in_front(toolbar, 0.45, 0.35, -0.25)
			toolbar.visible = true
		"snapshot":
			# After a reconnect, the server's copy is the truth.
			if canvas.is_empty():
				for s in msg.get("strokes", []):
					var id := int(s.id)
					canvas.begin(id)
					var p: Array = s.p
					for i in range(0, p.size() - 2, 3):
						canvas.add_point(id, Vector3(p[i], p[i + 1], p[i + 2]))
		"room":
			if state == State.DRAWING:
				var n: int = msg.get("viewers", []).size()
				_set_status("Room %s · %d watching · pinch thumb and middle finger to draw" % [room_code, n])
		"error":
			_back_to_code(str(msg.get("msg", "Something went wrong.")))


func _back_to_code(reason: String) -> void:
	state = State.ENTER_CODE
	toolbar.visible = false
	typed = ""
	_update_code_label()
	_place_in_front(keypad, 0.42, 0.25)
	keypad.visible = true
	_set_status(reason)


# ------------------------------------------------------------------ frame

func _process(delta: float) -> void:
	if state == State.DISCOVERING:
		_discover(delta)

	var tips := _update_hands()
	for b in buttons:
		b.poke(tips)

	if state in [State.CONNECTING, State.DRAWING]:
		_poll_socket()
	if reconnect_t >= 0.0:
		reconnect_t -= delta
		if reconnect_t < 0.0:
			_open_socket()

	if state == State.DRAWING:
		for hand in pens:
			_flush(pens[hand])
		pose_t -= delta
		if pose_t <= 0.0:
			pose_t = 1.0 / POSE_HZ
			var g := camera.global_transform
			var q := g.basis.get_rotation_quaternion()
			_send({
				"t": "pose",
				"p": [snappedf(g.origin.x, 0.001), snappedf(g.origin.y, 0.001), snappedf(g.origin.z, 0.001)],
				"q": [snappedf(q.x, 0.0001), snappedf(q.y, 0.0001), snappedf(q.z, 0.0001), snappedf(q.w, 0.0001)],
			})
