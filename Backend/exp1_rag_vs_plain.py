import json
import time
from pathlib import Path

from answer import _get_client, _model_list, ask_llm, build_context
from pipeline import smart_retrieve
from testset import ANSWERABLE, TRICK, is_plain_decline, is_rag_refusal, missing_groups

PLAIN_PROMPT = "You are a helpful study assistant. Answer the question concisely, in under 200 words."


def ask_plain(question):
    """Baseline: the same LLM with NO retrieval and NO study material."""
    client = _get_client()
    for model in _model_list():
        try:
            r = client.chat.completions.create(
                model=model,
                messages=[{"role": "system", "content": PLAIN_PROMPT}, {"role": "user", "content": question}],
                temperature=0.2,
            )
            return r.choices[0].message.content
        except Exception as e:
            print(f"[plain] {model} failed: {str(e)[:100]}")
    return ""


def ask_rag(question, subject):
    hits, _ = smart_retrieve(question, k=5, subject=subject)
    if not hits:
        return "I couldn't find this in your study material."
    answer, _ = ask_llm(question, build_context(hits))
    return answer


if __name__ == "__main__":
    start, rows = time.time(), []

    print("ANSWERABLE QUESTIONS (correct = contains all key facts)\n")
    for q, subject, reference, groups in ANSWERABLE:
        plain, rag = ask_plain(q), ask_rag(q, subject)
        p_ok = not missing_groups(plain, groups)
        r_ok = not missing_groups(rag, groups) and not is_rag_refusal(rag)
        rows.append({"type": "answerable", "question": q, "reference": reference,
                     "plain": plain, "plain_correct": p_ok, "rag": rag, "rag_correct": r_ok})
        print(f"  plain={'OK ' if p_ok else 'MISS'}  rag={'OK ' if r_ok else 'MISS'} | {q}")

    print("\nTRICK QUESTIONS (study material has no answer; correct = decline)\n")
    for q in TRICK:
        plain, rag = ask_plain(q), ask_rag(q, None)
        p_ok, r_ok = is_plain_decline(plain), is_rag_refusal(rag)
        rows.append({"type": "trick", "question": q, "plain": plain, "plain_declined": p_ok,
                     "rag": rag, "rag_declined": r_ok})
        print(f"  plain declined={p_ok!s:5}  rag declined={r_ok!s:5} | {q}")

    ans = [r for r in rows if r["type"] == "answerable"]
    trick = [r for r in rows if r["type"] == "trick"]
    pct = lambda n, d: round(100 * n / d)
    summary = {
        "answerable_questions": len(ans),
        "plain_accuracy_%": pct(sum(r["plain_correct"] for r in ans), len(ans)),
        "rag_accuracy_%": pct(sum(r["rag_correct"] for r in ans), len(ans)),
        "trick_questions": len(trick),
        "plain_ungrounded_answers": sum(not r["plain_declined"] for r in trick),
        "rag_ungrounded_answers": sum(not r["rag_declined"] for r in trick),
        "plain_has_citations": "no (by design)",
        "minutes": round((time.time() - start) / 60, 1),
    }

    print("\n" + "=" * 60)
    for k, v in summary.items():
        print(f"  {k}: {v}")

    out_dir = Path(__file__).parent.parent / "Eval"
    out_dir.mkdir(exist_ok=True)
    (out_dir / "results_exp1.json").write_text(json.dumps({"summary": summary, "rows": rows}, indent=2), encoding="utf-8")
    print(f"\nSaved to {out_dir / 'results_exp1.json'}")