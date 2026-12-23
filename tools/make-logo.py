#!/usr/bin/env python3
"""Draws the WhiteSpace logo with the same pen as the game: smooth curves whose
width swells with pressure and tapers at the ends. Writes web/*.svg and docs/img/*.svg."""
import math, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")

def spline(pts, step):
    """Quadratic B-spline through midpoints, like web/ink.js."""
    out = [pts[0]]
    mids = [tuple((a + b) / 2 for a, b in zip(p, q)) for p, q in zip(pts, pts[1:])]
    out.append(mids[0])
    for a, c, b in zip(mids, pts[1:-1], mids[1:]):
        n = max(2, int((math.dist(a, c) + math.dist(c, b)) / step))
        for i in range(1, n + 1):
            t = i / n
            out.append(tuple((1-t)**2*x + 2*t*(1-t)*y + t*t*z for x, y, z in zip(a, c, b)))
    out.append(pts[-1])
    return out

def dense(pts, step):
    out = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(math.dist(a, b) / step))
        out += [tuple(x + (y - x) * i / n for x, y in zip(a, b)) for i in range(1, n + 1)]
    return out

def brush(pts, width, unit, taper=0.0, tip=0.25, extra=0.0):
    """Outline of a stroke as an SVG path. width may be a number or a function of 0..1."""
    p = dense(spline(pts, 0.035 * unit), 0.045 * unit)
    at = [0]
    for a, b in zip(p, p[1:]):
        at.append(at[-1] + math.dist(a, b))
    L = at[-1]
    left, right = [], []
    ends = []
    for i, (x, y) in enumerate(p):
        a, b = p[max(i-1, 0)], p[min(i+1, len(p)-1)]
        d = math.dist(a, b) or 1
        nx, ny = -(b[1]-a[1])/d, (b[0]-a[0])/d
        w = width(at[i]/L) if callable(width) else width
        if taper:
            e = min(at[i], L - at[i], taper) / taper
            w *= tip + (1 - tip) * math.sin(e * math.pi / 2)
        r = w / 2 + extra
        if i in (0, len(p)-1):
            ends.append(r)
        left.append((x + nx*r, y + ny*r)); right.append((x - nx*r, y - ny*r))
    f = lambda q: f"{q[0]:.2f} {-q[1]:.2f}"
    arc = lambda r, q: f"A{r:.2f} {r:.2f} 0 0 1 {f(q)}"
    return "M" + "L".join(map(f, left)) + arc(ends[1], right[-1]) + "L" + "L".join(map(f, reversed(right[:-1]))) + arc(ends[0], left[0]) + "Z"

def scaled(pts, k, dx=0, dy=0):
    return [(x*k + dx, y*k + dy) for x, y in pts]

# ---------------------------------------------------------------- the W mark: one stroke
W = [(0.02, 1.50), (0.10, 1.32), (0.22, 0.95), (0.36, 0.45), (0.50, 0.02), (0.60, 0.00), (0.72, 0.36), (0.86, 0.82),
     (0.97, 0.98), (1.06, 0.80), (1.18, 0.34), (1.30, 0.00), (1.42, 0.04), (1.56, 0.50), (1.74, 1.10), (1.96, 1.58), (2.22, 1.80), (2.40, 1.66), (2.36, 1.46), (2.18, 1.48)]
def press(t):
    return 0.15 + 0.10 * math.sin(math.pi * min(1, t * 1.15)) ** 1.5 - 0.05 * max(0, t - 0.8) * 5
def mark(k, dx, dy, color="#111"):
    return f'<path fill="{color}" d="{brush(scaled(W, k, dx, dy), lambda t: press(t)*k, k, taper=0.35*k, tip=0.15)}"/>'

def write(path, body):
    with open(os.path.join(ROOT, path), "w") as fh:
        fh.write(body + "\n")

def icon(size, corner):
    k = size * 0.30
    dots = "".join(f'<circle cx="{size*(0.5+x*(0.17+0.05*r)):.1f}" cy="{size*(0.80+0.055*r):.1f}" r="{size*(0.006+0.0022*r):.2f}"/>' for r in range(3) for x in range(-3, 4) if abs(x*(0.17+0.05*r)) < 0.45)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}"><rect width="{size}" height="{size}" rx="{corner}" fill="#fff"/><g fill="#d5d5d8">{dots}</g>{mark(k, size*0.14, -size*0.69)}</svg>'''

write("web/icon.svg", icon(512, 112))
write("docs/img/icon-square.svg", icon(512, 0))

# ---------------------------------------------------------------- the wordmark
def line(*a): return [(a[i], a[i+1]) for i in range(0, len(a), 2)]
LETTERS = {
    "W": (1.80, [line(0, 1.6, .14, 1.1, .32, .5, .45, 0, .52, 0, .68, .5, .84, 1.08, .92, 1.08, 1.08, .5, 1.24, 0, 1.31, 0, 1.45, .5, 1.63, 1.1, 1.78, 1.6)]),
    "h": (.76, [line(0, 1.7, 0, .9, 0, 0), line(0, .5, .06, .84, .32, 1.06, .62, 1.0, .76, .74, .76, .4, .76, 0)]),
    "i": (0, [line(0, 1.02, 0, .5, 0, 0), line(0, 1.45, .001, 1.451, .002, 1.45)]),
    "t": (.58, [line(.24, 1.5, .24, .9, .24, .36, .28, .06, .46, -.02, .60, .02), line(0, 1.0, .3, 1.0, .58, 1.0)]),
    "e": (.86, [line(.04, .53, .3, .53, .6, .53, .87, .53, .88, .8, .66, 1.07, .28, 1.09, 0, .82, -.02, .3, .22, -.04, .6, -.06, .84, .17)]),
    "S": (1.0, [line(.94, 1.36, .82, 1.62, .46, 1.68, .08, 1.52, .04, 1.10, .34, .88, .70, .76, 1.02, .52, .96, .10, .52, -.06, .12, .02, -.02, .30)]),
    "p": (.88, [line(0, 0.98, 0, .3, 0, -.6), line(0, .5, .04, .9, .34, 1.1, .76, 1.0, .92, .5, .76, 0, .34, -.1, .04, .1, 0, .5)]),
    "a": (.86, [line(.86, .5, .82, .9, .52, 1.1, .1, 1.0, -.06, .5, .1, 0, .52, -.1, .82, .1, .86, .5), line(.86, .98, .86, .5, .86, 0)]),
    "c": (.80, [line(.82, .84, .62, 1.07, .26, 1.07, -.03, .8, -.03, .22, .26, -.06, .62, -.06, .82, .17)]),
}
def wordmark(ink, paper, k=100, pen=0.21, gap=0.36):
    x, hollow_a, hollow_b, solid = 0.14, [], [], []
    for i, ch in enumerate("WhiteSpace"):
        w, strokes = LETTERS[ch]
        for s in strokes:
            pts = scaled(s, k, x*k, 0)
            if i < 5:
                hollow_a.append(brush(pts, pen*k, k)); hollow_b.append(brush(pts, pen*k, k, extra=-0.045*k))
            else:
                solid.append(brush(pts, pen*k, k))
        x += w + gap - (0.10 if ch == "W" else 0) + (0.06 if i == 4 else 0)
    width = (x - gap + 0.14) * k
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -185 {width:.0f} 262" role="img" aria-label="WhiteSpace">'
            f'<path fill="{ink}" d="{"".join(hollow_a + solid)}"/><path fill="{paper}" d="{"".join(hollow_b)}"/></svg>')
write("web/logo.svg", wordmark("#111", "#fff"))
write("docs/img/logo.svg", wordmark("#111", "#fff"))
write("docs/img/logo-dark.svg", wordmark("#fff", "#0d1117"))
