import json
import random
import re
import time
from pathlib import Path

from answer import _get_client, _model_list, ask_llm, build_context
from pipeline import smart_retrieve
from testset import ANSWERABLE, is_rag_refusal
from verify import verify_answer

random.seed(7)  # same planted sentences' citation positions every run

PLANT_PROMPT = """You are helping test a fact-checker. Given a question and context passages, write ONE sentence
that sounds plausible to a student but is WRONG or is NOT stated in the passages (for example change a number,
reverse a relationship, swap a technical term, or add an unsupported detail).
Rules: one sentence only, under 30 words, plain text, no citation, no quotation marks.
Reply with only that sentence."""

FLAGGED = ("unsupported", "partial")


def make_false_sentence(question, context):
    client = _get_client()
    for model in _model_list():
        try:
            r = client.chat.completions.create(
                model=model,
                messages=[{"role": "system", "content": PLANT_PROMPT},
                          {"role": "user", "content": f"QUESTION: {question}\n\nCONTEXT PASSAGES:\n{context}"}],
                temperature=0.7,
            )
            text = r.choices[0].message.content.strip().strip('"')
            return re.sub(r"\[\d+\]", "", text).strip().rstrip(".").strip()
        except Exception as e:
            print(f"[plant] {model} failed: {str(e)[:100]}")
    return None


def plant(answer, sentence, cite_n):
    """Adds the false sentence (with a citation) to the end of the body, before any Analogy line."""
    lines = answer.rstrip().split("\n")
    analogy = lines.pop() if lines and lines[-1].strip().lower().startswith("analogy:") else None
    body = "\n".join(lines).rstrip()
    corrupted = f"{body} {sentence} [{cite_n}]."
    return corrupted + (f"\n\n{analogy}" if analogy else "")


def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())


def planted_verdict(verification, sentence):
    target = norm(sentence)
    for c in verification["claims"]:
        if target and (target in norm(c["text"]) or norm(c["text"]) in target):
            return c.get("verdict")
    return None


if __name__ == "__main__":
    start, rows = time.time(), []

    for q, subject, _, _ in ANSWERABLE:
        hits, _ = smart_retrieve(q, k=5, subject=subject)
        if not hits:
            continue
        context = build_context(hits)
        answer, _ = ask_llm(q, context)
        if is_rag_refusal(answer):
            print(f"  skipped (refused) | {q}")
            continue

        sentence = make_false_sentence(q, context)
        if not sentence:
            continue
        cite_n = random.randint(1, min(5, len(hits)))
        corrupted = plant(answer, sentence, cite_n)

        clean_v = verify_answer(answer, hits)
        bad_v = verify_answer(corrupted, hits)
        verdict = planted_verdict(bad_v, sentence)
        clean_flagged = any(c.get("verdict") in FLAGGED for c in clean_v["claims"])

        rows.append({"question": q, "planted_sentence": sentence, "planted_verdict": verdict,
                     "caught": verdict in FLAGGED, "caught_strict": verdict == "unsupported",
                     "clean_flagged": clean_flagged, "clean_confidence": clean_v["confidence"],
                     "corrupted_confidence": bad_v["confidence"]})
        print(f"  planted={str(verdict):12s} clean_flagged={clean_flagged!s:5} "
              f"conf {clean_v['confidence']} -> {bad_v['confidence']} | {q}")

    n = len(rows)
    pct = lambda x: round(100 * x / n)
    caught = sum(r["caught"] for r in rows)
    summary = {
        "answers_tested": n,
        "errors_caught_%": pct(caught),
        "errors_caught_as_unsupported_only_%": pct(sum(r["caught_strict"] for r in rows)),
        "false_alarms_on_clean_answers_%": pct(sum(r["clean_flagged"] for r in rows)),
        "errors_reaching_user_without_verifier_%": 100,
        "errors_reaching_user_with_verifier_%": 100 - pct(caught),
        "avg_confidence_clean": round(sum(r["clean_confidence"] or 0 for r in rows) / n),
        "avg_confidence_corrupted": round(sum(r["corrupted_confidence"] or 0 for r in rows) / n),
        "minutes": round((time.time() - start) / 60, 1),
    }

    print("\n" + "=" * 60)
    for k, v in summary.items():
        print(f"  {k}: {v}")

    out_dir = Path(__file__).parent.parent / "Eval"
    out_dir.mkdir(exist_ok=True)
    (out_dir / "results_exp2.json").write_text(json.dumps({"summary": summary, "rows": rows}, indent=2), encoding="utf-8")
    print(f"\nSaved to {out_dir / 'results_exp2.json'}")