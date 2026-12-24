class_name Chimes
extends Node
## Sounds for people coming and going, for a right answer, and for buttons.
## tools/make-sounds.mjs makes the files.

signal played(which: String)

const BUTTONS := ["hover", "tap", "go", "back", "open", "close", "place"]
const GOES_BACK := ["back", "no", "cancel", "rooms", "leave", "Del", "Delete"]
const SCALE := [0, 2, 4, 7, 9]  # five notes that always sound good together
const LEAVE_WAIT := 5.0  # a phone that drops and comes back makes no sound

var _players := {}
var _here := {}  # name -> how many
var _leaving := []  # [name, seconds left]
var _first := true


func _init() -> void:
	for which in ["join", "leave", "correct"] + BUTTONS:
		var p := AudioStreamPlayer.new()
		p.stream = load("res://sounds/%s.wav" % which)
		p.volume_db = -10.0 if which in BUTTONS else -6.0
		p.max_polyphony = 4
		add_child(p)
		_players[which] = p


func play(which: String) -> void:
	_players[which].play()
	played.emit(which)


## The sound of pressing a button. Choices in a row climb a scale, so picking a color or
## typing a code plays a little tune.
func press(button: RayButton) -> void:
	var which := "tap"
	if button.value.get_slice(":", 0) in GOES_BACK:
		which = "back"
	elif button.is_strong() and button.note < 0:
		which = "go"
	var steps: int = 0 if button.note < 0 else SCALE[button.note % 5] + 12 * (button.note / 5)
	_players[which].pitch_scale = pow(2.0, steps / 12.0)
	play(which)


## Forgets everyone, for a new room. The first list after this makes no sound.
func reset() -> void:
	_here = {}
	_leaving = []
	_first = true


func people(names: Array) -> void:
	var now := {}
	for n in names:
		now[n] = now.get(n, 0) + 1
	if _first:
		_first = false
		_here = now
		return
	var joined := false
	for n in now:
		for i in maxi(now[n] - _here.get(n, 0), 0):
			var back := _leaving.filter(func(l: Array) -> bool: return l[0] == n)
			if back.is_empty():
				joined = true
			else:
				_leaving.erase(back[0])
	for n in _here:
		for i in maxi(_here[n] - now.get(n, 0), 0):
			_leaving.append([n, LEAVE_WAIT])
	_here = now
	if joined:
		play("join")


func _process(delta: float) -> void:
	if _leaving.is_empty():
		return
	var gone := false
	for l in _leaving:
		l[1] -= delta
		gone = gone or l[1] <= 0.0
	if gone:
		_leaving = _leaving.filter(func(l: Array) -> bool: return l[1] > 0.0)
		play("leave")
