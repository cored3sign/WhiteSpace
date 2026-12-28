class_name HeadsetLobby
extends Floater
## Where the headset player starts: ask to join a room nearby, or type its code, and
## choose a scene and a color, which appear all around them straight away.

signal join(code: String)
signal knock(id: String)
signal doodle  # draw alone, without a room
signal gave_up  # stopped waiting to be let in
signal server_typed(address: String)
signal server_dropped  # back to the usual server
signal server_left  # closed the page without choosing
signal scene_chosen(scene: String)
signal tint_chosen(tint: String)

const CODE_LENGTH := 6
const MOST_ROOMS := 4
const LETTERS := ["1234567890", "qwertyuiop", "asdfghjkl-", "zxcvbnm."]
const LONGEST_ADDRESS := 80
const SERVER_PAGE := "Server address"

var typed := ""
var has_server := false  # one on the internet, not only on this Wi-Fi
var address := ""

var _speaker := SpeakerButton.new()
var _pages := {}  # "rooms", "code", "wait", "server" -> Node3D
var _look := Node3D.new()  # scenes and colors
var _letters := {}
var _address := Label3D.new()
var _server_note: Label3D
var _rooms: Array[RayButton] = []
var _listed := []
var _empty := Label3D.new()
var _number := Label3D.new()
var _waiting_for := Label3D.new()
var _code := Label3D.new()
var _keys := {}
var _scenes := {}
var _tints := {}
var _links := {}


func _ready() -> void:
	visible = false
	distance = 0.8
	height = -0.15
	loose = 0.4
	add_child(RayButton.backing(Vector2(0.94, 0.62), Vector2(0, 0.045)))
	var logo := Sprite3D.new()
	logo.texture = preload("res://icon/logo.svg")
	logo.pixel_size = 0.3 / logo.texture.get_width()
	logo.position.y = 0.285
	add_child(logo)
	_speaker.build().position = Vector3(0.415, 0.3, 0)
	add_child(_speaker)
	add_child(_look)
	for page in ["rooms", "code", "wait", "server"]:
		_pages[page] = Node3D.new()
		_pages[page].position.x = 0.0 if page == "server" else -0.25
		add_child(_pages[page])
	_heading("Rooms near you", Vector2(0, 0.19), _pages.rooms)
	_heading("Room code", Vector2(0, 0.19), _pages.code)
	_heading("Scene", Vector2(0.09, 0.19), _look)
	_heading("Color", Vector2(0.32, 0.19), _look)

	for i in MOST_ROOMS:
		var b := _button("", str(i), Vector3(0, 0.13 - i * 0.06, 0), 0.38, _on_room, _pages.rooms, 0.052)
		b.visible = false
		_rooms.append(b)
	_style(_empty, 44, 0.0005)
	_empty.position.y = 0.06
	_pages.rooms.add_child(_empty)
	_links.doodle = _button("Just doodle", "doodle", Vector3(0, -0.112, 0), 0.38, _on_link, _pages.rooms, 0.052)
	_links.doodle.set_strong(true)
	_links.code = _button("Enter a code instead", "code", Vector3(0, -0.171, 0), 0.38, _on_link, _pages.rooms, 0.052)
	_links.server = _button("Use another server", "server", Vector3(0, -0.23, 0), 0.38, _on_link, _pages.rooms, 0.052)

	_style(_code, 96, 0.0006)
	_code.position.y = 0.14
	_pages.code.add_child(_code)
	var keys := ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Del", "0", "Join"]
	for i in keys.size():
		_keys[keys[i]] = _button(keys[i], keys[i], Vector3((i % 3 - 1) * 0.105, 0.072 - (i / 3) * 0.068, 0), 0.095, _on_key, _pages.code)
		if keys[i].is_valid_int():
			_keys[keys[i]].note = 9 if keys[i] == "0" else int(keys[i]) - 1
	_links.rooms = _button("Rooms near you", "rooms", Vector3(0, -0.21, 0), 0.3, _on_link, _pages.code)

	_style(_waiting_for, 48, 0.0005)
	_waiting_for.position.y = 0.17
	_pages.wait.add_child(_waiting_for)
	_style(_number, 220, 0.0008)
	_number.position.y = 0.04
	_pages.wait.add_child(_number)
	var help := Label3D.new()
	_style(help, 40, 0.0005)
	help.modulate = Color(0.36, 0.36, 0.39)
	help.text = "The same number is on the phone\nthat created the room."
	help.position.y = -0.1
	_pages.wait.add_child(help)
	_links.cancel = _button("Cancel", "cancel", Vector3(0, -0.21, 0), 0.2, _on_link, _pages.wait)

	_server_note = _heading(SERVER_PAGE, Vector2(0, 0.21), _pages.server)
	_address.position.y = 0.158
	_pages.server.add_child(_address)
	for row in LETTERS.size():
		for i in LETTERS[row].length():
			var c: String = LETTERS[row][i]
			_letters[c] = _button(c, c, Vector3((i - 4.5) * 0.083, 0.098 - row * 0.06, 0), 0.075, _on_letter, _pages.server, 0.052)
	_letters["Delete"] = _button("Delete", "Delete", Vector3(-0.12, -0.15, 0), 0.2, _on_letter, _pages.server)
	_letters["Check"] = _button("Check", "Check", Vector3(0.12, -0.15, 0), 0.2, _on_letter, _pages.server)
	_letters["Usual"] = _button("Use the usual server", "Usual", Vector3(0.18, -0.216, 0), 0.34, _on_letter, _pages.server)
	_links.back = _button("Rooms near you", "rooms", Vector3(-0.18, -0.216, 0), 0.34, _on_link, _pages.server)

	var scenes := Scenery.offered()
	for i in scenes.size():
		var scene := scenes[i]
		_scenes[scene] = _button(Scenery.TITLES[scene], scene, Vector3(0.09, 0.13 - i * 0.068, 0), 0.19, _on_scene, _look)
		_scenes[scene].note = i
	var names := Tints.ALL.keys()
	for i in names.size():
		var t: Dictionary = Tints.ALL[names[i]]
		_tints[names[i]] = _button(t.title, names[i], Vector3(0.32, 0.13 - i * 0.0575, 0), 0.19, _on_tint, _look, 0.049)
		_tints[names[i]].note = i
		_tints[names[i]].paint(t.space if names[i] != "white" else Color(0.96, 0.96, 0.96), t.ink)
	_show()
	mark("blank", "white")


func speaker() -> SpeakerButton:
	return _speaker


func key(which: String) -> RayButton:
	return _keys[which]


func scene_button(which: String) -> RayButton:
	return _scenes[which]


func tint_button(which: String) -> RayButton:
	return _tints[which]


func room_button(i: int) -> RayButton:
	return _rooms[i]


func letter(which: String) -> RayButton:
	return _letters[which]


func server_note() -> String:
	return _server_note.text


func show_server_note(text: String) -> void:
	_server_note.text = text


func link_button(which: String) -> RayButton:
	return _links[which]


## `doodling` if there's a drawing to go back to.
func open(doodling := false) -> void:
	typed = ""
	_links.doodle.say("Keep doodling" if doodling else "Just doodle")
	_show()
	show_rooms([])
	show_page("rooms")
	visible = true


func show_page(page: String) -> void:
	for p in _pages:
		_pages[p].visible = p == page
	_look.visible = page != "server"  # the keyboard needs the room
	if page == "server":
		var saved := Servers.saved()
		address = Servers.readable(saved)
		_letters["Usual"].visible = saved != ""
		show_server_note(SERVER_PAGE)
		_show()


## The rooms to ask at, as [{ id, name }], and where to create one.
func show_rooms(rooms: Array, site := "") -> void:
	_listed = rooms.slice(0, MOST_ROOMS)
	_empty.visible = rooms.is_empty()
	if site != "":
		_empty.text = "On a phone, open\n%s\nand create a room.\nNot listed? Enter its code." % site
	else:
		_empty.text = "Looking for rooms…" if has_server else "Looking on this Wi-Fi…\nPlaying online? Choose\n“Use another server”."
	_empty.font_size = clampi(1230 / maxi(site.length(), 1), 20, 44)
	for i in MOST_ROOMS:
		_rooms[i].visible = i < _listed.size()
		if _rooms[i].visible:
			var host: String = _listed[i].name
			_rooms[i].say(RoomSign.title_of(host))


func show_number(number: int) -> void:
	_number.text = str(number)
	show_page("wait")


func mark(scene: String, tint: String) -> void:
	for s in _scenes:
		_scenes[s].set_strong(s == scene)
	for t in _tints:
		_tints[t].say(("• " if t == tint else "") + Tints.ALL[t].title)


func _heading(text: String, at: Vector2, parent: Node3D) -> Label3D:
	var label := Label3D.new()
	_style(label, 48, 0.0005)
	label.text = text
	label.modulate = Color(0.36, 0.36, 0.39)
	label.position = Vector3(at.x, at.y, 0)
	parent.add_child(label)
	return label


static func _style(label: Label3D, font_size: int, pixel: float) -> void:
	label.font_size = font_size
	label.pixel_size = pixel
	label.outline_size = 0
	label.modulate = Color(0.04, 0.04, 0.04)


func _button(text: String, value: String, at: Vector3, width: float, on_press: Callable, parent: Node3D, height := 0.055) -> RayButton:
	var b := RayButton.new().setup(text, value, width, false, height)
	b.position = at
	b.pressed.connect(on_press)
	parent.add_child(b)
	return b


func _on_room(i: String) -> void:
	if int(i) < _listed.size():
		_waiting_for.text = "Asking %s to let you in" % _listed[int(i)].name
		knock.emit(_listed[int(i)].id)


func _on_link(which: String) -> void:
	if which == "cancel":
		gave_up.emit()
	elif which == "doodle":
		doodle.emit()
	else:
		if _pages.server.visible:
			server_left.emit()
		show_page(which)


func _on_scene(scene: String) -> void:
	scene_chosen.emit(scene)


func _on_tint(tint: String) -> void:
	tint_chosen.emit(tint)


func _on_key(which: String) -> void:
	if which == "Del":
		typed = typed.left(-1)
	elif which != "Join":
		typed = (typed + which).left(CODE_LENGTH)
	elif typed.length() == CODE_LENGTH:
		join.emit(typed)
	_show()


func _on_letter(which: String) -> void:
	match which:
		"Usual":
			server_dropped.emit()
			return
		"Check":
			server_typed.emit(address)
			return
		"Delete": address = address.left(-1)
		_: address = (address + which).left(LONGEST_ADDRESS)
	server_left.emit()  # whatever was being checked has changed
	show_server_note(SERVER_PAGE)
	_show()


func _show() -> void:
	_style(_address, clampi(1700 / maxi(address.length(), 1), 20, 60), 0.0005)
	_address.text = address if address != "" else "–"
	_letters["Check"].set_strong(Servers.clean(address) != "")
	var shown := typed.rpad(CODE_LENGTH, "–")
	_code.text = shown.left(3) + " " + shown.right(3)
	_keys["Join"].set_strong(typed.length() == CODE_LENGTH)
