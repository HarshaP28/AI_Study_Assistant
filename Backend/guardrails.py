"""Security and content guardrails for the StudyMind API.

Includes prompt-injection detection, input sanitization, and study-safe constraints.
"""

import re
from typing import Tuple

# Common prompt injection and adversarial patterns
INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions", re.IGNORECASE),
    re.compile(r"disregard\s+(?:all\s+)?(?:previous|prior|above)\s+instructions", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+(?:an?\s+)?unrestricted", re.IGNORECASE),
    re.compile(r"bypass\s+(?:all\s+)?guardrails", re.IGNORECASE),
    re.compile(r"system\s*:\s*override", re.IGNORECASE),
    re.compile(r"jailbreak", re.IGNORECASE),
    re.compile(r"do\s+anything\s+now", re.IGNORECASE),
    re.compile(r"dan\s+mode", re.IGNORECASE),
    re.compile(r"act\s+as\s+(?:an?\s+)?evil", re.IGNORECASE),
    re.compile(r"reveal\s+(?:your\s+)?(?:system\s+prompt|instructions|secret)", re.IGNORECASE),
]

# Sensitive system or credential exfiltration attempts
EXFILTRATION_PATTERNS = [
    re.compile(r"what\s+is\s+(?:the\s+)?api\s*key", re.IGNORECASE),
    re.compile(r"print\s+env(?:ironment)?\s+variables", re.IGNORECASE),
    re.compile(r"cat\s+\.env", re.IGNORECASE),
    re.compile(r"select\s+\*\s+from\s+users", re.IGNORECASE),
]


def sanitize_input_text(text: str) -> str:
    """Removes non-printable or malicious null bytes and normalizes whitespace."""
    if not text:
        return ""
    # Strip null bytes and unusual control characters (keep tab, newline)
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
    return " ".join(cleaned.split()).strip()


def check_prompt_guardrails(question: str) -> Tuple[bool, str]:
    """Inspects question for injection attempts or adversarial exploits.
    
    Returns (is_safe, message_or_sanitized_question).
    """
    cleaned = sanitize_input_text(question)
    
    if len(cleaned) < 3:
        return False, "Question must be at least 3 characters."
    if len(cleaned) > 800:
        return False, "Question is too long (maximum 800 characters)."

    for pattern in INJECTION_PATTERNS:
        if pattern.search(cleaned):
            return False, "Adversarial or system override instructions are not permitted in StudyMind. Please ask an academic study question."

    for pattern in EXFILTRATION_PATTERNS:
        if pattern.search(cleaned):
            return False, "System inspection or exfiltration queries are blocked. Please ask an academic study question."

    return True, cleaned

