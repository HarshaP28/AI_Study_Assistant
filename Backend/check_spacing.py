import re
import fitz  # PyMuPDF, the second PDF reader
from ingest import read_pdf  # our current pypdf-based reader

PATH = "../Data/DSA/An-Open-Guide-to-Data-Structures-and-Algorithms-1743008128.pdf"

# rough detector for broken words: one stray letter, a space, then the rest of the word
BROKEN = re.compile(r"\b(?![ai]\b)[a-z] [a-z]{3,}\b")

# our current reader (pypdf)
old_pages = {p["page"]: p["text"] for p in read_pdf(PATH)}

# the new reader (PyMuPDF)
new_pages = {}
with fitz.open(PATH) as pdf:
    for number, page in enumerate(pdf, start=1):
        new_pages[number] = page.get_text()

old_count = sum(len(BROKEN.findall(t)) for t in old_pages.values())
new_count = sum(len(BROKEN.findall(t)) for t in new_pages.values())
print(f"Suspected broken words  pypdf: {old_count}  |  PyMuPDF: {new_count}\n")

# compare the same page in both readers (page 132 had "w ould" and "struc ture")
for label, pages in [("pypdf", old_pages), ("PyMuPDF", new_pages)]:
    print(f"--- {label}, page 132 (first 400 chars) ---")
    print(repr(pages[132][:400]))
    print()