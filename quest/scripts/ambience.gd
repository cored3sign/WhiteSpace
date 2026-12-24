class_name Ambience
extends Node
## The background sound of each scene: birds, streets, a quiet house, a busy office. One
## fades into the next. The blank space and the real room are silent.
## tools/make-ambience.mjs makes the files from recordings; see sounds/CREDITS.md.

const LOUD := {"park": -5.0, "city": -8.0, "home": -7.0, "office": -8.0}  # decibels
const FADE := 1.5  # seconds

var current := ""

var _players := {}
var _levels := {}  # scene -> 0 to 1


func _init() -> void:
	for scene: String in LOUD:
		var stream: AudioStreamOggVorbis = load("res://sounds/%s.ogg" % scene)
		stream.loop = true
		var p := AudioStreamPlayer.new()
		p.stream = stream
		add_child(p)
		_players[scene] = p
		_levels[scene] = 0.0
	set_process(false)


func change(scene: String) -> void:
	current = scene if LOUD.has(scene) else ""
	set_process(true)


func is_playing(scene: String) -> bool:
	return _players[scene].playing


func _process(delta: float) -> void:
	var settled := true
	for scene: String in _players:
		var want := 1.0 if scene == current else 0.0
		var level := move_toward(_levels[scene], want, delta / FADE)
		_levels[scene] = level
		settled = settled and level == want
		var p: AudioStreamPlayer = _players[scene]
		p.volume_db = LOUD[scene] + linear_to_db(maxf(sin(level * PI / 2.0), 0.001))
		if level > 0.0 and not p.playing:
			p.play()
		elif level == 0.0 and p.playing:
			p.stop()
	set_process(not settled)
