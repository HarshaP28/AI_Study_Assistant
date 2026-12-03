from sentence_transformers import SentenceTransformer, CrossEncoder

from embed_store import get_collection, MODEL_NAME
from database import list_documents

RERANK_MODEL = "cross-encoder/ms-marco-MiniLM-L-6-v2"  # free, ~90 MB, reads question + chunk together

_model = None
_reranker = None
_reranker_failed = False


def _get_model():
    global _model
    if _model is None:
        _model = SentenceTransformer(MODEL_NAME)
    return _model


def _get_reranker():
    """Loads the careful 'second reader'. If it can't be loaded, we fall back to plain search."""
    global _reranker, _reranker_failed
    if _reranker is None and not _reranker_failed:
        try:
            _reranker = CrossEncoder(RERANK_MODEL)
        except Exception as e:
            print(f"[retrieve] Reranker unavailable, using basic search only: {e}")
            _reranker_failed = True
    return _reranker


def _dedupe(hits):
    """Removes chunks whose text starts the same way (the C++ and Java books repeat each other)."""
    seen, unique = set(), []
    for h in hits:
        key = " ".join(h["text"].lower().split())[:200]
        if key not in seen:
            seen.add(key)
            unique.append(h)
    return unique


def _search(query, collection, model, candidates, where):
    q_vector = model.encode([query], normalize_embeddings=True).tolist()
    results = collection.query(query_embeddings=q_vector, n_results=candidates, where=where)
    hits = []
    for cid, text, meta, dist in zip(results["ids"][0], results["documents"][0],
                                     results["metadatas"][0], results["distances"][0]):
        hits.append({
            "chunk_id": cid,
            "text": text,
            "filename": meta["filename"],
            "subject": meta["subject"],
            "page_start": meta["page_start"],
            "page_end": meta["page_end"],
            "user_id": meta.get("user_id"),
            "score": round(1 - dist, 3),
        })
    return hits


def retrieve(question, k=5, subject=None, mode="sentence", candidates=30, rerank=True,
             extra_queries=None, user_id=None):
    """Returns the k best chunks for a question.
    Stage 1: fast vector search with the question (and any extra_queries) grabs candidate chunks.
    Stage 2: duplicates are removed, then a cross-encoder scores every chunk against the question
    AND each extra query, and keeps the chunk's BEST score.
    subject: optional, e.g. "DSA", to search only that subject's books.
    Each result: chunk_id, text, filename, subject, page_start, page_end, score, and rerank_score (when on)."""
    model = _get_model()
    collection = get_collection(mode)
    where = {"subject": subject} if subject else None

    queries = [question] + list(extra_queries or [])
    hits = []
    for query in queries:
        hits.extend(_search(query, collection, model, candidates, where))

    hits = _dedupe(hits)
    if user_id is not None:
        builtins = {d["filename"] for d in list_documents() if d["status"] == "built-in"}
        hits = [
            hit for hit in hits
            if hit.get("user_id") in (0, user_id)
            or (hit.get("user_id") is None and hit["filename"] in builtins)
        ]

    reranker = _get_reranker() if rerank else None
    if reranker is not None and hits:
        best = [float("-inf")] * len(hits)
        for query in queries:
            scores = reranker.predict([(query, h["text"]) for h in hits])
            for i, s in enumerate(scores):
                best[i] = max(best[i], float(s))
        for h, s in zip(hits, best):
            h["rerank_score"] = round(s, 3)
        hits.sort(key=lambda h: h["rerank_score"], reverse=True)
    else:
        hits.sort(key=lambda h: h["score"], reverse=True)

    return hits[:k]


# Sanity check: ask several questions and look at what comes back
if __name__ == "__main__":
    test_questions = [
        "What is a linked list?",
        "What is the difference between a stack and a queue?",
        "Explain the TCP three-way handshake",
    ]
    for q in test_questions:
        print("\n" + "=" * 70)
        print("QUESTION:", q)
        for i, h in enumerate(retrieve(q, k=3), start=1):
            print(f"\n  #{i} [{h['filename']} | pages {h['page_start']}-{h['page_end']} | "
                  f"vector {h['score']} | rerank {h.get('rerank_score', '-')}]")
            print("  " + h["text"][:250] + "...")