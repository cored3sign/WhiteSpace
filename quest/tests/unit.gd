extends SceneTree
## Checks the drawing code without a headset. Run with tools/test-quest.sh.
## Prints the same stroke's geometry for web/parity.test.js, so the headset and the
## phones are known to draw the same thing.

var failed := 0


func check(ok: bool, what: String) -> void:
	if not ok:
		failed += 1
	print("%s %s" % ["ok  " if ok else "FAIL", what])


func _initialize() -> void:
	check_all.call_deferred()  # once the scene tree is ready


func check_all() -> void:
	var canvas := StrokeCanvas.new()
	root.add_child(canvas)

	# The same points as web/parity.test.js.
	var wire := PackedInt32Array()
	for i in 60:
		wire.append_array([roundi(sin(i * 0.2) * 800), 15000 + i * 30, roundi(cos(i * 0.13) * 500), 30 + i])
	for i in 2:
		wire.append_array([0, 17500, 0, 90])
	wire.append_array([500, 17500, 0, 90])
	canvas.begin(1)
	for i in range(0, wire.size(), 4):
		canvas.add_points(1, wire.slice(i, i + 4))
		canvas.show_live(1, Vector3(0, 1.6, 0), 0.5)
	canvas.end(1)
	var tube: InkTube = canvas._strokes[1].tube
	var file := FileAccess.open(OS.get_environment("PARITY_FILE"), FileAccess.WRITE)
	var flat := PackedFloat32Array()
	for v in tube.verts:
		flat.append_array([v.x, v.y, v.z])
	file.store_string(JSON.stringify({"wire": wire, "rings": tube.rings, "pos": flat}))
	file.close()
	check(tube.verts.size() == tube.rings * InkTube.SIDES, "vertex count matches ring count")

	for id in range(2, 302):
		canvas.begin(id, id - id % 2, ["", "red", "gold", "pink"][id % 4])
		canvas.add_points(id, wire.slice(0, 80))
		canvas.end(id)
	check(canvas._batches.size() < 25, "302 strokes use %d draw calls" % canvas._batches.size())
	var group := canvas.take(300)
	check(group.size() == 2 and canvas.finished().size() == 299, "a whole group can be taken out")
	canvas.give(group)
	check(canvas.finished().size() == 301, "and put back")
	var seen := {}
	for b in canvas._batches:
		for c in b.mesh.surface_get_arrays(0)[Mesh.ARRAY_COLOR]:
			seen[roundi(c.r * 255.0)] = true
	var numbers := seen.keys()
	numbers.sort()
	check(numbers == [0, 1, 3, 7], "strokes in a batch keep their own colors: %s" % [numbers])
	check(Tints.ink_of("mint", "red") == Color("#c4161c") and Tints.ink_of("night", "red") == Color("#ff7a73") and Tints.ink_of("mint", "") == Tints.ALL.mint.ink, "a stroke color suits the space")
	var before := canvas._batches.size()
	canvas.begin(900)
	canvas.end(900)
	canvas.begin(901)
	canvas.add_points(901, wire.slice(0, 4))
	canvas.end(901)
	check(canvas._batches.size() - before <= 1, "empty strokes and dots are fine")
	canvas.clear()
	check(canvas.is_empty() and canvas._batches.is_empty(), "clear removes everything")

	# Moving: the picked-up line must match one drawn in the new place.
	canvas.begin(1)
	canvas.add_points(1, wire)
	canvas.end(1)
	check(canvas.near(Vector3(0, 1.75, 0), 0.02) == 1 and canvas.near(Vector3(0.5, 1.75, 0), 0.02) == -1, "finds the line under the pen")
	var by := DrawingHistory.rounded(Transform3D(Basis(Vector3(1, 2, 0.5).normalized(), 0.8), Vector3(0.3, -0.2, 0.1)))
	canvas.move(1, by)
	var there: Vector3 = by * Vector3(0, 1.75, 0)
	check(canvas.near(there, 0.003) == 1 and canvas.near(Vector3(0, 1.75, 0), 0.02) == -1, "a moved line is found in its new place")
	canvas.begin(2)
	canvas.add_points(2, canvas._strokes[1].wire)
	canvas.end(2)
	var one: InkTube = canvas._strokes[1].tube
	var two: InkTube = canvas._strokes[2].tube
	# Rounding can add or drop a ring, so compare each ring's middle with the nearest one.
	var centre := func(tube: InkTube, r: int) -> Vector3:
		var sum := Vector3.ZERO
		for k in InkTube.SIDES:
			sum += tube.verts[r * InkTube.SIDES + k] / InkTube.SIDES
		return sum
	var off := 0.0
	for r in one.rings:
		var nearest := INF
		for t in two.rings - 1:
			var c: Vector3 = centre.call(one, r)
			nearest = minf(nearest, Geometry3D.get_closest_point_to_segment(c, centre.call(two, t), centre.call(two, t + 1)).distance_to(c))
		off = maxf(off, nearest)
	check(absi(one.rings - two.rings) < 6 and off < 0.0005, "moved and redrawn lines agree within %.2f mm (%d and %d rings)" % [off * 1000.0, one.rings, two.rings])
	var wires := JSON.stringify(canvas._strokes[1].wire)
	canvas.move(1, by)
	canvas.move(1, by.affine_inverse())
	var drift := 0
	var old: Array = JSON.parse_string(wires)
	for i in old.size():
		drift = maxi(drift, absi(int(old[i]) - canvas._strokes[1].wire[i]))
	check(drift <= 1, "moving there and back lands in the same place")
	var file2 := FileAccess.open(OS.get_environment("PARITY_FILE") + ".move", FileAccess.WRITE)
	var q := by.basis.get_rotation_quaternion()
	file2.store_string(JSON.stringify({"from": wire, "p": [by.origin.x, by.origin.y, by.origin.z], "q": [q.x, q.y, q.z, q.w], "to": old}))
	file2.close()
	canvas.clear()

	# My room: only where the headset can show it.
	check(not Scenery.can_show_room() and not "room" in Scenery.offered(), "My room isn't offered without see-through")
	for able in [false, true]:
		Scenery.see_through = able
		var menu := HeadsetLobby.new()
		var menu_pad := Pad.new()
		root.add_child(menu)
		root.add_child(menu_pad)
		check(menu._scenes.has("room") == able and menu_pad._buttons.has("scene:room") == able, "both menus %s My room" % ("offer" if able else "leave out"))
		var place := Scenery.new()
		place.change("park")
		place.change("room")
		place.finish()
		check(place.current == ("room" if able else "park") and (place.mesh == null) == able, "choosing it %s" % ("clears the scenery" if able else "does nothing"))
		place.free()
		menu.free()
		menu_pad.free()
	Scenery.see_through = false

	for scene in Scenery.NAMES:
		if not scene in ["blank", "room"]:
			var scenery := Scenery.new()
			var indoors: bool = scene in ["office", "home"]
			for look in range(1, Scenery.LOOKS + 1):
				var took := Time.get_ticks_usec()
				scenery.change(scene, look)
				scenery.finish()
				var ok := scenery.mesh != null and scenery.mesh.get_aabb().size.x > 5.0 and (scenery.room() != Vector2.ZERO) == indoors
				check(ok, "%s %d loads in %d ms" % [scene, look, (Time.get_ticks_usec() - took) / 1000])
			var previous := scenery.look
			var varied := true
			for i in 20:
				scenery.change(scene)
				varied = varied and scenery.look != previous and scenery.look in range(1, Scenery.LOOKS + 1)
				previous = scenery.look
			check(varied, "choosing the %s again gives another version" % scene)
			scenery.free()

	# Button names as they appear in the open WebXR models and in Meta's own.
	for named in [["thumbstick", "a_button", "b_button", "trigger", "squeeze"], ["b_thumbstick", "b_button_a", "b_button_b", "b_trigger_front", "b_trigger_grip"]]:
		var model := Node3D.new()
		root.add_child(model)
		for i in named.size():
			var part := Node3D.new()
			part.name = named[i]
			part.position.x = i + 1
			model.add_child(part)
		var found := ButtonFinder.find(model, model)
		var right := true
		for i in 5:
			right = right and found.get(["stick", "ax", "by", "trigger", "grip"][i], Vector3.ZERO).x == i + 1.0
		check(right, "finds the buttons in a model with parts like %s" % named[1])
		model.free()

	for shape in ClueShapes.NAMES:
		var n := 0
		var finite := true
		for w in ClueShapes.wire(shape, Transform3D(Basis(), Vector3(0, 1.5, -1))):
			n += w.size() / 4
			canvas.begin(1000 + n)
			canvas.add_points(1000 + n, w)
			canvas.end(1000 + n)
			for v in canvas._strokes[1000 + n].tube.verts:
				finite = finite and v.is_finite()
		check(finite and n > 10 and n < 400, "%s: %d points" % [shape, n])
		canvas.clear()

	# Menus that stay with the player.
	var menu := Floater.new()
	menu.distance = 0.8
	menu.height = -0.15
	menu.loose = 0.4
	root.add_child(menu)
	var eyes := func(degrees: float, at := Vector3(0, 1.6, 0)) -> Transform3D: return Transform3D(Basis(Vector3.UP, deg_to_rad(degrees)), at)
	var settle := func(cam: Transform3D, hold := false) -> void:
		for i in 180:
			menu.follow(cam, 1.0 / 90.0, hold)
	var ahead := func(cam: Transform3D) -> float: return menu.global_position.distance_to(cam.origin - cam.basis.z * 0.8 + Vector3.DOWN * 0.15)
	settle.call(eyes.call(0.0))
	check(ahead.call(eyes.call(0.0)) < 0.001, "a menu opens straight ahead")
	settle.call(eyes.call(20.0))
	check(ahead.call(eyes.call(0.0)) < 0.001, "a small turn doesn't move it")
	settle.call(eyes.call(40.0), true)
	check(ahead.call(eyes.call(0.0)) < 0.001, "nor does a big one while a controller points at it")
	settle.call(eyes.call(40.0))
	check(ahead.call(eyes.call(40.0)) < 0.03, "otherwise it follows")
	settle.call(eyes.call(40.0, Vector3(0.5, 1.6, 0)))
	check(ahead.call(eyes.call(40.0, Vector3(0.5, 1.6, 0))) < 0.03, "a step away brings it along")
	settle.call(eyes.call(40.0, Vector3(0.5, 1.15, 0)))
	check(ahead.call(eyes.call(40.0, Vector3(0.5, 1.15, 0))) < 0.03, "and so does sitting down")
	var nearest := INF
	for i in 180:
		menu.follow(eyes.call(220.0, Vector3(0.5, 1.15, 0)), 1.0 / 90.0)
		nearest = minf(nearest, Vector2(menu.global_position.x - 0.5, menu.global_position.z).length())
	check(ahead.call(eyes.call(220.0, Vector3(0.5, 1.15, 0))) < 0.03 and nearest > 0.5, "a full turn takes it around the player, not through them")
	menu.free()

	# Server addresses, as people type them.
	for typed in ["whitespace.example.workers.dev", "https://WhiteSpace.Example.workers.dev/ ", "wss://whitespace.example.workers.dev", "whitespace.example.workers.dev/r/abc"]:
		check(Servers.clean(typed) == "wss://whitespace.example.workers.dev", "understands “%s”" % typed)
	var bad := ["", "http://x.com", "ws://x.com", "localhost", "192.168.1.20", "a b.com", "x..com", ".com", "x.com:99", "-x.com", "x.com?y"]
	check(bad.all(func(typed: String) -> bool: return Servers.clean(typed) == ""), "and turns down what can’t be one")
	Servers.path = "user://test-server.cfg"
	Servers.forget()
	check(Servers.saved() == "", "no server is saved at first")
	Servers.save("wss://a.example.com")
	check(Servers.saved() == "wss://a.example.com", "remembers a server")
	Servers.forget()
	check(Servers.saved() == "", "and forgets it")

	# Codes on two servers, and what's worth telling the player.
	var finder := RoomFinder.new()
	root.add_child(finder)
	var joining := RelayLink.new()
	root.add_child(joining)
	var said := []
	finder.joining_failed.connect(func(why: String, _reason: String) -> void: said.append(why))
	finder.trouble.connect(func(kind: String, _until: int) -> void: said.append(kind))
	var both := func() -> void:
		finder.start("ws://127.0.0.1:9", "ws://127.0.0.1:19")
		finder._home.answered = true
		finder.join_code(joining, "123456")
	both.call()
	check(joining._base == "ws://127.0.0.1:19", "a code is tried on this Wi-Fi first")
	check(finder.try_next(joining, "no-room", "") and joining._base == "ws://127.0.0.1:9" and joining._room == "123456", "then on the internet")
	check(not finder.try_next(joining, "unreachable", "") and said == ["no-room"], "“no such room” says more than “can’t connect”")
	both.call()
	check(not finder.try_next(joining, "taken", "") and said[-1] == "taken", "a room that was found isn’t looked for elsewhere")
	both.call()
	finder.try_next(joining, "no-room", "")
	finder.try_next(joining, "full-today", "")
	check(said[-1] == "full-today", "a full server is worth mentioning")
	both.call()
	finder.start("ws://127.0.0.1:9", "ws://127.0.0.1:19")
	check(not finder.try_next(joining, "other", ""), "an old code isn’t tried again")
	finder._on_refused("full-today", "", finder._net)
	finder._weigh()
	check(finder.trouble_kind == "full-today" and finder._net.again == RoomFinder.CHECK_AGAIN, "says the free server is full, and doesn’t keep asking it")
	finder._home.answered = true
	finder._weigh()
	check(finder.trouble_kind == "", "but not if this Wi-Fi has a server")
	finder._on_refused("update-app", "", finder._home)
	finder._weigh()
	check(finder.trouble_kind == "update-app" and finder._home.again == RoomFinder.CHECK_AGAIN, "says to update, without asking over and over")
	finder._home.link._on_closed(4001, "replaced")
	check(not finder._home.link.active, "a headset that was replaced doesn’t fight to come back")
	finder.stop()
	joining.leave()
	var main_script: GDScript = load("res://scripts/main.gd")
	check(main_script.clock_time(1766620800, -480) == "4:00 PM" and main_script.clock_time(1766620800, 330) == "5:30 AM" and main_script.clock_time(1766620800, 0) == "12:00 AM", "gives the time it reopens")
	check(RoomFinder.reopens() % 86400 == 0 and RoomFinder.reopens() > Time.get_unix_time_from_system(), "at midnight UTC")

	# Deleting, undo and redo, for a whole clue shape.
	var link := RelayLink.new()
	var history := DrawingHistory.new(canvas, link)
	for id in [50, 51]:
		canvas.begin(id, 50, "green")
		canvas.add_points(id, wire.slice(0, 80))
		canvas.end(id)
	history.remove(50)
	check(canvas.is_empty(), "deletes a whole shape")
	history.undo()
	check(canvas.finished().size() == 2 and canvas.finished()[0][3] == "green", "undo brings it back, in its color")
	history.redo()
	check(canvas.is_empty(), "redo deletes it again")
	canvas.clear()
	link.free()

	# The same numbers as web/people.js gives.
	var face := Pad.badge("Robin")
	check(face[0] == "R" and face[1] == Color(OS.get_environment("ROBIN_COLOR")), "names get the same color as on the phones")

	var b := RayButton.new().setup("Test", "x", 0.1)
	root.add_child(b)
	check(b.poke(Vector3(0, 0, 0.01), Vector3(0, 0, -0.01)), "a touch from the front presses")
	check(not b.poke(Vector3(0, 0, -0.01), Vector3(0, 0, 0.01)) and not b.poke(Vector3(0, 0, -0.01), Vector3(0, 0, -0.02)), "from behind, or further in, doesn't")
	check(not b.poke(Vector3(0.06, 0, 0.01), Vector3(0.06, 0, -0.01)), "nor does a miss")
	b.free()

	var chimes := Chimes.new()
	root.add_child(chimes)
	var heard := []
	chimes.played.connect(func(which: String) -> void: heard.append(which))
	chimes.people(["Robin"])
	check(heard.is_empty(), "people already here make no sound")
	chimes.people(["Robin", "Bo", "Bo"])
	check(heard == ["join"], "someone new does")
	chimes.people(["Robin", "Bo"])
	chimes._process(3.0)
	chimes.people(["Robin", "Bo", "Bo"])
	chimes._process(3.0)
	check(heard == ["join"], "a phone that drops for three seconds is silent")
	chimes.people(["Robin", "Bo"])
	chimes._process(5.1)
	check(heard == ["join", "leave"], "one of two Bos leaving is heard once")
	heard.clear()
	var keys: Array[RayButton] = []
	for def in [["1", 0, false], ["6", 5, false], ["start", -1, true], ["Del", -1, false], ["scene", -1, false]]:
		var key := RayButton.new().setup("", def[0], 0.07, def[2])
		key.note = def[1]
		keys.append(key)
	chimes.press(keys[0])
	var low: float = chimes._players.tap.pitch_scale
	chimes.press(keys[1])
	check(is_equal_approx(chimes._players.tap.pitch_scale, low * 2.0), "choices in a row climb a scale")
	for i in [2, 3, 4]:
		chimes.press(keys[i])
	check(heard == ["tap", "tap", "go", "back", "tap"] and chimes._players.tap.pitch_scale == 1.0, "each kind of button has its own sound: %s" % [heard])
	for key in keys:
		key.free()
	chimes.free()

	var ambience := Ambience.new()
	root.add_child(ambience)
	for scene in Scenery.NAMES:
		check(Ambience.LOUD.has(scene) != (scene in ["blank", "room"]), "%s %s" % [scene, "is silent" if scene in ["blank", "room"] else "has a background sound"])
	ambience.change("park")
	ambience._process(0.1)
	ambience.change("city")
	ambience._process(0.1)
	check(ambience.is_playing("city") and ambience._players.city.stream.loop, "a scene's sound plays, and loops")
	ambience._process(2.0)
	check(ambience.is_playing("city") and not ambience.is_playing("park") and not ambience.is_processing(), "it takes over from the last one, then costs nothing")
	ambience.change("room")
	ambience._process(2.0)
	check(not ambience.is_playing("city"), "the real room is silent")
	ambience.free()

	SpeakerButton.path = "user://test-sound.cfg"
	SpeakerButton.restore()
	var speakers := [SpeakerButton.new().build(), SpeakerButton.new().build()]
	for s in speakers:
		root.add_child(s)
	var shape_on: int = speakers[1]._icon.mesh.surface_get_array_len(0)
	speakers[0].pressed.emit("sound")
	check(AudioServer.is_bus_mute(0) and speakers[1]._icon.mesh.surface_get_array_len(0) != shape_on, "the speaker turns all sound off, and every menu shows it")
	SpeakerButton.on = true
	SpeakerButton.restore()
	check(not SpeakerButton.on, "it stays off the next time")
	speakers[1].pressed.emit("sound")
	check(SpeakerButton.on and not AudioServer.is_bus_mute(0), "and on again")
	for s in speakers:
		s.free()
	DirAccess.remove_absolute(ProjectSettings.globalize_path(SpeakerButton.path))

	# How long the drawing work takes in one frame (on this computer).
	var t := Time.get_ticks_usec()
	canvas.begin(5000)
	for i in 1000:
		canvas.add_points(5000, PackedInt32Array([i * 40, 15000 + int(sin(i * 0.1) * 300), 0, 70]))
		canvas.show_live(5000, Vector3(i * 0.004, 1.5, 0), 0.7)
	print("     drawing: %.0f microseconds a frame" % ((Time.get_ticks_usec() - t) / 1000.0))
	t = Time.get_ticks_usec()
	canvas.end(5000)
	print("     finishing a 4 m stroke: %.1f ms" % ((Time.get_ticks_usec() - t) / 1000.0))
	quit(1 if failed else 0)
