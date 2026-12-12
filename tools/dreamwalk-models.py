"""Rebuild Dreamwalk's prop library with Blender 5.3.

blender --background --factory-startup --python tools/dreamwalk-models.py

Coordinates here use the game's Y-up convention. Each prop is a single
flat-shaded mesh. The renderer treats its color attribute as an unlit palette,
reserving the brightest colors for the parts that glow after dark.
"""

from math import cos, pi, sin, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
output = root / 'src/renderer/dreamwalk/keepsakes.glb'
collection = bpy.data.collections.new('Dreamwalk')
bpy.context.scene.collection.children.link(collection)
rng = Random(29)
ink, dark, steel, cream = '16132d', '35213b', '686383', 'd7bc92'
brass, wood, lacquer, lit = 'ba7b50', '744139', 'bd473e', 'ffe496'
verts, faces, colors = [], [], []


def save(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x, -z, y) for x, y, z in verts], [], faces)
    mesh.update()
    layer = mesh.color_attributes.new(name='Pigment', type='BYTE_COLOR', domain='CORNER')
    for poly, color in zip(mesh.polygons, colors):
        rgba = [b / 255 for b in bytes.fromhex(color)] + [1]
        for i in poly.loop_indices:
            layer.data[i].color = rgba
    collection.objects.link(bpy.data.objects.new(name, mesh))
    verts.clear()
    faces.clear()
    colors.clear()


def shape(points, polygons, color):
    start = len(verts)
    verts.extend(points)
    for i, polygon in enumerate(polygons):
        faces.append(tuple(start + index for index in polygon))
        colors.append(color(i) if callable(color) else color)


def loft(rings, color, caps=True):
    n = len(rings[0])
    polygons = []
    for j in range(len(rings) - 1):
        for i in range(n):
            a, b = j * n + i, j * n + (i + 1) % n
            polygons.append((a, b, b + n, a + n))
    if caps:
        polygons.extend([tuple(reversed(range(n))), tuple(range((len(rings) - 1) * n, len(rings) * n))])
    shape([p for ring in rings for p in ring], polygons, color)


def box(x, y, z, w, h, d, color, bevel=0):
    a, b = w / 2, h / 2

    def section(depth, r):
        points = (
            [(-a + r, -b), (a - r, -b), (a, -b + r), (a, b - r), (a - r, b), (-a + r, b), (-a, b - r), (-a, -b + r)]
            if r
            else [(-a, -b), (a, -b), (a, b), (-a, b)]
        )
        return [(x + u, y + v, z + depth) for u, v in points]

    loft([section(-d / 2, bevel), section(d / 2, bevel)], color)


def stem(a, b, r, color, top=None, n=7):
    delta = Vector(b) - Vector(a)
    u = delta.orthogonal().normalized()
    v = delta.normalized().cross(u)
    circle = [u * cos(tau * i / n) + v * sin(tau * i / n) for i in range(n)]
    loft(
        [[Vector(center) + p * radius for p in circle] for center, radius in [(a, r), (b, r if top is None else top)]],
        color,
    )


def oval(x, y, z, w, h, d, color, n=8, bands=5):
    rings = []
    for j in range(bands + 1):
        angle = (j / bands - 0.5) * 3.11
        rings.append(
            [
                (x + w * cos(angle) * cos(tau * i / n), y + h * sin(angle), z - d * cos(angle) * sin(tau * i / n))
                for i in range(n)
            ]
        )
    loft(rings, color)


# Crooked-legged CRTs. A live glass screen fits over the recessed black bezel.
for s in (-1, 1):
    for f in (-1, 1):
        stem((s * 0.56, 0, f * 0.31), (s * 0.47, 0.72, f * 0.24), 0.045, wood, 0.068, 5)
    stem((s * 0.52, 0.29, -0.28), (s * 0.52, 0.29, 0.28), 0.035, dark)
    box(s * 0.44, 0.805, 0, 0.24, 0.11, 0.48, dark, 0.025)
    stem((s * 0.13, 1.79, -0.15), (s * 0.46, 2.17, -0.15), 0.016, cream, 0.009)
    oval(s * 0.46, 2.17, -0.15, 0.036, 0.036, 0.036, lit)
box(0, 0.705, 0, 1.46, 0.11, 0.84, brass, 0.035)
box(0, 0.642, 0, 1.24, 0.09, 0.63, wood)
box(0, 1.293, -0.38, 1.12, 0.75, 0.42, dark, 0.13)
box(0, 1.31, -0.308, 1.37, 0.862, 0.26, wood, 0.11)
box(0, 1.31, 0.03, 1.504, 0.948, 0.618, lacquer, 0.097)
box(0, 1.31, 0.34, 1.445, 0.898, 0.068, brass, 0.084)
box(0, 1.31, 0.373, 1.401, 0.854, 0.045, dark, 0.074)
box(-0.115, 1.31, 0.40, 1.114, 0.803, 0.044, steel, 0.105)
box(-0.115, 1.31, 0.42, 1.08, 0.77, 0.04, ink, 0.094)
box(0.561, 1.304, 0.404, 0.205, 0.78, 0.044, wood, 0.038)
for y in (1.56, 1.331):
    stem((0.56, y, 0.42), (0.56, y, 0.465), 0.09, ink, n=12)
    stem((0.56, y, 0.442), (0.56, y, 0.49), 0.071, cream, n=12)
    stem((0.54, y - 0.052, 0.491), (0.58, y + 0.052, 0.491), 0.013, wood, n=5)
for i in range(7):
    box(0.562, 1.016 + i * 0.031, 0.427, 0.151, 0.015, 0.012, ink)
    for s in (-1, 1):
        box(0.752 * s, 1.43, -0.184 + i * 0.056, 0.008, 0.293, 0.023, dark)
box(0.567, 0.952, 0.43, 0.06, 0.022, 0.02, 'fff3ae')
for i in range(8):
    box(-0.348 + i * 0.10, 1.785, -0.054, 0.058, 0.007, 0.237, wood)
oval(0, 1.793, -0.15, 0.2, 0.066, 0.103, dark)
save('Receiver')

# A bedroom door opening directly into the next sky.
for s in (-1, 1):
    box(0.99 * s, 1.71, 0, 0.195, 3.42, 0.34, wood, 0.02)
    box(0.854 * s, 1.65, 0, 0.079, 3.3, 0.31, brass)
    box(0.816 * s, 1.65, 0, 0.026, 3.3, 0.33, lit)
    box(0.984 * s, 0.17, 0, 0.297, 0.34, 0.475, dark)
    box(0.984 * s, 0.37, 0, 0.261, 0.05, 0.42, brass)
    box(0.984 * s, 3.27, 0, 0.248, 0.13, 0.44, brass)
    for z in (-0.185, 0.185):
        box(0.99 * s, 1.73, z, 0.094, 2.53, 0.026, lacquer)
box(0, 3.35, 0, 2.30, 0.23, 0.44, wood, 0.045)
box(0, 3.5, 0, 2.44, 0.086, 0.55, brass)
box(0, 3.21, 0, 1.73, 0.08, 0.37, lit)
box(0, 0.045, 0, 1.86, 0.09, 0.55, brass)
box(0, 3.79, 0, 1.83, 0.64, 0.36, dark, 0.08)
box(0, 3.79, 0, 1.77, 0.59, 0.41, brass, 0.07)
box(0, 3.79, 0, 1.71, 0.54, 0.45, ink, 0.055)
save('Threshold')

# An old suburban power line and an enamel streetlight.
stem((0, -0.12, 0), (0, 7.8, 0), 0.145, dark, 0.084, 9)
for y in (1, 4.5, 6.25, 7.3):
    stem((0, y, 0), (0, y + 0.07, 0), 0.148, steel)
for y, length in ((6.47, 1.5), (7.49, 2.38)):
    box(0, y, 0, length, 0.132, 0.15, ink)
    for s in (-1, 1):
        stem((0, y - 0.46, 0), (s * length * 0.36, y, 0), 0.036, dark)
        for u in (0.24, 0.45):
            x = s * length * u
            stem((x, y, 0), (x, y + 0.27, 0), 0.033, steel)
            for i in range(3):
                stem((x, y + 0.1 + i * 0.058, 0), (x, y + 0.128 + i * 0.058, 0), 0.056, cream)
box(-0.261, 5.59, 0, 0.35, 0.76, 0.42, steel, 0.045)
for i in range(7):
    box(0.065, 1.13 + 0.13 * i, 0, 0.19, 0.052, 0.215, brass if i % 2 else ink)
stem((0, 4.85, 0), (1.14, 5.13, 0), 0.044, ink)
stem((1.14, 5.13, 0), (1.14, 4.80, 0), 0.042, ink)
stem((1.14, 4.71, 0), (1.14, 4.91, 0), 0.392, dark, 0.08, 12)
oval(1.14, 4.689, 0, 0.27, 0.123, 0.27, lit)
save('Pole')

stem((0, 0, 0), (0, 2.91, 0), 0.06, ink, 0.041)
stem((0, -0.01, 0), (0, 0.22, 0), 0.146, dark, 0.11)
for y in (0.22, 2.35, 2.53, 3.19):
    stem((0, y, 0), (0, y + 0.055, 0), 0.088, brass)
stem((0, 2.47, 0), (0, 2.54, 0), 0.22, dark, 0.19, 8)
stem((0, 2.54, 0), (0, 3.08, 0), 0.148, lit, 0.235, 8)
stem((0, 3.08, 0), (0, 3.26, 0), 0.323, dark, 0.061, 8)
for i in range(4):
    a = i * pi / 2 + 0.785
    stem((0.15 * cos(a), 2.54, 0.15 * sin(a)), (0.248 * cos(a), 3.08, 0.248 * sin(a)), 0.017, ink, n=4)
oval(0, 3.29, 0, 0.054, 0.075, 0.054, brass)
save('Lamp')

oval(0, 0, 0, 0.26, 0.38, 0.26, 'ff8857', 10, 8)
for s in (-1, 1):
    stem((0, s * 0.318, 0), (0, s * 0.376, 0), 0.152, dark, n=10)
stem((0, -0.34, 0), (0, -0.66, 0), 0.013, brass)
stem((0, -0.66, 0), (0, -0.49, 0), 0.059, lacquer, 0.02)
for i in range(-2, 3):
    radius = 0.274 * cos(i * 0.29)
    stem((0, i * 0.1, 0), (0, i * 0.1 + 0.014, 0), radius, 'c75246', n=10)
save('Lantern')

# Red-and-white sky carp, nose along +X. The tail and long fins bend in
# the vertex shader with increasing amplitude towards the trailing edge.
profile = [
    (-1.4, 0.055, 0.08),
    (-1.13, 0.15, 0.13),
    (-0.78, 0.32, 0.24),
    (-0.3, 0.49, 0.33),
    (0.19, 0.573, 0.39),
    (0.63, 0.51, 0.35),
    (1.01, 0.4, 0.31),
    (1.29, 0.234, 0.205),
    (1.41, 0.064, 0.094),
]
ivory, red, coral = 'eadcc0', 'e84d38', 'd56743'
rings = []
for x, h, w in profile:
    rings.append([(x, h * cos(i * pi / 6), w * sin(i * pi / 6)) for i in range(12)])


def scales(i):
    j, k = divmod(i, 12)
    if j in (3, 6) and k in (0, 1, 10, 11) or j == 2 and k in (2, 3, 8, 9) or j == 5 and k in (0, 11):
        return red
    if k in (4, 5, 6, 7):
        return 'd8b7b1'
    return ivory


loft(rings, scales)
for s in (-1, 1):
    oval(0.98, 0.078, 0.294 * s, 0.093, 0.101, 0.045, ink)
    oval(1.004, 0.118, 0.338 * s, 0.024, 0.025, 0.014, 'fff6cf', 6, 3)
    stem((1.346, -0.032, s * 0.09), (1.49, -0.197, s * 0.238), 0.016, cream, 0.002, 5)
    shape(
        [
            (-1.15, 0, 0),
            (-1.72, 0.55 * s, 0.017),
            (-2.21, 0.851 * s, 0.08),
            (-1.96, 0.316 * s, 0.053),
            (-1.744, 0, 0),
            (-1.67, 0.21 * s, 0.133),
        ],
        [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5), (4, 0, 5)],
        lambda i: [red, ivory, ivory, 'e49a79', coral][i],
    )
    shape(
        [
            (0.56, -0.129, 0.27 * s),
            (-0.19, -0.197, 1.004 * s),
            (-0.62, -0.321, 1.108 * s),
            (-0.46, -0.347, 0.51 * s),
            (0.13, -0.24, 0.194 * s),
            (-0.09, -0.287, 0.65 * s),
        ],
        [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5), (4, 0, 5)],
        lambda i: [ivory, ivory, 'e49a79', coral, red][i],
    )
    shape([(-0.47, -0.18, 0.175 * s), (-1.11, -0.466, 0.518 * s), (-0.876, -0.277, 0.17 * s)], [(0, 1, 2)], ivory)
shape([(0.46, 0.52, 0), (-0.23, 0.796, 0), (-1, 0.226, 0), (-0.52, 0.281, 0)], [(0, 1, 3), (1, 2, 3)], red)
save('Carp')

# Wildflowers and sedges poking through the surface.
for i in range(32):
    x, z = rng.uniform(-0.48, 0.48), rng.uniform(-0.36, 0.36)
    h = rng.uniform(0.18, 0.66)
    dx, dz = rng.uniform(-0.41, 0.41), rng.uniform(-0.29, 0.29)
    color = rng.choice(['286260', '344052', '428278', '679278'])
    shape(
        [(x, 0, z), (x + 0.093, 0, z), (x + 0.048 + dx * 0.31, h * 0.7, z + dz * 0.31), (x + dx, h, z + dz)],
        [(0, 1, 2), (0, 2, 3)],
        color,
    )
    if i % 5 == 0:
        stem((x, 0, z), (x + dx, h, z + dz), 0.011, '648575', n=3)
        stem((x + dx, h, z + dz), (x + dx * 1.23, h + 0.164, z + dz * 1.2), 0.033, 'edb983', 0.009, 4)
save('Reeds')
for i in range(10):
    a = i * pi / 5
    shape(
        [
            (0, 0, 0),
            (0.19 * cos(a - 0.4), 0.082, 0.19 * sin(a - 0.4)),
            (0.301 * cos(a), 0.29, 0.301 * sin(a)),
            (0.19 * cos(a + 0.4), 0.082, 0.19 * sin(a + 0.4)),
        ],
        [(0, 1, 2), (0, 2, 3)],
        lambda j: 'ffd7bc' if j else 'df7c89',
    )
oval(0, 0.109, 0, 0.14, 0.116, 0.14, lit)
stem((0, 0, 0), (0, 0.021, 0), 0.384, '346568', n=12)
save('Lily')


# A driverless tram, built end to end so the glass also reads in silhouette.
box(0, 0.53, 0, 9.3, 0.78, 2.31, ink, 0.14)
box(0, 1.74, 0, 9.59, 2.28, 2.42, cream, 0.121)
box(0, 1.032, 0, 9.638, 0.74, 2.48, lacquer, 0.072)
box(0, 2.97, 0, 9.66, 0.31, 2.55, dark, 0.14)
box(0, 3.211, 0, 3.35, 0.34, 1.863, steel, 0.09)
for s in (-1, 1):
    for i in range(-4, 5):
        x = i * 1.007
        door = abs(i) == 3
        if door:
            box(x, 1.65, s * 1.246, 0.98, 2.105, 0.057, wood, 0.015)
        box(x, 2.096, s * 1.274, 0.923, 1.176, 0.065, dark, 0.062)
        box(x, 2.09, s * 1.313, 0.825, 1.083, 0.035, lit if i != -1 else '7a5665', 0.061)
        box(x, 2.36, s * 1.335, 0.889, 0.05, 0.032, dark)
        # Passengers pressed flat against the glass, watching the platform.
        if i in (-4, -2, 0, 1, 4):
            dy = 0.092 * sin(i * 4.5)
            box(x, 1.721, s * 1.341, 0.534, 0.379, 0.022, ink, 0.164)
            oval(x, 2.018 + dy, s * 1.348, 0.2, 0.284, 0.025, ink, 9, 4)
            for side in (-1, 1):
                box(x + side * 0.07, 2.042 + dy, s * 1.378, 0.044, 0.086, 0.014, lit)
        if door:
            box(x, 1.65, s * 1.361, 0.058, 2.105, 0.04, ink)
    for i in (-1, 1):
        stem((s * 4.71, 1.095, i * 0.762), (s * 4.88, 1.095, i * 0.762), 0.189, lit, n=10)
        box(s * 4.804, 2.095, i * 0.519, 0.041, 1.07, 0.943, ink, 0.02)
        box(s * 4.833, 2.095, i * 0.519, 0.042, 0.961, 0.819, lit, 0.02)
        for j in (-1, 1):
            x = s * 3.172 + j * 0.491
            stem((x, 0.404, -1.037), (x, 0.404, 1.037), 0.419, dark, n=12)
    stem((0, 3.32, 0), (s * 0.826, 3.86, 0), 0.05, ink)
    stem((s * 0.826, 3.86, 0), (0, 4.34, 0), 0.05, ink)
box(0, 4.34, 0, 0.145, 0.125, 2, ink)
save('Tram')

# The small things on the shore become enormous in the distance.
stem((0, 0, 0), (0, 6.6, 0), 0.89, cream, 0.51, 12)
for i in range(3):
    stem((0, 1 + i * 1.9, 0), (0, 1.83 + i * 1.9, 0), 0.86 - i * 0.104, lacquer, 0.816 - i * 0.104, 12)
stem((0, 6.44, 0), (0, 6.64, 0), 0.59, dark, 1.01, 12)
stem((0, 6.64, 0), (0, 7.69, 0), 0.481, lit, n=12)
for i in range(8):
    x, z = 0.517 * cos(i * pi / 4), 0.517 * sin(i * pi / 4)
    stem((x, 6.64, z), (x, 7.69, z), 0.043, ink)
stem((0, 7.69, 0), (0, 8.193, 0), 0.769, lacquer, 0.074, 12)
stem((0, 8.18, 0), (0, 8.64, 0), 0.044, ink)
save('Beacon')

for s in (-1, 1):
    shape(
        [
            (0, 0.25, 0),
            (0.40, 0, 0),
            (-0.569, 0.17, 0),
            (-0.29, 0.11, 0.738 * s),
            (-0.638, 0.895, 1.573 * s),
            (0.904, 0.802, 0),
            (0.98, 0.552, 0),
            (-1.19, 0.783, 0),
        ],
        [(0, 1, 3), (0, 3, 2), (2, 3, 4), (3, 1, 4), (0, 5, 1), (1, 5, 6), (2, 0, 7)],
        lambda i: ['e4b787', cream, 'ebd5bc', 'efc3b8', cream, lacquer, 'd78978'][i],
    )
save('Crane')

for i in range(32):
    a = i * 0.171
    x, z = 3 * cos(a), 3 * sin(a)
    shape(
        [
            (r * cos(t), i * 0.252 + h, r * sin(t))
            for h in (0, 0.227)
            for r, t in [(2.23, a), (2.23, a + 0.172), (3.78, a + 0.172), (3.78, a)]
        ],
        [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)],
        lambda k: cream if k == 1 else wood if k < 4 else brass,
    )
    if i % 5 == 0:
        stem((1.246 * x, i * 0.252, 1.246 * z), (1.246 * x, i * 0.252 + 1, 1.246 * z), 0.041, dark)
        oval(1.246 * x, i * 0.252 + 1, 1.246 * z, 0.095, 0.095, 0.095, lit)
save('Stair')

# Floating jellyfish. Each strand is a tapered ribbon attached to the bell.
loft(
    [
        [(r * cos(i * pi / 10), y + 0.04 * sin(i * pi / 2), -r * sin(i * pi / 10)) for i in range(20)]
        for y, r in [(0.04, 0.85), (0.16, 0.97), (0.39, 0.93), (0.71, 0.65), (0.82, 0.33), (0.86, 0.021)]
    ],
    lambda i: ['fcf2ef', '86d7ed', '889cdb', 'ae91d7', 'edd0e4', 'bdb0ff'][i // 20],
)
for i in range(18):
    a = i * pi / 9
    r = 0.79 if i % 2 else 0.51
    length = rng.uniform(0.97, 2.34)
    strand = []
    for j in range(10):
        u = j / 9
        x, z = cos(a) * r + u * 0.17 * sin(a + u * 6), sin(a) * r
        w = 0.068 * (1 - u) + 0.008
        strand.extend([(x + w, 0.1 - length * u, z - w), (x - w, 0.1 - length * u, z + w)])
    shape(strand, [(j, j + 1, j + 3, j + 2) for j in range(0, 18, 2)], '76dfee' if i % 2 else 'ddc4ef')
save('Medusa')

# Night shift. Keep the geometry in game units so props can also be used as
# part of the first-person interaction (the handset, masks and film reels).
porcelain, midnight, soot, scarlet, pearl = 'f3e5cc', '141320', '252431', 'df3128', 'ffefc1'


def lathe(x, z, profile, color, n=16):
    loft([[(x + r * cos(i * tau / n), y, z - r * sin(i * tau / n)) for i in range(n)]
          for y, r in profile], color)


# Punched-ticket dispenser. The upper window is live split-flap lettering.
box(0, 0.098, 0, 1.2, 0.19, 0.89, soot, 0.035)
box(0, 1.04, 0, 1.13, 1.893, 0.77, 'b13026', 0.052)
box(0, 0.52, 0.39, 1.01, 0.7, 0.029, '88251f', 0.016)
for i in range(8):
    box(-0.205, 0.255 + i * 0.05, 0.409, 0.405, 0.025, 0.014, midnight)
for x in (-0.5, 0.5):
    box(x, 0.61, 0.408, 0.017, 0.91, 0.028, brass)
    for i in range(5):
        stem((x, 0.23 + 0.418*i, 0.408), (x, 0.23 + 0.418*i, 0.437), 0.014, cream)
box(0, 1.403, 0.397, 1.081, 1.044, 0.054, 'eac896', 0.032)
box(0, 1.53, 0.421, 1.01, 0.53, 0.037, soot, 0.042)
box(0, 1.53, 0.446, 0.959, 0.474, 0.021, midnight, 0.015)
box(0, 1.854, 0.45, 0.966, 0.058, 0.034, 'ffcb63', 0.021)
for i in range(4):
    for j in range(2):
        x, y = -0.408 + 0.168*i, 1.021 + j*0.121
        box(x, y, 0.443, 0.146, 0.096, 0.038, soot, 0.01)
        box(x, y, 0.474, 0.113, 0.062, 0.039, ['ffcb6b', 'ff8060', 'e3dfbd', '629195'][i-j], 0.017)
for x in (0.237, 0.419):
    stem((x, 1.1, 0.436), (x, 1.1, 0.465), 0.075, steel, n=12)
    box(x, 1.1, 0.469, 0.016, 0.095, 0.013, midnight)
box(0.073, 0.77, 0.436, 0.75, 0.129, 0.063, midnight, 0.028)
box(0.073, 0.715, 0.474, 0.7, 0.035, 0.176, brass)
box(0.07, 0.756, 0.516, 0.294, 0.009, 0.143, pearl)
box(0.07, 0.757, 0.551, 0.278, 0.012, 0.017, scarlet)
box(0, 1.985, -0.01, 1.222, 0.136, 0.935, soot, 0.044)
box(0, 2.07, 0, 1.176, 0.064, 0.875, 'd33b2d', 0.029)
save('TicketMachine')

# Waiting room bench. Separate chairs let rows stop at an aisle.
for x in (-0.298, 0.298):
    for s in (-1, 1):
        stem((x, 0.018, 0.3 * s), (x, 0.397, 0.21 * s), 0.025, steel)
        stem((x, 0.001, 0.3 * s), (x, 0.044, 0.289 * s), 0.032, ink)
    stem((x, 0.34, -0.254), (x, 0.905, -0.391), 0.029, brass)
box(0, 0.365, 0, 0.743, 0.105, 0.63, midnight, 0.04)
box(0, 0.462, 0.007, 0.725, 0.127, 0.658, '994243', 0.06)
box(0, 0.814, -0.326, 0.722, 0.583, 0.135, '993236', 0.089)
box(0, 0.805, -0.256, 0.645, 0.52, 0.027, 'b64237', 0.094)
save('Chair')


# A low seated silhouette. The detached head can follow a passer-by.
loft([[(w*cos(i*tau/10), y, -d*sin(i*tau/10) + z) for i in range(10)]
      for y, w, d, z in [(0.49, 0.259, 0.158, 0.031), (0.76, 0.226, 0.117, -0.022),
                          (1.175, 0.283, 0.133, -0.06), (1.262, 0.101, 0.094, -0.067)]], midnight)
stem((0, 1.187, -0.06), (0, 1.464, -0.065), 0.072, midnight)
for s in (-1, 1):
    knee = (s * 0.11, 0.56, 0.375)
    stem((s * 0.107, 0.58, 0.031), knee, 0.125, midnight, 0.105)
    stem(knee, (s * 0.132, 0.048, 0.423), 0.094, '282034', 0.053)
    oval(s * 0.132, 0.066, 0.474, 0.077, 0.064, 0.154, ink)
    elbow = (s * 0.241, 0.785, 0.015)
    stem((s * 0.231, 1.147, -0.04), elbow, 0.085, '231a31', 0.061)
    stem(elbow, (s * 0.11, 0.718, 0.312), 0.068, '282034', 0.049)
    oval(s * 0.066, 0.701, 0.335, 0.083, 0.047, 0.066, cream)
    shape([(s*0.143, 1.214, 0.051), (0, 0.977, 0.092),
           (s*0.029, 1.23, 0.089)], [(0, 1, 2)], '993539')
for i in range(3):
    oval(0, 0.836+i*0.081, 0.108, 0.015, 0.015, 0.013, brass, 6, 3)
save('Passenger')

# Red Bakelite rotary telephone, a receiver you can lift and the table beneath.
for x in (-0.43, 0.43):
    for z in (-0.265, 0.265):
        stem((x, 0, z), (x, 0.897, z), 0.037, '557875', 0.058)
box(0, 0.862, 0, 1.078, 0.162, 0.73, '32595a', 0.046)
box(0, 0.945, 0, 1.1, 0.072, 0.755, 'dbd4aa', 0.026)
box(0, 1.065, 0, 0.726, 0.162, 0.599, '4d131b', 0.05)
box(0, 1.128, 0, 0.706, 0.162, 0.592, scarlet, 0.065)
loft([[(-w,y,z),(-w,y,-0.241),(w,y,-0.241),(w,y,z)]
      for w,y,z in [(0.307,1.153,0.278),(0.259,1.408,-0.015)]], 'b3221c')
for x in (-0.209, 0.209):
    box(x, 1.389, -0.121, 0.107, 0.17, 0.27, scarlet, 0.034)
    box(x, 1.461, -0.09, 0.055, 0.064, 0.073, midnight, 0.02)
pivot = Vector((0, 1.289, 0.157))
axis = Vector((0, 0.72, 0.694))
stem(pivot-axis*0.038, pivot+axis*0.038, 0.19, midnight, n=20)
stem(pivot+axis*0.038, pivot+axis*0.047, 0.176, 'e8b880', n=20)
stem(pivot+axis*0.047, pivot+axis*0.051, 0.088, midnight, n=20)
stem(pivot+axis*0.054, pivot+axis*0.057, 0.067, pearl, n=12)
for i in range(10):
    a = i*0.552
    t = pivot + Vector((cos(a), 0.694*sin(a), -0.72*sin(a)))*0.132 + axis*0.046
    stem(t, t+axis*0.008, 0.027, ink, n=7)
for i in range(39):
    def coil(k):
        return (-0.424-0.092*sin(k*0.12)+0.029*cos(k*1.95),1.466-k*0.029, -0.118+0.033*sin(1.95*k))
    stem(coil(i), coil(i+1), 0.012, '3e1626', n=4)
save('Telephone')

stem((-0.404, 0.012, 0), (0.404, 0.012, 0), 0.085, scarlet, n=10)
for s in (-1, 1):
    p = (s * 0.409, -0.103, 0)
    stem((s * 0.331, 0.054, 0), p, 0.111, 'cc221a', 0.157, 12)
    stem(p, (s*0.42,-0.135,0), 0.164, 'f3452e', 0.169, 12)
    stem((s*0.42,-0.135,0), (s*0.423,-0.141,0), 0.123, '36141c', n=12)
save('Handset')

# Porcelain with two long eye sockets. The face follows the visitor separately
# from the body. With the same mask at different scales, perspective is unreliable.
loft([[(w*cos(i*tau/20), y, z-d*sin(i*tau/20)) for i in range(20)]
       for y, w, d, z in [(-0.389,0.058,0.087,0.095),(-0.29,0.185,0.16,0.065),
                           (-0.075,0.293,0.228,0.011),(0.126,0.31,0.233,0),
                           (0.264,0.273,0.201,0),(0.368,0.17,0.128,0),(0.401,0.058,0.051,0)]],
     'f5e8d1')
for s in (-1, 1):
    x = s*0.129
    oval(x,0.031,0.199,0.073,0.129,0.041, '191520', 11, 6)
    oval(x,0.039,0.239,0.011,0.031,0.009, 'ffd19a', 6, 3)
    stem((x,-0.071,0.216), (s*0.115,-0.264,0.197),0.013,'a03830',0.001,5)
    oval(s*0.207,-0.076,0.169,0.034,0.019,0.019,'cb6956',6,3)
oval(0,-0.199,0.232,0.029,0.042,0.013, midnight, 8,4)
save('Mask')

# A conductor whose hands hang several inches too low.
for s in (-1, 1):
    x = s*0.109
    stem((x,0.112,0),(x,1.23,0),0.059,midnight,0.116,7)
    box(x,0.071,0.052,0.153,0.133,0.336,midnight,0.052)
    stem((s*0.245,1.895,0),(s*0.342,1.333,0.021),0.105,soot,0.063,7)
    stem((s*0.342,1.334,0.021),(s*0.374,0.595,0.09),0.063,midnight,0.053)
    for y in (0.668,0.719):
        stem((s*0.371,y,0.082),(s*0.37,y+0.02,0.082),0.056,brass)
    oval(s*0.376,0.544,0.096,0.046,0.093,0.072,porcelain)
    for i in range(4):
        stem((s*0.376,0.55,0.04+i*0.032),(s*0.381,0.356+abs(i-1)*0.022,0.061+i*0.032),0.017,cream,0.01,4)
loft([[(w*cos(i*tau/10),y,-d*sin(i*tau/10)) for i in range(10)]
      for y,w,d in [(0.776,0.319,0.19),(1.354,0.202,0.124),(1.9,0.319,0.158),(2.012,0.112,0.114)]], midnight)
for i in range(6):
    oval(0, 1.37+i*0.101, 0.123+i*0.006, 0.019, 0.019, 0.013, brass, 6,3)
for s in (-1,1):
    shape([(s*0.191,1.974,0.12),(0,1.635,0.167),(s*0.029,1.977,0.151)],[(0,1,2)], '502434')
stem((0,1.962,0),(0,2.243,0),0.077,midnight)
box(0.134,1.763,0.144,0.109,0.056,0.018,brass)
save('Usher')

# Pollarded trees, black lacquered branches and little tufts of spider lilies.
def fork(a, size, rotation, depth):
    dx = cos(rotation) * size
    dz = sin(rotation) * size
    b = a[0] + dx, a[1] + size * rng.uniform(0.48,1.29), a[2] + dz
    stem(a, b, size*0.094, midnight, size*0.052, 5)
    if depth:
        fork(b, size*rng.uniform(0.483,0.802), rotation+rng.uniform(-0.94,0.94), depth-1)
        fork(b, size*rng.uniform(0.39,0.69), rotation + rng.choice([-1.6,1.6]), depth-1)
stem((0,-0.61,0),(-0.179,1.631,0),0.247, midnight,0.156)
stem((-0.179,1.62,0),(0.063,2.801,0),0.161,midnight,0.129)
for i in range(6):
    fork((-0.12 + i*0.039,1.62+i*0.219,0),rng.uniform(1.07,1.679),i*2.39,3)
save('Tree')

for j in range(6):
    x, z = rng.uniform(-0.53,0.53), rng.uniform(-0.5,0.5)
    y = rng.uniform(0.24,0.49)
    stem((x*0.91,0,z*0.85),(x,y,z),0.011,'472c35',0.006,3)
    for i in range(6):
        a = i*tau/6
        r = rng.uniform(0.06,0.122)
        shape([(x, y, z), (x+r*cos(a-.61), y+0.056,z+r*sin(a-.61)),(x+1.22*r*cos(a), y+0.093,z+1.22*r*sin(a)),
               (x+r*cos(a+.61), y+0.06,z+r*sin(a+.61))],[(0,1,2),(2,3,0)],['d32a24','ff4431','ad1c2b'][j%3])
save('Poppies')

# Striped spool supports and two perforated reels.
for s in (-1, 1):
    stem((0,1.012,0),(0.462*s,0,0.328),0.051,'634435',0.022)
stem((0,1.012,0),(0,0,-0.371),0.051,wood,0.022)
stem((0,0.528,0),(0,1.24,0),0.045,brass)
box(0,1.087,0,0.79,0.088,0.494,brass,0.029)
box(0,1.367,0,0.873,0.566,0.431,'1d3439',0.05)
box(0,1.336,0.218,0.781,0.448,0.035,soot,0.048)
for i in range(7):
    box(-0.254,1.186+i*0.05,0.241,0.189,0.023,0.024,midnight)
stem((0.096,1.339,0.205),(0.096,1.339,0.341),0.198,brass,0.124,16)
stem((0.096,1.339,0.337),(0.096,1.339,0.473),0.14,midnight,0.163,16)
stem((0.096,1.339,0.474),(0.096,1.339,0.495),0.156,'ffca84',0.133,16)
for s in (-1,1):
    stem((s*0.176,1.631,0),(s*0.35,1.952,0),0.052,brass)
save('Projector')
stem((0,0,-0.078),(0,0,0.032),0.302,ink,n=24)
stem((0,0,0.031),(0,0,0.06),0.309,'b4916f',n=24)
stem((0,0,0.06),(0,0,0.091),0.06,dark,n=8)
for i in range(6):
    a = i*tau/6
    x,y = 0.187*cos(a),0.187*sin(a)
    stem((x,y,0.057),(x,y,0.065),0.075,midnight,n=8)
save('Reel')

# Enamel post box and houses that also hang below the road.
for bottom, top, r, color in [(0,0.15,0.422,midnight),(0.15,0.226,0.384,soot),
                              (0.226,1.586,0.355,'cc261f'),(1.581,1.689,0.428,'972232'),
                              (1.693,1.739,0.456,scarlet),(1.742,1.789,0.349,brass)]:
    lathe(0,0,[(bottom,r),(top,r)],color,20)
lathe(0,0,[(1.761,0.374),(1.856,0.274),(1.886,0.039)],'da3326',20)
stem((0,1.876,0),(0,1.98,0),0.049,brass)
box(0,1.319,0.332,0.512,0.197,0.149,'9c2326',0.052)
box(0,1.326,0.409,0.436,0.093,0.017,ink,0.019)
box(0,1.434,0.376,0.523,0.056,0.233,brass,0.027)
box(0,0.932,0.333,0.339,0.421,0.072,'7d1722',0.026)
box(0,0.932,0.372,0.298,0.38,0.018,porcelain)
for i in range(6):
    box(0,0.807+i*0.049,0.384,0.214 if i<5 else 0.244,0.009 if i<5 else 0.031,0.009,brass if i<5 else lacquer)
oval(0,0.546,0.337,0.079,0.079,0.023,brass)
save('Postbox')

box(0,2.003,0,5.18,4.202,4.48,'b0a8bd')
for y in (0.21,2.22,4.084):
    box(0,y,0,5.29,0.172,4.57,'604555')
for s in (-1,1):
    shape([(0,5.87,2.22*s),(-2.59,4.067,2.22*s),(2.59,4.067,2.22*s)],[(0,1,2)],'8e7386')
    shape([(0,5.94,-2.546),(2.903*s,4.042,-2.546),(2.903*s,4.042,2.546),(0,5.94,2.546)],[(0,1,2,3)], '49394e')
    for y in (1.308,3.234):
        x = s*1.542
        box(x,y,2.249,1.123,1.264,0.117,ink)
        box(x,y,2.317,0.976,1.186,0.026,pearl if s>0 or y>2 else midnight)
        box(x,y,2.338,0.054,1.177,0.033,wood)
        box(x,y+0.15,2.338,1.02,0.072,0.04,wood)
        box(x,y-0.646,2.31,1.297,0.131,0.356,cream)
box(0,1.084,2.26,1.054,2.226,0.148,wood)
box(0,1.029,2.346,0.867,2.104,0.053,'592139')
box(0,1.62,2.421,0.65,0.602,0.03,lit)
box(0,2.365,2.405,1.674,0.154,1.043,ink)
box(-1.328,4.888,0,0.604,2.562,0.662,lacquer)
save('House')


for obj in bpy.context.scene.objects:
    obj.select_set(obj.name in collection.objects)
bpy.ops.export_scene.gltf(
    filepath=str(output),
    use_selection=True,
    export_animations=False,
    export_active_vertex_color_when_no_material=True,
    export_all_vertex_colors=True,
    export_texcoords=False,
)
print('Wrote', output, output.stat().st_size, 'bytes')
