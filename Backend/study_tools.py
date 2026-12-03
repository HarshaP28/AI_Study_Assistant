"""Study tools module: Flashcards, Quizzes, Socratic Examiner, Raw-LLM Comparison, Knowledge Graph, Voice Agent, and Notes.

Uses verified study material context to ensure generated learning artifacts
are strictly grounded in the student's textbooks.
"""

import json
import logging
import os
import re
import time
from pathlib import Path
# pyrefly: ignore[missing-import]
from fastapi import APIRouter, HTTPException, Request
# pyrefly: ignore[missing-import]
from fastapi.responses import Response
# pyrefly: ignore[missing-import]
from pydantic import BaseModel, Field

from answer import _get_client, _model_list, build_context
from pipeline import smart_retrieve
from security import current_user
from database import get_conn, list_notes, save_note, delete_note

DATA_DIR = Path(__file__).resolve().parent.parent / "Data"

logger = logging.getLogger("studymind.study_tools")
router = APIRouter(prefix="/study", tags=["study_tools"])


class FlashcardRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=200)
    answer_text: str = Field(..., min_length=10)
    sources: list[dict] = Field(default_factory=list)


class QuizRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=200)
    answer_text: str = Field(..., min_length=10)
    sources: list[dict] = Field(default_factory=list)


class SummaryRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=200)
    answer_text: str = Field(..., min_length=10)
    sources: list[dict] = Field(default_factory=list)


class CompareRawRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=800)


class SocraticStartRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=200)
    subject: str | None = None


class SocraticEvaluateRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=200)
    question: str = Field(..., min_length=5)
    student_answer: str = Field(..., min_length=2)
    subject: str | None = None


class VoiceRespondRequest(BaseModel):
    question: str = Field(..., min_length=2)
    subject: str | None = None
    history: list[dict] = Field(default_factory=list)


class FormatNoteRequest(BaseModel):
    raw_speech: str = Field(..., min_length=2)
    subject: str | None = None


class NoteSaveRequest(BaseModel):
    id: int | None = None
    title: str = Field(default="Quick Study Note")
    subject: str | None = None
    content: str = Field(..., min_length=1)


def _clean_json(raw: str) -> dict:
    """Strips markdown code fences and parses JSON safely."""
    text = re.sub(r"^```(?:json)?|```$", "", raw.strip(), flags=re.MULTILINE).strip()
    return json.loads(text)


@router.post("/flashcards")
def generate_flashcards(req: FlashcardRequest, request: Request):
    """Generate 3 to 5 interactive study flashcards grounded in the verified answer."""
    _ = current_user(request)
    client = _get_client()

    prompt = f"""You are an expert tutor creating study flashcards for a college student.
Topic: {req.topic}
Verified Material:
{req.answer_text}

Generate 3 to 5 high-yield flashcards based ONLY on the verified material above.
Each flashcard must have a concise question/prompt on the front, and a clear, accurate explanation on the back, with a key takeaway.
Return ONLY valid JSON in this exact structure:
{{
  "flashcards": [
    {{
      "id": 1,
      "front": "Question or concept prompt",
      "back": "Direct, clear explanation",
      "key_takeaway": "Short 1-sentence summary"
    }}
  ]
}}"""

    for model in _model_list():
        try:
            resp = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": "You generate structured study flashcards in valid JSON format."},
                    {"role": "user", "content": prompt},
                ],
                temperature=0.3,
            )
            content = resp.choices[0].message.content
            parsed = _clean_json(content)
            if "flashcards" in parsed:
                return parsed
        except Exception as e:
            logger.warning("Flashcard generation failed with model %s: %s", model, e)
            continue

    return {
        "flashcards": [
            {
                "id": 1,
                "front": f"Core definition of {req.topic}",
                "back": req.answer_text[:180] + ("..." if len(req.answer_text) > 180 else ""),
                "key_takeaway": "Review cited passages in your textbook for complete derivation."
            }
        ]
    }


@router.post("/quiz")
def generate_quiz(req: QuizRequest, request: Request):
    """Generate a 3-question multiple-choice comprehension quiz based on the verified material."""
    _ = current_user(request)
    client = _get_client()

    prompt = f"""You are an exam designer creating a quick comprehension check for a student.
Topic: {req.topic}
Verified Material:
{req.answer_text}

Create 3 multiple-choice questions (A, B, C, D) testing key understanding.
Include the correct answer index (0 for A, 1 for B, 2 for C, 3 for D) and an explanation why it is correct based on the material.
Return ONLY valid JSON in this exact structure:
{{
  "questions": [
    {{
      "id": 1,
      "question": "Clear question testing the concept",
      "options": ["Option A text", "Option B text", "Option C text", "Option D text"],
      "correct_index": 0,
      "explanation": "Why this option is correct based on the textbook"
    }}
  ]
}}"""

    for model in _model_list():
        try:
            resp = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": "You create rigorous multiple choice practice quizzes in JSON format."},
                    {"role": "user", "content": prompt},
                ],
                temperature=0.2,
            )
            content = resp.choices[0].message.content
            parsed = _clean_json(content)
            if "questions" in parsed and len(parsed["questions"]) > 0:
                return parsed
        except Exception as e:
            logger.warning("Quiz generation failed with model %s: %s", model, e)
            continue

    return {
        "questions": [
            {
                "id": 1,
                "question": f"Which of the following best characterizes {req.topic} according to your study materials?",
                "options": [
                    req.answer_text[:100] + "...",
                    "It has no theoretical or practical relevance in computing.",
                    "It behaves randomly with non-deterministic time bounds.",
                    "None of the above"
                ],
                "correct_index": 0,
                "explanation": "Derived directly from your textbook notes."
            }
        ]
    }


@router.post("/summary")
def generate_summary(req: SummaryRequest, request: Request):
    """Generate a structured cheat-sheet summary with key points, formulas/definitions, and common pitfalls."""
    _ = current_user(request)
    client = _get_client()

    prompt = f"""You are an expert academic tutor summarizing a study session.
Topic: {req.topic}
Answer & Facts:
{req.answer_text}

Generate a concise, high-yield study sheet.
Return ONLY valid JSON in this exact format:
{{
  "title": "{req.topic}",
  "key_takeaways": [
    "First crucial fact",
    "Second crucial fact",
    "Third crucial fact"
  ],
  "common_pitfalls": [
    "Common misconception or error to avoid in exams"
  ],
  "quick_review_prompt": "A 1-sentence self-test question for the student"
}}"""

    for model in _model_list():
        try:
            resp = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": "You create structured study cheat-sheets in JSON format."},
                    {"role": "user", "content": prompt},
                ],
                temperature=0.2,
            )
            content = resp.choices[0].message.content
            parsed = _clean_json(content)
            if "key_takeaways" in parsed:
                return parsed
        except Exception as e:
            logger.warning("Summary generation failed with model %s: %s", model, e)
            continue

    return {
        "title": req.topic,
        "key_takeaways": [req.answer_text[:140] + "..."],
        "common_pitfalls": ["Always verify Big-O edge cases and citation boundaries."],
        "quick_review_prompt": f"Can you explain the main principle of {req.topic} in your own words?"
    }


@router.post("/compare-raw")
def compare_raw_llm(req: CompareRawRequest, request: Request):
    """Calls the unconstrained raw LLM without textbook retrieval to demonstrate grounding contrast."""
    _ = current_user(request)
    client = _get_client()

    prompt = f"Answer the following computer science question directly from your general pre-trained knowledge:\n\n{req.question}"

    raw_answer = "Error generating raw response."
    model_name = "raw-llm"
    for model in _model_list():
        try:
            resp = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": "You are a standard AI assistant answering general questions."},
                    {"role": "user", "content": prompt},
                ],
                temperature=0.7,
            )
            raw_answer = resp.choices[0].message.content
            model_name = model
            break
        except Exception as e:
            logger.warning("Raw LLM call failed with %s: %s", model, e)
            continue

    return {
        "raw_answer": raw_answer,
        "model": model_name,
        "limitations": [
            "No textbook page or book citations provided",
            "May speculate on edge cases or unverified curriculum details",
            "Not bounded by your course syllabus",
            "Lacks automated sentence-level claim verification"
        ]
    }


@router.post("/socratic/start")
def socratic_start(req: SocraticStartRequest, request: Request):
    """Generates a diagnostic conceptual exam question from textbook passages to test the student."""
    user = current_user(request)
    hits, _ = smart_retrieve(req.topic, k=4, subject=req.subject, user_id=user["id"])
    context = build_context(hits) if hits else ""

    client = _get_client()
    prompt = f"""You are a college computer science professor conducting a 1-on-1 Socratic oral examination.
Topic: {req.topic}
Subject: {req.subject or 'General'}
Textbook Material:
{context}

Generate ONE probing, thought-provoking diagnostic question that tests the student's genuine conceptual understanding
(e.g., how an edge case behaves, why an invariant holds, or the consequence of changing an algorithm parameter).
Do not ask a trivial recall question. Ask 'Why' or 'What happens if'.
Return JSON ONLY:
{{
  "diagnostic_question": "Your sharp conceptual question",
  "topic": "{req.topic}",
  "hints": ["A subtle hint if the student gets stuck"]
}}"""

    for model in _model_list():
        try:
            resp = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": "You are a Socratic tutor generating oral exam prompts in JSON."},
                    {"role": "user", "content": prompt},
                ],
                temperature=0.4,
            )
            content = resp.choices[0].message.content
            parsed = _clean_json(content)
            if "diagnostic_question" in parsed:
                return parsed
        except Exception as e:
            logger.warning("Socratic start failed with %s: %s", model, e)
            continue

    return {
        "diagnostic_question": f"In {req.topic}, what is the primary invariant that guarantees correctness, and what happens when that invariant is violated?",
        "topic": req.topic,
        "hints": ["Consider edge cases, time/space trade-offs, and failure conditions."]
    }


@router.post("/socratic/evaluate")
def socratic_evaluate(req: SocraticEvaluateRequest, request: Request):
    """Grades a student's answer Socratic-style against textbook facts."""
    user = current_user(request)
    hits, _ = smart_retrieve(f"{req.topic} {req.question}", k=4, subject=req.subject, user_id=user["id"])
    context = build_context(hits) if hits else ""

    client = _get_client()
    prompt = f"""You are evaluating a student's oral exam answer.
Topic: {req.topic}
Diagnostic Question: {req.question}
Student's Spoken Answer:
{req.student_answer}

Verified Textbooks Context:
{context}

Grade their answer rigorously. If they got the core logic right, award a high score.
Point out any missed nuances or subtle misconceptions citing the textbook reference.
Return JSON ONLY:
{{
  "mastery_score": 85,
  "verdict": "Mastered" or "Partial Understanding" or "Needs Revision",
  "what_you_got_right": "1-2 sentences praising accurate observations",
  "missing_nuances": "1-2 sentences on what textbook detail was omitted or inaccurate",
  "textbook_reference": "Citation note referring to textbook page/book",
  "follow_up_challenge": "A follow-up question to test their mastery even deeper"
}}"""

    for model in _model_list():
        try:
            resp = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": "You evaluate student oral exam answers in JSON format."},
                    {"role": "user", "content": prompt},
                ],
                temperature=0.2,
            )
            parsed = _clean_json(resp.choices[0].message.content)
            if "mastery_score" in parsed:
                return parsed
        except Exception as e:
            logger.warning("Socratic evaluate failed with %s: %s", model, e)
            continue

    return {
        "mastery_score": 75,
        "verdict": "Partial Understanding",
        "what_you_got_right": "You correctly identified the core principle.",
        "missing_nuances": "Ensure you explicitly account for boundary conditions and asymptotic bounds.",
        "textbook_reference": "Consult your course notes for the formal proof.",
        "follow_up_challenge": "How would your approach change if input constraints doubled?"
    }


@router.get("/knowledge-graph")
def get_knowledge_graph(request: Request):
    """Returns an interactive concept dependency graph for DSA, Networks, and OS with student mastery stats,
    automatically connects weak topics with prerequisite concepts, and recommends what to study next."""
    user = current_user(request)

    # Core curriculum nodes & edges with sequential step numbers and clean textbook mappings
    nodes = [
        # DSA Nodes (Algorithms 1 & Open Guide to DSA)
        {"id": "dsa_arrays", "label": "Arrays & Strings", "subject": "DSA", "level": 1, "step": 1, "stage": "Stage 1 · Foundations", "description": "Contiguous memory layout, indexed access, string manipulation & amortized O(1) ops.", "book_ref": "Algorithms1.pdf"},
        {"id": "dsa_linked_lists", "label": "Linked Lists", "subject": "DSA", "level": 1, "step": 2, "stage": "Stage 1 · Foundations", "description": "Dynamic node pointer chains, singly/doubly linked lists, cycle detection & reversals.", "book_ref": "Algorithms1.pdf"},
        {"id": "dsa_stacks_queues", "label": "Stacks & Queues", "subject": "DSA", "level": 2, "step": 3, "stage": "Stage 2 · Core Concepts", "description": "LIFO/FIFO discipline, call stack mechanics, queue buffers & monotonic stacks.", "book_ref": "Algorithms1.pdf"},
        {"id": "dsa_recursion", "label": "Recursion & Backtracking", "subject": "DSA", "level": 2, "step": 4, "stage": "Stage 2 · Core Concepts", "description": "Base cases, recurrence call trees, permutations, combinations & state rollback.", "book_ref": "An-Open-Guide-to-Data-Structures-and-Algorithms.pdf"},
        {"id": "dsa_trees", "label": "Binary Search Trees & AVL", "subject": "DSA", "level": 3, "step": 5, "stage": "Stage 3 · Advanced Topics", "description": "Binary search trees, in-order/pre-order traversal, height balancing & AVL rotations.", "book_ref": "Algorithms1.pdf"},
        {"id": "dsa_merge_sort", "label": "Merge Sort & Divide-and-Conquer", "subject": "DSA", "level": 3, "step": 6, "stage": "Stage 3 · Advanced Topics", "description": "Recurrence relations, divide-and-conquer recurrences & optimal O(n log n) sorting.", "book_ref": "Algorithms1.pdf"},
        {"id": "dsa_graphs", "label": "Graphs & BFS/DFS", "subject": "DSA", "level": 3, "step": 7, "stage": "Stage 3 · Advanced Topics", "description": "Adjacency lists/matrices, breadth-first & depth-first exploration & connected components.", "book_ref": "Algorithms1.pdf"},
        {"id": "dsa_dijkstra", "label": "Dijkstra & Shortest Paths", "subject": "DSA", "level": 4, "step": 8, "stage": "Stage 4 · Mastery & Analysis", "description": "Greedy single-source shortest paths, priority queues & weighted edge relaxations.", "book_ref": "Algorithms1.pdf"},
        {"id": "dsa_dynamic_prog", "label": "Dynamic Programming", "subject": "DSA", "level": 4, "step": 9, "stage": "Stage 4 · Mastery & Analysis", "description": "Optimal substructure, overlapping subproblems, memoization & bottom-up tabulation.", "book_ref": "An-Open-Guide-to-Data-Structures-and-Algorithms.pdf"},

        # Networks Nodes (Computer Networks & cnp3bis)
        {"id": "net_osi", "label": "OSI 7-Layer Architecture", "subject": "Networks", "level": 1, "step": 1, "stage": "Stage 1 · Foundations", "description": "ISO/OSI reference stack, encapsulation, decapsulation & layer boundary contracts.", "book_ref": "cnp3bis.pdf"},
        {"id": "net_physical", "label": "Physical & Data Link Framing", "subject": "Networks", "level": 1, "step": 2, "stage": "Stage 1 · Foundations", "description": "Bit transmission, framing, CRC error detection, MAC addressing & point-to-point links.", "book_ref": "cnp3bis.pdf"},
        {"id": "net_ip", "label": "IP Addressing & Subnetting", "subject": "Networks", "level": 2, "step": 3, "stage": "Stage 2 · Core Concepts", "description": "IPv4/IPv6 headers, CIDR notation, hierarchical subnet masking & packet routing.", "book_ref": "Computer Networks.pdf"},
        {"id": "net_csma", "label": "Ethernet & CSMA/CD Switching", "subject": "Networks", "level": 2, "step": 4, "stage": "Stage 2 · Core Concepts", "description": "Carrier sense multiple access, collision detection, backoff & layer 2 bridge learning.", "book_ref": "cnp3bis.pdf"},
        {"id": "net_tcp_udp", "label": "TCP vs UDP Protocol Guarantees", "subject": "Networks", "level": 3, "step": 5, "stage": "Stage 3 · Advanced Topics", "description": "Reliable connection-oriented TCP stream vs low-latency unreliable UDP datagrams.", "book_ref": "cnp3bis.pdf"},
        {"id": "net_handshake", "label": "TCP 3-Way Handshake & States", "subject": "Networks", "level": 3, "step": 6, "stage": "Stage 3 · Advanced Topics", "description": "SYN, SYN-ACK, ACK sequence numbers, FIN teardown & state transition machines.", "book_ref": "cnp3bis.pdf"},
        {"id": "net_flow_control", "label": "Flow & Congestion Control", "subject": "Networks", "level": 4, "step": 7, "stage": "Stage 4 · Mastery & Analysis", "description": "Sliding window sizing, AIMD, slow start, fast retransmit & bufferbloat mitigations.", "book_ref": "cnp3bis.pdf"},
        {"id": "net_dns_http", "label": "DNS, HTTP/2 & Application Layer", "subject": "Networks", "level": 4, "step": 8, "stage": "Stage 4 · Mastery & Analysis", "description": "Hierarchical DNS resolution, HTTP/1.1 vs HTTP/2 multiplexing, headers & TLS handshake.", "book_ref": "cnp3bis.pdf"},

        # OS Nodes (Operating System Concepts - Silberschatz)
        {"id": "os_intro", "label": "OS Architecture & Dual Mode", "subject": "OS", "level": 1, "step": 1, "stage": "Stage 1 · Foundations", "description": "User mode vs kernel mode, trap vectors, privileged instructions & system call interface.", "book_ref": "Abraham-Silberschatz-Operating-System-Concepts-10th-2018.pdf"},
        {"id": "os_processes", "label": "Processes & Context Switching", "subject": "OS", "level": 1, "step": 2, "stage": "Stage 1 · Foundations", "description": "Process control blocks (PCB), process states, fork/exec & hardware context switches.", "book_ref": "Operating-System-.pdf"},
        {"id": "os_threads", "label": "Threads & Multiprocessing", "subject": "OS", "level": 2, "step": 3, "stage": "Stage 2 · Core Concepts", "description": "Kernel threads vs user threads, thread pools, shared memory vs message passing.", "book_ref": "Operating-System-.pdf"},
        {"id": "os_scheduling", "label": "CPU Scheduling Algorithms", "subject": "OS", "level": 2, "step": 4, "stage": "Stage 2 · Core Concepts", "description": "Preemptive vs non-preemptive scheduling, FCFS, SJF, Round Robin & multilevel feedback.", "book_ref": "Abraham-Silberschatz-Operating-System-Concepts-10th-2018.pdf"},
        {"id": "os_sync", "label": "Process Sync & Semaphores", "subject": "OS", "level": 3, "step": 5, "stage": "Stage 3 · Advanced Topics", "description": "Critical sections, race conditions, mutex locks, counting semaphores & monitors.", "book_ref": "Operating-System-.pdf"},
        {"id": "os_deadlocks", "label": "Deadlock Conditions & Prevention", "subject": "OS", "level": 3, "step": 6, "stage": "Stage 3 · Advanced Topics", "description": "Coffman's 4 conditions, resource allocation graphs, Banker's avoidance & deadlock detection.", "book_ref": "Abraham-Silberschatz-Operating-System-Concepts-10th-2018.pdf"},
        {"id": "os_virtual_mem", "label": "Virtual Memory, TLB & Paging", "subject": "OS", "level": 4, "step": 7, "stage": "Stage 4 · Mastery & Analysis", "description": "Page tables, multi-level paging, Translation Lookaside Buffer (TLB) & LRU replacement.", "book_ref": "Operating-System-.pdf"},
        {"id": "os_file_sys", "label": "File Systems & Disk I/O", "subject": "OS", "level": 4, "step": 8, "stage": "Stage 4 · Mastery & Analysis", "description": "Inodes, directory structures, contiguous/indexed allocation, journaling & disk scheduling.", "book_ref": "Abraham-Silberschatz-Operating-System-Concepts-10th-2018.pdf"},
    ]

    # Clean, parallel, non-colliding edges flowing logically Stage 1 -> 2 -> 3 -> 4
    edges = [
        # DSA Connections (clean parallel tracks: Structural Track & Algorithmic Track)
        {"source": "dsa_arrays", "target": "dsa_stacks_queues"},
        {"source": "dsa_stacks_queues", "target": "dsa_trees"},
        {"source": "dsa_trees", "target": "dsa_graphs"},
        {"source": "dsa_graphs", "target": "dsa_dijkstra"},
        {"source": "dsa_linked_lists", "target": "dsa_recursion"},
        {"source": "dsa_recursion", "target": "dsa_merge_sort"},
        {"source": "dsa_merge_sort", "target": "dsa_dynamic_prog"},

        # Networks Connections (clean parallel horizontal flow)
        {"source": "net_osi", "target": "net_ip"},
        {"source": "net_ip", "target": "net_tcp_udp"},
        {"source": "net_tcp_udp", "target": "net_flow_control"},
        {"source": "net_physical", "target": "net_csma"},
        {"source": "net_csma", "target": "net_handshake"},
        {"source": "net_handshake", "target": "net_dns_http"},

        # OS Connections (clean parallel horizontal flow)
        {"source": "os_intro", "target": "os_threads"},
        {"source": "os_threads", "target": "os_sync"},
        {"source": "os_sync", "target": "os_virtual_mem"},
        {"source": "os_processes", "target": "os_scheduling"},
        {"source": "os_scheduling", "target": "os_deadlocks"},
        {"source": "os_deadlocks", "target": "os_file_sys"},
    ]

    # Query topics asked by this user to mark node mastery
    user_topics = {}
    weak_topic_keywords = []

    with get_conn() as conn:
        rows = conn.execute("SELECT topic, question_count FROM topics WHERE user_id = ?", (user["id"],)).fetchall()
        for r in rows:
            user_topics[r["topic"].lower()] = r["question_count"]

        # Find questions where confidence was low (< 85) or answer was refused
        weak_rows = conn.execute("""
            SELECT m.content, m.confidence, c.title, c.subject
            FROM messages m JOIN chats c ON c.id=m.chat_id
            WHERE c.user_id = ? AND m.role = 'assistant'
              AND ((m.confidence IS NOT NULL AND m.confidence < 85) OR m.content LIKE 'I couldn%find this in your study material%')
            ORDER BY m.id DESC LIMIT 15
        """, (user["id"],)).fetchall()

        for wr in weak_rows:
            combined_text = f"{wr['title'] or ''} {wr['content'] or ''}".lower()
            weak_topic_keywords.append(combined_text)

    # Map node id to node object for quick graph traversal
    node_map = {n["id"]: n for n in nodes}
    prereqs_map = {}  # target -> list of source node_ids
    for e in edges:
        prereqs_map.setdefault(e["target"], []).append(e["source"])

    # Annotate nodes with status and identify weak topics
    for node in nodes:
        label_lower = node["label"].lower()
        node_id_lower = node["id"].lower()
        count = sum(c for t, c in user_topics.items() if any(word in t for word in label_lower.split() if len(word) > 2))

        # Check if user had weak/unsupported answers on this topic
        is_weak = any(
            any(w in wt for w in label_lower.split() if len(w) > 3)
            for wt in weak_topic_keywords
        )

        node["question_count"] = count
        node["prerequisites"] = prereqs_map.get(node["id"], [])

        if is_weak:
            node["status"] = "weak"
            node["is_weak"] = True
            node["mastery"] = 40 if count > 0 else 25
        elif count >= 3:
            node["status"] = "mastered"
            node["is_weak"] = False
            node["mastery"] = 95
        elif count >= 1:
            node["status"] = "in_progress"
            node["is_weak"] = False
            node["mastery"] = 70
        else:
            node["status"] = "unexplored"
            node["is_weak"] = False
            node["mastery"] = 0

    # Build intelligent study recommendations connecting weak topics to prerequisites
    recommendations = []
    weak_nodes = [n for n in nodes if n.get("status") == "weak"]

    # 1. For every weak topic, connect to its prerequisites
    for wn in weak_nodes:
        prereq_ids = prereqs_map.get(wn["id"], [])
        if prereq_ids:
            for pid in prereq_ids:
                pnode = node_map.get(pid)
                if not pnode:
                    continue
                if pnode["status"] in ("unexplored", "weak", "in_progress"):
                    recommendations.append({
                        "id": f"rec_{wn['id']}_{pid}",
                        "weak_topic_id": wn["id"],
                        "weak_topic": wn["label"],
                        "prerequisite_id": pnode["id"],
                        "prerequisite_topic": pnode["label"],
                        "subject": wn["subject"],
                        "action": "Review Prerequisite First",
                        "priority": "High",
                        "reason": f"You encountered difficulty with '{wn['label']}'. Master foundational prerequisite '{pnode['label']}' first.",
                        "suggested_query": f"Explain foundational concepts of {pnode['label']} in {pnode['subject']}",
                    })
                else:
                    recommendations.append({
                        "id": f"rec_{wn['id']}_{pid}",
                        "weak_topic_id": wn["id"],
                        "weak_topic": wn["label"],
                        "prerequisite_id": pnode["id"],
                        "prerequisite_topic": pnode["label"],
                        "subject": wn["subject"],
                        "action": "Targeted Oral Exam",
                        "priority": "Medium",
                        "reason": f"Prerequisite '{pnode['label']}' is mastered. Take a Socratic Viva on '{wn['label']}' to bridge conceptual gaps.",
                        "suggested_query": f"Explain {wn['label']} with step-by-step algorithms and examples",
                    })
        else:
            recommendations.append({
                "id": f"rec_{wn['id']}_self",
                "weak_topic_id": wn["id"],
                "weak_topic": wn["label"],
                "prerequisite_id": wn["id"],
                "prerequisite_topic": wn["label"],
                "subject": wn["subject"],
                "action": "Core Foundation Review",
                "priority": "High",
                "reason": f"Review textbook fundamentals for '{wn['label']}' to establish core confidence.",
                "suggested_query": f"Explain the core fundamentals of {wn['label']}",
            })

    # 2. If no weak nodes exist yet, recommend the next logical unmastered topics whose prerequisites are met
    if not recommendations:
        for node in nodes:
            if node["status"] in ("unexplored", "in_progress"):
                prereq_ids = prereqs_map.get(node["id"], [])
                # Prereqs are satisfied if empty or all mastered/in_progress
                prereqs_met = all(node_map.get(pid, {}).get("status") in ("mastered", "in_progress") for pid in prereq_ids)
                if prereqs_met:
                    p_labels = [node_map[pid]["label"] for pid in prereq_ids if pid in node_map]
                    p_text = f" (Building on {', '.join(p_labels)})" if p_labels else " (Foundational)"
                    recommendations.append({
                        "id": f"rec_next_{node['id']}",
                        "weak_topic_id": None,
                        "weak_topic": None,
                        "prerequisite_id": prereq_ids[0] if prereq_ids else node["id"],
                        "prerequisite_topic": node["label"],
                        "subject": node["subject"],
                        "action": "Recommended Next Topic",
                        "priority": "Next Step",
                        "reason": f"Prerequisites are ready. Dive into '{node['label']}'{p_text} to expand your syllabus mastery.",
                        "suggested_query": f"Explain {node['label']} in {node['subject']} with textbook citations",
                    })
                    if len(recommendations) >= 3:
                        break

    # Grounded textbooks list for curriculum mapping
    books = []
    try:
        with get_conn() as conn:
            doc_rows = conn.execute(
                "SELECT id, filename, subject, chunk_count, status FROM documents WHERE user_id = ? OR status='built-in' ORDER BY subject, filename",
                (user["id"],)
            ).fetchall()
            for dr in doc_rows:
                books.append({
                    "id": dr["id"],
                    "filename": dr["filename"],
                    "subject": dr["subject"],
                    "chunk_count": dr["chunk_count"],
                    "status": dr["status"]
                })
    except Exception as e:
        logger.warning("Could not fetch documents for knowledge graph: %s", e)

    return {
        "nodes": nodes,
        "edges": edges,
        "weak_topics_count": len(weak_nodes),
        "recommendations": recommendations[:5],
        "books": books,
    }


@router.get("/pdf-page")
def get_pdf_page(filename: str, page: int = 1, subject: str = ""):
    """Renders a specific page of an indexed PDF document as a PNG image for citation inspection."""
    import fitz  # PyMuPDF
    pdf_path = None
    if subject:
        candidate = DATA_DIR / subject / filename
        if candidate.exists():
            pdf_path = candidate
    if not pdf_path:
        found = list(DATA_DIR.glob(f"*/{filename}"))
        if found:
            pdf_path = found[0]
    if not pdf_path or not pdf_path.exists():
        raise HTTPException(404, f"PDF file '{filename}' not found.")
    try:
        doc = fitz.open(str(pdf_path))
        total_pages = len(doc)
        target_page = max(1, min(page, total_pages))
        page_obj = doc.load_page(target_page - 1)
        pix = page_obj.get_pixmap(dpi=150)
        img_bytes = pix.tobytes("png")
        doc.close()
        return Response(
            content=img_bytes,
            media_type="image/png",
            headers={
                "Cache-Control": "public, max-age=86400",
                "X-Total-Pages": str(total_pages),
                "X-Current-Page": str(target_page),
            },
        )
    except Exception as e:
        logger.error("Failed to render PDF page: %s", e)
        raise HTTPException(500, f"Error rendering PDF page: {e}")


def is_chitchat(q: str) -> bool:
    clean = re.sub(r"[^a-zA-Z0-9\s]", "", q.strip().lower())
    words = clean.split()
    if not words:
        return True

    academic_keywords = {
        "what", "why", "explain", "describe", "difference", "compare",
        "tree", "graph", "algorithm", "sort", "search", "stack", "queue", "list",
        "tcp", "udp", "ip", "protocol", "thread", "process", "memory", "paging",
        "deadlock", "complexity", "big o", "recursi", "cache"
    }

    greetings = {"hi", "hello", "hey", "hey there", "howdy", "sup", "yo"}
    if words[0] in greetings:
        has_academic = any(k in clean for k in academic_keywords)
        if not has_academic:
            return True

    chitchat_phrases = [
        "how are you", "how are you doing", "how is it going", "hows it going",
        "how is your day", "how is your evening", "hows your day",
        "what is up", "whats up", "who are you", "what can you do", "help me",
        "are you ready", "can we start", "lets study", "lets start",
        "ok", "okay", "cool", "great", "awesome", "nice", "thanks", "thank you",
        "got it", "understood", "sure", "yes", "no", "bye", "goodbye", "see you",
        "tell me a joke", "im tired", "i am tired", "can we take a break",
        "what is your name", "what should we study", "whats new", "can you hear me"
    ]
    if any(phrase in clean for phrase in chitchat_phrases):
        return True

    if len(words) <= 3 and not any(k in clean for k in {"tree", "graph", "sort", "search", "stack", "queue", "ip", "tcp", "os"}):
        return True

    return False


@router.post("/voice-respond")
def voice_respond(req: VoiceRespondRequest, request: Request):
    """Fast co-worker persona response for real-time voice discussion.
    Handles common conversation instantly, and verifies coursework strictly from textbooks.
    Measures server-side response generation latency for end-to-end performance tracking."""
    start_time = time.time()
    user = current_user(request)
    client = _get_client()

    # Fast path 1: Casual talk, greetings, chit-chat (sub-second response)
    if is_chitchat(req.question):
        messages = [
            {
                "role": "system",
                "content": (
                    "You are a sharp, friendly, and energetic peer study partner and co-worker. "
                    "You are discussing verbally with the student in real time. "
                    "Reply warmly, concisely, and naturally in 1 to 2 sentences like a great peer colleague. "
                    "Do NOT use markdown, bullet points, asterisks, or citations."
                ),
            }
        ]
        for turn in req.history[-2:]:
            if turn.get("role") in ["user", "assistant"] and turn.get("text"):
                messages.append({"role": turn["role"], "content": turn["text"][:200]})
        messages.append({"role": "user", "content": req.question})

        try:
            resp = client.chat.completions.create(
                model="deepseek-chat",
                messages=messages,
                max_tokens=90,
                temperature=0.4,
            )
            answer = resp.choices[0].message.content.strip()
        except Exception:
            answer = "Hey there! Ready whenever you are—what concept should we dive into?"
        server_ms = round((time.time() - start_time) * 1000)
        return {
            "answer": answer,
            "sources": [],
            "subject": req.subject,
            "server_latency_ms": server_ms,
            "server_latency_s": round(server_ms / 1000, 2),
        }

    # Path 2: Academic / Syllabus question -> Retrieve strictly
    hits, _ = smart_retrieve(req.question, k=3, subject=req.subject, expand=False, neighbors=False, user_id=user["id"])

    # Fast path 2: If no hits or completely irrelevant (negative rerank score below -1.5)
    top_score = hits[0].get("rerank_score", 0) if hits else -99
    if not hits or top_score < -1.5:
        answer = (
            "That topic isn't covered in your uploaded textbooks. "
            "I'm strictly locked to your verified syllabus so you don't get false facts. "
            "What concept from your course books should we review instead?"
        )
        server_ms = round((time.time() - start_time) * 1000)
        return {
            "answer": answer,
            "sources": [],
            "subject": req.subject,
            "server_latency_ms": server_ms,
            "server_latency_s": round(server_ms / 1000, 2),
        }

    context = build_context(hits)
    system_msg = (
        "You are an encouraging, sharp, and friendly study partner and co-worker discussing topics verbally with the student in real time.\n"
        "Follow these strict operational rules:\n"
        "1. Look ONLY at the verified textbook excerpts below.\n"
        "2. If the excerpts clearly explain the concept: answer accurately and concisely in 2 to 3 conversational sentences. Sound like an encouraging colleague. End with a quick collaborative check.\n"
        "3. If the excerpts do NOT contain the answer or the topic is not covered in their textbooks: YOU MUST DECLINE TO ANSWER. Say warmly that this topic is not covered in their course textbooks, and that you are strictly grounded to their verified books so you don't give false facts. Ask what topic from their syllabus they want to study instead.\n"
        "4. Never say markdown syntax, asterisks, bullet points, or citation brackets like [1] aloud.\n\n"
        "Verified Textbook Excerpts:\n" + context
    )

    messages = [{"role": "system", "content": system_msg}]
    for turn in req.history[-3:]:
        if turn.get("role") in ["user", "assistant"] and turn.get("text"):
            messages.append({"role": turn["role"], "content": turn["text"][:250]})
    messages.append({"role": "user", "content": req.question})

    try:
        resp = client.chat.completions.create(
            model="deepseek-chat",
            messages=messages,
            max_tokens=180,
            temperature=0.25,
        )
        answer = resp.choices[0].message.content.strip()
    except Exception as e:
        logger.warning("Voice respond fallback: %s", e)
        answer = "I hear you! That directly touches the core concept in our course notes."

    sources = [
        {
            "number": i,
            "filename": h["filename"],
            "page_start": h["page_start"],
            "page_end": h["page_end"],
            "snippet": h["text"][:200],
        }
        for i, h in enumerate(hits, start=1)
    ]
    server_ms = round((time.time() - start_time) * 1000)
    return {
        "answer": answer,
        "sources": sources,
        "subject": req.subject,
        "server_latency_ms": server_ms,
        "server_latency_s": round(server_ms / 1000, 2),
    }


@router.post("/format-note")
def format_note(req: FormatNoteRequest, request: Request):
    """Turns raw student voice thoughts/dictation into clean, structured Markdown study notes."""
    _ = current_user(request)
    client = _get_client()

    prompt = (
        "You are an executive academic study assistant and scribe.\n"
        f"The student dictated the following thoughts or lecture points for {req.subject or 'Computer Science'}:\n"
        + req.raw_speech + "\n\n"
        "Format this into clean, highly readable Markdown study notes:\n"
        "- Use bold bullet points and sub-bullets\n"
        "- Clean up speech stutters, filler words, or informal grammar\n"
        "- Emphasize important definitions, formulas, or invariants\n"
        "- Keep it high-yield and easy to review before an exam.\n\n"
        "Return ONLY the Markdown content. Do not include conversational filler like 'Here are your notes:'."
    )
    try:
        resp = client.chat.completions.create(
            model="deepseek-chat",
            messages=[
                {"role": "system", "content": "You format academic speech dictation into crisp Markdown study notes."},
                {"role": "user", "content": prompt},
            ],
            temperature=0.2,
        )
        formatted_md = resp.choices[0].message.content.strip()
    except Exception as e:
        logger.warning("Format note fallback: %s", e)
        formatted_md = f"### Notes on {req.subject or 'Study Session'}\n\n" + req.raw_speech

    # Auto-generate a sharp note title
    title = f"{req.subject or 'Study'} Notes"
    lines = [line.strip("#* ").strip() for line in formatted_md.split("\n") if line.strip()]
    if lines:
        first_line = lines[0]
        if len(first_line) > 3:
            title = first_line[:50]

    return {"formatted_markdown": formatted_md, "suggested_title": title}


@router.get("/notes")
def get_user_notes(request: Request):
    """Returns all notes for the authenticated user."""
    user = current_user(request)
    notes = list_notes(user["id"])
    return {"notes": notes}


@router.post("/notes")
def save_user_note(req: NoteSaveRequest, request: Request):
    """Saves or updates a study note for the current user."""
    user = current_user(request)
    note_id = save_note(
        user_id=user["id"],
        title=req.title,
        content=req.content,
        subject=req.subject,
        note_id=req.id,
    )
    return {"status": "ok", "id": note_id, "title": req.title}


@router.delete("/notes/{note_id}")
def delete_user_note(note_id: int, request: Request):
    """Deletes a study note."""
    user = current_user(request)
    delete_note(note_id, user["id"])
    return {"status": "ok", "deleted_id": note_id}
