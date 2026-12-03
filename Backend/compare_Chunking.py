import json
import time
from pathlib import Path

from answer import ask_llm, build_context
from eval import ANSWERABLE, OUT_OF_SCOPE, REFUSAL
from retrieve import retrieve
from verify import verify_answer

CLEAN_ENDINGS = ".!?:)"


def run_mode(mode):
    print("\n" + "#" * 70)
    print("CHUNKING MODE:", mode)
    start = time.time()
    rows = []

    for q, subject, keywords in ANSWERABLE:
        hits = retrieve(q, k=5, subject=subject, mode=mode)
        text_all = " ".join(h["text"].lower() for h in hits)
        any_hit = any(k in text_all for k in keywords)
        top1_hit = any(k in hits[0]["text"].lower() for k in keywords) if hits else False
        clean_share = sum(h["text"].rstrip()[-1] in CLEAN_ENDINGS for h in hits) / len(hits) if hits else 0

        answer, model = ask_llm(q, build_context(hits))
        refused = REFUSAL in answer.lower()
        ver = verify_answer(answer, hits) if model and not refused else None
        conf = ver["confidence"] if ver else None

        rows.append({"question": q, "any_hit": any_hit, "top1_hit": top1_hit, "clean_share": clean_share,
                     "answered": not refused, "confidence": conf, "answer": answer})
        print(f"  any_hit={any_hit!s:5} top1={top1_hit!s:5} clean={clean_share:.0%} "
              f"answered={not refused!s:5} conf={conf} | {q}")

    oos_refused = 0
    for q in OUT_OF_SCOPE:
        hits = retrieve(q, k=5, mode=mode)
        answer, _ = ask_llm(q, build_context(hits))
        refused = REFUSAL in answer.lower()
        oos_refused += refused
        print(f"  refused={refused!s:5} | {q}")

    confs = [r["confidence"] for r in rows if r["confidence"] is not None]
    n = len(rows)
    summary = {
        "any_keyword_hit_in_top5_%": round(100 * sum(r["any_hit"] for r in rows) / n),
        "keyword_in_top1_%": round(100 * sum(r["top1_hit"] for r in rows) / n),
        "chunks_with_clean_ending_%": round(100 * sum(r["clean_share"] for r in rows) / n),
        "answer_rate_%": round(100 * sum(r["answered"] for r in rows) / n),
        "avg_verifier_confidence": round(sum(confs) / len(confs)) if confs else None,
        "high_confidence_share_%": round(100 * sum(c >= 85 for c in confs) / len(confs)) if confs else None,
        "correct_refusal_rate_%": round(100 * oos_refused / len(OUT_OF_SCOPE)),
        "minutes": round((time.time() - start) / 60, 1),
    }
    return summary, rows


if __name__ == "__main__":
    fixed_summary, fixed_rows = run_mode("fixed")
    sent_summary, sent_rows = run_mode("sentence")

    print("\n" + "=" * 70)
    print(f"{'METRIC':34s}{'FIXED':>12s}{'SENTENCE':>12s}")
    for key in fixed_summary:
        print(f"{key:34s}{str(fixed_summary[key]):>12s}{str(sent_summary[key]):>12s}")

    out_dir = Path(__file__).parent.parent / "Eval"
    out_dir.mkdir(exist_ok=True)
    (out_dir / "results_chunking.json").write_text(
        json.dumps({"fixed": {"summary": fixed_summary, "rows": fixed_rows},
                    "sentence": {"summary": sent_summary, "rows": sent_rows}}, indent=2),
        encoding="utf-8",
    )
    print(f"\nFull results saved to {out_dir / 'results_chunking.json'}")