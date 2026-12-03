import time

from answer import ask_llm, build_context
from completeness_eval import missing_groups
from eval import ANSWERABLE
from pipeline import smart_retrieve
from verify import verify_answer

REFUSAL = "couldn't find this in your study material"

# New questions the fix was never tuned on. Keywords are my guesses: check failures by hand.
HELD_OUT = [
    ("How does TCP release a connection?", "Networks", [["fin"]]),
    ("What is the difference between an array and a linked list?", "DSA", [["array"], ["link*", "node*", "pointer*"]]),
    ("How does breadth-first search work?", "DSA", [["queue"], ["level*", "neighbor*", "adjacent", "layer*"]]),
    ("What is a binary search tree?", "DSA", [["left"], ["right"]]),
    ("What is Dijkstra's algorithm?", "DSA", [["shortest"]]),
]


def run(question, subject, neighbors):
    t = time.time()
    hits, _ = smart_retrieve(question, k=5, subject=subject, neighbors=neighbors)
    answer, model = ask_llm(question, build_context(hits))
    refused = REFUSAL in answer.lower()
    ver = verify_answer(answer, hits) if model and not refused else None
    return {"answer": answer, "refused": refused, "passages": len(hits), "words": len(answer.split()),
            "conf": ver["confidence"] if ver else None, "secs": time.time() - t}


def summarize(label, rows):
    scored = [r["conf"] for r in rows if r["conf"] is not None]
    n = len(rows)
    print(f"  {label:18s} refused={sum(r['refused'] for r in rows):2d}/{n}  "
          f"avg_conf={sum(scored) / len(scored):.0f}  avg_words={sum(r['words'] for r in rows) / n:.0f}  "
          f"avg_passages={sum(r['passages'] for r in rows) / n:.1f}  avg_secs={sum(r['secs'] for r in rows) / n:.1f}")


if __name__ == "__main__":
    print("PART 1: your 25 questions, neighbors OFF vs ON (checks for regressions, length and speed)\n")
    off, on = [], []
    for q, subject, _ in ANSWERABLE:
        a, b = run(q, subject, False), run(q, subject, True)
        off.append(a)
        on.append(b)
        flag = "  <-- changed" if a["refused"] != b["refused"] else ""
        print(f"  off: refused={a['refused']!s:5} words={a['words']:3d} | on: refused={b['refused']!s:5} words={b['words']:3d} | {q}{flag}")
    print()
    summarize("neighbors OFF", off)
    summarize("neighbors ON", on)

    print("\nPART 2: new questions (neighbors ON), check for key facts\n")
    passed = 0
    for q, subject, groups in HELD_OUT:
        r = run(q, subject, True)
        missing = [g[0] for g in missing_groups(r["answer"], groups)]
        ok = not missing and not r["refused"]
        passed += ok
        status = "PASS" if ok else ("REFUSED" if r["refused"] else f"MISSING {missing}")
        print(f"  {status:30s} conf={r['conf']} words={r['words']} | {q}")
    print(f"\nHeld-out: {passed}/{len(HELD_OUT)} contain all key facts")