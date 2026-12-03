from retrieve import retrieve

QUESTIONS = [
    "What is flow control?",
    "How does TCP flow control work with the receive window?",
    "sliding window protocol",
]

for q in QUESTIONS:
    print("\n" + "=" * 70)
    print("QUESTION:", q)
    for i, h in enumerate(retrieve(q, k=5), start=1):
        print(f"\n  #{i} [{h['filename']} | pages {h['page_start']}-{h['page_end']} | rerank {h.get('rerank_score')}]")
        print("  " + h["text"][:220] + "...")