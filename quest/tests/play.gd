extends SceneTree
## Plays a short game against a local server, with made-up controller input: enters
## the code, draws, places a clue shape, runs a round, drops the connection and
## recovers. Run with tools/test-quest.sh.

var game: Node3D
var left: Hand
var right: Hand
var failed := 0


func check(ok: bool, what: String) -> void:
	if not ok:
		failed += 1
	print("%s %s" % ["ok  " if ok else "FAIL", what])


func _initialize() -> void:
	play.call_deferred()


func wait(seconds: float) -> void:
	await create_timer(seconds).timeout


func aim_at(hand: Hand, target: Vector3) -> void:
	hand.aim.look_at_from_position(hand.aim.global_position, target)


func click(hand: Hand, button: RayButton) -> void:
	aim_at(hand, button.global_position)
	hand.pull = 0.0
	await process_frame
	await process_frame
	hand.pull = 1.0
	await process_frame
	await process_frame
	hand.pull = 0.0
	await process_frame


func key(value: String) -> RayButton:
	for b: RayButton in game._buttons:
		if b.value == value and b.get_parent() == game.keypad:
			return b
	return null


func draw_line(hand: Hand) -> void:
	hand.aim.rotation = Vector3.ZERO
	hand.pull = 1.0
	for i in 40:
		hand.aim.global_position = Vector3(0.1 + sin(i * 0.2) * 0.1, 1.3 + i * 0.006, -0.35)
		await process_frame
	hand.pull = 0.0
	await process_frame
	await process_frame


func play() -> void:
	game = load("res://main.tscn").instantiate()
	root.add_child(game)
	left = game.hands[0]
	right = game.hands[1]
	for hand in [left, right]:
		hand.simulated = true
		hand.aim.global_position = Vector3(0.2 if hand == right else -0.2, 1.3, -0.2)
		hand.grip.global_position = hand.aim.global_position
	for i in 80:
		await wait(0.1)
		if game.state == game.State.ENTER_CODE:
			break
	check(game.state == game.State.ENTER_CODE, "found the server")
	for c in OS.get_environment("ROOM_CODE"):
		await click(right, key(c))
	await click(right, key("OK"))
	await wait(0.6)
	check(game.state == game.State.DRAWING, "joined with the code")

	await draw_line(right)
	check(game.canvas.finished().size() == 1, "drew a line")
	right.shapes_pressed.emit()
	right.stick = Vector2(1, 0.5)
	await process_frame
	await process_frame
	right.stick = Vector2.ZERO
	check(game.shapes.chosen == 1, "chose the movie camera")
	right.pull = 1.0
	await process_frame
	await process_frame
	right.pull = 0.0
	await process_frame
	check(game.canvas.finished().size() == 5 and not game.shapes.visible, "placed the shape")
	right.undo_pressed.emit()
	check(game.canvas.finished().size() == 1, "one undo removes the whole shape")

	var before: Vector3 = game.camera.global_position
	left.aim.rotation = Vector3(-0.3, 0, 0)
	left.stick = Vector2(0, 1)
	await process_frame
	await process_frame
	check(game.teleporter._ring.visible, "aiming a jump")
	left.stick = Vector2.ZERO
	await process_frame
	await process_frame
	check(before.distance_to(game.camera.global_position) > 0.5, "jumped %.1f m" % before.distance_to(game.camera.global_position))
	left.stick = Vector2(1, 0)
	await process_frame
	await process_frame
	left.stick = Vector2.ZERO
	await process_frame
	check(absf(rad_to_deg(game.origin.rotation.y) + 45.0) < 0.1, "turned right 45 degrees")
	game.origin.global_transform = Transform3D()

	left.menu_pressed.emit()
	await click(right, game.game_buttons.start)
	check(game._round_left > 80.0 and game.canvas.is_empty() and game.word_card.visible, "round started: %s" % game._word[1])
	await draw_line(right)
	await wait(0.3)

	# Lose the connection, keep drawing, and come back.
	game.link._socket.close(4001, "test")
	await wait(0.3)
	await draw_line(right)
	check(not game.link.is_open(), "drew while disconnected")
	await wait(3.0)
	check(game.link.is_open() and game.canvas.finished().size() == 2, "reconnected with both lines")
	left.menu_pressed.emit()
	await click(right, game.game_buttons.won)
	check(game._round_left < 0.0 and not game.word_card.visible, "round won")
	await wait(0.4)
	print("WORD %s" % game._word[1])
	quit(1 if failed else 0)
