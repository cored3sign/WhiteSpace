extends SceneTree
## Takes the README and project page pictures from the running app, without a headset.
##   godot --xr-mode off --path quest --resolution 1600x1000 --script res://tests/shots.gd
## OUT is the folder to write to. ONLY=gif writes numbered frames of the turning drawing,
## and ONLY=phone the artist's view at a phone's shape (use --resolution 500x1000).

const DemoArt := preload("res://tests/art.gd")

var game: Node3D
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


func shoot() -> void:
	game = load("res://main.tscn").instantiate()
	root.add_child(game)
	root.msaa_3d = Viewport.MSAA_4X
	game._udp.close()
	game.state = game.State.DRAWING
	game.game_panel.visible = false
	game._update_callouts()
	game.status.visible = false
	var left: Hand = game.hands[0]
	var right: Hand = game.hands[1]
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

	# Looking down at the controllers
	game.canvas.clear()
	look(Vector3(0, 1.6, 0), Vector3(0, 1.22, -0.33), 50.0)
	hold(right, Vector3(0.115, 1.25, -0.31), Vector3(28, 6, -4))
	hold(left, Vector3(-0.115, 1.25, -0.31), Vector3(28, -6, 4))
	for i in 12:
		await process_frame
	await snap("callouts.png")

	# Clue shapes
	game._toggle_shapes(right)
	game.shapes.chosen = 1
	look(Vector3(0, 1.6, 0.1), Vector3(0.12, 1.36, -0.45), 62.0)
	hold(right, Vector3(0.03, 1.3, -0.38), Vector3(24, 6, 0))
	hold(left, Vector3(-0.3, 1.2, -0.3), Vector3(24, -6, 0))
	await snap("menu.png")
	game._close_shapes()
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

	# Round panel, then the word card
	game.canvas.clear()
	look(Vector3(0, 1.6, 0), Vector3(0, 1.45, -1), 60.0)
	game._word = ["Thing", "Sailboat"] as Array[String]
	game._show_game_panel()
	game._place_in_front(game.game_panel, 0.8, 0.15)
	game.game_panel.visible = true
	hold(right, Vector3(0.2, 1.25, -0.35), Vector3(35, 28, 0))
	await snap("panel.png")
	game.game_panel.visible = false
	game._round_left = 71.5
	game.word_card.visible = true
	DemoArt.put_on(game.canvas, 1, 0.62)
	look(Vector3(-0.1, 1.55, 0.15), Vector3(0.0, 1.34, -1.25), 60.0)
	hold(right, Vector3(0.24, 1.26, -0.45), Vector3(22, 14, -8))
	hold(left, Vector3(-0.32, 1.22, -0.42), Vector3(22, -16, 8))
	await snap("round.png")
	game._round_left = -1.0
	game.word_card.visible = false
	game.canvas.clear()

	game.state = game.State.ENTER_CODE
	game._ask_code("Open the lobby page and create a room.\nThen enter its code here.")
	game.status.visible = true
	game._typed = "4821"
	game._show_code()
	look(Vector3(0, 1.6, 0), Vector3(0, 1.55, -1), 60.0)
	game._place_in_front(game.keypad, 0.75, 0.2)
	game._place_in_front(game.status, 1.6, -0.55)
	left.simulated = false
	hold(right, Vector3(0.2, 1.25, -0.35), Vector3(42, 12, 0))
	await snap("keypad.png")
	quit()
