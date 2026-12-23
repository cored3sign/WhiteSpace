class_name RelayLink
extends Node
## The connection to the server. Messages are bundled and sent 15 times a second,
## which keeps traffic and battery use low. After a drop it reconnects by itself.

signal received(message: Dictionary)
signal refused(reason: String)
signal lost

const RATE := 15.0
const RETRY_SECONDS := 2.0
const MAX_BUNDLE := 60
const MAX_BYTES := 100000
const REFUSED := 4000  # the server explained why; don't retry

var active := false

var _socket: WebSocketPeer
var _base := ""
var _code := ""
var _resume := ""
var _opened := false
var _outbox: Array[Dictionary] = []
var _send_t := 0.0
var _retry_t := -1.0


## base is like "ws://192.168.1.20:8787" or "wss://example.com".
func join(base: String, code: String) -> void:
	_base = base
	if code != _code:
		_resume = ""
	_code = code
	_opened = false
	_open()


func leave() -> void:
	active = false
	_retry_t = -1.0
	_outbox.clear()
	if _socket:
		_socket.close()


func is_open() -> bool:
	return active and _socket.get_ready_state() == WebSocketPeer.STATE_OPEN


## True on the frame just before a bundle goes out: the moment to add pen points.
func sending_soon() -> bool:
	return _send_t <= get_process_delta_time()


func send(message: Dictionary) -> void:
	if is_open():
		_outbox.append(message)


func _open() -> void:
	active = true
	_outbox.clear()
	_socket = WebSocketPeer.new()
	_socket.inbound_buffer_size = 4 * 1024 * 1024
	_socket.outbound_buffer_size = 1024 * 1024
	_socket.max_queued_packets = 4096
	var url := "%s/ws?role=quest&room=%s" % [_base, _code]
	if _resume != "":
		url += "&resume=" + _resume
	if _socket.connect_to_url(url) != OK:
		_retry_t = RETRY_SECONDS


func _process(delta: float) -> void:
	if not active:
		return
	if _retry_t >= 0.0:
		_retry_t -= delta
		if _retry_t < 0.0:
			_open()
		return
	_socket.poll()
	match _socket.get_ready_state():
		WebSocketPeer.STATE_OPEN:
			while active and _socket.get_available_packet_count() > 0:
				_receive(JSON.parse_string(_socket.get_packet().get_string_from_utf8()))
			_send_t -= delta
			if active and _send_t <= 0.0:
				_send_t = 1.0 / RATE
				_flush()
		WebSocketPeer.STATE_CLOSED:
			if _socket.get_close_code() == REFUSED or not _opened:
				active = false
				var reason := _socket.get_close_reason()
				refused.emit(reason if reason != "" else "Couldn't reach the server. Check the Wi-Fi and try again.")
			else:
				_retry_t = RETRY_SECONDS
				lost.emit()


func _receive(message: Variant) -> void:
	if message is Array:
		for m in message:
			_receive(m)
	elif message is Dictionary:
		if message.get("t") == "joined":
			_opened = true
			_resume = str(message.get("resume", ""))
		received.emit(message)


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
