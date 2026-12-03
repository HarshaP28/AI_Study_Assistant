from agent import _problems, revise_answer
from answer import ask_llm, build_context
from eval import ANSWERABLE
from pipeline import smart_retrieve
from verify import verify_answer

# Questions that were rewritten in your last run
WATCH = ["What is insertion sort?", "What is a heap?", "What is a router?", "Explain the TCP three-way handshake"]


def words(text):
    return len(text.split())


for q, subject, _ in ANSWERABLE:
    if q not in WATCH:
        continue
    hits, _ = smart_retrieve(q, k=5, subject=subject)
    context = build_context(hits)
    before, _ = ask_llm(q, context)
    ver1 = verify_answer(before, hits)
    if ver1["confidence"] is None or ver1["confidence"] >= 90:
        print(f"\n(skipped '{q}': first answer scored {ver1['confidence']}, nothing to rewrite this time)")
        continue
    after = revise_answer(q, context, before, ver1)
    ver2 = verify_answer(after, hits)

    print("\n" + "=" * 78)
    print("QUESTION:", q)
    print(f"\n--- BEFORE (confidence {ver1['confidence']}, {words(before)} words) ---")
    print(before)
    print("\nPROBLEMS THE CHECKER FOUND:")
    print(_problems(ver1))
    print(f"\n--- AFTER (confidence {ver2['confidence']}, {words(after)} words) ---")
    print(after)