import json
import re

from answer import _get_client, _model_list, build_context
from retrieve import retrieve

VERIFIER_PROMPT = """You are a strict fact-checker for a study assistant.
You get numbered CONTEXT PASSAGES and a list of CLAIMS. Each claim cites one or more passages.
For each claim, judge ONLY whether the cited passages support it:
- "supported": the cited passages clearly state or directly imply the claim.
- "partial": the passages support part of the claim, or only loosely.
- "unsupported": the cited passages do not say this (even if the claim is true in general).
Do not use outside knowledge. Reply with JSON only, in exactly this shape:
{"results": [{"id": 1, "verdict": "supported", "reason": "one short sentence"}]}"""

CITATION = re.compile(r"\[(\d+)\]")
SCORES = {"supported": 1.0, "partial": 0.5, "unsupported": 0.0, "uncited": 0.5}
REFUSAL_START = "i couldn't find this in your study material"


def is_refusal(answer):
    """True only for a real refusal: it STARTS with the refusal sentence and is short.
    A refusal followed by a paragraph of claims is NOT a clean refusal, so its claims still get checked."""
    text = answer.strip().lower().replace("\u2019", "'")
    return text.startswith(REFUSAL_START) and len(text.split()) <= 25


def split_claims(answer):
    """Cuts the answer into sentences and notes which passages each one cites, like [1] or [2][3].
    A line starting with 'Analogy:' is kept whole and marked as an illustration (it is not scored)."""
    claims = []
    for line in answer.split("\n"):
        line = line.strip()
        if not line:
            continue
        if line.lower().startswith("analogy:"):
            claims.append({"id": len(claims) + 1, "text": line, "cites": [], "illustration": True})
            continue
        for s in re.split(r"(?<=[.!?])\s+", line):
            s = s.strip()
            if len(s) < 15:
                continue
            cites = sorted({int(n) for n in CITATION.findall(s)})
            clean = CITATION.sub("", s)
            clean = re.sub(r"\s+([,.;:])", r"\1", clean)   # fix "word ," left behind by removed citations
            clean = re.sub(r"\s{2,}", " ", clean).strip()
            claims.append({"id": len(claims) + 1, "text": clean, "cites": cites})
    return claims


def _parse_json(text):
    """Reads the LLM's JSON reply, even if it wrapped it in ```json fences."""
    text = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.MULTILINE).strip()
    return json.loads(text)


def _ask_judge(prompt):
    """Sends the checking prompt to DeepSeek and returns the parsed JSON, or None if it fails."""
    client = _get_client()
    for model in _model_list():
        for use_json_mode in (True, False):
            try:
                kwargs = {"response_format": {"type": "json_object"}} if use_json_mode else {}
                response = client.chat.completions.create(
                    model=model,
                    messages=[
                        {"role": "system", "content": VERIFIER_PROMPT},
                        {"role": "user", "content": prompt},
                    ],
                    temperature=0,  # the judge should be consistent, not creative
                    **kwargs,
                )
                return _parse_json(response.choices[0].message.content)
            except Exception as e:
                print(f"[verify] {model} (json_mode={use_json_mode}) failed: {str(e)[:120]}")
    return None


def verify_answer(answer, hits):
    """Checks every sentence of the answer.
    Cited sentences are judged against their cited passages.
    Uncited sentences are flagged and count as half-trusted.
    An 'Analogy:' line is shown as an illustration and is not scored.
    Returns {"confidence": 0-100 or None, "claims": [...], "note": str}."""
    if is_refusal(answer):
        return {"confidence": None, "claims": [], "note": "Refusal: nothing to verify."}

    claims = split_claims(answer)
    for c in claims:
        if c.get("illustration"):
            c["verdict"], c["reason"] = "illustration", "Analogy to aid understanding, not a claim from your books."
        elif not c["cites"]:
            c["verdict"], c["reason"] = "uncited", "This sentence has no citation."

    checkable = [c for c in claims if not c.get("illustration")]
    if not checkable:
        return {"confidence": None, "claims": claims, "note": "No checkable sentences."}

    cited = [c for c in checkable if c["cites"]]
    if cited:
        claim_block = "\n".join(f'{c["id"]}. {c["text"]} (cites: {c["cites"]})' for c in cited)
        prompt = f"CONTEXT PASSAGES:\n{build_context(hits)}\n\nCLAIMS:\n{claim_block}"
        data = _ask_judge(prompt)
        if not data or "results" not in data:
            return {"confidence": None, "claims": claims, "note": "Verifier could not run."}

        verdicts = {int(r["id"]): r for r in data["results"] if "id" in r}
        for c in cited:
            r = verdicts.get(c["id"], {})
            verdict = r.get("verdict", "unsupported")
            if verdict not in ("supported", "partial", "unsupported"):
                verdict = "unsupported"
            c["verdict"], c["reason"] = verdict, r.get("reason", "")

    total = sum(SCORES[c["verdict"]] for c in checkable)
    uncited = len(checkable) - len(cited)
    confidence = round(100 * total / len(checkable))

    # Evidence threshold logic:
    # If any claim cannot be verified against the textbook, or confidence is below 85%,
    # flag it explicitly as "Insufficient textbook evidence" rather than forcing/assuming 100%.
    unsupported_claims = [c for c in checkable if c.get("verdict") in ("unsupported", "uncited")]
    has_insufficient_evidence = len(unsupported_claims) > 0 or confidence < 85

    return {
        "confidence": confidence,
        "claims": claims,
        "note": f"{len(cited)} cited and {uncited} uncited sentences checked.",
        "insufficient_evidence": has_insufficient_evidence,
        "evidence_status": "Insufficient textbook evidence" if has_insufficient_evidence else "Verified by Textbook",
        "unsupported_count": len(unsupported_claims),
    }


def print_result(result):
    print(f"\nCONFIDENCE: {result['confidence']}  ({result['note']})")
    for c in result["claims"]:
        print(f"  [{c['verdict'].upper():12s}] {c['text'][:90]}")
        if c.get("reason"):
            print(f"                  -> {c['reason']}")


# Sanity check: (1) real answers from your books, (2) a planted-error test, (3) a half-refusal
if __name__ == "__main__":
    from answer import ask_llm

    for q in ["What is a stack?", "What is the time complexity of merge sort?"]:
        print("\n" + "=" * 70)
        print("QUESTION:", q)
        hits = retrieve(q, k=5)
        answer, model = ask_llm(q, build_context(hits))
        print("\nANSWER:\n" + answer)
        print_result(verify_answer(answer, hits))

    # The teacher must catch deliberate mistakes. Sentence 1 is FALSE, sentence 2 is true,
    # sentence 3 is true in general but is NOT stated in the cited passage.
    print("\n" + "=" * 70)
    print("PLANTED-ERROR TEST (expect: UNSUPPORTED, SUPPORTED, UNSUPPORTED or PARTIAL)")
    hits = retrieve("What is a stack?", k=5)
    fake_answer = (
        "A stack removes the oldest element first, exactly like a queue [1]. "
        "A stack follows the Last-In, First-Out principle [2]. "
        "Stacks are always implemented using a binary search tree [3]."
    )
    print("\nFAKE ANSWER:\n" + fake_answer)
    print_result(verify_answer(fake_answer, hits))

    # A refusal that keeps talking must still get its claims checked
    print("\n" + "=" * 70)
    print("HALF-REFUSAL TEST (expect: the claims after the refusal sentence get checked, not skipped)")
    half = ("I couldn't find this in your study material. "
            "The passages only say that flow control is a kind of congestion control used in ATM networks [1].")
    print_result(verify_answer(half, hits))
    print("\nCLEAN REFUSAL TEST (expect: nothing to verify)")
    print_result(verify_answer("I couldn't find this in your study material.", hits))