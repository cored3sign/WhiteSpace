class_name Tunnel
extends RefCounted
## Reaches a server over IPv4 or IPv6 only. Godot's WebSocket can't choose, so it connects
## to a port inside this app, and what it says is passed on. Only this app can use the
## port, for one connection. The server's certificate is checked as usual.

enum Step { FINDING, CONNECTING, SECURING, OPEN, FAILED }

const MOST_HEADER := 8192

var step := Step.FAILED

var _host := ""
var _port := 0
var _secure := false
var _asked := IP.RESOLVER_INVALID_ID
var _door := TCPServer.new()
var _near: StreamPeerTCP
var _far := StreamPeerTCP.new()
var _tls: StreamPeerTLS
var _header := PackedByteArray()  # of the request, until it's complete
var _header_sent := false
var _out := PackedByteArray()  # still to go to the server
var _in := PackedByteArray()  # still to go to the app


## Returns the address to connect to instead, or "" if that can't work.
func open(base: String, family: int) -> String:
	_secure = base.begins_with("wss://")
	var place := Servers.readable(base).get_slice("/", 0)
	_host = place.get_slice(":", 0)
	_port = int(place.get_slice(":", 1)) if place.contains(":") else 443 if _secure else 80
	if _host == "" or _host.is_valid_ip_address() or _door.listen(0, "127.0.0.1") != OK:
		return ""
	_asked = IP.resolve_hostname_queue_item(_host, IP.TYPE_IPV6 if family == 6 else IP.TYPE_IPV4)
	if _asked == IP.RESOLVER_INVALID_ID:
		close()
		return ""
	step = Step.FINDING
	return "ws://127.0.0.1:%d" % _door.get_local_port()


func close() -> void:
	step = Step.FAILED
	if _asked != IP.RESOLVER_INVALID_ID:
		IP.erase_resolve_item(_asked)
		_asked = IP.RESOLVER_INVALID_ID
	_door.stop()
	if _near:
		_near.disconnect_from_host()
	_far.disconnect_from_host()


func poll() -> void:
	if step == Step.FAILED:
		return
	if not _near and _door.is_connection_available():
		_near = _door.take_connection()
		_door.stop()
	match step:
		Step.FINDING: _find()
		Step.CONNECTING: _connect()
		Step.SECURING: _secured()
		Step.OPEN: _pass_on()


func _find() -> void:
	var status := IP.get_resolve_item_status(_asked)
	if status == IP.RESOLVER_STATUS_WAITING:
		return
	var address := IP.get_resolve_item_address(_asked) if status == IP.RESOLVER_STATUS_DONE else ""
	if address == "" or _far.connect_to_host(address, _port) != OK:
		close()
	else:
		step = Step.CONNECTING


func _connect() -> void:
	_far.poll()
	match _far.get_status():
		StreamPeerTCP.STATUS_CONNECTED:
			_far.set_no_delay(true)
			if not _secure:
				step = Step.OPEN
				return
			_tls = StreamPeerTLS.new()
			if _tls.connect_to_stream(_far, _host, TLSOptions.client()) == OK:
				step = Step.SECURING
			else:
				close()
		StreamPeerTCP.STATUS_CONNECTING: pass
		_: close()


func _secured() -> void:
	_tls.poll()
	match _tls.get_status():
		StreamPeerTLS.STATUS_CONNECTED: step = Step.OPEN
		StreamPeerTLS.STATUS_HANDSHAKING: pass
		_: close()


func _pass_on() -> void:
	if not _near:
		return
	_near.poll()
	var far: StreamPeer = _tls if _secure else _far
	far.poll()
	_out.append_array(_named(_read(_near)))
	_in.append_array(_read(far))
	_out = _write(far, _out)
	_in = _write(_near, _in)
	var far_open := _tls.get_status() == StreamPeerTLS.STATUS_CONNECTED if _secure else _far.get_status() == StreamPeerTCP.STATUS_CONNECTED
	if not far_open or _near.get_status() != StreamPeerTCP.STATUS_CONNECTED:
		close()


static func _read(from: StreamPeer) -> PackedByteArray:
	var size := from.get_available_bytes()
	if size <= 0:
		return PackedByteArray()
	var got := from.get_partial_data(size)
	return got[1] if got[0] == OK else PackedByteArray()


## Returns what didn't fit, for the next time.
static func _write(to: StreamPeer, bytes: PackedByteArray) -> PackedByteArray:
	if bytes.is_empty():
		return bytes
	var sent := to.put_partial_data(bytes)
	return bytes.slice(sent[1]) if sent[0] == OK else bytes


## The request asks for this app's own port. The server must see its own name.
func _named(bytes: PackedByteArray) -> PackedByteArray:
	if _header_sent or bytes.is_empty():
		return bytes
	_header.append_array(bytes)
	var text := _header.get_string_from_ascii()
	if not text.contains("\r\n\r\n"):
		if _header.size() > MOST_HEADER:
			close()
		return PackedByteArray()
	_header_sent = true
	var usual := _port == (443 if _secure else 80)
	var line := RegEx.create_from_string("(?i)\\r\\nHost:[^\\r]*")
	return line.sub(text, "\r\nHost: " + (_host if usual else "%s:%d" % [_host, _port])).to_ascii_buffer()
