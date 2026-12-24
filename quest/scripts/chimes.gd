class_name Chimes
extends Node
## Sounds for people coming and going, and for a right answer. tools/make-sounds.mjs
## makes the files.

signal played(which: String)

const LEAVE_WAIT := 5.0  # a phone that drops and comes back makes no sound

var _players := {}
var _here := {}  # name -> how many
var _leaving := []  # [name, seconds left]
var _first := true


func _init() -> void:
	for which in ["join", "leave", "correct"]:
		var p := AudioStreamPlayer.new()
		p.stream = load("res://sounds/%s.wav" % which)
		p.volume_db = -6.0
		add_child(p)
		_players[which] = p


func play(which: String) -> void:
	_players[which].play()
	played.emit(which)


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
