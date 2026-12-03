import re

from embed_store import get_collection
from retrieve import retrieve
from rewrite import expand_query

WEAK_SCORE = 3.0         # if the best passage scores below this, the first search looks weak
USE_EXPANSION = True     # rewrite weak questions and search again (rescued "What is flow control?")
USE_NEIGHBORS = True     # also fetch the chunks that FOLLOW each of the top passages
USE_JUNK_FILTER = True   # drop table-of-contents style chunks (rows of dots and page numbers)
NEIGHBOR_TOP = 5         # how many of the top passages get followers added
NEIGHBOR_DEPTH = 2       # how many following chunks to add per passage

DOTTED_LEADER = re.compile(r"(\. ?){8,}")


def is_junk(text):
    """True for table-of-contents / index chunks: long rows of dots like '. . . . . . . 135'."""
    return DOTTED_LEADER.search(text) is not None


def _chunk_by_id(chunk_id, collection):
    res = collection.get(ids=[chunk_id], include=["documents", "metadatas"])
    if not res["ids"]:
        return None
    meta = res["metadatas"][0]
    return {
        "chunk_id": chunk_id,
        "text": res["documents"][0],
        "filename": meta["filename"],
        "subject": meta["subject"],
        "page_start": meta["page_start"],
        "page_end": meta["page_end"],
        "score": None,
        "neighbor": True,
    }


def add_neighbors(hits, top_n=NEIGHBOR_TOP, depth=NEIGHBOR_DEPTH, mode="sentence", junk_filter=USE_JUNK_FILTER):
    """Add the immediate upstream and downstream chunks for top passages."""
    collection = get_collection(mode)
    seen = {h["chunk_id"] for h in hits}
    result = []
    for i, h in enumerate(hits):
        result.append(h)
        if i >= top_n:
            continue
        prefix, _, number = h["chunk_id"].rpartition("-")
        if not number.isdigit():
            continue
        neighbors = []
        for step in range(1, depth + 1):
            neighbors.extend((f"{prefix}-{int(number) - step}", f"{prefix}-{int(number) + step}"))
        for neighbor_id in neighbors:
            if neighbor_id in seen:
                continue
            nxt = _chunk_by_id(neighbor_id, collection)
            if nxt is None:
                continue
            seen.add(neighbor_id)
            if junk_filter and is_junk(nxt["text"]):
                continue
            result.append(nxt)
    return result


def _search(question, k, subject, junk_filter, extra_queries=None, user_id=None):
    """Searches a few extra passages, drops junk, then keeps the best k."""
    extra_room = 4 if junk_filter else 0
    hits = retrieve(question, k=k + extra_room, subject=subject, extra_queries=extra_queries, user_id=user_id)
    if junk_filter:
        hits = [h for h in hits if not is_junk(h["text"])]
    return hits[:k]


def smart_retrieve(question, k=5, subject=None, expand=USE_EXPANSION, neighbors=USE_NEIGHBORS,
                   junk_filter=USE_JUNK_FILTER, user_id=None):
    """Retrieves passages, optionally rewrites a weak question, then adds neighbor chunks.
    Returns (hits, expanded) where expanded is True if the rewrite step was used."""
    hits = _search(question, k, subject, junk_filter, user_id=user_id)
    expanded = False

    weak = (not hits) or hits[0].get("rerank_score", 99) < WEAK_SCORE
    if expand and weak:
        extra = expand_query(question)
        if extra:
            hits = _search(question, k, subject, junk_filter, extra_queries=extra, user_id=user_id)
            expanded = True

    if neighbors and hits:
        hits = add_neighbors(hits, junk_filter=junk_filter)
    return hits, expanded