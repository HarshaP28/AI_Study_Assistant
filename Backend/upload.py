import os
import re
import time
from pathlib import Path

from chunk import chunk_document
from database import add_document, list_documents, add_subject
from embed_store import get_collection
from ingest import read_pdf
from retrieve import _get_model

DATA_DIR = Path(__file__).parent.parent / "Data"
KNOWN_SUBJECTS = {"DSA", "Networks", "OS"}
MAX_MB = 20
MAX_BYTES = MAX_MB * 1024 * 1024
MODE = "sentence"   # the chunking mode the live search uses


class UploadError(Exception):
    """A problem the user can understand and fix. 'status' is the HTTP code to return."""

    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


def safe_filename(name):
    """Keeps letters, digits, dot, dash, underscore and space. Removes folders and odd characters."""
    stem, _ = os.path.splitext(os.path.basename(name or "").strip())
    stem = re.sub(r"[^A-Za-z0-9._ -]+", "_", stem).strip(" ._") or "document"
    return f"{stem[:100]}.pdf"


def index_chunks(chunks, user_id=None, batch_size=128):
    """Embeds the chunks and files them in ChromaDB (same method as embed_store.py)."""
    model = _get_model()  # reuses the model the search already loaded
    collection = get_collection(MODE)
    for i in range(0, len(chunks), batch_size):
        batch = chunks[i:i + batch_size]
        texts = [c["text"] for c in batch]
        vectors = model.encode(texts, normalize_embeddings=True).tolist()
        collection.upsert(
            ids=[c["chunk_id"] for c in batch],
            documents=texts,
            embeddings=vectors,
            metadatas=[{"subject": c["subject"], "filename": c["filename"], "user_id": user_id or 0,
                        "page_start": c["page_start"], "page_end": c["page_end"]} for c in batch],
        )


def remove_from_index(filename, user_id=None):
    where = {"$and": [{"filename": filename}, {"user_id": user_id or 0}]}
    get_collection(MODE).delete(where=where)


def process_upload(original_name, data, subject, user_id):
    """Checks the upload, saves it under Data/<subject>/, reads and cleans it with ingest.read_pdf,
    chunks it, indexes it, and records it. Returns a summary dict."""
    started = time.time()

    clean_sub = re.sub(r"[^A-Za-z0-9 _-]", "", subject or "").strip()
    if not clean_sub:
        raise UploadError(400, "Subject name must contain valid letters or numbers.")
    subject = clean_sub
    if not (original_name or "").lower().endswith(".pdf"):
        raise UploadError(400, "Only PDF files are accepted.")
    if not data.startswith(b"%PDF"):
        raise UploadError(400, "This file does not look like a real PDF.")
    if len(data) > MAX_BYTES:
        raise UploadError(413, f"The file is larger than {MAX_MB} MB.")

    filename = safe_filename(original_name)
    taken = any(DATA_DIR.glob(f"*/{filename}")) or any(
        d["filename"] == filename and d.get("user_id") == user_id for d in list_documents(user_id)
    )
    if taken:
        raise UploadError(409, f"A document named '{filename}' already exists. Rename your file and upload it again.")

    folder = DATA_DIR / subject
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / filename
    path.write_bytes(data)

    try:
        pages = read_pdf(str(path))
        if not pages:
            raise UploadError(422, "No readable text found. This may be a scanned PDF (images only).")
        chunks = chunk_document({"subject": subject, "filename": filename, "pages": pages}, MODE)
        if not chunks:
            raise UploadError(422, "The PDF has too little text to index.")
        index_chunks(chunks, user_id=user_id)
    except UploadError:
        path.unlink(missing_ok=True)
        raise
    except Exception as e:
        path.unlink(missing_ok=True)
        try:
            remove_from_index(filename, user_id=user_id)  # undo a half-finished index
        except Exception:
            pass
        raise UploadError(500, f"Could not process this PDF: {e}")

    add_subject(subject, user_id)
    doc_id = add_document(filename, subject, len(data), len(chunks), "uploaded", user_id=user_id)
    return {"id": doc_id, "filename": filename, "subject": subject, "pages": len(pages),
            "chunks": len(chunks), "seconds": round(time.time() - started, 1)}


def remove_document_files(doc):
    """Deletes an uploaded document's chunks from the search index and its file from Data/."""
    remove_from_index(doc["filename"], user_id=doc.get("user_id"))
    (DATA_DIR / doc["subject"] / doc["filename"]).unlink(missing_ok=True)


def sync_existing_documents():
    """On startup: lists the books already in Data/ in the documents table (as 'built-in'),
    with the number of chunks each one has in the search index."""
    known = {(d["filename"], d["subject"]) for d in list_documents()}
    collection = get_collection(MODE)
    for pdf in sorted(DATA_DIR.glob("*/*.pdf")):
        subject, name = pdf.parent.name, pdf.name
        if (name, subject) in known:
            continue
        found = collection.get(where={"filename": name}, include=["metadatas"])
        n = len(found["ids"])
        add_document(name, subject, pdf.stat().st_size, n, "built-in" if n else "not indexed")