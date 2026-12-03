import json
import re
from pathlib import Path

from agent import agentic_answer

# Each question has groups of alternatives. The answer must contain AT LEAST ONE from EVERY group.
# A word ending in * matches any word starting that way (receiv* -> receiver). Other words match whole words only.
# I wrote these from general knowledge, so check any failure by hand before blaming the system.
CHECKS = [
    ("Explain the TCP three-way handshake", "Networks", [["syn"], ["ack"], ["syn+ack", "syn-ack", "syn/ack", "synack"]]),
    ("What is the time complexity of merge sort?", "DSA", [["n log n", "n log(n)", "nlogn", "n·log"]]),
    ("What is the difference between a stack and a queue?", "DSA", [["lifo", "last-in"], ["fifo", "first-in"]]),
    ("How does binary search work?", "DSA", [["sorted"], ["half", "middle", "midpoint", "divid*"]]),
    ("How does quicksort work?", "DSA", [["pivot"], ["partition*"]]),
    ("What is a linked list?", "DSA", [["node*"], ["pointer*", "link*", "reference*"]]),
    ("What is a heap?", "DSA", [["complete binary tree"], ["max-heap", "min-heap", "max heap", "min heap"]]),
    ("What is a hash table?", "DSA", [["hash*"], ["collision*", "bucket*", "slot*"]]),
    ("What is flow control?", "Networks", [["window*"], ["receiv*"]]),
    ("What is UDP?", "Networks", [["connectionless", "datagram*"]]),
    ("What is congestion control?", "Networks", [["congestion"], ["window*", "rate"]]),
    ("What is DNS?", "Networks", [["name*"], ["address*", "ip"]]),
]


def contains(text, word):
    word = word.lower()
    if word.endswith("*"):
        pattern = r"(?<![a-z0-9])" + re.escape(word[:-1])
    else:
        pattern = r"(?<![a-z0-9])" + re.escape(word) + r"(?![a-z0-9])"
    return re.search(pattern, text) is not None


def missing_groups(answer, groups):
    text = answer.lower()
    return [g for g in groups if not any(contains(text, w) for w in g)]


if __name__ == "__main__":
    rows, passed = [], 0
    for q, subject, groups in CHECKS:
        r = agentic_answer(q, subject=subject)
        answer = r["answer"]
        refused = "couldn't find this in your study material" in answer.lower()
        missing = [g[0] for g in missing_groups(answer, groups)]
        ok = not missing and not refused
        passed += ok
        rows.append({"question": q, "passed": ok, "refused": refused, "missing": missing,
                     "confidence": r["verification"]["confidence"], "answer": answer})
        status = "PASS" if ok else ("REFUSED" if refused else f"MISSING {missing}")
        print(f"  {status:36s} conf={r['verification']['confidence']} | {q}")

    pct = round(100 * passed / len(CHECKS))
    print("\n" + "=" * 60)
    print(f"Completeness: {passed}/{len(CHECKS)} answers contain all key facts ({pct}%)")

    out_dir = Path(__file__).parent.parent / "Eval"
    out_dir.mkdir(exist_ok=True)
    (out_dir / "results_completeness_v2.json").write_text(
        json.dumps({"passed": passed, "total": len(CHECKS), "rows": rows}, indent=2), encoding="utf-8")
    print(f"Saved to {out_dir / 'results_completeness_v2.json'}")