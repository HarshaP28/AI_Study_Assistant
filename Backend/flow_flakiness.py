from answer import ask_llm, build_context
from pipeline import smart_retrieve

QUESTION = "What is flow control?"
SUBJECT = "Networks"
RUNS = 6
REFUSAL = "couldn't find this in your study material"

CONFIGS = [
    ("A: current (neighbors, no junk filter, no expansion)", dict(neighbors=True, junk_filter=False, expand=False)),
    ("B: + junk filter", dict(neighbors=True, junk_filter=True, expand=False)),
    ("C: + junk filter + expansion", dict(neighbors=True, junk_filter=True, expand=True)),
]

summary = []
for label, cfg in CONFIGS:
    hits, expanded = smart_retrieve(QUESTION, k=5, subject=SUBJECT, **cfg)
    pages = ", ".join(f"{h['page_start']}" for h in hits)
    sections = sum(1 for h in hits if any(w in h["text"].lower() for w in ["sliding window", "receive window", "receiver"]))
    print("\n" + "=" * 70)
    print(label)
    print(f"  {len(hits)} passages, expanded={expanded}, start pages: {pages}")
    print(f"  passages mentioning sliding window / receive window / receiver: {sections}")

    context = build_context(hits)
    refused, sample = 0, None
    for _ in range(RUNS):
        answer, _ = ask_llm(QUESTION, context)
        if REFUSAL in answer.lower():
            refused += 1
        elif sample is None:
            sample = answer
    print(f"  refused {refused} of {RUNS} runs")
    if sample:
        print("  one answered version:\n    " + sample[:500].replace("\n", "\n    "))
    summary.append((label, refused))

print("\n" + "=" * 70)
for label, refused in summary:
    print(f"  refused {refused}/{RUNS} | {label}")