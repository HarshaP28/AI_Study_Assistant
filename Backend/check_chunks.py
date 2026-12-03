import re
from collections import Counter
from ingest import ingest_all
from chunk import chunk_document

docs = ingest_all("../Data")  # reads every subject; takes a minute or two

for doc in docs:
    chunks = chunk_document(doc, "sentence")
    clean = sum(1 for c in chunks if c["text"][-1] in ".!?:)")
    print(f"\n===== {doc['subject']} | {doc['filename']} =====")
    print(f"Chunks: {len(chunks)} | Ending cleanly: {clean / len(chunks):.0%}")

    # Look at the first and last line of every page, with numbers replaced by '#'
    # so "Contents vii" and "Contents viii" count as the same pattern.
    first_lines, last_lines = Counter(), Counter()
    for page in doc["pages"]:
        lines = [l.strip() for l in page["text"].split("\n") if l.strip()]
        if lines:
            first_lines[re.sub(r"\d+", "#", lines[0])[:80]] += 1
            last_lines[re.sub(r"\d+", "#", lines[-1])[:80]] += 1

    limit = 0.15 * len(doc["pages"])  # only show patterns on 15%+ of pages
    for label, counter in [("FIRST line", first_lines), ("LAST line", last_lines)]:
        for line, n in counter.most_common(3):
            if n >= limit:
                print(f"  Repeated {label} on {n} pages: {line!r}")