"""Build the CET-4/CET-6 vocabulary migration from the authorized source PDFs."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pdfplumber


SITE_ROOT = Path(__file__).resolve().parents[1]
PRODUCT_ROOT = SITE_ROOT.parent
MIGRATION_PATH = SITE_ROOT / "drizzle" / "0005_complete_vocabulary.sql"
AUDIT_PATH = SITE_ROOT / "public" / "data" / "vocabulary-audit.json"

SOURCES = (
    {
        "exam": "CET-4",
        "folder": "四级",
        "filename": "大学英语四级词汇完整带音标-可打印-可编辑-正序版.pdf",
        "material_id": "cet-4-2282",
    },
    {
        "exam": "CET-6",
        "folder": "六级",
        "filename": "大学英语六级词汇完整带音标-可打印-可编辑-正序版.pdf",
        "material_id": "cet-6-1157",
    },
)


def locate_source(folder: str, filename: str) -> Path:
    matches = sorted((PRODUCT_ROOT / folder).rglob(filename))
    if not matches:
        raise FileNotFoundError(f"Vocabulary source not found: {folder}/{filename}")
    return matches[0]


def clean_cell(value: str | None) -> str:
    return re.sub(r"\s+", " ", (value or "").strip())


def extract_words(source: Path, exam: str, material_id: str) -> tuple[list[dict[str, object]], int]:
    words: list[dict[str, object]] = []
    with pdfplumber.open(source) as pdf:
        page_count = len(pdf.pages)
        for page_number, page in enumerate(pdf.pages, start=1):
            table = page.extract_table()
            if not table:
                raise ValueError(f"No vocabulary table found on {source.name} page {page_number}")
            for row in table[1:]:
                if not row or len(row) < 4:
                    continue
                position_text, word, phonetic, meaning = (clean_cell(cell) for cell in row[:4])
                if not position_text.isdigit():
                    continue
                if not word or not phonetic or not meaning:
                    raise ValueError(f"Incomplete vocabulary row on {source.name} page {page_number}: {row!r}")
                position = int(position_text)
                words.append(
                    {
                        "id": f"{exam.lower()}-{word}",
                        "exam": exam,
                        "word": word,
                        "phonetic": phonetic,
                        "meaning": meaning,
                        "example": "",
                        "frequency": max(1, 10000 - position),
                        "sourceMaterialId": material_id,
                        "position": position,
                    }
                )

    expected_positions = list(range(1, len(words) + 1))
    actual_positions = [int(item["position"]) for item in words]
    if actual_positions != expected_positions:
        raise ValueError(f"Vocabulary numbering is not continuous in {source.name}")
    return words, page_count


def sql_string(value: object) -> str:
    return "'" + str(value).replace("'", "''") + "'"


def build_migration(words: list[dict[str, object]], batch_size: int = 250) -> str:
    lines = [
        "ALTER TABLE `daily_plans` ADD `word_known` integer DEFAULT 0 NOT NULL;",
        "--> statement-breakpoint",
        "ALTER TABLE `daily_plans` ADD `word_again` integer DEFAULT 0 NOT NULL;",
        "--> statement-breakpoint",
        "ALTER TABLE `daily_plans` ADD `word_session_finished` integer DEFAULT 0 NOT NULL;",
        "--> statement-breakpoint",
    ]
    columns = "(`id`,`exam`,`word`,`phonetic`,`meaning`,`example`,`frequency`,`source_material_id`)"
    for start in range(0, len(words), batch_size):
        batch = words[start : start + batch_size]
        values = []
        for item in batch:
            values.append(
                "(" + ",".join(
                    [
                        sql_string(item["id"]),
                        sql_string(item["exam"]),
                        sql_string(item["word"]),
                        sql_string(item["phonetic"]),
                        sql_string(item["meaning"]),
                        sql_string(item["example"]),
                        str(item["frequency"]),
                        sql_string(item["sourceMaterialId"]),
                    ]
                ) + ")"
            )
        lines.extend(
            [
                f"INSERT INTO `vocabulary` {columns} VALUES",
                ",\n".join(values),
                "ON CONFLICT(`exam`,`word`) DO UPDATE SET `phonetic`=excluded.`phonetic`, `meaning`=excluded.`meaning`, `frequency`=excluded.`frequency`, `source_material_id`=excluded.`source_material_id`;",
                "--> statement-breakpoint",
            ]
        )
    return "\n".join(lines) + "\n"


def main() -> None:
    all_words: list[dict[str, object]] = []
    audit_sources: list[dict[str, object]] = []
    for config in SOURCES:
        source = locate_source(str(config["folder"]), str(config["filename"]))
        words, page_count = extract_words(source, str(config["exam"]), str(config["material_id"]))
        all_words.extend(words)
        audit_sources.append(
            {
                "exam": config["exam"],
                "materialId": config["material_id"],
                "source": source.relative_to(PRODUCT_ROOT).as_posix(),
                "pages": page_count,
                "rows": len(words),
                "firstWord": words[0]["word"],
                "lastWord": words[-1]["word"],
                "emptyFields": 0,
                "continuousNumbering": True,
            }
        )

    MIGRATION_PATH.write_text(build_migration(all_words), encoding="utf-8")
    audit = {
        "generatedFromAuthorizedMaterials": True,
        "total": len(all_words),
        "examCounts": {exam: sum(1 for item in all_words if item["exam"] == exam) for exam in ("CET-4", "CET-6")},
        "sources": audit_sources,
    }
    AUDIT_PATH.write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(audit, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
