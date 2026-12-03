"""Strict four-track orchestration contract for the StudyMind API.

The existing answer and verification fields remain available for the UI.  This
module provides the machine-readable contract used by integrations and tests.
"""

import re
from typing import Any


REFUSAL = "I couldn't find this in your study material."
_CITATION = re.compile(r"\[(\d+)\]")


def infer_intent(question: str) -> str:
    lowered = question.lower()
    if any(word in lowered for word in ("how do i", "how to", "steps", "procedure", "algorithm")):
        return "PROCEDURAL_STEPS"
    if any(word in lowered for word in ("what is", "define", "meaning", "explain", "difference")):
        return "CONCEPT_EXPLANATION"
    return "FACTUAL_LOOKUP"


def orchestration_track(question: str, hits: list[dict[str, Any]],
                        expanded_queries: list[str] | None = None) -> dict[str, Any]:
    """Build Track 1 output, expanding only when the reranker is below 3.0."""
    queries = [question]
    best_score = hits[0].get("rerank_score") if hits else None
    if expanded_queries and (best_score is None or best_score < 3.0):
        queries.extend(q for q in expanded_queries if q and q not in queries)
    return {
        "optimized_search_queries": queries,
        "student_intent": infer_intent(question),
    }


def retrieval_track(hits: list[dict[str, Any]]) -> dict[str, Any]:
    """Map internal hits to the Track 2 schema without leaking extra fields."""
    return {
        "retrieved_chunks": [
            {
                "chunk_id": hit["chunk_id"],
                "page_number": int(hit["page_start"]),
                "text_content": hit["text"],
                "is_neighbor_extension": bool(hit.get("neighbor", False)),
            }
            for hit in hits
        ]
    }


def synthesis_track(answer: str, hits: list[dict[str, Any]]) -> dict[str, Any]:
    """Convert the compatible answer text into the Track 3 schema."""
    if answer.strip() == REFUSAL:
        return {"is_answerable": False, "draft_sentences": [], "educational_analogy": None}

    drafts = []
    analogy = None
    for line in answer.splitlines():
        line = line.strip()
        if not line:
            continue
        if line.lower().startswith("analogy:"):
            analogy = line[len("analogy:"):].strip() or None
            continue
        for sentence in re.split(r"(?<=[.!?])\s+", line):
            sentence = sentence.strip()
            if len(sentence) < 2:
                continue
            citations = [int(value) for value in _CITATION.findall(sentence)]
            chunk_ids = [
                hits[number - 1]["chunk_id"]
                for number in citations
                if 1 <= number <= len(hits)
            ]
            drafts.append({
                "index": len(drafts) + 1,
                "text": _CITATION.sub("", sentence).strip(),
                "citation_source_chunk_ids": chunk_ids,
            })
    return {
        "is_answerable": bool(drafts) and all(
            draft["citation_source_chunk_ids"] for draft in drafts
        ),
        "draft_sentences": drafts,
        "educational_analogy": analogy,
    }


def verification_track(verification: dict[str, Any],
                       synthesis: dict[str, Any]) -> dict[str, Any]:
    """Map the legacy verifier result to strict dual-axis statuses."""
    evaluated = []
    for claim in verification.get("claims", []):
        if claim.get("illustration"):
            continue
        verdict = claim.get("verdict")
        status = {
            "supported": "VERIFIED",
            "partial": "PARTIAL",
            "unsupported": "UNSUPPORTED",
        }.get(verdict, "UNSUPPORTED")
        evaluated.append({
            "sentence_index": int(claim.get("id", len(evaluated) + 1)),
            "verification_status": status,
            "error_details": None if status == "VERIFIED" else claim.get("reason", ""),
        })

    total = len(evaluated)
    verified = sum(item["verification_status"] == "VERIFIED" for item in evaluated)
    completeness = 100 if synthesis["is_answerable"] and total and verified == total else 0
    faithfulness = round(100 * verified / total) if total else 0
    passed = bool(synthesis["is_answerable"] and total and verified == total)
    return {
        "verification_passed": passed,
        "faithfulness_score": faithfulness,
        "completeness_score": completeness,
        "evaluated_sentences": evaluated,
    }


def build_tracks(question: str, hits: list[dict[str, Any]],
                 answer: str, verification: dict[str, Any],
                 expanded_queries: list[str] | None = None) -> dict[str, Any]:
    """Build all four tracks from the existing pipeline's observable results."""
    orchestration = orchestration_track(question, hits, expanded_queries)
    synthesis = synthesis_track(answer, hits)
    return {
        "track_1": orchestration,
        "track_2": retrieval_track(hits),
        "track_3": synthesis,
        "track_4": verification_track(verification, synthesis),
    }


def warning_for_tracks(tracks: dict[str, Any]) -> dict[str, Any] | None:
    """Return a UI-safe warning whenever the factual ceiling is breached."""
    flagged = [
        item for item in tracks["track_4"]["evaluated_sentences"]
        if item["verification_status"] in {"PARTIAL", "UNSUPPORTED"}
    ]
    if not flagged:
        return None
    return {
        "level": "warning",
        "message": "Some drafted statements are not fully supported by the study material.",
        "discrepancies": [
            {
                "sentence_index": item["sentence_index"],
                "status": item["verification_status"],
                "details": item["error_details"],
            }
            for item in flagged
        ],
    }
