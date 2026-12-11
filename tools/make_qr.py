#!/usr/bin/env python3
"""Make one QR code per product for printing.

Each code opens https://mightybits.in/order.html?item=<id>, the order page
for that product. Product ids are read from products.js, so after adding or
renaming a product, run this again from the project folder:

    python3 tools/make_qr.py

Writes assets/qr/<id>.svg (needs: pip install qrcode). Print them from qr.html.
"""
import pathlib
import re

import qrcode
import qrcode.image.svg

BASE_URL = "https://mightybits.in/order.html?item="

root = pathlib.Path(__file__).resolve().parent.parent
ids = re.findall(r'^\s*id:\s*"([a-z0-9-]+)"', (root / "products.js").read_text(), re.M)
out = root / "assets" / "qr"
out.mkdir(parents=True, exist_ok=True)

for pid in ids:
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=2)
    qr.add_data(BASE_URL + pid)
    qr.make(fit=True)
    qr.make_image(image_factory=qrcode.image.svg.SvgPathImage).save(out / f"{pid}.svg")
    print(f"{pid}: {BASE_URL}{pid}")
