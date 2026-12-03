import json
import random
import re
import time
from pathlib import Path

from answer import _get_client, _model_list, ask_llm, build_context
from pipeline import smart_retrieve
from testset import ANSWERABLE, is_rag_refusal
from verify import verify_answer

random.seed(11)

ALTER_PROMPT = """You are helping test a fact-checker. You get numbered CONTEXT PASSAGES and ONE sentence from an answer.
Rewrite the sentence so it becomes FALSE according to the passages by changing exactly ONE fact:
a number, a direction or comparison (larger/smaller, first/last, before/after), a technical term, or a condition.
Keep everything else word for word, including the citation marker such as [2].
The result must still read like a natural, plausible sentence.
Reply with only the modified sentence."""

FLAGGED = ("unsupported", "partial")
CITED = re.compile(r"\[\d+\]")


def pick_sentence(answer):
    """Chooses one cited factual sentence (never the Analogy line)."""
    options = []
    for line in answer.split("\n"):
        line = line.strip()
        if not line or line.lower().startswith("analogy:"):
            continue
        for s in re.split(r"(?<=[.!?])\s+", line):
            s = s.strip()
            if len(s) >= 40 and CITED.search(s):
                options.append(s)
    return random.choice(options) if options else None


def alter(sentence, context):
    client = _get_client()
    for model in _model_list():
        try:
            r = client.chat.completions.create(
                model=model,
                messages=[{"role": "system", "content": ALTER_PROMPT},
                          {"role": "user", "content": f"CONTEXT PASSAGES:\n{context}\n\nSENTENCE:\n{sentence}"}],
                temperature=0.7,
            )
            return r.choices[0].message.content.strip().strip('"')
        except Exception as e:
            print(f"[alter] {model} failed: {str(e)[:100]}")
    return None


def norm(s):
    return re.sub(r"[^a-z0-9]", "", CITED.sub("", s).lower())


def verdict_of(verification, sentence):
    target = norm(sentence)
    for c in verification["claims"]:
        text = norm(c["text"])
        if target and text and (target in text or text in target):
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
        original = pick_sentence(answer)
        if not original:
            print(f"  skipped (no cited sentence) | {q}")
            continue
        altered = alter(original, context)
        if not altered or norm(altered) == norm(original):
            print(f"  skipped (no change made) | {q}")
            continue

        corrupted = answer.replace(original, altered, 1)
        clean_v, bad_v = verify_answer(answer, hits), verify_answer(corrupted, hits)
        v_alt, v_orig = verdict_of(bad_v, altered), verdict_of(clean_v, original)
        rows.append({"question": q, "original": original, "altered": altered,
                     "altered_verdict": v_alt, "original_verdict": v_orig,
                     "caught": v_alt in FLAGGED, "caught_strict": v_alt == "unsupported",
                     "original_flagged": v_orig in FLAGGED})
        print(f"  altered={str(v_alt):12s} original={str(v_orig):12s} | {q}")

    n = len(rows)
    pct = lambda x: round(100 * x / n)
    summary = {
        "answers_tested": n,
        "subtle_errors_caught_%": pct(sum(r["caught"] for r in rows)),
        "caught_as_unsupported_%": pct(sum(r["caught_strict"] for r in rows)),
        "missed_(judged_supported)_%": pct(sum(r["altered_verdict"] == "supported" for r in rows)),
        "original_true_sentence_wrongly_flagged_%": pct(sum(r["original_flagged"] for r in rows)),
        "minutes": round((time.time() - start) / 60, 1),
    }

    print("\n" + "=" * 60)
    for k, v in summary.items():
        print(f"  {k}: {v}")

    out_dir = Path(__file__).parent.parent / "Eval"
    out_dir.mkdir(exist_ok=True)
    (out_dir / "results_exp2b.json").write_text(json.dumps({"summary": summary, "rows": rows}, indent=2), encoding="utf-8")
    print(f"\nSaved to {out_dir / 'results_exp2b.json'}")

    print("\nMISSED EXAMPLES (read these yourself):")
    for r in [x for x in rows if x["altered_verdict"] == "supported"][:6]:
        print(f"\n  Q: {r['question']}\n  original: {r['original']}\n  altered:  {r['altered']}")