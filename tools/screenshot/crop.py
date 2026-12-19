"""Crops the full screenshot around the launcher, framed like the original
README screenshot (1221x699, launcher centred with desktop around it)."""
import json
import sys

from PIL import Image

OUT_W, OUT_H = 1221, 699
# Margins around the launcher in the original screenshot, for a 900px wide box.
SIDE, TOP = 163, 128

full, box_json, dest = sys.argv[1:4]
img = Image.open(full).convert('RGB')
box = json.load(open(box_json))

scale = box['width'] / (OUT_W - 2 * SIDE)
w, h = OUT_W * scale, OUT_H * scale
left = box['x'] - SIDE * scale
top = box['y'] - TOP * scale

crop = img.crop((round(left), round(top), round(left + w), round(top + h)))
crop.resize((OUT_W, OUT_H), Image.LANCZOS).save(dest, optimize=True)
