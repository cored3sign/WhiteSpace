extends RefCounted
## Drawings for screenshots, made with the game's own pen: a sailboat at sea.

static func strokes() -> Array:
	var out := []
	var c := Vector3(0, 1.35, -1.25)
	var side := func(s: float) -> Array:
		return range(25).map(func(i: int) -> Vector3:
			var t := i / 24.0
			return c + Vector3(lerpf(-0.42, 0.5, t), -0.2 + 0.09 * pow(absf(t - 0.42) * 2.0, 2.0), s * 0.15 * sin(t * PI)))
	out.append(side.call(1.0))
	out.append(side.call(-1.0))
	# Keel and ribs
	out.append(range(25).map(func(i: int) -> Vector3:
		var t := i / 24.0
		return c + Vector3(lerpf(-0.42, 0.5, t), -0.2 + 0.09 * pow(absf(t - 0.42) * 2.0, 2.0) - 0.17 * pow(sin(t * PI), 0.7), 0)))
	for k in 6:
		var t := 0.14 + k * 0.144
		out.append(range(17).map(func(i: int) -> Vector3:
			var a := PI * i / 16.0
			return c + Vector3(lerpf(-0.42, 0.5, t), -0.2 + 0.09 * pow(absf(t - 0.42) * 2.0, 2.0) - 0.17 * pow(sin(t * PI), 0.7) * sin(a), 0.15 * sin(t * PI) * cos(a))))
	# Mast, boom and flag
	out.append(line(c + Vector3(0.02, -0.3, 0), c + Vector3(0.02, 0.52, 0)))
	out.append(line(c + Vector3(0.02, -0.12, 0), c + Vector3(-0.36, -0.1, 0.07)))
	out.append(range(14).map(func(i: int) -> Vector3: return c + Vector3(0.02 - i * 0.012, 0.515 - i * 0.001 + 0.012 * sin(i * 0.9), 0.02 * sin(i * 0.7))))
	# Mainsail and jib, with a belly of wind
	out.append(range(25).map(func(i: int) -> Vector3:
		var t := i / 24.0
		return c + Vector3(lerpf(0.02, -0.36, t) - 0.07 * sin(t * PI), lerpf(0.5, -0.1, t), 0.07 * t + 0.09 * sin(t * PI))))
	for k in 3:
		var h := 0.28 - k * 0.13
		var w := (0.5 - h) / 0.6
		out.append(range(15).map(func(i: int) -> Vector3:
			var t := i / 14.0
			return c + Vector3(lerpf(0.02, 0.02 - 0.38 * w - 0.07 * sin(w * PI), t), h - 0.02 * sin(t * PI), 0.07 * w * t + 0.09 * sin(w * PI) * sin(t * PI * 0.6))))
	out.append(line(c + Vector3(0.02, 0.44, 0), c + Vector3(0.48, -0.1, 0)))
	out.append(range(22).map(func(i: int) -> Vector3:
		var t := i / 21.0
		return c + Vector3(lerpf(0.48, 0.07, t), -0.1 - 0.02 * sin(t * PI), 0.10 * sin(t * PI))))
	out.append(range(22).map(func(i: int) -> Vector3:
		var t := i / 21.0
		return c + Vector3(lerpf(0.07, 0.02, t) + 0.05 * sin(t * PI), lerpf(-0.1, 0.44, t), 0.06 * sin(t * PI))))
	# Waves around the boat
	for k in 7:
		var z := -0.42 + k * 0.14
		var x0 := -0.75 + 0.12 * absf(k - 3)
		out.append(range(48).map(func(i: int) -> Vector3:
			return c + Vector3(x0 + i * 0.032, -0.37 + 0.024 * sin(i * 0.52 + k * 1.7) + 0.008 * sin(i * 0.21), z + 0.012 * sin(i * 0.3 + k))))
	# Sun with rays, behind
	var s := c + Vector3(0.62, 0.42, -0.35)
	out.append(range(30).map(func(i: int) -> Vector3: return s + Vector3(cos(i * TAU / 27.0), sin(i * TAU / 27.0), 0) * 0.1))
	for k in 9:
		var d := Vector3(cos(k * TAU / 9.0), sin(k * TAU / 9.0), 0)
		out.append(line(s + d * 0.14, s + d * (0.2 + 0.03 * (k % 2))))
	# Two gulls
	for g in [Vector3(-0.42, 0.44, -0.1), Vector3(-0.56, 0.34, 0.12)]:
		out.append(range(17).map(func(i: int) -> Vector3:
			var t := i / 8.0 - 1.0
			return c + g + Vector3(t * 0.075, 0.03 * sin(absf(t) * 2.6) , 0.02 * t)))
	return out.map(smooth)


## Adds points between the plotted ones, so the pen moves in steps as small as a hand's.
static func smooth(p: Array) -> Array:
	var out := []
	for i in p.size() - 1:
		var a: Vector3 = p[maxi(i - 1, 0)]
		var d: Vector3 = p[mini(i + 2, p.size() - 1)]
		var n := maxi(roundi((p[i] as Vector3).distance_to(p[i + 1]) / 0.004), 1)
		for k in n:
			out.append((p[i] as Vector3).cubic_interpolate(p[i + 1], a, d, float(k) / n))
	out.append(p[-1])
	return out


static func line(a: Vector3, b: Vector3) -> Array:
	var n := maxi(int(a.distance_to(b) / 0.012), 2)
	return range(n + 1).map(func(i: int) -> Vector3: return a.lerp(b, float(i) / n))


## Draws the art as a person would: slightly unsteady, with changing pressure.
static func put_on(canvas: StrokeCanvas, seed_id := 1, upto := 1.0) -> void:
	var noise := FastNoiseLite.new()
	noise.seed = 7
	noise.frequency = 0.9
	var all := strokes()
	var total := 0
	for s in all:
		total += s.size()
	var budget := int(total * upto)
	for k in all.size():
		if budget <= 1:
			return
		var id := seed_id + k
		canvas.begin(id)
		for i in mini(all[k].size(), budget):
			var p: Vector3 = all[k][i]
			var w := p * 4.0 + Vector3(k * 3.1, 0, 0)
			p += Vector3(noise.get_noise_3dv(w), noise.get_noise_3dv(w + Vector3.ONE * 40), noise.get_noise_3dv(w + Vector3.ONE * 80)) * 0.008
			canvas.add_points(id, StrokeCanvas.to_wire(p, 0.62 + 0.3 * noise.get_noise_1d(i * 0.03 + k * 9.0)))
		canvas.end(id)
		budget -= all[k].size()
