from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1] / "public" / "icons"
root.mkdir(parents=True, exist_ok=True)
brown = (107, 75, 56, 255)
white = (255, 255, 255, 255)
font_path = Path(r"C:\\Windows\\Fonts\\arialbd.ttf")

for size, name in [
    (72, "icon-72x72.png"),
    (96, "icon-96x96.png"),
    (128, "icon-128x128.png"),
    (144, "icon-144x144.png"),
    (152, "icon-152x152.png"),
    (180, "apple-touch-icon.png"),
    (192, "icon-192x192.png"),
    (384, "icon-384x384.png"),
    (512, "icon-512x512.png"),
    (512, "icon-maskable-512x512.png"),
]:
    image = Image.new("RGBA", (size, size), (246, 243, 238, 255))
    draw = ImageDraw.Draw(image)
    inset = round(size * 0.04)
    radius = round(size * 0.24)
    draw.rounded_rectangle(
        (inset, inset, size - inset - 1, size - inset - 1),
        radius=radius,
        fill=brown,
    )
    font = ImageFont.truetype(str(font_path), round(size * 0.58))
    draw.text((size / 2, size / 2 - size * 0.015), "K", font=font, fill=white, anchor="mm", stroke_width=0)
    image.save(root / name, format="PNG", optimize=True)
print("Generated branded Kora icons.")
