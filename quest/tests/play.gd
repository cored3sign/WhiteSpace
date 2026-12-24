extends SceneTree
## Plays a short game against a local server, with made-up controller input: asks to be
## let in, draws, deletes, moves, gets lost and finds the way back, uses the pad with
## either hand, plays rounds, drops the connection, recovers, and changes rooms. Run
## with tools/test-quest.sh.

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


## Waits in real time for something that depends on the network. The game's own
## clock runs faster than real time here.
func until(ready: Callable) -> void:
	var deadline := Time.get_ticks_msec() + 6000
	while not ready.call() and Time.get_ticks_msec() < deadline:
		OS.delay_msec(2)
		await process_frame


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


## Moves the pen tip through a button, without pointing at it or pulling the trigger.
func poke(hand: Hand, button: RayButton) -> void:
	hand.aim.global_basis = button.global_basis
	for i in 24:
		var d := 0.05 if i < 10 else 0.05 - (i - 9) * 0.006
		hand.aim.global_position = button.global_transform * Vector3(0, 0, d) - hand.aim.global_basis * Hand.TIP
		await process_frame
	hand.aim.global_position += button.global_basis.z * 0.1
	await wait(0.4)


func open_pad(hand: Hand) -> void:
	hand.aim.global_position = game.camera.global_transform * Vector3(0.25 if hand == right else -0.25, -0.4, -0.15)
	hand.squeeze = 0.0
	await wait(0.6)
	hand.squeeze = 1.0
	await process_frame
	await process_frame


func arrived() -> bool:
	return game.state == game.State.DRAWING and game.turns.visible


func draw_line(hand: Hand) -> void:
	hand.aim.rotation = Vector3.ZERO
	hand.pull = 1.0
	for i in 40:
		hand.aim.global_position = Vector3(0.1 + sin(i * 0.2) * 0.1, 1.3 + i * 0.006, -0.35)
		await process_frame
	hand.pull = 0.0
	await process_frame
	await process_frame


## Asks play.mjs to do something to the servers.
func outside(what: String) -> void:
	print("DO %s" % what)


func listed(who: String) -> bool:
	return game.lobby._listed.any(func(r: Dictionary) -> bool: return r.name == who)


func play() -> void:
	Servers.path = "user://test-server.cfg"
	Servers.forget()
	Scenery.see_through = true
	game = load("res://main.tscn").instantiate()
	root.add_child(game)
	left = game.hands[0]
	right = game.hands[1]
	for hand in [left, right]:
		hand.simulated = true
		hand.aim.global_position = Vector3(0.2 if hand == right else -0.2, 1.3, -0.2)
		hand.grip.global_position = hand.aim.global_position
	check(game.state == game.State.LOBBY and game.lobby.visible, "the lobby opens at once")
	await until(func() -> bool: return listed("Robin") and listed("Zoe"))
	check(listed("Robin") and listed("Zoe"), "it lists the rooms from both servers")
	outside("stop-home")
	await until(func() -> bool: return not listed("Robin"))
	check(not listed("Robin") and listed("Zoe") and game.finder.trouble_kind == "", "one server stops, and the other’s rooms stay")
	outside("stop-relay")
	await until(func() -> bool: return game.finder.trouble_kind == "offline")
	check(game.finder.trouble_kind == "offline" and game.status.visible and game.status.text.contains("isn’t online") and not listed("Zoe"), "both stop, and it says so")

	# No rooms, so doodle alone. A sign says when one opens, and the doodle is kept.
	await click(right, game.lobby.link_button("doodle"))
	check(game.state == game.State.DRAWING and game.alone and not game.lobby.visible and not game.room_sign.visible, "doodling without a room")
	await draw_line(right)
	check(game.canvas.finished().size() == 1, "drew a line alone")
	await open_pad(left)
	check(game.pad.button("menu")._label.text == "Main menu" and not game.pad.button("new").visible and not game.pad.button("leave").visible and game.pad._watching.text == "", "the pad has no game on it")
	left.squeeze = 0.0
	await process_frame
	outside("start-both")
	await until(func() -> bool: return listed("Robin") and listed("Zoe"))
	await until(func() -> bool: return not game.status.visible)
	await process_frame
	check(game.room_sign.visible and game.room_sign.text() == "2 rooms are open", "a sign says that rooms are open")
	check(game.state == game.State.DRAWING and game.canvas.finished().size() == 1, "without interrupting")
	await open_pad(left)
	check(game.pad.button("menu")._label.text == "Join a room", "and the pad leads there")
	await click(left, game.pad.button("menu"))
	left.squeeze = 0.0
	await process_frame
	check(game.state == game.State.LOBBY and game.lobby.visible and not game.room_sign.visible and listed("Robin") and game.canvas.finished().size() == 1, "the menu has the rooms, and the doodle is still there")
	await click(right, game.lobby.link_button("doodle"))
	check(game.state == game.State.DRAWING and game.status.visible and not game.room_sign.visible and game.canvas.finished().size() == 1, "keep doodling, and the sign waits for the message to go")
	game._undo()
	check(game.canvas.is_empty(), "undo still works")
	game._redo()
	await open_pad(left)
	await click(left, game.pad.button("menu"))
	left.squeeze = 0.0
	game._connecting()
	game._on_joining_failed("no-room", "No such room")
	check(game.state == game.State.LOBBY and game.status.text == "No such room" and game.canvas.finished().size() == 1, "a wrong code doesn’t lose the doodle")
	game._set_status("")
	for hand in [left, right]:
		hand.aim.global_position = Vector3(0.2 if hand == right else -0.2, 1.3, -0.2)
	check(listed("Robin") and listed("Zoe") and game.finder.trouble_kind == "" and not game.status.visible, "they come back by themselves")
	for place: RoomFinder.Place in [game.finder._home, game.finder._net]:
		place.link.ask_after = 2.0
		place.link.patience = 2.0
	outside("freeze-home")
	await until(func() -> bool: return not listed("Robin"))
	check(not listed("Robin") and listed("Zoe"), "a server that goes silent is noticed")
	outside("thaw-home")
	await until(func() -> bool: return listed("Robin"))
	check(listed("Robin"), "and found again")
	await click(right, game.lobby.scene_button("park"))
	await click(right, game.lobby.tint_button("butter"))
	await until(func() -> bool: return not game.scenery.is_loading())
	check(game.scenery.current == "park" and game.scenery.mesh != null and game.tint == "butter", "chose the park, in butter")
	await click(right, game.lobby.scene_button("room"))
	await click(right, game.lobby.tint_button("night"))
	check(game.scenery.current == "room" and game.scenery.mesh == null and not game.ground.visible and root.transparent_bg and game._env.background_color.a == 0.0, "my room: no floor or scenery, and see-through in any color")
	await click(right, game.lobby.scene_button("park"))
	await click(right, game.lobby.tint_button("butter"))
	await until(func() -> bool: return not game.scenery.is_loading())
	check(game.scenery.mesh != null and game.ground.visible and not root.transparent_bg and game._env.background_color == Tints.ALL.butter.space, "leaving it brings the white space back")
	await wait(0.2)
	check(left._lines.visible and right._lines.visible and left._labels.trigger.text == "Select", "callouts show in the lobby")
	check(left._arrow.visible and right._arrow.visible and (left._arrow.global_transform * Vector3.ZERO).distance_to(left.tip) < 0.001, "each controller has an arrow, with its point on the pen tip")
	check(game.dimmer.visible and game.dimmer._peek > 0.0, "the scene is dimmed, but not just after a new color")
	game.camera.rotation.y = PI
	for hand in [left, right]:
		hand.aim.global_position = Vector3(-0.2 if hand == right else 0.2, 1.3, 0.2)
		aim_at(hand, Vector3(0, 0.5, 3))  # away from the menu
	await wait(2.0)
	var around: Vector3 = (game.lobby.global_position - game.camera.global_position).normalized()
	check(around.dot(-game.camera.global_basis.z) > 0.95 and game.dimmer._peek <= 0.0, "turning round brings the menu along")
	await click(right, game.lobby.scene_button("city"))
	await click(right, game.lobby.scene_button("park"))
	check(game.scenery.current == "park" and game.lobby.global_position.z > 0.0, "and its buttons work there")
	game.camera.rotation.y = 0.0
	for hand in [left, right]:
		hand.aim.global_position = Vector3(0.2 if hand == right else -0.2, 1.3, -0.2)
		aim_at(hand, Vector3(0, 0.5, -3))
	await wait(2.0)
	await until(func() -> bool: return game.lobby.room_button(0).visible)
	check(game.lobby.room_button(0)._label.text == "Robin’s room", "rooms on this Wi-Fi come first")
	await click(right, game.lobby.room_button(0))
	await until(func() -> bool: return arrived() or game.lobby._pages.wait.visible)
	check(int(game.lobby._number.text) >= 10, "shows a number to compare: %s" % game.lobby._number.text)
	await until(arrived)
	check(arrived() and game.turns.next.has("word"), "let in, and offered a word")
	check(not game.alone and game.canvas.is_empty() and not game.room_sign.visible and game.pad.button("new").visible and not game.pad.button("menu").visible, "the doodle makes way for the room")
	if failed:
		quit(1)  # nothing after this could work
		return
	aim_at(right, game.turns.to_global(Vector3(0.24, 0.14, 0)))
	right.pull = 1.0
	for i in 4:
		await process_frame
	right.pull = 0.0
	await process_frame
	check(game.canvas.is_empty() and game.turns.visible, "a missed click on the card draws nothing")
	await click(right, game.turns.button("doodle"))
	await until(func() -> bool: return not game.turns.visible)
	await wait(0.3)
	check(not game.turns.visible and not game.dimmer.visible, "just doodling, with nothing dimmed")

	# Callouts: always there, wherever the controllers are, but not while drawing.
	for hand in [left, right]:
		hand.aim.global_position = game.camera.global_transform * Vector3(0.3 if hand == right else -0.3, -0.8, 0.2)
	await wait(0.4)
	check(left._lines.visible and right._lines.visible, "callouts show at waist height, behind the view")
	check(left._labels.by.text == "Y  Undo (hold: clear)" and right._labels.by.text == "B  Undo (hold: clear)" and left._labels.ax.text == "X  Redo" and right._labels.ax.text == "A  Redo", "both hands have the same buttons")
	right.aim.rotation = Vector3.ZERO
	right.aim.global_position = Vector3(0.4, 1.0, -0.3)
	right.pull = 1.0
	await wait(0.4)
	check(not right._lines.visible and left._lines.visible, "the drawing hand’s callouts hide")
	check(right._nib.visible and not right._arrow.visible and left._arrow.visible and absf(right._nib.scale.x - game._pens[right].width) < 0.01, "the arrow becomes the round end of the line, at its real size")
	right.pull = 0.0
	await process_frame
	await process_frame
	game._undo()
	game.history.forget()

	await draw_line(right)
	check(game.canvas.finished().size() == 1 and game.canvas.finished()[0][3] == "", "drew a line")

	# The pad, held open and used by the left hand alone.
	await open_pad(left)
	check(game.pad.visible and game.pad.hand == left and not game.dimmer.visible, "grip on nothing opens the pad")
	check(not game.pad.button("won").visible and game.pad._faces[1].visible and not game.pad._faces[2].visible, "it shows two people, and no “They got it!” yet")
	var pad_at: Transform3D = game.pad.global_transform
	game.camera.rotation.y = 0.5
	await wait(0.4)
	check(game.pad.global_transform.is_equal_approx(pad_at) and not left._lines.visible and not right._lines.visible, "it stays put when the head turns, and the callouts hide")
	game.camera.rotation.y = 0.0
	await click(left, game.pad.button("tint"))
	check(game.pad._pages.tint.visible, "the pad’s hand can point and pull")
	await poke(left, game.pad.button("tint:night"))
	check(game.tint == "night", "or touch a button with the tip")
	await poke(left, game.pad.button("back:tint"))
	await click(left, game.pad.button("stroke"))
	await click(left, game.pad.button("stroke:red"))
	check(game.stroke == "red" and game.pad.button("stroke:red")._label.text.begins_with("•"), "chose a red pen")
	await click(left, game.pad.button("back:stroke"))
	await click(left, game.pad.button("movie"))
	check(not game.pad.visible and game.shape.hand == left, "a clue shape goes to that hand")
	left.squeeze = 0.0
	left._on_button("by_button")
	left._on_release("by_button")
	check(game.shape.hand == null and game.canvas.finished().size() == 1, "Y cancels it, and undoes nothing")
	await open_pad(left)
	await click(left, game.pad.button("movie"))
	left.squeeze = 0.0
	left.undo_held.emit()
	check(game.shape.hand == null and game.canvas.finished().size() == 1, "holding Y only cancels it too")
	await open_pad(left)
	await click(left, game.pad.button("movie"))
	left.squeeze = 0.0
	await process_frame
	left.pull = 1.0
	await process_frame
	await process_frame
	left.pull = 0.0
	await process_frame
	check(game.canvas.finished().size() == 5 and game.shape.hand == null and game.canvas.finished()[4][3] == "red" and game.canvas.finished()[0][3] == "", "placed the shape in red, and the older line keeps its color")
	left._on_button("by_button")
	left._on_release("by_button")
	check(game.canvas.finished().size() == 1, "one undo, on the left hand, removes the whole shape")
	left._on_button("ax_button")
	check(game.canvas.finished().size() == 5, "redo brings it back")
	right._on_button("by_button")
	right._on_release("by_button")
	check(game.canvas.finished().size() == 1, "and the right hand undoes too")

	# Grip while the other hand draws: its line is finished first.
	left.aim.global_position = Vector3(-0.4, 1.0, -0.1)
	right.aim.rotation = Vector3.ZERO
	right.pull = 1.0
	for i in 10:
		right.aim.global_position = Vector3(0.45, 1.0 + i * 0.01, -0.3)
		await process_frame
	left.squeeze = 1.0
	await process_frame
	await process_frame
	check(game.pad.visible and game.canvas.finished().size() == 2 and game._pens[right].id == -1, "the pad waits for no line: it’s finished and kept")
	right.pull = 0.0
	left.squeeze = 0.0
	await wait(0.2)
	check(not game.pad.visible, "letting go of grip closes the pad")
	game._undo()

	# Touch the line, then its X.
	var target: Array = game.canvas.finished()[0]
	var middle := Vector3(target[2][80], target[2][81], target[2][82]) / 10000.0
	left.aim.global_position = Vector3(-0.4, 1.0, -0.1)
	right.aim.rotation = Vector3.ZERO
	right.aim.global_position = middle - Hand.TIP
	await wait(0.8)
	var x_at: Vector3 = game.grabber.badge_of(right).global_position
	check(game.grabber.is_touching(right) and game.grabber.badge_of(right).visible and absf(x_at.distance_to(game.canvas.near_point) - 0.04) < 0.015, "the touched line is blue, with an X beside it")
	check(right._arrow.visible, "the arrow still shows over a touched line")
	for i in 12:
		right.aim.global_position = middle.lerp(x_at, (i + 1) / 12.0) - Hand.TIP
		await process_frame
	await wait(0.3)
	check(game.grabber.is_touching(right) and game.grabber.on_badge(right), "it stays blue on the way to the X")
	check(right._arrow.visible and right._arrow.global_position.distance_to(x_at) < 0.02, "and the arrow points at the X")
	right.pull = 1.0
	await process_frame
	await process_frame
	right.pull = 0.0
	await process_frame
	check(game.canvas.is_empty(), "the trigger on the X deletes the line, and draws nothing")
	game._undo()
	check(game.canvas.finished().size() == 1, "undo brings it back")
	right.aim.global_position = middle - Hand.TIP
	await wait(0.8)
	right.pull = 1.0
	for i in 6:
		right.aim.global_position += Vector3(0.01, 0, 0)
		await process_frame
	right.pull = 0.0
	await process_frame
	await process_frame
	check(game.canvas.finished().size() == 2, "the trigger on a blue line still draws")
	game._undo()

	# Pick up the line with the grip button and carry it.
	right.aim.global_position = Vector3(0.5, 0.9, -0.1)
	await wait(0.4)
	var line: Array = game.canvas.finished()[0]
	var start := Vector3(line[2][80], line[2][81], line[2][82]) / 10000.0
	right.aim.global_position = start - Hand.TIP
	await wait(0.8)
	check(game.grabber.is_touching(right), "the touched line lights up")
	right.squeeze = 1.0
	await process_frame
	await process_frame
	await process_frame
	check(game.grabber.is_holding(right) and not right._arrow.visible, "took hold of it")
	for i in 20:
		right.aim.global_position += Vector3(0.01, 0, 0)
		await process_frame
	right.squeeze = 0.0
	await process_frame
	await process_frame
	var moved := Vector3(line[2][80], line[2][81], line[2][82]) / 10000.0
	line = game.canvas.finished()[0]
	moved = Vector3(line[2][80], line[2][81], line[2][82]) / 10000.0
	check(absf(moved.x - start.x - 0.2) < 0.002 and not game.grabber.is_holding(right), "moved it 20 cm")
	game._undo()
	line = game.canvas.finished()[0]
	check(absf(line[2][80] / 10000.0 - start.x) < 0.001, "undo puts it back")
	game._redo()
	await wait(0.2)

	var before: Vector3 = game.camera.global_position
	left.aim.rotation = Vector3(-0.3, 0, 0)
	left.stick = Vector2(0, 1)
	await process_frame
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

	# Wander off, then use the floating button.
	game.origin.global_transform = Transform3D(Basis(Vector3.UP, 2.0), Vector3(3, 0, 4))
	for hand in [left, right]:
		hand.aim.global_position = game.camera.global_transform * Vector3(0.2 if hand == right else -0.2, -0.3, -0.2)
	await wait(0.2)
	check(game.way_back.visible, "the way back appears")
	await click(right, game.way_back_button)
	await process_frame
	var spot: Vector3 = game.canvas.latest_spot()
	var to: Vector3 = spot - game.camera.global_position
	to.y = 0.0
	var gaze: Vector3 = -game.camera.global_basis.z
	check(to.length() < 1.5 and to.normalized().dot(gaze) > 0.99 and not game.way_back.visible, "back at the drawing, facing it, %.1f m away" % to.length())
	game.origin.global_transform = Transform3D()
	for hand in [left, right]:
		hand.aim.global_position = Vector3(0.2 if hand == right else -0.2, 1.3, -0.2)

	# A round, won by a guess typed on a phone. The word is on the card.
	await open_pad(right)
	await click(right, game.pad.button("new"))
	right.squeeze = 0.0
	await until(func() -> bool: return game.turns.visible)
	check(game.turns.visible and not game.pad.visible, "New clue opens the word card")
	var first: String = game.turns.next.word
	await click(right, game.turns.button("shuffle"))
	await until(func() -> bool: return game.turns.next.word != first)
	check(game.turns.next.word != first, "shuffled the word")
	await click(right, game.turns.button("start"))
	await until(game.turns.playing)
	await process_frame
	check(game.turns.playing() and game.canvas.is_empty() and game.turns.card.is_visible_in_tree() and not game.turns.visible, "round started: %s" % game.turns.word)
	await draw_line(right)
	await wait(0.3)

	# Lose the connection, keep drawing, and come back to the same round.
	game.link._socket.close(1000, "test")
	await wait(0.3)
	await draw_line(right)
	check(not game.link.is_open(), "drew while disconnected")
	await until(func() -> bool: return game.link.is_open() and game.link._opened)
	await wait(0.5)
	check(game.link.is_open() and game.canvas.finished().size() == 2 and game.turns.playing() and game.canvas.finished()[1][3] == "red", "reconnected with both lines, still playing")
	print("SECRET %s" % game.turns.word)
	var secret: String = game.turns.word
	await until(func() -> bool: return game.turns.party.visible)
	check(game.turns.state == "won" and game.turns.party.visible and not game.turns.visible, "Correct! shows first")
	check(game.turns._party_name.text == "Maya got it!", game.turns._party_name.text)
	await wait(2.2)
	check(game.turns.visible and not game.turns.party.visible and not game.turns.card.visible and game.turns.next.word != secret, "then the next word")

	# Skip a word with the left hand, facing the other way.
	await click(left, game.turns.button("start"))
	await until(game.turns.playing)
	game.origin.global_transform = Transform3D(Basis(Vector3.UP, PI), Vector3.ZERO)
	await open_pad(left)
	check(game.pad.button("won").visible and game.pad._clock.text.begins_with("1:"), "during a round the pad has “They got it!” and the clock: %s" % game.pad._clock.text)
	await click(left, game.pad.button("new"))
	check(game.turns.playing() and game.pad._question.text == "Skip this word?", "a new clue mid-round asks first")
	await click(left, game.pad.button("yes"))
	await until(func() -> bool: return game.turns.visible)
	left.squeeze = 0.0
	var panel: Vector3 = game.turns.global_position - game.camera.global_position
	check(game.turns.state == "skipped" and panel.normalized().dot(-game.camera.global_basis.z) > 0.9, "skipped, and the card is in front of the player")

	await open_pad(left)
	check(not game.turns.visible, "the card makes way for the pad")
	left.squeeze = 0.0
	await wait(0.1)
	check(game.turns.visible, "and comes back")
	await open_pad(left)
	await click(left, game.pad.button("leave"))
	check(game.state == game.State.DRAWING, "leaving asks first")
	await click(left, game.pad.button("yes"))
	left.squeeze = 0.0
	check(game.state == game.State.LOBBY and game.lobby.visible and game.canvas.is_empty() and game.stroke == "", "left for the lobby, and put the red pen down")
	await wait(0.5)
	for hand in [left, right]:
		hand.aim.global_position = game.camera.global_transform * Vector3(0.2 if hand == right else -0.2, -0.3, -0.2)
	await click(right, game.lobby.link_button("server"))
	check(not game.lobby.scene_button("park").is_visible_in_tree(), "the keyboard has the menu to itself")
	for c in "nope.invalid":
		await click(right, game.lobby.letter(c))
	check(game.lobby.address == "nope.invalid", "typed an address")
	await click(right, game.lobby.letter("Check"))
	await until(func() -> bool: return game.lobby.server_note().contains("Couldn’t"))
	check(game.lobby.server_note().contains("Couldn’t") and Servers.saved() == "", "a server that doesn’t answer isn’t saved: %s" % game.lobby.server_note())
	var base: String = game.finder.internet
	game._on_server_checked(HTTPRequest.RESULT_SUCCESS, 200, PackedStringArray(), '{"app":"other"}'.to_utf8_buffer(), "wss://x.example.com")
	check(Servers.saved() == "" and game.finder.internet == base, "nor is something else")
	game._on_server_checked(HTTPRequest.RESULT_SUCCESS, 200, PackedStringArray(), '{"app":"whitespace","v":4}'.to_utf8_buffer(), "wss://x.example.com")
	check(Servers.saved() == "" and game.lobby.server_note().contains("needs updating"), "nor an old WhiteSpace")
	game._on_server_checked(HTTPRequest.RESULT_SUCCESS, 200, PackedStringArray(), '{"app":"whitespace","v":5}'.to_utf8_buffer(), "wss://x.example.com")
	check(Servers.saved() == "wss://x.example.com" and game.finder.internet == "wss://x.example.com" and game.lobby._pages.rooms.visible, "a WhiteSpace server is used from now on")
	await click(right, game.lobby.link_button("server"))
	await click(right, game.lobby.letter("Usual"))
	check(Servers.saved() == "" and game.finder.internet == base, "and the usual one is a press away")
	await until(func() -> bool: return listed("Zoe"))
	await click(right, game.lobby.link_button("code"))
	for c in FileAccess.get_file_as_string(OS.get_environment("CODE_FILE")):
		await click(right, game.lobby.key(c))
	await click(right, game.lobby.key("Join"))
	await until(arrived)
	check(arrived() and game.canvas.is_empty() and game.link._base == base, "joined a room on the other server by its code")
	await wait(0.3)
	quit(1 if failed else 0)
