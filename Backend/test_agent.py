from agent import agentic_answer
from eval import ANSWERABLE

first_pass, final, revised, improved = [], [], 0, 0

for q, subject, _ in ANSWERABLE:
    r = agentic_answer(q, subject=subject)
    h = r["history"]
    if not h or h[0] is None:
        print(f"  skipped (refused) | {q}")
        continue
    first_pass.append(h[0])
    final_conf = r["verification"]["confidence"]
    final.append(final_conf)
    if len(h) > 1:
        revised += 1
        improved += final_conf > h[0]
    print(f"  first={h[0]:>3}  final={final_conf:>3}  rounds={len(h) - 1}  history={h} | {q}")

print("\n" + "=" * 60)
print(f"Questions scored:               {len(first_pass)}")
print(f"Average confidence, first pass: {sum(first_pass) / len(first_pass):.0f}")
print(f"Average confidence, final:      {sum(final) / len(final):.0f}")
print(f"Answers that needed a rewrite:  {revised}")
print(f"Rewrites that improved score:   {improved}")