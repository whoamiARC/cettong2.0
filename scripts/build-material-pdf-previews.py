from __future__ import annotations

import hashlib
import json
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path

from PIL import Image


PROJECT = Path(__file__).resolve().parents[1]
SOURCE_ROOT = PROJECT.parent
OUTPUT = PROJECT / "output" / "pdf" / "first-pages"
MANIFEST = PROJECT / "lib" / "content" / "material-pdf-first-pages.json"
PACK_SIZE = 64 * 1024 * 1024


def render_first_page(item: dict) -> bytes:
    source = SOURCE_ROOT / item["relativePath"]
    result = subprocess.run(
        ["pdftoppm", "-f", "1", "-l", "1", "-singlefile", "-scale-to", "1300", str(source)],
        stdin=subprocess.DEVNULL, capture_output=True, timeout=30, check=True,
    )
    output = BytesIO()
    with Image.open(BytesIO(result.stdout)) as image:
        image.save(output, format="WEBP", quality=75, method=4)
    return output.getvalue()


def render(item: dict) -> tuple[dict, bytes | None]:
    try:
        return item, render_first_page(item)
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print(f"{item['id']}: {type(error).__name__}", flush=True)
        return item, None


def main() -> None:
    catalog = json.loads((PROJECT / "public" / "data" / "materials.json").read_text(encoding="utf-8"))
    pdfs = [item for item in catalog["items"] if item["format"] == "PDF" and item["size"] > 0]
    OUTPUT.mkdir(parents=True, exist_ok=True)
    packs: list[str] = []
    entries: dict[str, dict[str, int | str]] = {}
    pack = bytearray()

    def save_pack() -> None:
        digest = hashlib.sha256(pack).hexdigest()
        filename = f"{digest}.bin"
        (OUTPUT / filename).write_bytes(pack)
        packs.append(f"pdf-first-pages/{filename}")
        pack.clear()

    with ThreadPoolExecutor(max_workers=min(8, os.cpu_count() or 1)) as pool:
        for item, image in pool.map(render, pdfs):
            if image is None:
                continue
            if len(pack) + len(image) > PACK_SIZE:
                save_pack()
            path_hash = hashlib.sha256(item["relativePath"].encode("utf-8")).hexdigest()[:16]
            entries[item["id"]] = {
                "pack": len(packs), "offset": len(pack), "length": len(image), "sourceHash": path_hash,
            }
            pack.extend(image)
            if len(entries) % 200 == 0:
                print(f"Rendered {len(entries)}/{len(pdfs)} first pages", flush=True)

    if not entries:
        raise SystemExit("No PDF previews were generated")
    if pack:
        save_pack()
    manifest = {"packs": packs, "entries": entries}
    MANIFEST.write_text(json.dumps(manifest, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Rendered {len(entries)}/{len(pdfs)} first pages in {len(packs)} packs", flush=True)


if __name__ == "__main__":
    main()
