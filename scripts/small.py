# Prints a picture as a small JPEG in base64.
import base64, io, sys
from PIL import Image

p = Image.open(sys.argv[1]).convert("RGB")
p.thumbnail((1100, 1100))
b = io.BytesIO()
p.save(b, "JPEG", quality=62)
print(base64.b64encode(b.getvalue()).decode())
