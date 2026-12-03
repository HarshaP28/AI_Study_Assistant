<div align="center">

# StudyMind v2.0 — Evidence-Locked Multi-Agent AI Study Assistant

**A zero-hallucination, textbook-grounded study platform powered by Retrieval-Augmented Generation (RAG), Cross-Encoder neural reranking, NLI sentence-level fact-checking, automated self-correction, and real-time voice tutoring.**

[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 19](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![ChromaDB](https://img.shields.io/badge/Vector%20DB-ChromaDB-FF6F00?style=for-the-badge)](https://www.trychroma.com/)
[![SentenceTransformers](https://img.shields.io/badge/Reranker-MiniLM%20Cross--Encoder-6366F1?style=for-the-badge)](https://www.sbert.net/)
[![TailwindCSS](https://img.shields.io/badge/UI-TailwindCSS%20v4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)

</div>

---

## Showcase

### 1. Multi-Agent Workspace & System Telemetry HUD
![StudyMind Multi-Agent Dashboard](docs/images/studymind-dashboard-showcase.jpg)

### 2. End-to-End RAG Verification Architecture & Concept Knowledge Graph
![StudyMind Architecture and Knowledge Graph](docs/images/studymind-architecture-workflow.jpg)

---

## Why StudyMind?

Standard LLM chatbots frequently hallucinate formulas, invent textbook references, or assert unverified claims with high confidence. **StudyMind** solves this with a strict **Evidence-Locked Multi-Agent Pipeline**:

1. **Strict Textbook Grounding:** Every answer is synthesized exclusively from retrieved passages in your indexed PDF textbooks.
2. **Evidence Threshold Gate:** If claims cannot be verified against cited textbook passages after self-correction, StudyMind explicitly surfaces **`Insufficient textbook evidence`** rather than forcing an artificial 100% score.
3. **Adaptive Learning Path:** Analyzes your study history and weak areas to automatically connect struggling concepts with prerequisite topics and recommend what to study next.

---

## Core Features

| Feature | Description |
| :--- | :--- |
| **6 Autonomous AI Agents** | Study Copilot, Sentence Fact-Checker, Self-Correction Loop, Live Voice Partner, Socratic Oral Examiner, and Smart Study Scribe. |
| **Hybrid Vector + Neural Reranking** | Dense vector retrieval (`all-MiniLM-L6-v2` in ChromaDB) followed by `cross-encoder/ms-marco-MiniLM-L-6-v2` semantic reranking and deduplication. |
| **Sentence-by-Sentence Fact Auditor** | Splits answers into atomic claims, verifies entailment against source excerpts, and triggers up to 2 automated rewrite rounds when gaps are found. |
| **Live Voice Discussion (< 5s Target)** | Hands-free continuous Web Speech API conversation with live audio waveform and end-to-end latency telemetry (Transcription + Server + Total E2E ms/s). |
| **Socratic Oral Examiner (Viva Mode)** | Generates conceptual "Why / What happens if" diagnostic questions, grades spoken or typed answers with rubrics, and asks adaptive follow-ups. |
| **Concept Knowledge Graph & Workflow** | Dual-view interactive SVG roadmap + chronological **Start-to-End Workflow** checklist across subjects, with 1-click textbook filtering and prerequisite recommendations. |
| **Study Studio & Smart Scribe** | Generates grounded flashcards, multiple-choice quizzes, structured summaries, KaTeX math rendering, and formatted Markdown lecture notes. |
| **Interactive PDF Source Inspector** | Click any `[1]` citation badge to inspect the exact textbook snippet and rendered PDF page image via PyMuPDF. |

---

## How It Works (End-to-End Workflow)

```text
User Question / Voice Input
   │
   ▼
[1] Prompt Guardrails & Rate Limiter (Backend/guardrails.py, security.py)
   │
   ▼
[2] Semantic Search + Query Expansion (ChromaDB + all-MiniLM-L6-v2)
   │
   ▼
[3] Cross-Encoder Reranking & Deduplication (ms-marco-MiniLM-L-6-v2)
   │
   ▼
[4] Context-Locked Synthesis (DeepSeek V3 / ask_llm with [1], [2] citations)
   │
   ▼
[5] Atomic Claim Fact-Checker + Self-Correction Rewrite Loop (verify.py -> rewrite.py)
   │   ├── Verified claims >= threshold ──► "Verified by Textbook" + Confidence %
   │   └── Unsupported claims remain    ──► "Insufficient textbook evidence" warning
   ▼
[6] Persistence, Topic Analytics & Knowledge Graph Prerequisite Mapping (SQLite)
```

---

## Tech Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS v4, Lucide Icons, KaTeX, Web Speech API (`SpeechRecognition` & `speechSynthesis`)
- **Backend:** FastAPI, Uvicorn, Pydantic v2, Python `sqlite3`
- **AI / Retrieval:** OpenAI SDK (DeepSeek API), ChromaDB Persistent Vector Store, `sentence-transformers` (`all-MiniLM-L6-v2` & `cross-encoder/ms-marco-MiniLM-L-6-v2`)
- **Document Processing:** PyMuPDF (`fitz`), `pypdf` with custom glyph, small-caps, ligature, and running-header/footer cleaning

---

## Quick Start (Local Setup)

### Prerequisites
- **Python 3.11+** (tested on Python 3.12)
- **Node.js 18+** & **npm**
- A **DeepSeek API Key** (from [platform.deepseek.com](https://platform.deepseek.com/))

### 1. Clone the Repository
```bash
git clone https://github.com/HarshaP28/AI_Study_Assistant.git
cd AI_Study_Assistant
```

### 2. Configure the Backend
```bash
cd Backend
python -m venv venv
```

**Activate the virtual environment:**
- **Windows (PowerShell):**
  ```powershell
  .\venv\Scripts\Activate.ps1
  ```
- **macOS / Linux:**
  ```bash
  source venv/bin/activate
  ```

**Install Python dependencies and configure environment variables:**
```bash
pip install -r requirements.txt
cp .env.example .env
```
Open `Backend/.env` and set your API key:
```env
DEEPSEEK_API_KEY=sk-your-actual-deepseek-key
DEEPSEEK_MODEL=deepseek-chat
```

### 3. Add Textbooks & Build Vector Index (Optional CLI Step)
You can upload PDFs directly from the **Textbooks** tab in the web UI, **or** place PDF files inside subject folders (`Data/DSA/`, `Data/Networks/`, `Data/OS/`, or custom folders) and run:
```bash
# From the repository root (with Backend venv activated)
python Backend/embed_store.py
```
> *Note: The first run downloads `all-MiniLM-L6-v2` and `ms-marco-MiniLM-L-6-v2` (~90 MB each) locally.*

### 4. Configure & Start the Frontend
Open a second terminal in the repository root:
```bash
cd Frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

### 5. Start the Backend API
In your first terminal (inside `Backend/` with `venv` activated):
```bash
uvicorn main:app --host 127.0.0.1 --port 8000
```

> **Windows 1-Click Launcher:** Once `Backend/venv` and `Frontend/node_modules` are installed, you can launch both servers and open the browser automatically using:
> ```powershell
> .\run_studymind.ps1
> ```

Open **[http://127.0.0.1:5173](http://127.0.0.1:5173)** in your browser!

---

## How to Use StudyMind

1. **Sign In:** Register an account, log in, or click **Demo Student / Reviewer Instant Access** on the login screen for 1-click access.
2. **Select Subject or Add Your Own:** Use the **Focus Subject** dropdown or click **+ Add Subject** to create any custom course (e.g., *DBMS*, *Biology*, *Economics*, *Law*).
3. **Upload Textbooks:** Go to the **Textbooks** tab, choose a subject, and upload any PDF textbook. StudyMind automatically cleans, chunks, and indexes it into ChromaDB.
4. **Ask & Audit:** Ask any question in **Study Copilot**. Inspect inline `[1]` source badges to open the PDF page viewer, or open the **Fact-Check Drawer** to inspect claim-by-claim NLI scores and revision history.
5. **Voice Discussion & Oral Exam:**
   - Click **Voice Discussion** for continuous hands-free Q&A with real-time end-to-end latency telemetry.
   - Click **Oral Exam** to launch a Socratic Viva session graded against your textbooks.
6. **Knowledge Graph & Prerequisite Path:** Open **Analytics & Graph**, click any textbook card to filter its roadmap, and switch between **Concept Graph** and **Start-to-End Workflow** to see weak concepts and recommended prerequisites.

---

## API Reference

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check (`status`, `app`, `version`) |
| `GET` | `/system/status` | Loaded document count, subjects, and active guardrails |
| `POST` | `/auth/register`, `/auth/login`, `/auth/demo`, `/auth/logout` | Cookie-backed session authentication |
| `POST` | `/ask` (alias `/chat`) | Full RAG + Cross-Encoder + Fact-Check + Self-Correction pipeline |
| `POST` / `GET` / `DELETE` | `/upload`, `/documents`, `/documents/{doc_id}` | Upload, list, and delete user PDF textbooks |
| `GET` / `POST` | `/subjects` | List or create custom syllabus subjects |
| `GET` / `DELETE` | `/history`, `/history/{chat_id}` | Saved chat transcripts with verification & source logs |
| `GET` | `/profile` | Student analytics, confidence metrics, and topics needing review |
| `GET` | `/study/knowledge-graph` | Concept dependency graph, weak-node detection & prerequisite path |
| `POST` | `/study/voice-respond` | Low-latency verbal tutor response with server timing telemetry |
| `POST` | `/study/socratic/start`, `/study/socratic/evaluate` | Socratic oral viva exam generation and rubric grading |
| `POST` | `/study/flashcards`, `/study/quiz`, `/study/summary` | Grounded Study Studio generators |
| `GET` / `POST` / `DELETE` | `/study/notes`, `/study/format-note` | Smart Study Scribe speech-to-notes formatting and storage |
| `GET` | `/study/pdf-page` | Renders cited textbook PDF page image for source inspection |

---

## Repository Structure

```text
AI_Study_Assistant/
├── Backend/
│   ├── main.py              # FastAPI app, middleware, core chat/upload/auth routes
│   ├── agent.py             # Multi-round verification & self-correction orchestrator
│   ├── pipeline.py          # Smart retrieval + query expansion orchestration
│   ├── retrieve.py          # ChromaDB vector search + Cross-Encoder reranking
│   ├── verify.py            # Sentence-level claim auditor & evidence threshold gate
│   ├── rewrite.py           # Reflection loop to fix unsupported claims
│   ├── answer.py            # Context-locked DeepSeek LLM prompt & synthesis
│   ├── study_tools.py       # Knowledge graph, Voice tutor, Socratic viva, Study Studio
│   ├── analytics.py         # Topic tracking & student mastery metrics
│   ├── ingest.py / chunk.py # PDF text cleaning & sentence-aware chunking
│   ├── embed_store.py       # ChromaDB indexing utility
│   ├── database.py          # SQLite schema & queries
│   ├── guardrails.py        # Prompt injection & safety filters
│   ├── security.py          # Password hashing, session cookies, rate limiting
│   ├── requirements.txt     # Python dependencies
│   └── .env.example         # Environment variable template
├── Frontend/
│   ├── src/
│   │   ├── App.jsx          # Workspace state, navigation, modals
│   │   ├── utils/api.js     # API client (supports VITE_API_BASE)
│   │   └── components/      # ChatScreen, ConceptKnowledgeGraph, LiveVoiceAgentModal, etc.
│   └── package.json
├── Eval/                    # RAG vs Plain, Verifier, and Chunking evaluation benchmarks
├── docs/images/             # Showcase visuals for documentation
├── run_studymind.ps1        # Windows 1-click startup script
└── .gitignore
```

---

## Security & Privacy Highlights

- **Zero Secret Leakage:** `.env`, local SQLite DB (`studymind.db`), uploaded PDFs, and local vector indexes (`chroma_db/`) are excluded via `.gitignore`.
- **Prompt Injection Defense:** Incoming queries pass through [`Backend/guardrails.py`](Backend/guardrails.py) before hitting retrieval or LLM endpoints.
- **Hardened HTTP Headers & CORS:** Strict origin allowlist validation on mutating routes, `HttpOnly` session cookies, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and per-user rate limiting.

---

<div align="center">
Built to make AI studying transparent, auditable, and strictly grounded in real textbooks.
</div>
