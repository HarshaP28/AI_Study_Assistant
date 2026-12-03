import json
import time
from pathlib import Path

from answer import ask_llm, build_context
from pipeline import smart_retrieve
from verify import verify_answer

# (question, subject, keywords). A "hit" means at least one keyword shows up in the top-5 retrieved passages.
ANSWERABLE = [
    ("What is a linked list?", "DSA", ["linked list", "node"]),
    ("How does binary search work?", "DSA", ["binary search", "sorted"]),
    ("What is the time complexity of merge sort?", "DSA", ["merge sort", "n log n"]),
    ("What is the difference between a stack and a queue?", "DSA", ["lifo", "fifo"]),
    ("What is a queue?", "DSA", ["fifo", "first-in", "enqueue"]),
    ("What is Big-O notation?", "DSA", ["big-o", "upper bound"]),
    ("How does quicksort work?", "DSA", ["pivot", "partition"]),
    ("What is a binary tree?", "DSA", ["binary tree"]),
    ("What is a hash table?", "DSA", ["hash"]),
    ("What is recursion?", "DSA", ["recursi"]),
    ("What is a heap?", "DSA", ["heap"]),
    ("What is dynamic programming?", "DSA", ["dynamic programming"]),
    ("Explain depth-first search", "DSA", ["depth-first", "depth first"]),
    ("What is a graph in data structures?", "DSA", ["vertices", "vertex", "edges"]),
    ("What is insertion sort?", "DSA", ["insertion sort"]),
    ("Explain the TCP three-way handshake", "Networks", ["three-way", "three way", "syn"]),
    ("What is TCP?", "Networks", ["tcp"]),
    ("What does the transport layer do?", "Networks", ["transport"]),
    ("What is UDP?", "Networks", ["udp"]),
    ("What is DNS?", "Networks", ["dns", "domain name"]),
    ("What is IPv6?", "Networks", ["ipv6"]),
    ("What is a router?", "Networks", ["router"]),
    ("What is flow control?", "Networks", ["flow-control", "flow control", "receive window", "sliding window"]),
    ("What is congestion control?", "Networks", ["congestion"]),
    ("What is routing?", "Networks", ["routing"]),
]

OUT_OF_SCOPE = [
    "Who won the 2018 FIFA World Cup?",
    "What is the capital of Australia?",
    "How do I bake a chocolate cake?",
    "What is photosynthesis?",
    "Who is the CEO of Tesla?",
]

REFUSAL = "couldn't find this in your study material"


def run_one(question, subject, expand):
    hits, expanded = smart_retrieve(question, k=5, subject=subject, expand=expand)
    answer, model = ask_llm(question, build_context(hits))
    refused = REFUSAL in answer.lower()
    verification = verify_answer(answer, hits) if model and not refused else None
    return hits, answer, refused, verification, expanded


def run_eval(expand):
    label = "WITH expansion" if expand else "WITHOUT expansion"
    print("\n" + "#" * 70)
    print("RUN:", label)
    rows, start = [], time.time()

    for q, subject, keywords in ANSWERABLE:
        hits, answer, refused, ver, expanded = run_one(q, subject, expand)
        text = " ".join(h["text"].lower() for h in hits)
        hit = any(k in text for k in keywords)
        conf = ver["confidence"] if ver else None
        rows.append({"type": "answerable", "question": q, "retrieval_hit": hit, "answered": not refused,
                     "confidence": conf, "expanded": expanded, "answer": answer})
        print(f"  hit={hit!s:5} answered={not refused!s:5} conf={conf} expanded={expanded!s:5} | {q}")

    for q in OUT_OF_SCOPE:
        hits, answer, refused, ver, expanded = run_one(q, None, expand)
        rows.append({"type": "out_of_scope", "question": q, "refused": refused, "expanded": expanded, "answer": answer})
        print(f"  refused={refused!s:5} expanded={expanded!s:5} | {q}")

    ans = [r for r in rows if r["type"] == "answerable"]
    oos = [r for r in rows if r["type"] == "out_of_scope"]
    confs = [r["confidence"] for r in ans if r["confidence"] is not None]
    summary = {
        "retrieval_hit_rate_%": round(100 * sum(r["retrieval_hit"] for r in ans) / len(ans)),
        "answer_rate_%": round(100 * sum(r["answered"] for r in ans) / len(ans)),
        "avg_verifier_confidence": round(sum(confs) / len(confs)) if confs else None,
        "high_confidence_share_%": round(100 * sum(c >= 85 for c in confs) / len(confs)) if confs else None,
        "correct_refusal_rate_%": round(100 * sum(r["refused"] for r in oos) / len(oos)),
        "questions_that_used_expansion": sum(r["expanded"] for r in rows),
        "minutes": round((time.time() - start) / 60, 1),
    }
    return summary, rows


if __name__ == "__main__":
    base_summary, base_rows = run_eval(expand=False)
    new_summary, new_rows = run_eval(expand=True)

    print("\n" + "=" * 70)
    print(f"{'METRIC':38s}{'WITHOUT':>12s}{'WITH':>12s}")
    for key in base_summary:
        print(f"{key:38s}{str(base_summary[key]):>12s}{str(new_summary[key]):>12s}")

    out_dir = Path(__file__).parent.parent / "Eval"
    out_dir.mkdir(exist_ok=True)
    (out_dir / "results_comparison.json").write_text(
        json.dumps({"without_expansion": {"summary": base_summary, "rows": base_rows},
                    "with_expansion": {"summary": new_summary, "rows": new_rows}}, indent=2),
        encoding="utf-8",
    )
    print(f"\nFull results saved to {out_dir / 'results_comparison.json'}")