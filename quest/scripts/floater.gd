class_name Floater
extends Node3D
## Something that stays in view without being glued to the head: it holds still
## until the player looks well away, then glides back in front of them.

var distance := 1.1
var height := 0.3  # above the eyes
var loose := 0.55  # how far it may be from its place before it follows

var _moving := false
var _placed := false


## Set `hold` while the player is using it, so that it doesn't slip away. It still
## comes along once it's well out of view.
func follow(cam: Transform3D, delta: float, hold := false) -> void:
	var ahead := -cam.basis.z
	ahead.y = 0.0
	if ahead.length() < 0.2:
		ahead = cam.basis.y  # looking straight up or down
		ahead.y = 0.0
	var goal := cam.origin + ahead.normalized() * distance + Vector3.UP * height
	var off := goal.distance_to(global_position) if _placed else INF
	if off > 3.0:
		global_position = goal
		_placed = true
	elif hold and off < 1.0:
		_moving = false
	elif off > loose or _moving:
		_moving = off > 0.02
		# Around the player, never through them.
		var k := 1.0 - exp(-5.0 * delta)
		var from := global_position - cam.origin
		var to := goal - cam.origin
		var angle := lerp_angle(atan2(from.x, from.z), atan2(to.x, to.z), k)
		var reach := lerpf(maxf(Vector2(from.x, from.z).length(), distance * 0.7), Vector2(to.x, to.z).length(), k)
		global_position = cam.origin + Vector3(sin(angle) * reach, lerpf(from.y, to.y, k), cos(angle) * reach)
	if global_position.distance_to(cam.origin) > 0.1:
		look_at(global_position * 2.0 - cam.origin)


## Puts it in view now.
func place(cam: Transform3D) -> void:
	reset()
	follow(cam, 0.0)


## Jumps straight into view the next time.
func reset() -> void:
	_placed = false
	_moving = false
