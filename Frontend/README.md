# StudyMind

A study assistant that answers questions **only from your own textbooks and notes**, cites the book and page for every claim, **fact-checks its own answer** sentence by sentence, and rewrites the answer if the check finds a problem.

Built by Harsha Gopalkrishna Puranik ([@HarshaP28](https://github.com/HarshaP28)).

> **Status:** working end to end (search, answer, fact-check, self-correction, chat history, PDF upload, study profile, 4-screen website) on two subjects loaded with textbooks (DSA, Networks). The OS subject accepts uploads but has no textbook loaded. Read [Limitations](#limitations) before trusting any number below.

---

## What it does

1. You ask a question on the Chat screen.
2. StudyMind finds the most relevant passages in your PDFs.
3. An LLM writes an answer using **only** those passages, with a citation like `[3]` after every factual sentence, plus one optional labeled analogy.
4. A **Verifier** checks each sentence against the passage it cites: *supported*, *partial* or *unsupported*.
5. If any sentence is flagged, the answer is **rewritten using the verifier's feedback** (up to 2 rounds) and checked again.
6. The page shows a confidence badge that also reacts to flagged sentences, a per-sentence fact-check, and only the sources the answer cites.
7. If the books do not contain the answer, it says so instead of guessing.

## Screens

| Screen | What it does |
|---|---|
| Chat | Ask questions, with a subject filter. Follow-up questions continue the same saved chat. |
| Library | Upload a PDF (up to 20 MB), see every document and its chunk count, remove uploaded files. |
| History | Open any past chat with its sources and fact-check, continue it, or delete it. |
| Profile | Questions per subject, average confidence, answers refused, answers self-corrected, most-asked topics, answers worth a second look, questions per day. |

## Architecture

```mermaid
flowchart LR
    A[PDF textbooks and uploads] --> B[ingest.py<br/>extract + clean text]
    B --> C[chunk.py<br/>sentence-aware chunks]
    C --> D[ChromaDB<br/>MiniLM embeddings]

    Q[Question] --> R[retrieve.py<br/>vector search + dedupe]
    D --> R
    R --> RR[Cross-encoder reranker]
    RR --> P[pipeline.py<br/>junk filter, query rewrite if weak,<br/>neighbor chunks]
    P --> AN[answer.py<br/>LLM answers from passages only]
    AN --> V[verify.py<br/>claim-by-claim fact-check]
    V -->|flagged sentence| AG[agent.py<br/>rewrite with feedback, max 2 rounds]
    AG --> V
    V --> API[FastAPI]
    API --> DB[(SQLite<br/>chats, messages, documents, topics)]
    API --> UI[React + Tailwind, 4 screens]
```

| Layer | Choice |
|---|---|
| PDF extraction | PyMuPDF, with cleaning for ligatures, glyph-name digits and running headers |
| Chunking | Sentence-aware, 1000 characters max, 200 overlap (fixed-size mode kept for comparison) |
| Embeddings | `all-MiniLM-L6-v2` (local, free) |
| Vector store | ChromaDB (cosine similarity) |
| Reranker | `cross-encoder/ms-marco-MiniLM-L-6-v2` (local, free) |
| LLM (answer, verifier, rewriting) | DeepSeek API through the OpenAI-compatible SDK |
| Backend | FastAPI, SQLite |
| Frontend | React (Vite) + Tailwind |

### API

| Endpoint | Purpose |
|---|---|
| `POST /ask` (also `/chat`) | Question in; answer, cited sources, fact-check and `chat_id` out |
| `GET /history`, `GET /history/{id}`, `DELETE /history/{id}` | Saved chats, including which passages each answer could see |
| `POST /upload` | Add a PDF: save, read, chunk, embed, index |
| `GET /documents`, `DELETE /documents/{id}` | Library (built-in books are protected from deletion) |
| `GET /profile` | Study statistics from the saved history |

## Security and guardrails

- Passwords are stored as PBKDF2-HMAC-SHA256 hashes; plaintext passwords are never persisted.
- Sessions use random HTTP-only cookies, hashed session tokens, expiry checks, logout invalidation, and login rate limits.
- Expensive question requests are rate-limited per signed-in user and client.
- Uploaded files are restricted to PDF signatures, a 20 MB limit, safe filenames, known subjects, and readable extracted text.
- User-owned chats, documents, topics, and retrieval metadata are scoped by `user_id`.
- State-changing requests from origins outside the configured allowlist are rejected. Set `STUDYMIND_ALLOWED_ORIGINS` as a comma-separated list in production.
- Responses include clickjacking, MIME-sniffing, referrer, cross-origin, and permissions-policy headers. Set `COOKIE_SECURE=1` only when serving through HTTPS; this also enables HSTS.
- The answer pipeline refuses missing source evidence, checks claims, exposes citations and discrepancies, and never presents a pipeline failure as a successful answer.

These controls reduce risk but do not make a local SQLite deployment production-ready by themselves. Production use still needs HTTPS termination, secret management, persistent/distributed rate limiting, backups, monitoring, dependency patching, and an external security review.

## Experiments and results

Every idea was tested before being kept. Some did not help, and that is reported too. Failures and fixes are written up in [failure_cases.md](failure_cases.md).

All numbers come from small test sets (12 to 30 questions). The LLM-based scores moved by about 5 to 10 points between identical runs, so treat differences of a few points as noise.

### 1. RAG vs a plain LLM (30 answerable + 10 questions the books do not cover)

| Measure | Plain LLM | StudyMind |
|---|---|---|
| Answerable questions with all key facts | 30/30 | 30/30 |
| Questions outside the books answered anyway | 10/10 | 0/10 |
| Citations with book and page | none | every answer |

Accuracy is tied: these are famous textbook topics that a strong LLM already knows, and the keyword checks are lenient. The difference is grounding. Some of the plain LLM's answers on the 10 out-of-scope questions were probably correct (for example the CAP theorem), so they are reported as "ungrounded", not "wrong".

### 2. Fixed-size vs sentence-aware chunking

| Metric | Fixed | Sentence |
|---|---|---|
| Chunks ending cleanly | 5% | 100% |
| Answers with verifier confidence >= 85 | 64% | 83% |
| Average verifier confidence | 90 | 90 |
| Key term in top-1 passage | 100% | 96% |
| Questions answered | 100% | 96% |

Sentence-aware chunking gives cleaner passages and fewer shaky answers, with no change in average confidence. One run, so "suggests", not "proves".

### 3. What the Verifier adds (planted errors)

- **Blatant errors** (a false sentence cited to a random passage), 30 answers: 30/30 flagged as unsupported, 0 false alarms on the clean answers. Average confidence 100 clean vs 84 corrupted.
- **Subtle errors** (one fact changed inside a correctly cited sentence, for example "constant time" to "linear time"), 29 answers: 29/29 flagged (20 unsupported, 9 partial), 0 of the untouched true sentences flagged. I read 5 of the 9 "partial" cases by hand and all 5 were genuinely false.
- Without a verifier, 100% of these errors reach the user. The wrong sentences are written by the same model family that judges them, so these are upper bounds.

### 4. Self-correcting loop

The first version looked perfect (7 of 7 rewrites reached 100) but a human read showed it was mostly adding citations and deleting uncited sentences, including analogies. After allowing a labeled, unscored analogy line, first-pass confidence rose from 92 to 99 and 1 of 25 answers needed a rewrite. The loop now also triggers on any flagged sentence, not only on a low average.

### 5. Completeness (a failure the verifier could not see)

The verifier checks faithfulness, not completeness: a handshake answer that never stated SYN, SYN+ACK, ACK scored 94 to 100. A deterministic key-fact test (whole-word matching, no LLM) caught it (10/12). The cause was retrieval: the right chunk ranked 9th and the LLM saw the top 5. Adding the next 2 chunks after each top passage fixed it (12/12 on one run) without refusing any previously answered question.

### 6. Query rewriting for vague questions

No measurable gain on 25 standard questions and about 75% slower, so it only runs when the first search looks weak. For one vague question ("What is flow control?", which the book teaches as "receive window" and "sliding window") it cut refusals from 5 of 6 runs to 2 of 6. With it on, out-of-scope questions were still refused 5/5, and average time went from 6.7 s to 10.4 s.

## Run it yourself

You need Python 3.12 and Node.js 20+. The textbook PDFs are **not** included (copyright). Use your own.

```bash
# 1. Backend
cd Backend
py -3.12 -m venv venv
venv\Scripts\activate            # Windows
pip install -r requirements.txt

# 2. Put your PDFs in Data/<Subject>/  (DSA, Networks, OS)

# 3. Add your API key (copy .env.example to Backend/.env and fill it in)

# 4. Build the search index (first run downloads two small models)
python embed_store.py

# 5. Start the API
uvicorn main:app --reload

# 6. Frontend (second terminal)
cd Frontend
npm install
npm run dev                      # open http://localhost:5173
```

Settings you can change in `Backend/pipeline.py`: `USE_EXPANSION`, `USE_NEIGHBORS`, `USE_JUNK_FILTER`, `NEIGHBOR_DEPTH`.

Evaluation scripts (all in `Backend/`, results saved to `Eval/`): `eval.py`, `compare_chunking.py`, `completeness_eval.py`, `final_check.py`, `compare_expansion.py`, `exp1_rag_vs_plain.py`, `exp2_verifier.py`, `exp2b_subtle.py`.

## Limitations

- **Small, easy test sets.** 12 to 30 questions, mostly textbook-definition questions. The test questions and their keyword checks were drafted with AI assistance, not taken from a real exam syllabus.
- **Keyword checks are a proxy.** A pass means certain words appear, not that the explanation is good.
- **The verifier is an LLM checking an LLM.** It caught planted errors, but it checks faithfulness to the cited passage, not completeness or explanation quality. It gave 100 to nearly every real answer on later runs, so it cannot rank good answers against each other.
- **Run-to-run variance.** Identical settings moved LLM-based scores by 5 to 10 points, and some questions flip between answered and refused.
- **Known weak spot.** "What is flow control?" stays borderline even after the fixes.
- **Source dependence.** Answer quality is bounded by what the PDFs contain and how well they extract. Scanned PDFs (images only) are rejected.
- **No accounts.** There is one shared history and profile, with no login.
- **Not run:** comparing OpenAI embeddings with MiniLM (planned, not done). The OS subject has no textbook loaded.
- **Cost and speed.** Each question makes 2 to 4 LLM calls and takes roughly 7 to 25 seconds on a laptop CPU.

## Roadmap

- Add an OS textbook and OS test questions
- Embedding comparison (OpenAI vs MiniLM)
- Retrieval scored against correct page numbers instead of keywords
- Streaming answers, quiz and flashcard generation, Docker deployment

## Notes on third-party content

The textbooks used for development are not redistributed. Add your own PDFs under `Data/`.