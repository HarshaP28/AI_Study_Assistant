import random
from ingest import read_pdf
from chunk import chunk_document

random.seed(2)  # same random picks every run
files = [
    "../Data/DSA/Algorithms1.pdf",
    "../Data/DSA/An-Open-Guide-to-Data-Structures-and-Algorithms-1743008128.pdf",
]

for path in files:
    pages = read_pdf(path)
    doc = {"subject": "DSA", "filename": path.split("/")[-1], "pages": pages}
    chunks = chunk_document(doc, "sentence")

    # chunks that do NOT end like a finished sentence
    bad = [c for c in chunks if c["text"][-1] not in ".!?:)"]
    print(f"\n===== {doc['filename']} =====")
    print(f"Not clean: {len(bad)} of {len(chunks)}")
    for c in random.sample(bad, 8):
        print(f"[page {c['page']}] ...{c['text'][-90:]!r}")

    # the raw end of 3 random pages, to see what sits at the bottom
    print("\nRaw end of 3 random pages:")
    for p in random.sample(pages, 3):
        print(f"[page {p['page']}] ...{p['text'][-120:]!r}")