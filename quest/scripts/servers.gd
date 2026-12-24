class_name Servers
## The address of someone's own server on the internet, kept on the headset.

static var path := "user://server.cfg"  # tests use another file


## "wss://host" from an address as people type it, or "" if it can't be one. Only
## secure addresses count; servers on home Wi-Fi are found without one.
static func clean(text: String) -> String:
	var host := text.strip_edges().to_lower()
	for scheme: String in ["https://", "wss://"]:
		host = host.trim_prefix(scheme)
	host = host.get_slice("/", 0)
	var shape := RegEx.create_from_string("^([a-z0-9]([a-z0-9-]*[a-z0-9])?\\.)+[a-z][a-z0-9-]*[a-z0-9]$")
	return "wss://" + host if shape.search(host) and not text.contains("http://") and not text.contains("ws://") else ""


static func saved() -> String:
	var file := ConfigFile.new()
	return clean(file.get_value("server", "address", "")) if file.load(path) == OK else ""


static func save(base: String) -> void:
	var file := ConfigFile.new()
	file.set_value("server", "address", base)
	file.save(path)


static func forget() -> void:
	if FileAccess.file_exists(path):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(path))


## What to type in a browser: "example.com" or "192.168.1.20:8787".
static func readable(base: String) -> String:
	return base.trim_prefix("wss://").trim_prefix("ws://")
