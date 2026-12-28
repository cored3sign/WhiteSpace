class_name RoomFinder
extends Node
## Looks for rooms in two places at once: the server on the internet, and one on the
## same Wi-Fi. Each has its own connection, so either can be missing.
##
## The server on the internet lists the rooms created at the headset's own internet
## address. Many networks, and phone hotspots above all, have two: IPv4 and IPv6. The
## phone may use one and the headset the other, so the headset asks over both.

signal rooms(list: Array)  # [{ id, name, base }], the ones on this Wi-Fi first
signal knocking(number: int)
signal refused(why: String)  # "no" from the room's creator, or "gone" if they can't answer
signal let_in(base: String, room: String, resume: String)
signal joining_failed(why: String, reason: String)
signal trouble(kind: String, until: int)  # "" once it's over; `until` is a Unix time, or 0

const HTTP_PORT := 8787
const DISCOVERY_PORT := 8788
const DISCOVER_MSG := "WHITESPACE_DISCOVER"
const HERE_MSG := "WHITESPACE_HERE"
const OFFLINE_AFTER := 6.0
const OTHER_WAY_TRIES := 3  # many networks have only one kind of address
const CHECK_AGAIN := 60.0  # seconds, when a server has said it's full or outdated
const KNEW_THE_CODE := ["taken", "full-room", "ended"]  # no use asking the other server
const LEAST_USEFUL := ["unreachable", "no-room", "ended"]  # the later, the better to show

var internet := ""  # the server's address, or "" to look only on this Wi-Fi
var trouble_kind := ""


## A place to look.
class Place:
	var link := RelayLink.new()
	var base := ""
	var answered := false
	var rooms := []
	var problem := ""  # as in `trouble`
	var fails := 0
	var again := -1.0  # seconds before asking once more


var _home := Place.new()
var _net := Place.new()
var _other_way := Place.new()  # the same server as _net, over the other kind of address
var _fixed_home := ""  # tests bring their own server, so they never meet a real one
var _searching := false
var _running := false
var _silent_for := 0.0
var _search_t := 0.0
var _searched_for := 0.0
var _udp := PacketPeerUDP.new()
var _probe := HTTPRequest.new()
var _limit := HTTPRequest.new()
var _on_limit := Callable()
var _knocked: Place
var _tries: Array[String] = []  # servers still to try a code on
var _code := ""
var _failure := []  # the most useful [why, reason] so far


func _ready() -> void:
	for place: Place in [_home, _net, _other_way]:
		add_child(place.link)
		place.link.received.connect(_on_message.bind(place))
		place.link.lost.connect(_on_lost.bind(place))
		place.link.refused.connect(_on_refused.bind(place))
		place.link.admitted.connect(func(room: String, resume: String) -> void:
			_knocked = null
			let_in.emit(place.base, room, resume))
	_probe.timeout = 1.5
	_probe.request_completed.connect(func(result: int, code: int, _h: PackedStringArray, _b: PackedByteArray) -> void:
		if _searching and result == HTTPRequest.RESULT_SUCCESS and code == 200:
			_found("ws://127.0.0.1:%d" % HTTP_PORT))
	add_child(_probe)
	_limit.timeout = 5.0
	_limit.request_completed.connect(func(result: int, code: int, _h: PackedStringArray, body: PackedByteArray) -> void:
		if result == HTTPRequest.RESULT_SUCCESS and (code == 429 or code >= 400 and body.get_string_from_utf8().contains("1027")):
			_on_limit.call())
	add_child(_limit)


## Tests set `home`. Otherwise the server on this Wi-Fi is searched for.
func start(relay: String, home := "", search := true) -> void:
	stop()
	_tries.clear()
	_failure = []
	_running = true
	internet = relay
	_fixed_home = home
	_searching = home == "" and search
	_search_t = 0.0
	_searched_for = 0.0
	_silent_for = 0.0
	if _searching:
		_udp.set_broadcast_enabled(true)
		_udp.bind(0)
	elif home != "":
		_look(_home, home)
	if relay != "":
		_look(_net, relay)


## The servers found so far are remembered, for join_code().
func stop() -> void:
	_running = false
	_searching = false
	_udp.close()
	_probe.cancel_request()
	_limit.cancel_request()
	_knocked = null
	for place: Place in [_home, _net, _other_way]:
		place.link.leave()
		place.answered = false
		place.rooms = []
		place.problem = ""
		place.fails = 0
		place.again = -1.0
	trouble_kind = ""


func is_running() -> bool:
	return _running


## The rooms found so far, the ones on this Wi-Fi first.
func found() -> Array:
	return _home.rooms + _net.rooms + _other_way.rooms


## The address to open on a phone, or "" if no server has answered.
func address() -> String:
	return Servers.readable(_net.base if _net.answered else _home.base if _home.answered else "")


func knock(id: String) -> void:
	for place: Place in [_home, _net, _other_way]:
		if place.rooms.any(func(r: Dictionary) -> bool: return r.id == id):
			_knocked = place
			place.link.knock(id)


## Stops waiting to be let in.
func cancel() -> void:
	if _knocked:
		_look(_knocked, _knocked.base)
	_knocked = null


## Tries a code on this Wi-Fi's server first, so that a room here can't be mistaken for
## a stranger's with the same number. Whoever gets a refusal calls try_next().
func join_code(link: RelayLink, code: String) -> void:
	_code = code
	_failure = []
	_tries.clear()
	if _home.answered:
		_tries.append(_home.base)
	if internet != "":
		_tries.append(internet)
	stop()
	if _tries.is_empty():
		joining_failed.emit("unreachable", "There’s no server to ask yet.\nChoose “Use another server” and type its address.")
	else:
		link.join(_tries.pop_front(), code)


## After a refusal: true if another server is being tried. If not, joining_failed says
## what went wrong.
func try_next(link: RelayLink, why: String, reason: String) -> bool:
	if _failure.is_empty() or LEAST_USEFUL.find(_failure[0]) >= 0 and (LEAST_USEFUL.find(why) < 0 or LEAST_USEFUL.find(why) > LEAST_USEFUL.find(_failure[0])):
		_failure = [why, reason]
	if not _tries.is_empty() and why not in KNEW_THE_CODE:
		link.join(_tries.pop_front(), _code)
		return true
	_tries.clear()
	var failure := _failure
	_failure = []
	joining_failed.emit(failure[0], failure[1])
	return false


## Past the daily limit, Cloudflare may answer in the server's place. Calls back only if so.
func ask_if_full(base: String, then: Callable) -> void:
	if not base.begins_with("wss://"):
		return
	_limit.cancel_request()
	_on_limit = then
	_limit.request(base.replace("wss://", "https://") + "/api/hello")


## The limit starts again at midnight UTC.
static func reopens() -> int:
	return (int(Time.get_unix_time_from_system()) / 86400 + 1) * 86400


func _look(place: Place, base: String) -> void:
	place.base = base
	place.again = -1.0
	place.link.look_nearby(base)


## Starts once _net has answered, which shows what kind of address it uses.
func _look_other_way() -> void:
	var family := _net.link.family_in_use()
	if family == 0 or Servers.readable(_net.base).get_slice(":", 0).is_valid_ip_address():
		return
	_other_way.link.family = 4 if family == 6 else 6
	_other_way.fails = 0
	_look(_other_way, _net.base)


func _stop_other_way() -> void:
	_other_way.link.leave()
	_other_way.again = -1.0
	_gone(_other_way)


func _found(base: String) -> void:
	_searching = false
	_udp.close()
	_look(_home, base)


func _process(delta: float) -> void:
	if not _running:
		return
	for place: Place in [_home, _net, _other_way]:
		if place.again >= 0.0:
			place.again -= delta
			if place.again < 0.0:
				_look(place, place.base)
	if _searching:
		_search(delta)
	_silent_for = 0.0 if _home.answered or _net.answered else _silent_for + delta
	_weigh()


func _search(delta: float) -> void:
	_search_t -= delta
	_searched_for += delta
	if _search_t <= 0.0:
		_search_t = 1.0
		_udp.set_dest_address("255.255.255.255", DISCOVERY_PORT)
		_udp.put_packet(DISCOVER_MSG.to_utf8_buffer())
		# For networks that block broadcasts: a server reached over the USB cable
		# with `adb reverse tcp:8787 tcp:8787`.
		if _searched_for > 3.0 and _probe.get_http_client_status() == HTTPClient.STATUS_DISCONNECTED:
			_probe.request("http://127.0.0.1:%d/privacy" % HTTP_PORT)
	while _udp.get_available_packet_count() > 0:
		var text := _udp.get_packet().get_string_from_utf8().strip_edges()
		if text.begins_with(HERE_MSG):
			var parts := text.split(" ")
			_found("ws://%s:%d" % [_udp.get_packet_ip(), int(parts[1]) if parts.size() > 1 else HTTP_PORT])
			return


func _on_message(m: Dictionary, place: Place) -> void:
	match m.get("t"):
		"nearby":
			var first := not place.answered
			place.answered = true
			place.problem = ""
			place.fails = 0
			place.rooms = m.get("rooms", []).map(func(r: Dictionary) -> Dictionary:
				return {"id": str(r.get("id")), "name": str(r.get("name")), "base": place.base})
			_list()
			if place == _net and first:
				_look_other_way()
		"knocking":
			if place == _knocked:
				knocking.emit(int(m.get("number", 0)))
		"refused":
			if place == _knocked:
				_knocked = null
				refused.emit(str(m.get("why")))


func _on_lost(place: Place) -> void:
	place.fails += 1
	_gone(place)
	if place == _other_way:
		if place.fails >= OTHER_WAY_TRIES:
			place.link.leave()
		return
	if place == _net:
		_stop_other_way()  # the next connection may use either kind
	if place == _net and place.fails % 4 == 2:
		ask_if_full(place.base, func() -> void: _on_refused("full-today", "", place))
	elif place == _home and place.fails == 2 and _fixed_home == "":
		place.link.leave()  # it may come back at another address
		place.fails = 0
		_searching = true
		_udp.set_broadcast_enabled(true)
		_udp.bind(0)


func _on_refused(why: String, _reason: String, place: Place) -> void:
	place.link.leave()
	place.problem = why if why in ["full-today", "update-app", "update-server"] else ""
	place.again = CHECK_AGAIN
	_gone(place)
	if place == _net:
		_stop_other_way()


func _gone(place: Place) -> void:
	place.answered = false
	place.rooms = []
	_list()
	if place == _knocked:
		_knocked = null
		joining_failed.emit("lost", "The connection dropped. Try again in a moment.")


func _list() -> void:
	rooms.emit(found())


## Says what's wrong, but only if it's in the player's way.
func _weigh() -> void:
	var kind := ""
	if found().is_empty():
		var problems := [_home.problem, _net.problem]
		if "update-app" in problems:
			kind = "update-app"
		elif "update-server" in problems:
			kind = "update-server"
		elif "full-today" in problems and not _home.answered:
			kind = "full-today"
		elif _silent_for > OFFLINE_AFTER:
			kind = "offline"
	if kind != trouble_kind:
		trouble_kind = kind
		trouble.emit(kind, reopens() if kind == "full-today" else 0)
