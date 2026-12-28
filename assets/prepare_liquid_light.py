"""Verify the original Liquid Light artwork and its lossless responsive deliveries."""
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image

parser = argparse.ArgumentParser()
mode = parser.add_mutually_exclusive_group(required=True)
mode.add_argument("--generate", action="store_true")
mode.add_argument("--validate-only", action="store_true")
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
folder = root / "frontend/public/renders/liquid-light"
source = folder / "hero.png"
output = folder / "hero.webp"
manifest = folder / "delivery.json"

portrait_crop = (556, 0, 1196, 1024)
variants = (
    ("hero-768.webp", (768, 512), None),
    ("hero-1152.webp", (1152, 768), None),
    ("hero-portrait-360.webp", (360, 576), portrait_crop),
    ("hero-portrait-640.webp", (640, 1024), portrait_crop),
)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def derivative_record(pixels, name, size, crop):
    path = folder / name
    expected = pixels.crop(crop) if crop else pixels
    resized = expected.size != size
    if resized:
        expected = expected.resize(size, Image.Resampling.LANCZOS)
    with Image.open(path) as delivered:
        if delivered.format != "WEBP" or delivered.size != size or delivered.convert("RGBA").tobytes() != expected.tobytes():
            raise SystemExit(f"Responsive artwork does not match the expected source pixels: {name}")
        decoded_digest = hashlib.sha256(delivered.convert("RGB").tobytes()).hexdigest()
    return {"file": name, "width": size[0], "height": size[1], "crop": list(crop) if crop else None,
            "resampling": "Lanczos" if resized else "none", "losslessEncoding": True,
            "bytes": path.stat().st_size, "sha256": digest(path), "decodedPixelsSha256": decoded_digest}


saved = json.loads(manifest.read_text(encoding="utf-8")) if manifest.exists() else {}
with Image.open(source) as image:
    pixels = image.convert("RGBA")
    if args.generate:
        # No resize, retouch or colour adjustment; source artwork stays immutable.
        options = {"lossless": True, "quality": 100, "method": 6, "exact": True}
        if image.info.get("icc_profile"):
            options["icc_profile"] = image.info["icc_profile"]
        pixels.save(output, format="WEBP", **options)
    with Image.open(output) as delivered:
        if delivered.size != pixels.size or delivered.convert("RGBA").tobytes() != pixels.tobytes():
            raise SystemExit("Delivery copy does not preserve original artwork pixels")
    record = {"source": "hero.png", "delivery": "hero.webp", "width": pixels.width, "height": pixels.height,
              "sourceBytes": source.stat().st_size, "deliveryBytes": output.stat().st_size,
              "sourceSha256": digest(source), "deliverySha256": digest(output), "lossless": True}
    if "derivatives" in saved or any((folder / name).exists() for name, _, _ in variants):
        record["derivatives"] = [derivative_record(pixels, name, size, crop) for name, size, crop in variants]
        record["portraitFocalPoint"] = "62% centre, matching existing CSS; only selected at aspect ratio <=5/8"
    if args.generate:
        manifest.write_text(json.dumps(record, indent=2) + "\n", encoding="utf-8")
    elif saved != record:
        raise SystemExit("Liquid Light delivery manifest is stale; regenerate explicitly")
print(json.dumps({"mode": "generated" if args.generate else "validated", "sourceBytes": record["sourceBytes"],
                  "deliveryBytes": record["deliveryBytes"], "pixelIdentical": True,
                  "derivatives": len(record.get("derivatives", []))}))
