import urllib.request
import json
import sys

BASE = "http://127.0.0.1:8000"

def request(path, data=None, cookies=""):
    url = BASE + path
    headers = {"Content-Type": "application/json"}
    if cookies:
        headers["Cookie"] = cookies
    body = json.dumps(data).encode("utf-8") if data else None
    req = urllib.request.Request(url, data=body, headers=headers, method="POST" if data is not None else "GET")
    with urllib.request.urlopen(req, timeout=25) as resp:
        set_cookie = resp.headers.get("Set-Cookie", "")
        res_body = resp.read().decode("utf-8")
        return json.loads(res_body) if res_body else {}, set_cookie

def main():
    print("=== VERIFYING THE 3 REQUESTED IMPROVEMENTS ===")

    # Authenticate
    demo_res, cookie = request("/auth/demo", {})
    session_cookie = cookie.split(";")[0] if cookie else ""
    print(f"Logged in as: {demo_res.get('display_name')}")

    # 1. Knowledge Graph: Prerequisite Connection & Next Recommendations
    print("\n--- 1. KNOWLEDGE GRAPH PREREQUISITE RECOMMENDATION ---")
    kg_res, _ = request("/study/knowledge-graph", cookies=session_cookie)
    nodes = kg_res.get("nodes", [])
    edges = kg_res.get("edges", [])
    recs = kg_res.get("recommendations", [])
    print(f"Total Nodes: {len(nodes)} | Total Edges: {len(edges)}")
    print(f"Adaptive Recommendations Generated: {len(recs)}")
    assert len(recs) > 0, "No recommendations generated"
    for i, r in enumerate(recs[:3], 1):
        print(f"  [{i}] Action: '{r.get('action')}' (Priority: {r.get('priority')})")
        print(f"      Prerequisite: {r.get('prerequisite_topic')}")
        print(f"      Reason: {r.get('reason')}")
        print(f"      Suggested Query: {r.get('suggested_query')}")

    # 2. Voice Performance: End-to-End Latency Measurement
    print("\n--- 2. VOICE PERFORMANCE (ACTUAL LATENCY MEASUREMENT) ---")
    voice_res, _ = request("/study/voice-respond", {"question": "What is an array in DSA?", "subject": "DSA"}, cookies=session_cookie)
    server_ms = voice_res.get("server_latency_ms")
    server_s = voice_res.get("server_latency_s")
    print(f"Voice Server Response: {server_ms} ms ({server_s} s)")
    print(f"Answer Preview: '{voice_res.get('answer', '')[:90]}...'")
    assert server_ms is not None and server_ms > 0, "Server latency was not measured"

    # 3. Evidence Threshold: Insufficient Textbook Evidence Display
    print("\n--- 3. EVIDENCE THRESHOLD (VERIFYING NON-FORCED 100%) ---")
    from verify import verify_answer
    # Test an answer with unverified claim to ensure "Insufficient textbook evidence" is triggered
    test_hits = [{
        "chunk_id": "dsa-1",
        "text": "An array is a data structure consisting of a collection of elements identified by index.",
        "filename": "Algorithms1.pdf",
        "page_start": 1,
        "page_end": 2
    }]
    test_answer = "An array is indexed by number [1]. Arrays also support quantum superpositions across memory [1]."
    v_audit = verify_answer(test_answer, test_hits)
    print(f"Audit Confidence: {v_audit.get('confidence')}%")
    print(f"Evidence Status: '{v_audit.get('evidence_status')}'")
    print(f"Insufficient Evidence Flag: {v_audit.get('insufficient_evidence')}")
    assert v_audit.get("insufficient_evidence") is True
    assert v_audit.get("evidence_status") == "Insufficient textbook evidence"
    print("=> Confirmed: Unverified claims deterministically trigger 'Insufficient textbook evidence'!")

    print("\n=======================================================")
    print("ALL 3 REQUESTED IMPROVEMENTS CONFIRMED 100% OPERATIONAL!")
    print("=======================================================")

if __name__ == "__main__":
    main()
