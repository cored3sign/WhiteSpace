class_name ButtonFinder
## Finds where the buttons are in a controller's 3D model, by the names of its parts.
## Each headset brings its own model, so this beats measuring by hand.

const PATTERNS := {
	"trigger": "trigger_front|index_trigger|^trigger$|trigger$",
	"stick": "thumbstick|joystick",
	"ax": "button_[ax]$|^[ax]_button$",
	"by": "button_[by]$|^[by]_button$",
	"menu": "button_(menu|oculus|home|system|start)|(menu|oculus|home|system)_button",
	"grip": "trigger_grip|squeeze|grip_trigger|hand_trigger|side_trigger",
}


## Positions by button, relative to `space`. Parts it can't identify are left out.
static func find(model: Node3D, space: Node3D) -> Dictionary:
	var from := Transform3D()  # the model, relative to space
	var node: Node = model
	while node != space and node is Node3D:
		from = node.transform * from
		node = node.get_parent()
	var parts := {}  # name -> position
	_collect(model, from, parts)
	var out := {}
	for key in PATTERNS:
		for option in PATTERNS[key].split("|") if not "(" in PATTERNS[key] else [PATTERNS[key]]:
			var regex := RegEx.create_from_string("(?i)" + option)
			for part: String in parts:
				if out.has(key) or "pressed" in part or key == "trigger" and ("grip" in part or "squeeze" in part):
					continue
				if regex.search(part):
					out[key] = parts[part]
	return out


static func names(model: Node3D) -> Array:
	var parts := {}
	_collect(model, Transform3D(), parts)
	return parts.keys()


static func _collect(node: Node, at: Transform3D, parts: Dictionary) -> void:
	if node is Skeleton3D:
		for i in node.get_bone_count():
			parts[node.get_bone_name(i).to_lower()] = at * node.get_bone_global_rest(i).origin
	elif node is Node3D:
		var middle := _middle(node)
		# A part may be an empty holder with its meshes inside.
		for child in node.get_children():
			if child is MeshInstance3D and not node is MeshInstance3D and node.get_child_count() <= 3:
				middle = child.transform * _middle(child)
		parts[String(node.name).to_lower()] = at * middle
	for child in node.get_children():
		_collect(child, at * child.transform if child is Node3D else at, parts)


static func _middle(node: Node) -> Vector3:
	return node.mesh.get_aabb().get_center() if node is MeshInstance3D and node.mesh else Vector3.ZERO
