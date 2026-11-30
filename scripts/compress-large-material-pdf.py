from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image
from reportlab.pdfgen import canvas


def main() -> None:
    if len(sys.argv) != 5:
        raise SystemExit("usage: compress-large-material-pdf.py INPUT OUTPUT WORK_DIR PDFTOPPM")

    source = Path(sys.argv[1]).resolve()
    output = Path(sys.argv[2]).resolve()
    work_dir = Path(sys.argv[3]).resolve()
    pdftoppm = Path(sys.argv[4]).resolve()

    if work_dir.exists():
        shutil.rmtree(work_dir)
    work_dir.mkdir(parents=True)
    output.parent.mkdir(parents=True, exist_ok=True)

    prefix = work_dir / "page"
    subprocess.run(
        [
            str(pdftoppm),
            "-jpeg",
            "-r",
            "135",
            "-jpegopt",
            "quality=78,progressive=y,optimize=y",
            str(source),
            str(prefix),
        ],
        check=True,
    )

    pages = sorted(work_dir.glob("page-*.jpg"))
    if not pages:
        raise RuntimeError("PDF rendering produced no pages")

    a4_width, a4_height = 595.0, 841.0
    document = canvas.Canvas(str(output), pagesize=(a4_width, a4_height), pageCompression=1)
    document.setTitle("2018-2024.06 四级真题答案解析打印版")
    document.setAuthor("CET通")
    for index, image_path in enumerate(pages, start=1):
        with Image.open(image_path) as image:
            image_width, image_height = image.size
        scale = min(a4_width / image_width, a4_height / image_height)
        width = image_width * scale
        height = image_height * scale
        document.drawImage(
            str(image_path),
            (a4_width - width) / 2,
            (a4_height - height) / 2,
            width=width,
            height=height,
            preserveAspectRatio=True,
            mask="auto",
        )
        document.showPage()
        if index % 50 == 0:
            print(f"assembled {index}/{len(pages)} pages", flush=True)
    document.save()
    print(f"created {output} with {len(pages)} pages and {output.stat().st_size} bytes", flush=True)


if __name__ == "__main__":
    main()
