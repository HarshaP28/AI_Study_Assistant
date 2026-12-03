from embed_store import get_collection
from retrieve import retrieve

TERMS = ["SYN+ACK", "SYN + ACK", "SYN segment", "three-way handshake"]
QUESTION = "Explain the TCP three-way handshake"

col = get_collection("sentence")

print("PASSAGES THAT LITERALLY CONTAIN THE KEY TERMS")
found = {}
for term in TERMS:
    res = col.get(where_document={"$contains": term}, include=["documents", "metadatas"], limit=30)
    print(f"\n'{term}': {len(res['documents'])} chunks")
    for doc, meta in zip(res["documents"], res["metadatas"]):
        found[doc] = f"{meta['filename']} p{meta['page_start']}-{meta['page_end']}"
    for doc, meta in list(zip(res["documents"], res["metadatas"]))[:4]:
        i = doc.find(term)
        print(f"   [{meta['filename']} p{meta['page_start']}-{meta['page_end']}] ...{doc[max(0, i - 60):i + 140]}...")

print("\n" + "=" * 70)
print("WHERE DO THOSE PASSAGES RANK FOR THE QUESTION? (top 30 shown)")
hits = retrieve(QUESTION, k=30, subject="Networks")
for rank, h in enumerate(hits, start=1):
    if h["text"] in found:
        print(f"  rank {rank:2d}  rerank {h.get('rerank_score')}  {found[h['text']]}")
print(f"\n(Passages with the key terms: {len(found)}; ranks above show the ones that made the top 30.)")