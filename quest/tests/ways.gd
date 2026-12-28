extends SceneTree
## Looks for rooms over IPv4 and IPv6 at once. Run by ways.mjs.

var failed := 0


func check(ok: bool, what: String) -> void:
	if not ok:
		failed += 1
	print("%s %s" % ["ok  " if ok else "FAIL", what])


func _initialize() -> void:
	check_all.call_deferred()


func until(done: Callable, seconds := 8.0) -> void:
	var end := Time.get_ticks_msec() + seconds * 1000.0
	while not done.call() and Time.get_ticks_msec() < end:
		await process_frame


func check_all() -> void:
	var base := OS.get_environment("WAYS_SERVER")
	var finder := RoomFinder.new()
	root.add_child(finder)
	var numbers := []
	var let_in := []
	finder.knocking.connect(func(n: int) -> void: numbers.append(n))
	finder.let_in.connect(func(at: String, room: String, resume: String) -> void: let_in.append([at, room, resume.length()]))
	finder.start(base, "", false)
	await until(func() -> bool: return finder.found().size() == 2)
	var names := finder.found().map(func(r: Dictionary) -> String: return r.name)
	names.sort()
	check(names == ["Four", "Six"], "finds the rooms at both kinds of address: %s" % [names])

	var other: String = finder._other_way.rooms[0].id if finder._other_way.rooms else ""
	finder.knock(other)
	await until(func() -> bool: return not let_in.is_empty())
	check(numbers == [47] and let_in == [[base, other, 70000]], "a room found the other way lets the headset in, at the usual address")

	finder.start(base, "", false)
	await until(func() -> bool: return finder.found().size() == 2)
	finder._net.link._give_up()
	check(finder.found().is_empty() and not finder._other_way.link.active, "a lost connection forgets both")
	await until(func() -> bool: return finder.found().size() == 2)
	check(finder.found().size() == 2, "and both come back")

	for i in RoomFinder.OTHER_WAY_TRIES:
		finder._other_way.link._give_up()
	check(not finder._other_way.link.active and finder.found().size() == 1 and finder._net.answered, "a network with one kind of address is left at that")
	finder.stop()
	await process_frame
	quit(1 if failed else 0)
