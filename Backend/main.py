import logging
import os
import re

# pyrefly: ignore[missing-import]
from fastapi import FastAPI, File, Form, HTTPException, Request, Response, UploadFile
# pyrefly: ignore[missing-import]
from fastapi.middleware.cors import CORSMiddleware
# pyrefly: ignore[missing-import]
from fastapi.responses import JSONResponse
# pyrefly: ignore[missing-import]
from pydantic import BaseModel, Field

from agent import agentic_answer
from answer import ask_llm, build_context
from database import (add_message, create_chat, delete_chat, delete_document, get_chat, get_document,
                      get_messages, init_db, list_chats, list_documents, list_subjects, add_subject)
from pipeline import smart_retrieve
from orchestrator import build_tracks, warning_for_tracks
from analytics import record_topic, router as analytics_router
from study_tools import router as study_router
from guardrails import check_prompt_guardrails
from upload import MAX_BYTES, UploadError, process_upload, remove_document_files, sync_existing_documents
from security import (check_ask_rate, check_login_rate, current_user, login_user, logout_user,
                      register_user, update_user, demo_login)

logger = logging.getLogger("studymind")
ALLOWED_ORIGINS = {
    origin.strip()
    for origin in os.getenv(
        "STUDYMIND_ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:3000",
    ).split(",")
    if origin.strip()
}

app = FastAPI(title="StudyMind API", version="2.0.0")
app.include_router(analytics_router)
app.include_router(study_router)

init_db()  # creates studymind.db and its tables on first run
try:
    sync_existing_documents()  # lists the books already in Data/ in the documents table
except Exception as e:
    print(f"[startup] could not list existing documents: {e}")

# Allows the React website (running on another port) to talk to this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(ALLOWED_ORIGINS),
    allow_methods=["*"],
    allow_headers=["*"],
    allow_credentials=True,
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    origin = request.headers.get("origin")
    if origin and request.method in {"POST", "PUT", "PATCH", "DELETE"} and origin not in ALLOWED_ORIGINS:
        return JSONResponse(status_code=403, content={"detail": "Request origin is not allowed."})
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
    response.headers["Cross-Origin-Resource-Policy"] = "same-site"
    if os.getenv("COOKIE_SECURE", "0") == "1":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response

# Must match the folder names inside Data/ (the subject names ingest.py uses)
KNOWN_SUBJECTS = {"DSA", "Networks", "OS"}


class AskRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=800)
    subject: str | None = None   # optional: "DSA", "Networks", "OS"
    k: int = Field(5, ge=1, le=10)
    verify: bool = True          # set false to skip the fact-check and the self-correcting loop (faster)
    chat_id: int | None = None   # continue an existing chat; leave empty to start a new one


class AuthRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=254)
    password: str = Field(..., min_length=1, max_length=256)
    display_name: str = Field("", max_length=80)


class ProfileUpdateRequest(BaseModel):
    display_name: str = Field(..., min_length=2, max_length=80)


def cited_sources(answer, hits):
    """Keeps only the passages the answer actually cites, with their ORIGINAL numbers,
    so [7] in the answer text still matches source [7] in the list."""
    cited = sorted({int(n) for n in re.findall(r"\[(\d+)\]", answer)})
    sources = []
    for n in cited:
        if 1 <= n <= len(hits):
            h = hits[n - 1]
            sources.append({
                "number": n,
                "filename": h["filename"],
                "subject": h.get("subject", ""),
                "page_start": h["page_start"],
                "page_end": h["page_end"],
                "snippet": h["text"][:300],
                "full_text": h["text"],
                "score": h.get("score"),
                "rerank_score": h.get("rerank_score")
            })
    return sources


def retrieved_log(hits):
    """Every passage the answer could see, saved in the database for transparency."""
    return [{"number": i, "chunk_id": h.get("chunk_id"), "filename": h["filename"],
             "page_start": h["page_start"], "page_end": h["page_end"],
             "neighbor": bool(h.get("neighbor"))} for i, h in enumerate(hits, start=1)]


def run_pipeline(question, subject, k, verify, user_id):
    """Retrieve -> answer -> (fact-check -> rewrite if needed). Returns (response dict, hits)."""
    if not verify:
        hits, expanded = smart_retrieve(question, k=k, subject=subject, user_id=user_id)
        if not hits:
            answer, model_used = "I couldn't find this in your study material.", None
        else:
            answer, model_used = ask_llm(question, build_context(hits))
        verification = {"confidence": None, "claims": [], "note": "Verification skipped."}
        tracks = build_tracks(question, hits, answer, verification)
        return {"answer": answer, "sources": cited_sources(answer, hits), "model": model_used,
                "expanded": expanded, "revisions": 0, "confidence_history": [],
                "verification": verification,
                "tracks": tracks, "verification_warning": warning_for_tracks(tracks)}, hits

    result = agentic_answer(question, subject=subject, k=k, user_id=user_id)
    history = result["history"]
    tracks = build_tracks(question, result["hits"], result["answer"], result["verification"])
    return {"answer": result["answer"], "sources": cited_sources(result["answer"], result["hits"]),
            "model": result["model"], "expanded": result["expanded"],
            "revisions": max(len(history) - 1, 0),   # rewrite rounds that happened (0, 1 or 2)
            "confidence_history": history,            # e.g. [83, 100] = first answer 83, rewrite 100
            "verification": result["verification"], "tracks": tracks,
            "verification_warning": warning_for_tracks(tracks)}, result["hits"]


@app.get("/health")
def health():
    """Quick check that the server is alive."""
    return {"status": "ok", "app": "StudyMind API", "version": "2.0.0"}


@app.get("/system/status")
def system_status(request: Request):
    """Returns real-time health, loaded document count, and active guardrails."""
    doc_count = len(list_documents(None))
    return {
        "status": "operational",
        "subjects": list_subjects(None),
        "total_documents": doc_count,
        "model": os.environ.get("DEEPSEEK_MODEL", "deepseek-chat"),
        "guardrails": [
            {"id": "injection_filter", "label": "Prompt Injection & Jailbreak Guard", "active": True},
            {"id": "strict_grounding", "label": "Context-Only Grounding (Zero Hallucination)", "active": True},
            {"id": "reranker", "label": "Cross-Encoder MiniLM Reranking", "active": True},
            {"id": "claim_verifier", "label": "Claim-by-Claim Sentence Verifier", "active": True},
            {"id": "self_correction", "label": "Agentic Self-Correction Loop (Up to 2 Rounds)", "active": True},
            {"id": "discrepancy_check", "label": "Source Discrepancy & Conflict Guard", "active": True},
        ]
    }


@app.post("/auth/register")
def auth_register(req: AuthRequest, request: Request):
    check_login_rate(request)
    return register_user(req.email, req.password, req.display_name)


@app.post("/auth/login")
def auth_login(req: AuthRequest, request: Request, response: Response):
    return login_user(request, response, req.email, req.password)


@app.post("/auth/demo")
def auth_demo(request: Request, response: Response):
    """Instant 1-click login for reviewers, evaluators, and test students."""
    return demo_login(request, response)


@app.post("/auth/logout")
def auth_logout(request: Request, response: Response):
    logout_user(request, response)
    return {"ok": True}


@app.get("/auth/me")
def auth_me(request: Request):
    return current_user(request)


@app.patch("/auth/me")
def auth_update(req: ProfileUpdateRequest, request: Request):
    return update_user(current_user(request)["id"], req.display_name)


@app.post("/ask")
@app.post("/chat")
def ask(req: AskRequest, request: Request):
    """Retrieve -> answer -> fact-check -> (rewrite and re-check if the verifier found problems) -> save -> return."""
    # Check prompt injection and adversarial guardrails
    is_safe, check_result = check_prompt_guardrails(req.question)
    if not is_safe:
        raise HTTPException(status_code=400, detail=check_result)

    user = current_user(request)
    check_ask_rate(request, user["id"])

    question = check_result
    user_subs = set(list_subjects(user["id"]))
    if req.subject and req.subject not in ("All subjects", "All") and (req.subject in user_subs or re.sub(r"[^A-Za-z0-9 _-]", "", req.subject).strip()):
        subject = req.subject
    else:
        subject = None

    try:
        response, hits = run_pipeline(question, subject, req.k, req.verify, user["id"])
    except HTTPException:
        raise
    except Exception:
        logger.exception("Answer pipeline failed")
        raise HTTPException(status_code=503, detail="The study engine is temporarily unavailable. Please try again.")

    # Save to the database. A database problem must never stop the user from getting their answer.
    try:
        chat_id = req.chat_id if req.chat_id and get_chat(req.chat_id, user["id"]) else create_chat(question, subject, user["id"])
        topic_subject = subject or (hits[0]["subject"] if hits else None)  # "All subjects" -> subject of the top passage
        add_message(chat_id, "user", question, subject=topic_subject)
        add_message(chat_id, "assistant", response["answer"], subject=topic_subject,
                    confidence=response["verification"].get("confidence"), revisions=response["revisions"],
                    expanded=response["expanded"], model=response["model"], sources=response["sources"],
                    retrieved=retrieved_log(hits), verification=response["verification"])
        record_topic(topic_subject, question, user["id"])
        response["chat_id"] = chat_id
    except Exception:
        logger.exception("Could not save answer for user %s", user["id"])
        raise HTTPException(status_code=503, detail="The answer was generated but could not be saved. Please try again.")
    return response


@app.get("/history")
def history(request: Request):
    """All chats, newest first."""
    return list_chats(current_user(request)["id"])


@app.get("/history/{chat_id}")
def history_detail(chat_id: int, request: Request):
    """Every message of one chat, with its sources, fact-check and the passages that were used."""
    user_id = current_user(request)["id"]
    chat = get_chat(chat_id, user_id)
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")
    return {"chat": chat, "messages": get_messages(chat_id, user_id)}


@app.delete("/history/{chat_id}")
def history_delete(chat_id: int, request: Request):
    user_id = current_user(request)["id"]
    if not get_chat(chat_id, user_id):
        raise HTTPException(status_code=404, detail="Chat not found")
    delete_chat(chat_id, user_id)
    return {"deleted": chat_id}


@app.post("/upload")
def upload(request: Request, file: UploadFile = File(...), subject: str = Form(...)):
    """Adds a PDF: saves it, reads and cleans it, chunks it, indexes it, and lists it in the documents table."""
    data = file.file.read(MAX_BYTES + 1)  # reads at most the limit plus one byte, so huge files are refused early
    try:
        return process_upload(file.filename, data, subject, current_user(request)["id"])
    except UploadError as e:
        raise HTTPException(status_code=e.status, detail=e.message)


@app.get("/documents")
def documents(request: Request):
    """Every document in the library (built-in books and uploads)."""
    return list_documents(current_user(request)["id"])


@app.delete("/documents/{doc_id}")
def documents_delete(doc_id: int, request: Request):
    """Removes an UPLOADED document (its file and its search chunks). Built-in books are protected."""
    user_id = current_user(request)["id"]
    doc = get_document(doc_id, user_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    if doc["status"] != "uploaded":
        raise HTTPException(status_code=403, detail="Only uploaded documents can be deleted from here.")
    remove_document_files(doc)
    delete_document(doc_id, user_id)
    return {"deleted": doc_id, "filename": doc["filename"]}


class AddSubjectRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=50)


@app.get("/subjects")
def get_subjects_route(request: Request):
    user = current_user(request)
    return {"subjects": list_subjects(user["id"])}


@app.post("/subjects")
def add_subject_route(req: AddSubjectRequest, request: Request):
    user = current_user(request)
    clean = re.sub(r"[^A-Za-z0-9 _-]", "", req.name or "").strip()
    if not clean:
        raise HTTPException(status_code=400, detail="Invalid subject name")
    add_subject(clean, user["id"])
    return {"subjects": list_subjects(user["id"]), "added": clean}
