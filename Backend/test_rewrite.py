from retrieve import retrieve
from rewrite import expand_query

QUESTION = "What is flow control?"
SUBJECT = "Networks"

print("EXPANDED QUERIES:", expand_query(QUESTION))

for label, extra in [("WITHOUT expansion", None), ("WITH expansion", expand_query(QUESTION))]:
    print("\n" + "=" * 70)
    print(label)
    for i, h in enumerate(retrieve(QUESTION, k=5, subject=SUBJECT, extra_queries=extra), start=1):
        print(f"\n  #{i} [{h['filename']} | pages {h['page_start']}-{h['page_end']} | rerank {h.get('rerank_score')}]")
        print("  " + h["text"][:220] + "...")