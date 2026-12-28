class_name RelayLink
extends Node
## The connection to the server. Messages are bundled and sent 15 times a second,
## which keeps traffic and battery use low. After a drop it reconnects by itself.

signal received(message: Dictionary)
signal admitted(room: String, resume: String)  # let in to a nearby room: connect again with rejoin()
signal refused(why: String, reason: String)  # why: see "error" in AGENTS.md, or "unreachable", "update-server"
signal lost  # dropped, or couldn’t connect; it tries again by itself

const RATE := 15.0
const RETRY_SECONDS := 2.0  # then longer each time, up to
const RETRY_MOST := 15.0
const MAX_BUNDLE := 60
const MAX_BYTES := 100000
const PROTOCOL := 5  # see server/rooms.js
const PING := "{\"t\":\"ping\"}"  # see server/rooms.js
const REPLACED := 4001
const REFUSED := 4000  # the server explained why; don't retry

var active := false
var ask_after := 20.0  # seconds of silence before asking whether the server is still there
var family := 0  # 4 or 6 to connect only over IPv4 or IPv6
var patience := 8.0  # seconds to wait for it to connect or answer

var _socket: WebSocketPeer
var _tunnel: Tunnel  # if `family` is set
var _base := ""
var _room := ""  # the code, and after joining the room's own id
var _looking := false  # not in a room yet: asking which ones are nearby
var _closing: Array[WebSocketPeer] = []
var _resume := ""
var _opened := false
var _outbox: Array[Dictionary] = []
var _send_t := 0.0
var _retry_t := -1.0
var _fails := 0  # in a row
var _quiet := 0.0  # seconds since anything arrived
var _asked := false


## base is like "ws://192.168.1.20:8787" or "wss://example.com".
func join(base: String, code: String) -> void:
	rejoin(base, code, "")


## With the key of a room this headset was let in to.
func rejoin(base: String, room: String, resume: String) -> void:
	leave()
	_base = base
	_resume = resume
	_room = room
	_looking = false
	_open()


## Asks for the rooms on this network. The answers arrive as "nearby" messages.
func look_nearby(base: String) -> void:
	leave()
	_base = base
	_resume = ""
	_looking = true
	_open()


## Asks to be let in to a nearby room.
func knock(id: String) -> void:
	send({"t": "knock", "id": id})


func leave() -> void:
	if active and is_open():
		while not _outbox.is_empty():
			_flush()
	active = false
	_opened = false
	_retry_t = -1.0
	_fails = 0
	_outbox.clear()
	if _socket:
		if _tunnel:
			_socket.close(-1)
			_tunnel.close()
			_tunnel = null
		else:
			_socket.close()
			_closing.append(_socket)  # _process sees it through
		_socket = null


func send_stroke(id: int, group: int, wire: PackedInt32Array, color := "") -> void:
	begin_stroke(id, group, color)
	for i in range(0, wire.size(), 4000):
		send({"t": "pts", "id": id, "p": wire.slice(i, i + 4000)})
	send({"t": "end", "id": id})


func begin_stroke(id: int, group: int, color: String) -> void:
	var m := {"t": "begin", "id": id, "g": group}
	if color != "":
		m.c = color
	send(m)


## 4 or 6: what the open connection uses. 0 if there isn't one.
func family_in_use() -> int:
	return 0 if not is_open() else 6 if _socket.get_connected_host().contains(":") else 4


func is_open() -> bool:
	return active and _socket and _socket.get_ready_state() == WebSocketPeer.STATE_OPEN


## True on the frame just before a bundle goes out: the moment to add pen points.
func sending_soon() -> bool:
	return _send_t <= get_process_delta_time()


func send(message: Dictionary) -> void:
	if is_open():
		_outbox.append(message)


func _open() -> void:
	active = true
	_quiet = 0.0
	_asked = false
	_outbox.clear()
	_socket = WebSocketPeer.new()
	_socket.inbound_buffer_size = 4 * 1024 * 1024
	_socket.outbound_buffer_size = 1024 * 1024
	_socket.max_queued_packets = 4096
	var base := _base
	if family:
		if _tunnel:
			_tunnel.close()
		_tunnel = Tunnel.new()
		base = _tunnel.open(_base, family)
		if base == "":
			_try_later()
			return
	var url := "%s/ws?v=%d&role=" % [base, PROTOCOL]
	url += "nearby" if _looking else "quest&room=%s&resume=%s" % [_room, _resume]
	if _socket.connect_to_url(url) != OK:
		_try_later()


func _try_later() -> void:
	_retry_t = minf(RETRY_SECONDS * pow(2.0, _fails), RETRY_MOST)
	_fails += 1
	lost.emit()


func _process(delta: float) -> void:
	for old: WebSocketPeer in _closing.duplicate():
		old.poll()
		if old.get_ready_state() == WebSocketPeer.STATE_CLOSED:
			_closing.erase(old)
	if not active:
		return
	if _retry_t >= 0.0:
		_retry_t -= delta
		if _retry_t < 0.0:
			_open()
		return
	if _tunnel:
		_tunnel.poll()
	_socket.poll()
	_quiet += delta
	match _socket.get_ready_state():
		WebSocketPeer.STATE_OPEN:
			while active and _socket.get_available_packet_count() > 0:
				_quiet = 0.0
				_asked = false
				_receive(JSON.parse_string(_socket.get_packet().get_string_from_utf8()))
			_send_t -= delta
			if active and _send_t <= 0.0:
				_send_t = 1.0 / RATE
				_flush()
			if active and _quiet > ask_after + patience:
				_give_up()
			elif active and _quiet > ask_after and not _asked:
				_asked = true
				_socket.send_text(PING)
		WebSocketPeer.STATE_CONNECTING:
			if _quiet > patience:
				_give_up()
		WebSocketPeer.STATE_CLOSED:
			_on_closed(_socket.get_close_code(), _socket.get_close_reason())


## The connection died without either end being told.
func _give_up() -> void:
	_socket.close(-1)  # at once, since nobody is there to say goodbye to
	_on_closed(-1, "")


## `reason` is "why: what to tell the player" if the server gave one.
func _on_closed(code: int, reason: String) -> void:
	if code == REPLACED:
		_refuse("taken", "Another headset has joined this room.")
	elif code == REFUSED and reason != "":
		_refuse(reason.get_slice(": ", 0), reason.substr(reason.find(": ") + 2))
	elif _looking or _opened:
		_try_later()
	else:
		_refuse("unreachable", "Couldn’t reach the server. Check the connection and try again.")


func _receive(message: Variant) -> void:
	if message is Array:
		for m in message:
			_receive(m)
	elif message is Dictionary:
		var t: String = str(message.get("t"))
		if t in ["joined", "nearby"] and int(message.get("v", 0)) < PROTOCOL:
			_refuse("update-server", "This server needs updating before this app can use it.")
			return
		if t == "admitted":
			leave()
			admitted.emit(str(message.get("room")), str(message.get("resume")))
			return
		elif t == "joined":
			_opened = true
			_fails = 0
			_looking = false
			_resume = str(message.get("resume", ""))
			_room = str(message.get("room", _room))
		elif t == "nearby":
			_fails = 0
		received.emit(message)


func _refuse(why: String, reason: String) -> void:
	leave()
	refused.emit(why, reason)


## Sends one bundle. A backlog, such as a whole drawing after a reconnect, goes out
## over several turns so no single message gets too big.
func _flush() -> void:
	var parts := PackedStringArray()
	var size := 0
	while not _outbox.is_empty() and parts.size() < MAX_BUNDLE and size < MAX_BYTES:
		var text := JSON.stringify(_outbox.pop_front())
		size += text.length()
		parts.append(text)
	if not parts.is_empty():
		_socket.send_text("[%s]" % ",".join(parts))
