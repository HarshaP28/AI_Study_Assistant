import re
from datetime import datetime, timezone

from fastapi import APIRouter, Request
from security import current_user

from database import get_conn

router = APIRouter()

LEADING = re.compile(
    r"^(what is the difference between|what is|what are|what's|what does|explain|define|describe|"
    r"how does|how do|how is|why is|why does|tell me about)\s+", re.I)
ARTICLE = re.compile(r"^(a|an|the)\s+", re.I)
REFUSED_LIKE = "I couldn%find this in your study material%"


def topic_from_question(question):
    """A simple topic label: the question without its opening words ('What is a stack?' -> 'stack')."""
    t = question.strip().rstrip("?.! ").lower()
    t = LEADING.sub("", t, count=1)
    t = ARTICLE.sub("", t, count=1)
    return t[:60].strip() or None


def record_topic(subject, question, user_id=None):
    """Counts one more question on this topic. Never raises: a profile problem must not break an answer."""
    try:
        topic = topic_from_question(question)
        if not topic:
            return
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with get_conn() as conn:
            conn.execute(
                """INSERT INTO topics (user_id, subject, topic, question_count, last_asked_at) VALUES (?, ?, ?, 1, ?)
                   ON CONFLICT(user_id, subject, topic) DO UPDATE
                   SET question_count = question_count + 1, last_asked_at = excluded.last_asked_at""",
                (user_id, subject or "General", topic, now),
            )
    except Exception as e:
        print(f"[analytics] could not record topic: {e}")


def backfill_topics():
    """Rebuilds the topics table from every question already saved."""
    with get_conn() as conn:
        conn.execute("DELETE FROM topics")
        rows = conn.execute("SELECT subject, content FROM messages WHERE role = 'user' ORDER BY id").fetchall()
    for r in rows:
        record_topic(r["subject"], r["content"], None)
    print(f"rebuilt topics from {len(rows)} questions")


@router.get("/profile")
def profile(request: Request):
    """Study statistics built from the saved chat history."""
    user_id = current_user(request)["id"]
    with get_conn() as conn:
        one = lambda sql: conn.execute(sql).fetchone()[0]
        totals = {
            "questions": conn.execute("SELECT COUNT(*) FROM messages m JOIN chats c ON c.id=m.chat_id WHERE m.role='user' AND c.user_id=?", (user_id,)).fetchone()[0],
            "chats": conn.execute("SELECT COUNT(*) FROM chats WHERE user_id=?", (user_id,)).fetchone()[0],
            "documents": conn.execute("SELECT COUNT(*) FROM documents WHERE user_id=? OR status='built-in'", (user_id,)).fetchone()[0],
            "avg_confidence": conn.execute(
                """SELECT ROUND(AVG(m.confidence)) FROM messages m JOIN chats c ON c.id=m.chat_id
                   WHERE m.role='assistant' AND m.confidence IS NOT NULL AND c.user_id=?""",
                (user_id,)).fetchone()[0],
        }
        per_subject = conn.execute(f"""
            SELECT COALESCE(m.subject, 'Unknown') AS subject, COUNT(*) AS answers,
                   ROUND(AVG(confidence)) AS avg_confidence,
                   SUM(CASE WHEN content LIKE '{REFUSED_LIKE}' THEN 1 ELSE 0 END) AS refused,
                   SUM(CASE WHEN revisions > 0 THEN 1 ELSE 0 END) AS rewritten
            FROM messages m JOIN chats c ON c.id=m.chat_id
            WHERE m.role = 'assistant' AND c.user_id = ?
            GROUP BY COALESCE(m.subject, 'Unknown') ORDER BY answers DESC""", (user_id,)).fetchall()
        top_topics = conn.execute(
            """SELECT subject, topic, question_count, last_asked_at FROM topics WHERE user_id = ?
               ORDER BY question_count DESC, last_asked_at DESC LIMIT 10""", (user_id,)).fetchall()
        needs_review = conn.execute(f"""
            SELECT a.id, a.subject, a.confidence, a.created_at,
                   (SELECT u.content FROM messages u WHERE u.chat_id = a.chat_id AND u.role = 'user'
                    AND u.id < a.id ORDER BY u.id DESC LIMIT 1) AS question,
                   CASE WHEN a.content LIKE '{REFUSED_LIKE}' THEN 'refused' ELSE 'low confidence' END AS reason
            FROM messages a JOIN chats c ON c.id=a.chat_id
            WHERE a.role = 'assistant' AND c.user_id = ?
              AND (a.content LIKE '{REFUSED_LIKE}' OR (a.confidence IS NOT NULL AND a.confidence < 85))
            ORDER BY a.id DESC LIMIT 5""", (user_id,)).fetchall()
        per_day = conn.execute(
            """SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS questions FROM messages
               WHERE role = 'user' AND chat_id IN (SELECT id FROM chats WHERE user_id = ?)
               GROUP BY day ORDER BY day DESC LIMIT 7""", (user_id,)).fetchall()
    return {
        "totals": totals,
        "per_subject": [dict(r) for r in per_subject],
        "top_topics": [dict(r) for r in top_topics],
        "needs_review": [dict(r) for r in needs_review],
        "questions_per_day": [dict(r) for r in per_day],
    }