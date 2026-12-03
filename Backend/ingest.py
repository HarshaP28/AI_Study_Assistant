import os  # tools to navigate folders and list files
import re  # tool for find-and-replace using patterns
import logging  # lets us control how noisy the libraries are
from collections import Counter  # counts how often each line appears
import pymupdf  # main PDF reader (more accurate, fewer broken words)
from pypdf import PdfReader  # backup PDF reader

# pypdf prints hundreds of harmless font warnings; show real errors only
logging.getLogger("pypdf").setLevel(logging.ERROR)

# Books that should use the backup reader (pypdf). Empty for now.
# If a book gets worse with PyMuPDF, add its filename here, e.g. {"Algorithms1.pdf"}
USE_PYPDF = set()

# Some PDFs store digits as glyph names like "/one.oldstyle". This table turns them back into digits.
DIGIT_NAMES = {
    "zero": "0", "one": "1", "two": "2", "three": "3", "four": "4",
    "five": "5", "six": "6", "seven": "7", "eight": "8", "nine": "9",
}
# matches /one.oldstyle, /one.Alt.oldstyle, /three.oldstyle, etc.
GLYPH_DIGIT_PATTERN = re.compile(r"/(zero|one|two|three|four|five|six|seven|eight|nine)(?:\.Alt)?\.oldstyle")

# Headings in small capitals come out as /R.c, /I.c2sc, /e.sc ... each one is just a letter.
# (?![A-Za-z0-9]) stops it from touching real file names like "/a.csv"
SMALLCAP_PATTERN = re.compile(r"/([A-Za-z])\.(?:c2sc|sc|c)(?![A-Za-z0-9])")

# Ligatures are single "joined" characters in PDFs. We split them into normal letters.
LIGATURES = {"ﬁ": "fi", "ﬂ": "fl", "ﬀ": "ff", "ﬃ": "ffi", "ﬄ": "ffl"}

# Detects any glyph name that is still left over after cleaning (used for the sanity check)
LEFTOVER_PATTERN = re.compile(r"/[A-Za-z]+(?:\.[A-Za-z0-9]+)+")

# Page headers at the START of a page. Only the first pattern that matches is used.
HEADER_PATTERNS = [
    re.compile(r"^\s*Sec\.\s+\d+(?:\.\d+)*[^\n]*\n\s*\d{1,4}\s*\n"),          # C++/Java odd pages: "Sec. 14.2 Recurrence Relations" + "479"
    re.compile(r"^\s*(?:\d{1,4}|[ivxl]{1,7})\s*\n(?:Chap\.\s+\d+[^\n]*\n)?"),  # C++/Java even pages: "478" + "Chap. 14 ..." or "xvi"
]

# Page footers. Each pattern matches the END of a page's text and removes it.
FOOTER_PATTERNS = [
    re.compile(r"\s*\d+\s+Chapter\s+\d+\.\s+Part\s+\d+:[^\n]*\s*$"),  # Networks: "66 Chapter 2. Part 1: Principles"
    re.compile(r"\n\d+\.\d+\.\s[^\n]*\s\d+\s*$"),                     # Networks: "4.15. Inter-domain routing and BGP 289"
    re.compile(r"\n[^\n|]{2,60}\|\s*\d{1,4}\s*$"),                    # Open Guide: "Linked Lists | 153"
    re.compile(r"\n\s*\d{1,4}\s*\|[^\n|]{2,60}$"),                    # Open Guide: "124 | Search"
    re.compile(r"\n\s*\d{1,4}\s*$"),                                  # Algorithms1: a last line that is only a page number
]


def clean_text(text):
    """Fixes the known PDF text problems: glyph-name digits, small-caps letters and ligatures."""
    text = GLYPH_DIGIT_PATTERN.sub(lambda m: DIGIT_NAMES[m.group(1)], text)  # /one.oldstyle -> 1
    text = SMALLCAP_PATTERN.sub(lambda m: m.group(1), text)  # /R.c -> R
    for ligature, plain in LIGATURES.items():
        text = text.replace(ligature, plain)  # ﬂ -> fl
    return text


def strip_headers_footers(pages):
    """Removes running headers (a line repeated on many pages), page footers and page headers."""
    total = len(pages)
    counts = Counter()
    for page in pages:
        for line in set(l.strip() for l in page["text"].split("\n")):
            if len(line) >= 15:  # ignore very short lines
                counts[line] += 1
    # a header = a line that shows up on at least 20 pages AND on 30% or more of all pages
    repeated = {line for line, n in counts.items() if n >= 20 and n >= 0.3 * total}

    for page in pages:
        lines = [l for l in page["text"].split("\n") if l.strip() not in repeated]
        text = "\n".join(lines)
        for pattern in FOOTER_PATTERNS:  # footers FIRST, so header-only pages empty out and get dropped
            text = pattern.sub("", text)
        for pattern in HEADER_PATTERNS:  # then the header at the top of the page
            new_text = pattern.sub("", text, count=1)
            if new_text != text:
                text = new_text
                break  # only one header per page
        page["text"] = text.strip()
    return [page for page in pages if page["text"]]  # drop pages that became empty


def extract_raw_pages(file_path):
    """Reads the raw text of every page. Returns a list of (page_number, text)."""
    if os.path.basename(file_path) in USE_PYPDF:  # backup reader for special books
        reader = PdfReader(file_path)
        return [(n, p.extract_text()) for n, p in enumerate(reader.pages, start=1)]
    with pymupdf.open(file_path) as pdf:  # main reader
        return [(n, p.get_text()) for n, p in enumerate(pdf, start=1)]


def read_pdf(file_path):
    """Takes the path to ONE pdf. Returns a list of pages,
    where each page is {"page": page_number, "text": text_on_that_page}."""
    pages = []  # basket to collect one record per page
    for page_number, page_text in extract_raw_pages(file_path):
        if page_text and page_text.strip():  # keep only pages that really have text
            pages.append({"page": page_number, "text": clean_text(page_text)})
    return strip_headers_footers(pages)


def ingest_subject(subject_folder):
    """Takes ONE subject folder (like Data/DSA). Returns one record per PDF inside it."""
    documents = []  # basket for results, one entry per file
    for filename in os.listdir(subject_folder):
        if filename.lower().endswith(".pdf"):  # only pdf files, ignore everything else
            file_path = os.path.join(subject_folder, filename)  # full path to the file
            try:
                pages = read_pdf(file_path)
            except Exception as error:  # if one file is broken, skip it instead of crashing
                print(f"Skipping {filename}: {error}")
                continue
            documents.append({
                "subject": os.path.basename(subject_folder),  # e.g. "DSA"
                "filename": filename,
                "pages": pages,  # list of {"page": n, "text": ...}
            })
    return documents


def ingest_all(data_folder):
    """Takes the main Data folder. Goes into every subject folder and ingests it."""
    all_documents = []
    for name in os.listdir(data_folder):
        subject_path = os.path.join(data_folder, name)
        if os.path.isdir(subject_path):  # only look inside folders (DSA, Networks, OS...)
            all_documents.extend(ingest_subject(subject_path))
    return all_documents


# Sanity check: run this file directly to see what was read
if __name__ == "__main__":
    docs = ingest_all("../Data")
    print(f"Found {len(docs)} documents\n")
    for doc in docs:
        total_chars = sum(len(p["text"]) for p in doc["pages"])
        leftovers = sum(len(LEFTOVER_PATTERN.findall(p["text"])) for p in doc["pages"])
        print(f"Subject: {doc['subject']} | File: {doc['filename']}")
        print(f"  Pages with text: {len(doc['pages'])} | Total characters: {total_chars}")
        print(f"  Leftover glyph names: {leftovers}")
        if doc["pages"]:
            sample = doc["pages"][min(5, len(doc["pages"]) - 1)]  # peek at around page 6
            print(f"  Sample (page {sample['page']}): {sample['text'][:300]!r}")
        print("---")