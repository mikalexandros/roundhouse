"""Draws a plan view of an arena layout (and an optional heat map) to PNG."""
import json
import math
import sys

from PIL import Image, ImageDraw

data = json.load(open(sys.argv[1], encoding="utf-8"))
W, H = data["w"], data["h"]
S = 0.6
M = 30
img = Image.new("RGB", (int(W * S) + M * 2, int(H * S) + M * 2), (38, 34, 31))
d = ImageDraw.Draw(img, "RGBA")


def pt(x, y):
    return (M + (x + W / 2) * S, M + (y + H / 2) * S)


for f in data.get("floors") or []:
    a = math.radians(f.get("a", 0))
    for sign in (1, -1):
        cx, cy = f["x"] * sign, f["y"] * sign
        c, s = math.cos(a), math.sin(a)
        hw, hh = f["w"] / 2, f["h"] / 2
        d.polygon([pt(cx + px * c - py * s, cy + px * s + py * c) for px, py in ((-hw, -hh), (hw, -hh), (hw, hh), (-hw, hh))], fill=(70, 48, 40))
for t in data.get("tracks") or []:
    for sign in (1, -1):
        d.line([pt(t["x1"] * sign, t["y1"] * sign), pt(t["x2"] * sign, t["y2"] * sign)], fill=(105, 100, 92), width=6)

heat = data.get("heat")
if heat:
    cell = heat["cell"]
    top = max(1, sorted(heat["values"])[int(len(heat["values"]) * 0.995)])
    cols = heat["cols"]
    for k, v in enumerate(heat["values"]):
        if not v:
            continue
        i, j = k % cols, k // cols
        t = min(1.0, v / top) ** 0.5
        x0, y0 = pt(-W / 2 + i * cell, -H / 2 + j * cell)
        d.rectangle([x0, y0, x0 + cell * S, y0 + cell * S], fill=(int(255 * t), int(120 * (1 - t) + 40), int(220 * (1 - t)), 170))

if data.get("turntable"):
    R = data["turntable"]["radius"]
    d.ellipse([pt(-R, -R), pt(R, R)], outline=(230, 200, 120), width=3, fill=(16, 14, 13))
    dw = data["turntable"]["deckWidth"]
    d.rectangle([pt(-R - 20, -dw / 2), pt(R + 20, dw / 2)], fill=(120, 96, 66))

colors = {
    "brick": (168, 82, 60), "boxcar": (132, 60, 48), "loco": (70, 76, 82), "coal": (24, 24, 26), "tank": (112, 120, 108),
    "cabin": (176, 148, 98), "machine": (100, 110, 116), "sleepers": (138, 108, 72), "sandbag": (156, 142, 104),
    "bench": (130, 112, 90), "flatbed": (112, 92, 76), "crate": (196, 150, 82), "barrel": (206, 66, 44),
}
for o in data["obstacles"]:
    c = colors.get(o["kind"], (200, 200, 200))
    if o.get("pts"):
        d.polygon([pt(*p) for p in o["pts"]], fill=c, outline=(240, 232, 210))
    else:
        d.ellipse([pt(o["x"] - o["r"], o["y"] - o["r"]), pt(o["x"] + o["r"], o["y"] + o["r"])], fill=c, outline=(240, 232, 210))

VEH = {"tank": (300, 150), "jet": (560, 360), "tel": (440, 120), "drone": (40, 40)}
for v in data.get("vehicles") or []:
    L, Wd = VEH.get(v["kind"], (100, 100))
    c, s_ = math.cos(v["a"]), math.sin(v["a"])
    d.polygon([pt(v["x"] + px * c - py * s_, v["y"] + px * s_ + py * c) for px, py in ((-L / 2, -Wd / 2), (L / 2, -Wd / 2), (L / 2, Wd / 2), (-L / 2, Wd / 2))], outline=(255, 80, 200), width=3)
    x, y = pt(v["x"], v["y"])
    d.text((x - 10, y - 5), v["kind"], fill=(255, 140, 220))
for l in data["lamps"]:
    x, y = pt(l["x"], l["y"])
    d.ellipse([x - 4, y - 4, x + 4, y + 4], fill=(255, 190, 80))
for p in data["pickups"]:
    x, y = pt(p["x"], p["y"])
    d.ellipse([x - 9, y - 9, x + 9, y + 9], outline=(120, 220, 255), width=2)
    d.text((x - 14, y + 9), p["item"], fill=(190, 235, 255))
for s in data["spawns"]:
    x, y = pt(s["x"], s["y"])
    d.rectangle([x - 7, y - 7, x + 7, y + 7], outline=(120, 255, 140), width=2)

img.save(sys.argv[2])
