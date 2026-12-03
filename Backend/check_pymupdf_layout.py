import random
import pymupdf
from ingest import read_pdf
from chunk import chunk_document

random.seed(3)  # same random picks every run

# 1) Open Guide: why do 29% of chunks not end cleanly?
path = "../Data/DSA/An-Open-Guide-to-Data-Structures-and-Algorithms-1743008128.pdf"
pages = read_pdf(path)
doc = {"subject": "DSA", "filename": "OpenGuide", "pages": pages}
chunks = chunk_document(doc, "sentence")
bad = [c for c in chunks if c["text"][-1] not in ".!?:)"]
print(f"Open Guide not clean: {len(bad)} of {len(chunks)}")
for c in random.sample(bad, 8):
    print(f"[page {c['page']}] ...{c['text'][-90:]!r}")
print("\nRaw end of 3 random pages:")
for p in random.sample(pages, 3):
    print(f"[page {p['page']}] ...{p['text'][-120:]!r}")

# 2) C++: what is the lone number at the top of each page?
pages = read_pdf("../Data/DSA/C++3elatest.pdf")
print("\nC++ start of 3 random pages:")
for p in random.sample(pages, 3):
    print(f"[page {p['page']}] {p['text'][:120]!r}")

# 3) Networks: which pages are no longer kept?
path = "../Data/Networks/cnp3bis.pdf"
kept = {p["page"] for p in read_pdf(path)}
with pymupdf.open(path) as pdf:
    print("\nNetworks pages that are not kept:")
    for n, page in enumerate(pdf, start=1):
        if n not in kept:
            print(f"[page {n}] {page.get_text()[:80]!r}")