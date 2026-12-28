extends SceneTree
## Takes the README and project page pictures from the running app, without a headset.
##   godot --xr-mode off --path quest --resolution 1600x1000 --script res://tests/shots.gd
## OUT is the folder to write to. ONLY=gif writes numbered frames of the turning drawing,
## ONLY=phone the artist's view at a phone's shape (use --resolution 500x1000), and
## ONLY=pad, places, game or lobby just that part, so they can be taken side by side.
## ONLY=scenes every version of every scene, ahead and behind; SCENE=park just the parks.

const DemoArt := preload("res://tests/art.gd")

var game: Node3D
var left: Hand
var right: Hand
var out := OS.get_environment("OUT")


func _initialize() -> void:
	shoot.call_deferred()


func snap(file: String) -> void:
	for i in 2:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(out.path_join(file))


func hold(hand: Hand, at: Vector3, degrees: Vector3) -> void:
	hand.simulated = true
	hand.grip.position = at
	hand.grip.rotation_degrees = degrees
	hand.aim.transform = hand.grip.transform * Transform3D(Basis(Vector3.RIGHT, deg_to_rad(-30)), Vector3(0, -0.01, -0.05))


func look(from: Vector3, at: Vector3, fov := 60.0) -> void:
	game.camera.look_at_from_position(from, at)
	game.camera.fov = fov


## The same drawing, in several colors.
func in_colors(names: Array) -> void:
	var lines: Array = game.canvas.finished()
	game.canvas.clear()
	for i in lines.size():
		game.canvas.begin(lines[i][0], lines[i][1], names[i % names.size()])
		game.canvas.add_points(lines[i][0], lines[i][2])
		game.canvas.end(lines[i][0])


func shoot() -> void:
	game = load("res://main.tscn").instantiate()
	root.add_child(game)
	root.msaa_3d = Viewport.MSAA_4X
	game.finder.stop()
	game.lobby.visible = false
	game.state = game.State.DRAWING
	game._update_callouts()
	game.status.visible = false
	left = game.hands[0]
	right = game.hands[1]
	DemoArt.put_on(game.canvas)

	if OS.get_environment("ONLY") == "gif":
		for hand in game.hands:
			hand.simulated = false
		for i in 60:
			var a := sin(i * TAU / 60.0) * 0.75
			var c := Vector3(0.02, 1.38, -1.25)
			look(c + Vector3(sin(a) * 1.75, 0.12 + 0.12 * cos(i * TAU / 60.0), cos(a) * 1.75), c, 42.0)
			await snap("f%03d.png" % i)
		quit()
		return

	if OS.get_environment("ONLY") == "phone":
		look(Vector3(-0.05, 1.5, 0.35), Vector3(0.05, 1.38, -1.25), 70.0)
		await snap("phone.png")
		quit()
		return

	var parts := {"pad": shoot_pad, "places": shoot_places, "game": shoot_game, "lobby": shoot_lobby, "scenes": shoot_scenes}
	for part: String in parts:
		if OS.get_environment("ONLY") in ([part] if part == "scenes" else ["", part]):
			await parts[part].call()
	quit()


func shoot_pad() -> void:
	# The artist's view while drawing
	look(Vector3(-0.1, 1.55, 0.15), Vector3(0.02, 1.36, -1.25), 58.0)
	hold(right, Vector3(0.24, 1.24, -0.42), Vector3(22, 14, -8))
	hold(left, Vector3(-0.36, 1.2, -0.38), Vector3(22, -16, 8))
	await snap("drawing.png")

	# Close up of the line
	left.simulated = false
	right.simulated = false
	look(Vector3(0.12, 1.42, -0.72), Vector3(-0.05, 1.26, -1.25), 40.0)
	await snap("ink.png")

	# Looking at the controllers
	game.canvas.clear()
	look(Vector3(0, 1.6, 0), Vector3(0, 1.22, -0.33), 50.0)
	hold(right, Vector3(0.115, 1.25, -0.31), Vector3(28, 6, -4))
	hold(left, Vector3(-0.115, 1.25, -0.31), Vector3(28, -6, 4))
	for hand in [left, right]:
		hand._shown = 0.99
	await snap("callouts.png")

	# The pad, with someone's drawing behind and in front of it
	DemoArt.put_on(game.canvas)
	show_scene("park")
	game._people = ["Robin", "Maya", "Jo"]
	game.pad.show_people(game._people)
	game.pad.show_round(true)
	game.pad.show_clock("0:47")
	look(Vector3(0, 1.6, 0), Vector3(0, 1.45, -1), 62.0)
	hold(right, Vector3(0.12, 1.36, -0.33), Vector3(24, 6, 0))
	hold(left, Vector3(-0.3, 1.2, -0.3), Vector3(24, -6, 0))
	right.squeeze = 1.0
	right.gripped = true
	game._open_pad(right)
	await snap("menu.png")
	game.pad._press("scene")
	await snap("pad-scene.png")
	game.pad._press("tint")
	await snap("pad-tint.png")
	game._change_stroke("red")
	game.pad._press("stroke")
	await snap("pad-stroke.png")
	game._change_stroke("")
	game.pad._press("new")
	await snap("pad-ask.png")
	right.squeeze = 0.0
	game.pad.show_round(false)
	game._close_pad()
	game.canvas.clear()
	show_scene("blank")
	var x := -0.62
	for shape in ClueShapes.NAMES:
		for w in ClueShapes.wire(shape, Transform3D(Basis(), Vector3(x, 1.5, -1.0)), 0.2):
			game._next_id += 1
			game.canvas.begin(game._next_id)
			game.canvas.add_points(game._next_id, w)
			game.canvas.end(game._next_id)
		x += 0.25
	left.simulated = false
	right.simulated = false
	look(Vector3(0, 1.5, 0.1), Vector3(0, 1.5, -1.0), 45.0)
	await snap("shapes.png")


## Always the same version, so pictures can be compared.
func show_scene(scene: String, look := 1) -> void:
	game._change_scene(scene)
	game.scenery.change(scene, look)
	game.scenery.finish()


func shoot_scenes() -> void:
	left.simulated = false
	right.simulated = false
	game.canvas.clear()
	for scene: String in ["park", "city", "office", "home"]:
		if OS.get_environment("SCENE") in ["", scene]:
			for look in range(1, Scenery.LOOKS + 1):
				show_scene(scene, look)
				look_at_from(Vector3(0, 1.6, 0.6), 0.0)
				await snap("%s-%d-ahead.png" % [scene, look])
				look_at_from(Vector3(0, 1.6, -0.6), 150.0)
				await snap("%s-%d-behind.png" % [scene, look])


func look_at_from(eyes: Vector3, turned: float) -> void:
	look(eyes, eyes + Vector3(0, -0.03, -1).rotated(Vector3.UP, deg_to_rad(turned)), 80.0)


func shoot_places() -> void:
	left.simulated = false
	right.simulated = false
	game.canvas.clear()
	DemoArt.put_on(game.canvas)
	for scene in Scenery.NAMES:
		show_scene(scene)
		look(Vector3(-0.2, 1.6, 0.9), Vector3(0.05, 1.45, -1.25), 75.0)
		if scene != "blank":
			await snap("scene-%s.png" % scene)

	# Colors
	show_scene("park")
	for tint in Tints.ALL:
		game._change_tint(tint)
		await snap("tint-%s.png" % tint)
	game._change_tint("mint")

	in_colors(["blue", "red", "", "gold", "green", "purple", "orange", "pink"])
	for tint in ["white", "night"]:
		game._change_tint(tint)
		await snap("strokes-%s.png" % tint)
	game.canvas.clear()
	DemoArt.put_on(game.canvas)


func shoot_game() -> void:
	# Picking up a line
	game._change_tint("mint")
	show_scene("park")
	look(Vector3(-0.1, 1.55, 0.15), Vector3(0.02, 1.36, -1.25), 58.0)
	var lines: Array = game.canvas.finished()
	var longest: Array = lines[0]
	for l in lines:
		if l[2].size() > longest[2].size():
			longest = l
	var middle: int = longest[2].size() / 8 * 4
	var at := Vector3(longest[2][middle], longest[2][middle + 1], longest[2][middle + 2]) / 10000.0
	hold(right, Vector3(0.24, 1.24, -0.42), Vector3(22, 14, -8))
	right.aim.global_position = at - right.aim.global_basis * Hand.TIP
	right.grip.global_position = right.aim.global_position + Vector3(0.01, -0.01, 0.05)
	for i in 60:
		await process_frame
	await snap("grab.png")
	game._change_tint("white")
	await snap("grab-white.png")
	right.aim.global_position = game.grabber.badge_of(right).global_position - right.aim.global_basis * Hand.TIP
	right.grip.global_position = right.aim.global_position + Vector3(0.01, -0.01, 0.05)
	for i in 40:
		await process_frame
	await snap("grab-x.png")
	game.grabber.release()

	# The game
	game.canvas.clear()
	look(Vector3(0, 1.6, 0), Vector3(0, 1.52, -1), 60.0)
	hold(right, Vector3(0.2, 1.25, -0.35), Vector3(35, 28, 0))
	game._show_round({"state": "pick", "next": {"cat": "Thing", "word": "Sailboat"}})
	await snap("pick.png")
	game._show_round({"state": "on", "turn": 1, "cat": "Thing", "word": "Sailboat", "left": 71.5})
	DemoArt.put_on(game.canvas, 1, 0.62)
	look(Vector3(-0.1, 1.55, 0.15), Vector3(0.0, 1.5, -1.25), 66.0)
	hold(right, Vector3(0.24, 1.26, -0.45), Vector3(22, 14, -8))
	hold(left, Vector3(-0.32, 1.22, -0.42), Vector3(22, -16, 8))
	game.turns.card.reset()
	await snap("round.png")
	look(Vector3(0, 1.6, 0), Vector3(0, 1.52, -1), 60.0)
	game._show_round({"state": "won", "turn": 1, "cat": "Thing", "word": "Sailboat", "by": "Maya", "next": {"cat": "Saying", "word": "Making a mountain out of a molehill"}})
	game.turns._party_t = 0.55
	await snap("correct.png")
	game.turns._party_t = 5.0
	for i in 3:
		await process_frame
	await snap("result.png")
	game.turns.close_card()
	game.turns.state = "idle"

	# Lost
	look(Vector3(2.4, 1.6, 2.4), Vector3(0.6, 1.5, -1.25), 70.0)
	hold(right, Vector3(2.4, 1.25, 2.0), Vector3(35, 28, 0))
	left.simulated = false
	game.way_back.reset()
	await snap("lost.png")


func shoot_lobby() -> void:
	game._back_to_lobby("")
	game.finder.stop()
	game.status.visible = false
	show_scene("park")
	look(Vector3(0, 1.6, 0), Vector3(0, 1.5, -1), 60.0)
	game.lobby.place(game.camera.global_transform)
	game.dimmer._peek = 0.0
	for i in 40:
		await process_frame
	hold(right, Vector3(0.2, 1.25, -0.35), Vector3(42, 12, 0))
	game.lobby.show_rooms([{"id": "a", "name": "Robin"}, {"id": "b", "name": "The Johnsons"}], "whitespace.example.workers.dev")
	await snap("lobby.png")
	game._doodle()
	game.lobby.visible = false
	game.dimmer.visible = false
	game.status.visible = false
	DemoArt.put_on(game.canvas)
	game._on_rooms([{"id": "a", "name": "Robin"}])
	await snap("doodle.png")
	right.squeeze = 1.0
	game.pad.open(right, game.camera.global_transform)
	await snap("doodle-pad.png")
	right.squeeze = 0.0
	game._pause_doodle()
	game.finder.stop()
	game.dimmer._peek = 0.0
	for i in 40:
		await process_frame
	game.lobby._waiting_for.text = "Asking Robin to let you in"
	game.lobby.show_number(47)
	await snap("lobby-wait.png")
	game.lobby.typed = "4821"
	game.lobby._show()
	game.lobby.show_page("code")
	await snap("lobby-code.png")
	game.lobby.show_page("rooms")
	game.lobby.show_rooms([], "whitespace.example.workers.dev")
	game._set_status(game._full_today(RoomFinder.reopens()))
	await snap("lobby-empty.png")
	game.lobby.has_server = false
	game.lobby.show_rooms([])
	game.finder.internet = ""
	game._on_trouble("offline", 0)
	await snap("lobby-no-server.png")
	game.status.visible = false
	game.lobby.show_page("server")
	game.lobby.address = "whitespace.example.workers.dev"
	game.lobby._show()
	await snap("lobby-server.png")
