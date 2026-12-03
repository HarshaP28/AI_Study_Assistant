import os
from pathlib import Path

from dotenv import load_dotenv
from openai import OpenAI

from retrieve import retrieve

# Load .env from the same folder as this file, no matter where you run Python from
load_dotenv(Path(__file__).parent / ".env")

DEEPSEEK_BASE_URL = "https://api.deepseek.com"

# Tries the model from .env first, then these, until one works
FALLBACK_MODELS = ["deepseek-chat"]

_client = None

SYSTEM_PROMPT = """You are StudyMind, a study assistant for a college student.
Answer the question using ONLY the numbered context passages provided.
Rules:
1. Explain in clear, simple language.
2. After every factual sentence, cite the passage it came from like [1] or [2][3].
3. If the passages do not contain enough information to answer the question, reply with exactly this one
   sentence and NOTHING else (no explanation, no related facts, no analogy):
   "I couldn't find this in your study material."
   Do not guess and do not use outside knowledge.
4. Keep the answer focused: no more than about 200 words unless the question needs more.
5. You may end with ONE short line that starts exactly with "Analogy:" giving a simple everyday comparison.
   The analogy line is the only line allowed to have no citation, and it must not add any new facts.
   Do not write any other uncited sentence."""


def _get_client():
    global _client
    if _client is None:
        api_key = os.environ.get("DEEPSEEK_API_KEY", "").strip().strip('"').strip("'")
        if not api_key:
            raise RuntimeError("DEEPSEEK_API_KEY not found. Check Backend/.env (one line: DEEPSEEK_API_KEY=yourkey).")
        _client = OpenAI(api_key=api_key, base_url=DEEPSEEK_BASE_URL, timeout=20)
    return _client


def _model_list():
    """The model from .env first (if set), then the fallbacks, with no repeats."""
    first = os.environ.get("DEEPSEEK_MODEL", "").strip()
    models = ([first] if first else []) + FALLBACK_MODELS
    return list(dict.fromkeys(models))


def build_context(hits):
    """Turns the retrieved chunks into a numbered list the LLM can cite."""
    blocks = []
    for i, h in enumerate(hits, start=1):
        pages = f"{h['page_start']}" if h["page_start"] == h["page_end"] else f"{h['page_start']}-{h['page_end']}"
        blocks.append(f"[{i}] (Source: {h['filename']}, page {pages})\n{h['text']}")
    return "\n\n".join(blocks)


def ask_llm(question, context):
    """Sends the question to DeepSeek. If a model name isn't available, tries the next one.
    Returns (answer_text, model_used)."""
    client = _get_client()
    user_message = f"CONTEXT PASSAGES:\n{context}\n\nQUESTION: {question}"
    last_error = None

    for model in _model_list():
        try:
            response = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_message},
                ],
                temperature=0.2,  # low = stick to the facts, don't get creative
            )
            text = response.choices[0].message.content
            if text:
                return text, model
        except Exception as e:
            last_error = e
            msg = str(e)
            print(f"[answer] model '{model}' failed: {msg[:160]}")
            # Wrong key, no balance or rate limit won't be fixed by trying another model
            if any(code in msg for code in ["401", "402", "429", "Authentication", "Insufficient Balance"]):
                break
    return f"Sorry, the AI service returned an error: {last_error}", None


def answer_question(question, k=5, subject=None):
    """Full pipeline: retrieve chunks -> ask the LLM -> return the answer plus its sources."""
    hits = retrieve(question, k=k, subject=subject)
    if not hits:
        return {"answer": "I couldn't find this in your study material.", "sources": [], "model": None}

    answer, model_used = ask_llm(question, build_context(hits))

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
    return {"answer": answer, "sources": sources, "model": model_used}


# Sanity check: one question that IS in your books, and one that is NOT
if __name__ == "__main__":
    for q in ["What is the time complexity of merge sort?", "Who won the 2018 FIFA World Cup?"]:
        print("\n" + "=" * 70)
        print("QUESTION:", q)
        result = answer_question(q)
        print(f"\nANSWER (model: {result['model']}):\n" + result["answer"])
        print("\nSOURCES:")
        for s in result["sources"]:
            print(f"  [{s['number']}] {s['filename']} | pages {s['page_start']}-{s['page_end']}")
