import re  # for splitting text into sentences
import bisect  # for finding which page a character position belongs to

MAX_CHARS = 1000   # biggest chunk allowed (the free MiniLM embedding model reads ~256 tokens, about 1000 characters)
OVERLAP_CHARS = 200  # how much of the previous chunk is repeated at the start of the next one
MIN_CHARS = 40     # chunks shorter than this are just noise (page numbers, stray words)

# A sentence ends at . ! or ? followed by a space, EXCEPT after abbreviations like "e.g." or initials like "M."
SENTENCE_BOUNDARY = re.compile(
    r"(?<=[.!?])"
    r"(?<!\b[A-Z]\.)"
    r"(?<!\be\.g\.)(?<!\bi\.e\.)(?<!\betc\.)(?<!\bvs\.)"
    r"(?<!\bDr\.)(?<!\bFig\.)(?<!\bSec\.)(?<!\bEq\.)(?<!\bNo\.)"
    r"\s+"
)


def normalize(text):
    """Joins words split by a line-end hyphen ('re-\\nquired' -> 'required'),
    then turns all whitespace into single spaces."""
    text = re.sub(r"(?<=[a-z])-\n(?=[a-z])", "", text)
    return re.sub(r"\s+", " ", text).strip()


def build_document_text(doc):
    """Joins all pages of one book into ONE long text, and remembers where each page starts."""
    parts, page_starts, page_numbers = [], [], []
    position = 0
    for page in doc["pages"]:
        text = normalize(page["text"])
        if not text:
            continue
        page_starts.append(position)
        page_numbers.append(page["page"])
        parts.append(text)
        position += len(text) + 1  # +1 for the space we put between pages
    return " ".join(parts), page_starts, page_numbers


def page_at(offset, page_starts, page_numbers):
    """Which page does this character position belong to?"""
    i = bisect.bisect_right(page_starts, offset) - 1
    return page_numbers[max(i, 0)]


def fixed_spans(text, chunk_size, overlap):
    """MODE 1: cut every `chunk_size` characters, no matter where that lands."""
    spans = []
    start = 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        spans.append((start, end))
        if end >= len(text):
            break
        start = end - overlap  # step back a little so chunks overlap
    return spans


def split_long(start, end, text, max_chars):
    """A 'sentence' longer than max_chars (code, tables) is cut at spaces so no chunk gets too big."""
    pieces = []
    while end - start > max_chars:
        cut = text.rfind(" ", start, start + max_chars)
        if cut <= start:
            cut = start + max_chars
        pieces.append((start, cut))
        start = cut + 1 if text[cut:cut + 1] == " " else cut
    if end > start:
        pieces.append((start, end))
    return pieces


def sentence_spans(text, max_chars, overlap_chars):
    """MODE 2: pack WHOLE sentences into a chunk until it is full.
    The last sentence(s) of one chunk are repeated at the start of the next (the overlap)."""
    sentences = []
    start = 0
    for match in SENTENCE_BOUNDARY.finditer(text):
        sentences.extend(split_long(start, match.start(), text, max_chars))
        start = match.end()
    sentences.extend(split_long(start, len(text), text, max_chars))

    spans = []
    current = []  # sentences of the chunk we are building, each one is (start, end)
    for sent in sentences:
        if current and sent[1] - current[0][0] > max_chars:  # chunk is full, save it
            spans.append((current[0][0], current[-1][1]))
            carry = []  # sentences from the end that we repeat in the next chunk
            for s in reversed(current):
                if current[-1][1] - s[0] <= overlap_chars:
                    carry.insert(0, s)
                else:
                    break
            if carry and sent[1] - carry[0][0] > max_chars:
                carry = []  # the overlap would make the next chunk too big, skip it
            current = carry
        current.append(sent)
    if current:
        spans.append((current[0][0], current[-1][1]))
    return spans


def chunk_document(doc, mode="sentence", max_chars=MAX_CHARS, overlap=OVERLAP_CHARS):
    """Takes one document from ingest.py and returns a list of chunks.
    A chunk may continue across a page break; it remembers its first and last page for citations."""
    text, page_starts, page_numbers = build_document_text(doc)
    if mode == "fixed":
        spans = fixed_spans(text, max_chars, overlap)
    else:
        spans = sentence_spans(text, max_chars, overlap)
    chunks = []
    for start, end in spans:
        piece = text[start:end].strip()
        if len(piece) < MIN_CHARS:
            continue
        chunks.append({
            "chunk_id": f"{doc['filename']}-{mode}-{len(chunks)}",
            "subject": doc["subject"],
            "filename": doc["filename"],
            "page_start": page_at(start, page_starts, page_numbers),
            "page_end": page_at(end - 1, page_starts, page_numbers),
            "text": piece,
        })
    return chunks


# Sanity check: run this file directly to compare both modes on every book
if __name__ == "__main__":
    import random
    from ingest import ingest_all

    docs = ingest_all("../Data")
    for doc in docs:
        print(f"\n===== {doc['subject']} | {doc['filename']} =====")
        for mode in ["fixed", "sentence"]:
            chunks = chunk_document(doc, mode)
            clean = sum(1 for c in chunks if c["text"][-1] in ".!?:)")
            crossing = sum(1 for c in chunks if c["page_end"] != c["page_start"])
            longest = max(len(c["text"]) for c in chunks)
            print(f"  {mode:8s} chunks: {len(chunks):5d} | clean endings: {clean / len(chunks):4.0%} | cross-page: {crossing:4d} | longest: {longest}")

    # show 2 chunks that continue across a page break (Open Guide)
    guide = next(d for d in docs if d["filename"].startswith("An-Open"))
    crossing = [c for c in chunk_document(guide, "sentence") if c["page_end"] != c["page_start"]]
    random.seed(5)
    print("\nSample chunks that cross a page break (Open Guide):")
    for c in random.sample(crossing, 2):
        print(f"[pages {c['page_start']}-{c['page_end']}] START: {c['text'][:80]!r}")
        print(f"                 END:   {c['text'][-80:]!r}")