class_name Tints
## The colors a white space can have. web/tints.js holds the same numbers.
##   space: sky and floor. ink, light: the line, and its lit side.
##   shade, lit: the dark and lit sides of the scenery.

const ALL := {
	"white": {"title": "White", "space": Color("#ffffff"), "ink": Color("#090909"), "light": Color("#45454a"), "shade": Color("#bfc3cc"), "lit": Color("#fbfbfb")},
	"butter": {"title": "Butter", "space": Color("#fff3b8"), "ink": Color("#1b1f6b"), "light": Color("#52527d"), "shade": Color("#bfba93"), "lit": Color("#fbefb5")},
	"blush": {"title": "Blush", "space": Color("#ffdce2"), "ink": Color("#0b4a43"), "light": Color("#466d69"), "shade": Color("#bfa8b5"), "lit": Color("#fbd9df")},
	"mint": {"title": "Mint", "space": Color("#d3f5e1"), "ink": Color("#6b1030"), "light": Color("#84475a"), "shade": Color("#9ebbb4"), "lit": Color("#d0f1de")},
	"sky": {"title": "Sky", "space": Color("#d3ecff"), "ink": Color("#6b2c08"), "light": Color("#845a43"), "shade": Color("#9eb5cc"), "lit": Color("#d0e8fb")},
	"lilac": {"title": "Lilac", "space": Color("#e8defc"), "ink": Color("#3c4708"), "light": Color("#656b43"), "shade": Color("#aeaaca"), "lit": Color("#e5dbf8")},
	"night": {"title": "Night", "space": Color("#141a33"), "ink": Color("#ffe9b0"), "light": Color("#fffaf0"), "shade": Color("#1b2344"), "lit": Color("#36437a")},
}

## The colors a stroke can have, for light spaces and for night. "" is the ink of the space.
const STROKES := {
	"red": {"title": "Red", "day": Color("#c4161c"), "night": Color("#ff7a73")},
	"orange": {"title": "Orange", "day": Color("#b04a00"), "night": Color("#ffa04d")},
	"gold": {"title": "Gold", "day": Color("#7d6000"), "night": Color("#ffd84a")},
	"green": {"title": "Green", "day": Color("#14702e"), "night": Color("#6fdc8c")},
	"blue": {"title": "Blue", "day": Color("#1550c0"), "night": Color("#7fb2ff")},
	"purple": {"title": "Purple", "day": Color("#7a2bb5"), "night": Color("#c99bff")},
	"pink": {"title": "Pink", "day": Color("#c2187a"), "night": Color("#ff8ccb")},
}


## Lines carry this number instead of a color, so they follow the space without being
## rebuilt. 0 is the ink of the space.
static func stroke_index(stroke: String) -> int:
	return STROKES.keys().find(stroke) + 1


static func ink_of(tint: String, stroke: String) -> Color:
	return STROKES[stroke]["night" if tint == "night" else "day"] if STROKES.has(stroke) else ALL[tint].ink


## Recolors the ink, the floor, the scenery and the sky.
static func apply(tint: String, env: Environment, floor_material: ShaderMaterial, scenery_material: ShaderMaterial) -> void:
	var t: Dictionary = ALL[tint]
	env.background_color = t.space
	for path in ["res://shaders/ink.tres", "res://shaders/ink_parted.tres"]:
		var ink: ShaderMaterial = load(path)
		ink.set_shader_parameter("dark", t.ink)
		ink.set_shader_parameter("light", t.light)
		var inks := PackedColorArray([t.ink])
		var lights := PackedColorArray([t.light])
		for stroke in STROKES:
			inks.append(ink_of(tint, stroke))
			lights.append(ink_of(tint, stroke).lerp(Color.WHITE, 0.25))
		ink.set_shader_parameter("inks", inks)
		ink.set_shader_parameter("lights", lights)
	(load("res://shaders/halo.tres") as ShaderMaterial).set_shader_parameter("color", t.space)
	floor_material.set_shader_parameter("space", t.space)
	floor_material.set_shader_parameter("ink", t.ink)
	for key in ["space", "shade", "lit"]:
		scenery_material.set_shader_parameter(key, t[key])
