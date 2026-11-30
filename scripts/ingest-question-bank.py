"""Resumable CET material extractor and question parser.

It reads public/data/materials.json, extracts text from PDF/DOCX files, falls
back to RapidOCR for image-only PDF pages, classifies standard CET sections,
and writes one gzip JSON artifact per material. Run with --all for the complete
corpus or --ids for a review batch. Existing successful artifacts are skipped.
"""

from __future__ import annotations

import argparse
import gzip
import json
import re
import sys
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import pdfplumber
import pypdfium2 as pdfium
from docx import Document

ROOT = Path(__file__).resolve().parents[1]
SOURCE_ROOT = ROOT.parent
CATALOG_PATH = ROOT / "public" / "data" / "materials.json"
OUTPUT_ROOT = ROOT / "ingestion" / "artifacts"
STATUS_PATH = ROOT / "public" / "data" / "ingestion-status.json"
SECTION_TYPES = ("listening", "cloze", "matching", "reading", "translation", "writing")


@dataclass
class ParsedQuestion:
    number: int
    section_type: str
    type: str
    answer_mode: str
    stem: str
    options: list[dict[str, str]]
    answer: str = ""
    explanation: str = ""
    source_page: int | None = None


def clean_text(value: str) -> str:
    value = value.replace("\x00", "").replace("\u00a0", " ")
    value = re.sub(r"[ \t]+", " ", value)
    value = re.sub(r"\n{3,}", "\n\n", value)
    return value.strip()


def text_quality(value: str) -> int:
    readable = re.findall(r"[A-Za-z0-9\u4e00-\u9fff]", value)
    cid_noise = value.count("(cid:")
    return max(0, len(readable) - cid_noise * 8)


class OcrEngine:
    def __init__(self) -> None:
        self._engine = None

    def page(self, pdf: pdfium.PdfDocument, page_number: int) -> str:
        if self._engine is None:
            from rapidocr_onnxruntime import RapidOCR

            self._engine = RapidOCR()
        # A 1.45 render scale keeps CET body copy readable while making large
        # scanned-paper batches substantially faster than print-resolution OCR.
        image = pdf[page_number].render(scale=1.45).to_pil()
        result, _ = self._engine(image)
        return clean_text("\n".join(row[1] for row in (result or [])))


def extract_pdf(path: Path, ocr: OcrEngine, max_pages: int | None) -> tuple[list[dict[str, Any]], str]:
    pages: list[dict[str, Any]] = []
    methods: set[str] = set()
    render_pdf: pdfium.PdfDocument | None = None
    try:
        with pdfplumber.open(path) as pdf:
            count = min(len(pdf.pages), max_pages or len(pdf.pages))
            for index in range(count):
                raw = clean_text(pdf.pages[index].extract_text() or "")
                method = "text"
                if text_quality(raw) < 90:
                    if render_pdf is None:
                        render_pdf = pdfium.PdfDocument(str(path))
                    raw = ocr.page(render_pdf, index)
                    method = "ocr"
                methods.add(method)
                pages.append({"page": index + 1, "method": method, "text": raw})
    finally:
        if render_pdf is not None:
            render_pdf.close()
    extraction_method = "mixed" if len(methods) > 1 else next(iter(methods), "none")
    return pages, extraction_method


def extract_docx(path: Path) -> tuple[list[dict[str, Any]], str]:
    document = Document(path)
    text = clean_text("\n".join(paragraph.text for paragraph in document.paragraphs))
    return [{"page": 1, "method": "text", "text": text}], "text"


def detect_role(item: dict[str, Any]) -> str:
    # Parent folders commonly contain “答案解析”, even for the question paper.
    # Only classify from the material title / basename to avoid false positives.
    name = f"{item['title']} {Path(item['relativePath']).name}"
    if item["format"] == "音频":
        return "audio"
    if item["category"] == "词汇":
        return "vocabulary"
    if any(token in name for token in ("答案", "解析", "详解", "译文", "范文")):
        return "answer"
    if item["category"] in ("真题", "模拟卷", "预测押题", "选词填空", "长篇阅读", "仔细阅读", "阅读", "翻译", "写作", "听力"):
        return "question"
    return "reference"


def section_for_number(number: int) -> str:
    if 1 <= number <= 25:
        return "listening"
    if 26 <= number <= 35:
        return "cloze"
    if 36 <= number <= 45:
        return "matching"
    if 46 <= number <= 55:
        return "reading"
    return "reading"


def parse_choice_questions(pages: list[dict[str, Any]]) -> list[ParsedQuestion]:
    questions: list[ParsedQuestion] = []
    for page in pages:
        lines = [line.strip() for line in page["text"].splitlines() if line.strip()]
        starts = [index for index, line in enumerate(lines) if re.match(r"^(?:Questions?\s*)?(\d{1,2})\s*[.．、]", line, re.I)]
        for offset, start in enumerate(starts):
            match = re.match(r"^(?:Questions?\s*)?(\d{1,2})\s*[.．、]\s*(.*)$", lines[start], re.I)
            if not match:
                continue
            number = int(match.group(1))
            if not 1 <= number <= 55:
                continue
            end = starts[offset + 1] if offset + 1 < len(starts) else min(len(lines), start + 12)
            block = " ".join([match.group(2), *lines[start + 1 : end]])
            option_matches = list(re.finditer(r"(?:^|\s)([A-O])\s*[)）.]\s*", block))
            options: list[dict[str, str]] = []
            stem = block
            if option_matches:
                stem = block[: option_matches[0].start()].strip()
                for index, option in enumerate(option_matches):
                    option_end = option_matches[index + 1].start() if index + 1 < len(option_matches) else len(block)
                    content = block[option.end() : option_end].strip()
                    if content:
                        options.append({"label": option.group(1), "content": content})
            section_type = section_for_number(number)
            if section_type == "listening" and (not stem or stem.startswith("A)")):
                stem = f"请听对应音频并回答第 {number} 题。"
            if section_type == "matching":
                stem = re.sub(r"^[A-M]\s*[)）.]\s*", "", stem).strip()
            if (section_type in ("listening", "reading") and len(options) >= 4) or (section_type == "matching" and stem):
                questions.append(ParsedQuestion(number, section_type, "matching" if section_type == "matching" else "single", "choice", stem, options[:15], source_page=page["page"]))
    deduped: dict[tuple[int, str], ParsedQuestion] = {}
    for question in questions:
        key = (question.number, question.section_type)
        if key not in deduped or len(question.options) > len(deduped[key].options):
            deduped[key] = question
    return sorted(deduped.values(), key=lambda question: question.number)


def parse_cloze(pages: list[dict[str, Any]]) -> tuple[list[ParsedQuestion], str, list[dict[str, str]]]:
    whole = "\n".join(page["text"] for page in pages)
    match = re.search(r"Section\s*A\s*\nDirections:.*?(?=Section\s*B)", whole, re.I | re.S)
    if not match:
        return [], "", []
    section = match.group(0)
    bank_matches = list(re.finditer(r"(?:^|\n)\s*([A-O])\s*[)）.]\s*([^\n]+)", section))
    word_bank = [{"label": item.group(1), "content": item.group(2).strip()} for item in bank_matches]
    passage = section[: bank_matches[0].start()] if bank_matches else section
    questions = []
    for number in range(26, 36):
        if re.search(rf"(?<!\d){number}(?!\d)", passage):
            questions.append(ParsedQuestion(number, "cloze", "blank", "choice", f"选择最适合填入第 {number} 空的单词。", word_bank, source_page=None))
    return questions, clean_text(passage), word_bank


def parse_writing_translation(pages: list[dict[str, Any]]) -> list[ParsedQuestion]:
    whole = "\n".join(page["text"] for page in pages)
    questions: list[ParsedQuestion] = []
    writing = re.search(r"Part\s*I\s*\n?Writing.*?Directions:(.*?)(?=Part\s*(?:II|Ⅱ|2))", whole, re.I | re.S)
    if writing:
        prompt = clean_text(writing.group(1))
        questions.append(ParsedQuestion(0, "writing", "writing", "self-check", prompt, [], source_page=1))
    translation = re.search(r"(?:Part\s*(?:IV|V|N)|Translation)\s*\n?Translation.*?Directions:(.*)$", whole, re.I | re.S)
    if translation:
        prompt = clean_text(translation.group(1))
        questions.append(ParsedQuestion(56, "translation", "translation", "self-check", prompt, [], source_page=pages[-1]["page"] if pages else None))
    return questions


def parse_answer_keys(pages: list[dict[str, Any]]) -> dict[str, str]:
    whole = "\n".join(page["text"] for page in pages)
    answers: dict[str, str] = {}
    patterns = [
        r"(?<!\d)(\d{1,2})\s*[.．、].{0,180}?故答案为\s*([A-O])",
        r"(?<!\d)(\d{1,2})\s*[.．、].{0,100}?答案为\s*([A-O])",
        r"(?<!\d)(\d{1,2})\s*[.．、]\s*(?:【[^】]+】)?.{0,80}?\n?\s*([A-O])\s*[)）]【",
    ]
    for pattern in patterns:
        for match in re.finditer(pattern, whole, re.S):
            number = int(match.group(1))
            if 1 <= number <= 55:
                answers[str(number)] = match.group(2)
    return answers


def process_item(item: dict[str, Any], ocr: OcrEngine, max_pages: int | None, force: bool) -> dict[str, Any]:
    output_path = OUTPUT_ROOT / f"{item['id']}.json.gz"
    if output_path.exists() and not force:
        with gzip.open(output_path, "rt", encoding="utf-8") as stream:
            cached = json.load(stream)["summary"]
        # Reprocess artifacts created before role-classification fixes instead
        # of silently preserving a question paper misidentified as an answer.
        if cached.get("role") == detect_role(item) and cached.get("status") == "parsed":
            return cached
    source_path = SOURCE_ROOT / Path(item["relativePath"])
    started = time.time()
    role = detect_role(item)
    pages: list[dict[str, Any]] = []
    method = "none"
    error = None
    try:
        suffix = source_path.suffix.lower()
        if suffix == ".pdf":
            pages, method = extract_pdf(source_path, ocr, max_pages)
        elif suffix == ".docx":
            pages, method = extract_docx(source_path)
        else:
            error = f"Extraction not supported for {suffix or 'unknown format'}"
    except Exception as exc:  # keep the batch resumable
        error = f"{type(exc).__name__}: {exc}"

    questions: list[ParsedQuestion] = []
    contexts: dict[str, Any] = {}
    answer_keys: dict[str, str] = {}
    if pages:
        if role == "answer":
            answer_keys = parse_answer_keys(pages)
        else:
            questions.extend(parse_choice_questions(pages))
            cloze_questions, cloze_passage, word_bank = parse_cloze(pages)
            questions.extend(cloze_questions)
            questions.extend(parse_writing_translation(pages))
            if cloze_passage:
                contexts["cloze"] = {"passage": cloze_passage, "wordBank": word_bank}

    summary = {
        "materialId": item["id"],
        "title": item["title"],
        "exam": item["exam"],
        "category": item["category"],
        "role": role,
        "status": "failed" if error else "parsed",
        "method": method,
        "pageCount": len(pages),
        "questionCount": len(questions),
        "answerCount": len(answer_keys),
        "seconds": round(time.time() - started, 2),
        "error": error,
    }
    artifact = {"summary": summary, "source": item, "pages": pages, "contexts": contexts, "questions": [asdict(question) for question in questions], "answerKeys": answer_keys}
    OUTPUT_ROOT.mkdir(parents=True, exist_ok=True)
    with gzip.open(output_path, "wt", encoding="utf-8") as stream:
        json.dump(artifact, stream, ensure_ascii=False)
    return summary


def write_status(summaries: list[dict[str, Any]], total_candidates: int) -> None:
    existing = {item["materialId"]: item for item in summaries}
    if STATUS_PATH.exists():
        previous = json.loads(STATUS_PATH.read_text(encoding="utf-8"))
        for item in previous.get("items", []):
            existing.setdefault(item["materialId"], item)
    items = sorted(existing.values(), key=lambda item: item["materialId"])
    payload = {
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "totalCandidates": total_candidates,
        "processed": len(items),
        "parsed": sum(item["status"] == "parsed" for item in items),
        "failed": sum(item["status"] == "failed" for item in items),
        "questions": sum(item.get("questionCount", 0) for item in items),
        "answers": sum(item.get("answerCount", 0) for item in items),
        "items": items,
    }
    STATUS_PATH.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--all", action="store_true", help="Process all question/answer/reference PDF and DOCX candidates")
    parser.add_argument("--ids", nargs="*", default=[], help="Only process these material IDs")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--max-pages", type=int, default=0)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    candidates = [item for item in catalog["items"] if item["format"] in ("PDF", "Word") and detect_role(item) in ("question", "answer", "reference")]
    if args.ids:
        selected = [item for item in candidates if item["id"] in set(args.ids)]
    elif args.all:
        selected = candidates
    else:
        parser.error("Use --all or --ids")
    if args.limit:
        selected = selected[: args.limit]
    print(f"CET question ingestion: {len(selected)} selected / {len(candidates)} candidates", flush=True)
    ocr = OcrEngine()
    summaries = []
    for index, item in enumerate(selected, 1):
        print(f"[{index}/{len(selected)}] {item['id']} {item['title']}", flush=True)
        summary = process_item(item, ocr, args.max_pages or None, args.force)
        summaries.append(summary)
        write_status(summaries, len(candidates))
        print(f"  {summary['status']} {summary['method']} pages={summary['pageCount']} questions={summary['questionCount']} answers={summary['answerCount']} {summary['seconds']}s", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
