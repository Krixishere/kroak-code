# A desktop with colours and lines, to see what glass does with them.
import sys
from PIL import Image, ImageDraw, ImageFilter

W, H = 1920, 1080
p = Image.new("RGB", (W, H), (18, 40, 120))
d = ImageDraw.Draw(p)
for x, y, r, c in [(150, 150, 380, (255, 120, 60)), (800, 60, 340, (250, 60, 140)), (350, 900, 420, (40, 190, 220)), (1500, 250, 440, (120, 70, 240)), (1700, 950, 400, (255, 190, 70)), (950, 700, 340, (30, 120, 90))]:
    d.ellipse([x - r, y - r, x + r, y + r], fill=c)
p = p.filter(ImageFilter.GaussianBlur(70))
d = ImageDraw.Draw(p)
for i in range(0, W + H, 170):
    d.line([(i, 0), (i - H, H)], fill=(255, 255, 255), width=5)
p.save(sys.argv[1])
