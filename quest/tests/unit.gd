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
		canvas.begin(id, id - id % 2)
		canvas.add_points(id, wire.slice(0, 80))
		canvas.end(id)
	check(canvas._batches.size() < 25, "302 strokes use %d draw calls" % canvas._batches.size())
	check(canvas.undo() and canvas.ids().size() == 299, "undo removes a whole group")
	var before := canvas._batches.size()
	canvas.begin(900)
	canvas.end(900)
	canvas.begin(901)
	canvas.add_points(901, wire.slice(0, 4))
	canvas.end(901)
	check(canvas._batches.size() - before <= 1, "empty strokes and dots are fine")
	canvas.clear()
	check(canvas.is_empty() and canvas._batches.is_empty(), "clear removes everything")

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

	var words := Words.new()
	var seen := {}
	var repeats := 0
	for i in 60:
		var w := words.draw()
		repeats += int(seen.has(w[1]) and w[0] == "Thing")
		seen[w[1]] = true
	check(repeats == 0, "words don't repeat")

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
