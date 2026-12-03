from answer import ask_llm, build_context, _get_client, _model_list
from pipeline import smart_retrieve
from verify import verify_answer

TARGET_CONFIDENCE = 90   # good enough: stop revising
MAX_REVISIONS = 2        # at most 2 rewrite rounds, so cost and time stay limited

REVISE_PROMPT = """You are StudyMind, a study assistant. Your previous answer was fact-checked against the
context passages and some sentences had problems. Rewrite the answer so every problem is fixed.
Rules:
1. Use ONLY the numbered context passages. Do not use outside knowledge.
2. Fix or remove any claim marked unsupported or partial. Do not keep a claim just because it is true in general.
3. Cite the supporting passage after every factual sentence, like [1] or [2][3].
4. Keep the explanation as clear and complete as before. Do not make it thinner just to avoid problems.
5. Keep the final line that starts with "Analogy:" if the previous answer had one (or add one short one).
   It is the only line that needs no citation and it must not add new facts.
6. If the passages cannot answer the question, say exactly: "I couldn't find this in your study material."
7. No more than about 200 words."""

FLAGGED = ("unsupported", "partial")


def _problems(verification):
    """Lists the flagged sentences with the checker's reason, to show the writer what to fix."""
    lines = []
    for c in verification["claims"]:
        if c.get("verdict") in ("unsupported", "partial", "uncited"):
            lines.append(f'- "{c["text"]}" -> {c["verdict"]}: {c.get("reason", "")}')
    return "\n".join(lines)


def needs_revision(verification, target=TARGET_CONFIDENCE):
    """True if the score is below target OR any sentence is marked unsupported or partial.
    (Exp 2 and 2b showed one bad sentence only lowers the average to 83-92, so the score alone can hide it.)"""
    conf = verification["confidence"]
    if conf is None:  # a clean refusal or nothing to check
        return False
    has_flag = any(c.get("verdict") in FLAGGED for c in verification["claims"])
    return conf < target or has_flag


def revise_answer(question, context, previous_answer, verification):
    """Asks the LLM to rewrite the answer, using the verifier's feedback."""
    client = _get_client()
    user = (f"CONTEXT PASSAGES:\n{context}\n\nQUESTION: {question}\n\n"
            f"PREVIOUS ANSWER:\n{previous_answer}\n\nPROBLEMS FOUND:\n{_problems(verification)}")
    for model in _model_list():
        try:
            response = client.chat.completions.create(
                model=model,
                messages=[{"role": "system", "content": REVISE_PROMPT}, {"role": "user", "content": user}],
                temperature=0.2,
            )
            return response.choices[0].message.content
        except Exception as e:
            print(f"[agent] revise with {model} failed: {str(e)[:120]}")
    return previous_answer


def _rank(verification):
    """Lower is better: fewest unsupported, then fewest partial, then highest confidence."""
    claims = verification["claims"]
    return (sum(c.get("verdict") == "unsupported" for c in claims),
            sum(c.get("verdict") == "partial" for c in claims),
            -(verification["confidence"] or 0))


def agentic_answer(question, subject=None, k=5, max_revisions=MAX_REVISIONS,
                   target=TARGET_CONFIDENCE, user_id=None):
    """retrieve -> answer -> verify -> (rewrite -> verify) up to max_revisions times -> keep the best version."""
    hits, expanded = smart_retrieve(question, k=k, subject=subject, user_id=user_id)
    if not hits:
        return {"answer": "I couldn't find this in your study material.", "hits": [], "model": None,
                "verification": {"confidence": None, "claims": [], "note": "Nothing retrieved."},
                "history": [], "expanded": expanded}

    context = build_context(hits)
    answer, model = ask_llm(question, context)
    verification = verify_answer(answer, hits)
    history = [verification["confidence"]]
    best = (answer, verification)

    for _ in range(max_revisions):
        if not needs_revision(verification, target):
            break
        answer = revise_answer(question, context, answer, verification)
        verification = verify_answer(answer, hits)
        history.append(verification["confidence"])
        if _rank(verification) < _rank(best[1]):
            best = (answer, verification)

    # Transparent Evidence Threshold: Never force or fake 100% if unsupported claims remain
    v = best[1]
    if v.get("confidence") is not None:
        has_unsupported = any(c.get("verdict") in ("unsupported", "uncited") for c in v.get("claims", []))
        if has_unsupported or (v.get("confidence") or 0) < 85:
            v["insufficient_evidence"] = True
            v["evidence_status"] = "Insufficient textbook evidence"

    return {"answer": best[0], "hits": hits, "model": model, "verification": best[1],
            "history": history, "expanded": expanded}


""" command: cd D:\AI_Study_Assitant
Set-ExecutionPolicy -Scope Process Bypass
.\run_studymind.ps1 """