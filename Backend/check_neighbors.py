import re

from pipeline import smart_retrieve

hits, _ = smart_retrieve("Explain the TCP three-way handshake", k=5, subject="Networks")
print(f"{len(hits)} passages reach the answer:\n")

found_synack = False
for i, h in enumerate(hits, start=1):
    text = h["text"]
    has_synack = "SYN+ACK" in text
    has_syn = re.search(r"\bSYN\b", text) is not None
    found_synack = found_synack or has_synack
    kind = "neighbor" if h.get("neighbor") else "search  "
    flags = ("  <-- SYN+ACK" if has_synack else "") + ("  <-- SYN" if has_syn else "")
    print(f"  [{i}] {kind} pages {h['page_start']}-{h['page_end']}{flags}")
    if has_syn:
        j = re.search(r"\bSYN\b", text).start()
        print(f"        ...{text[max(0, j - 60):j + 160]}...")

print("\nRESULT:", "the SYN+ACK step reaches the answer" if found_synack else "the SYN+ACK step is STILL missing")