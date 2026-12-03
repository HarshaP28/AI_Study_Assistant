import random
from ingest import read_pdf

random.seed(4)  # same random picks every run
for name in ["C++3elatest.pdf", "JAVA3elatest.pdf"]:
    pages = read_pdf("../Data/DSA/" + name)
    print(f"\n{name}: first 100 characters of 6 random pages")
    for p in random.sample(pages, 6):
        print(f"[page {p['page']}] {p['text'][:100]!r}")