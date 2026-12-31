#!/usr/bin/env python3
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1]
out = root / "assets" / "images"
out.mkdir(parents=True, exist_ok=True)

font_path = "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc"
title_font = ImageFont.truetype(font_path, 64)
sub_font = ImageFont.truetype(font_path, 32)
small_font = ImageFont.truetype(font_path, 24)

img = Image.new("RGB", (1200, 630), "#0F2742")
draw = ImageDraw.Draw(img)
draw.rounded_rectangle((48, 48, 1152, 582), radius=28, fill="#F8FAFC")
draw.rounded_rectangle((88, 96, 188, 196), radius=20, fill="#0F2742")
draw.text((108, 118), "CP", font=sub_font, fill="#C5A572")
draw.text((220, 118), "CROSSING PROXY", font=sub_font, fill="#0F2742")
draw.text((88, 250), "生活知識庫", font=title_font, fill="#0F2742")
draw.text((88, 340), "Life Guide  ·  Cẩm nang cuộc sống", font=sub_font, fill="#2563EB")
draw.text((88, 500), "非官方網站  ·  Not a government website", font=small_font, fill="#64748B")
img.save(out / "og-share.png", "PNG")
print(out / "og-share.png")
