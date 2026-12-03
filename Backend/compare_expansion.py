import time

from answer import ask_llm, build_context
from completeness_eval import CHECKS, missing_groups
from eval import OUT_OF_SCOPE
from final_check import HELD_OUT
from pipeline import smart_retrieve

REFUSAL = "couldn't find this in your study material"


def run(question, subject, expand):
    t = time.time()
    hits, expanded = smart_retrieve(question, k=5, subject=subject, expand=expand, neighbors=True, junk_filter=True)
    answer, _ = ask_llm(question, build_context(hits))
    return answer, REFUSAL in answer.lower(), expanded, time.time() - t


def evaluate(expand):
    label = "expansion ON " if expand else "expansion OFF"
    print("\n" + "#" * 70)
    print("RUN:", label)
    passed, expanded_count, secs = 0, 0, []

    print("\n  completeness questions:")
    for q, subject, groups in CHECKS:
        answer, refused, expanded, s = run(q, subject, expand)
        missing = [g[0] for g in missing_groups(answer, groups)]
        ok = not missing and not refused
        passed += ok
        expanded_count += expanded
        secs.append(s)
        status = "PASS" if ok else ("REFUSED" if refused else f"MISSING {missing}")
        print(f"    {status:30s} expanded={expanded!s:5} | {q}")

    print("\n  held-out questions:")
    held_passed = 0
    for q, subject, groups in HELD_OUT:
        answer, refused, expanded, s = run(q, subject, expand)
        missing = [g[0] for g in missing_groups(answer, groups)]
        ok = not missing and not refused
        held_passed += ok
        expanded_count += expanded
        secs.append(s)
        status = "PASS" if ok else ("REFUSED" if refused else f"MISSING {missing}")
        print(f"    {status:30s} expanded={expanded!s:5} | {q}")

    print("\n  out-of-scope questions (should refuse):")
    refused_oos = 0
    for q in OUT_OF_SCOPE:
        answer, refused, expanded, s = run(q, None, expand)
        refused_oos += refused
        expanded_count += expanded
        secs.append(s)
        print(f"    refused={refused!s:5} expanded={expanded!s:5} | {q}")

    return {"completeness": f"{passed}/{len(CHECKS)}", "held_out": f"{held_passed}/{len(HELD_OUT)}",
            "out_of_scope_refused": f"{refused_oos}/{len(OUT_OF_SCOPE)}",
            "questions_that_used_expansion": expanded_count,
            "avg_secs": round(sum(secs) / len(secs), 1)}


if __name__ == "__main__":
    off = evaluate(False)
    on = evaluate(True)
    print("\n" + "=" * 70)
    print(f"{'METRIC':34s}{'EXPANSION OFF':>16s}{'EXPANSION ON':>16s}")
    for key in off:
        print(f"{key:34s}{str(off[key]):>16s}{str(on[key]):>16s}")