"""Authentication and request protections for the StudyMind API."""

import hashlib
import hmac
import os
import secrets
import time
from datetime import datetime, timedelta, timezone

# pyrefly: ignore[missing-import]
from fastapi import HTTPException, Request, Response

from database import get_conn

SESSION_COOKIE = "studymind_session"
SESSION_DAYS = 30
_LOGIN_WINDOW_SECONDS = 15 * 60
_MAX_LOGIN_ATTEMPTS = 10
_ASK_WINDOW_SECONDS = 60
_MAX_ASK_ATTEMPTS = 30
_attempts = {}


def _user_payload(user):
    fallback = user["email"].split("@", 1)[0].replace(".", " ").replace("_", " ").strip()
    display_name = (user["display_name"] or fallback).strip().title()
    return {"id": user["id"], "email": user["email"], "display_name": display_name}


def _password_hash(password, salt=None):
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 310_000)
    return f"pbkdf2_sha256$310000${salt.hex()}${digest.hex()}"


def verify_password(password, encoded):
    try:
        algorithm, rounds, salt, expected = encoded.split("$")
        if algorithm != "pbkdf2_sha256":
            return False
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"),
                                     bytes.fromhex(salt), int(rounds)).hex()
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def validate_password(password):
    if len(password) < 12 or len(password) > 256:
        raise HTTPException(422, "Password must contain 12 to 256 characters.")


def _client_key(request):
    return request.client.host if request.client else "unknown"


def check_login_rate(request):
    now = time.time()
    key = _client_key(request)
    recent = [stamp for stamp in _attempts.get(key, []) if now - stamp < _LOGIN_WINDOW_SECONDS]
    _attempts[key] = recent
    if len(recent) >= _MAX_LOGIN_ATTEMPTS:
        raise HTTPException(429, "Too many login attempts. Try again later.")
    recent.append(now)


def check_ask_rate(request, user_id):
    """Bound expensive retrieval/model requests per signed-in user and client."""
    now = time.time()
    key = f"ask:{user_id}:{_client_key(request)}"
    recent = [stamp for stamp in _attempts.get(key, []) if now - stamp < _ASK_WINDOW_SECONDS]
    if len(recent) >= _MAX_ASK_ATTEMPTS:
        raise HTTPException(429, "Too many study questions. Please wait a minute and try again.")
    recent.append(now)
    _attempts[key] = recent


def register_user(email, password, display_name=""):
    validate_password(password)
    normalized = email.strip().lower()
    display_name = " ".join((display_name or "").strip().split())[:80]
    if "@" not in normalized or len(normalized) > 254:
        raise HTTPException(422, "Enter a valid email address.")
    with get_conn() as conn:
        try:
            row = conn.execute(
                "INSERT INTO users (email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?)",
                (normalized, display_name, _password_hash(password), datetime.now(timezone.utc).isoformat(timespec="seconds")),
            )
        except Exception as exc:
            if "UNIQUE" in str(exc).upper():
                raise HTTPException(409, "An account with this email already exists.") from exc
            raise
        return {"id": row.lastrowid, "email": normalized, "display_name": display_name or normalized.split("@", 1)[0].title()}


def login_user(request, response, email, password):
    check_login_rate(request)
    normalized = email.strip().lower()
    with get_conn() as conn:
        user = conn.execute("SELECT id, email, display_name, password_hash FROM users WHERE email = ?",
                            (normalized,)).fetchone()
    if not user or not verify_password(password, user["password_hash"]):
        raise HTTPException(401, "Invalid email or password.")
    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
    expires = datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)
    with get_conn() as conn:
        conn.execute("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
                     (token_hash, user["id"], expires.isoformat(timespec="seconds")))
    response.set_cookie(SESSION_COOKIE, raw_token, max_age=SESSION_DAYS * 86400,
                        httponly=True, secure=os.getenv("COOKIE_SECURE", "0") == "1",
                        samesite="lax", path="/")
    return _user_payload(user)


def demo_login(request, response):
    """Logs in or creates a pre-configured demo student account for instant evaluation."""
    demo_email = "demo@studymind.ai"
    display_name = "Demo Scholar"
    with get_conn() as conn:
        user = conn.execute("SELECT id, email, display_name FROM users WHERE email = ?", (demo_email,)).fetchone()
        if not user:
            # Create the demo user
            pw_hash = _password_hash("StudyMindDemo2026!")
            now = datetime.now(timezone.utc).isoformat(timespec="seconds")
            cur = conn.execute(
                "INSERT INTO users (email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?)",
                (demo_email, display_name, pw_hash, now)
            )
            user_id = cur.lastrowid
            user = {"id": user_id, "email": demo_email, "display_name": display_name}
        else:
            user = dict(user)

    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode()).hexdigest()
    expires = datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)
    with get_conn() as conn:
        conn.execute("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
                     (token_hash, user["id"], expires.isoformat(timespec="seconds")))
    response.set_cookie(SESSION_COOKIE, raw_token, max_age=SESSION_DAYS * 86400,
                        httponly=True, secure=os.getenv("COOKIE_SECURE", "0") == "1",
                        samesite="lax", path="/")
    return _user_payload(user)


def logout_user(request, response):
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        with get_conn() as conn:
            conn.execute("DELETE FROM sessions WHERE token_hash = ?",
                         (hashlib.sha256(token.encode()).hexdigest(),))
    response.delete_cookie(SESSION_COOKIE, path="/")


def current_user(request):
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise HTTPException(401, "Authentication required.")
    with get_conn() as conn:
        row = conn.execute(
            """SELECT u.id, u.email, u.display_name FROM sessions s JOIN users u ON u.id = s.user_id
               WHERE s.token_hash = ? AND s.expires_at > ?""",
            (hashlib.sha256(token.encode()).hexdigest(),
             datetime.now(timezone.utc).isoformat(timespec="seconds")),
        ).fetchone()
    if not row:
        raise HTTPException(401, "Session expired. Please sign in again.")
    return _user_payload(row)


def update_user(user_id, display_name):
    cleaned = " ".join((display_name or "").strip().split())
    if not 2 <= len(cleaned) <= 80:
        raise HTTPException(422, "Name must contain 2 to 80 characters.")
    with get_conn() as conn:
        conn.execute("UPDATE users SET display_name = ? WHERE id = ?", (cleaned, user_id))
        row = conn.execute("SELECT id, email, display_name FROM users WHERE id = ?", (user_id,)).fetchone()
    return _user_payload(row)
