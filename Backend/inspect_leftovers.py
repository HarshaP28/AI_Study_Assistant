from collections import Counter  # counts how many times each item appears
from ingest import read_pdf, LEFTOVER_PATTERN  # reuse the code we already wrote

# Read only the one problem book
pages = read_pdf("../Data/DSA/Algorithms1.pdf")

# Find every leftover glyph name and count them
counts = Counter()
for page in pages:
    for code in LEFTOVER_PATTERN.findall(page["text"]):
        counts[code] += 1

print("Top 25 leftover codes in Algorithms1.pdf:\n")
for code, number in counts.most_common(25):
    print(f"{number:6d}  {code}")

# Show one real example so we can see what the broken text looks like in context
for page in pages:
    match = LEFTOVER_PATTERN.search(page["text"])
    if match and page["page"] > 20:
        start = max(0, match.start() - 100)
        print(f"\nExample from page {page['page']}:")
        print(repr(page["text"][start:match.end() + 100]))
        break