from pathlib import Path
# pyrefly: ignore[missing-import]
import chromadb
# pyrefly: ignore[missing-import]
from sentence_transformers import SentenceTransformer

from ingest import ingest_all
from chunk import chunk_document

ROOT_DIR = Path(__file__).resolve().parent.parent
DB_PATH = str(ROOT_DIR / "chroma_db")       # absolute path to chroma_db on disk
DATA_DIR = str(ROOT_DIR / "Data")
MODEL_NAME = "all-MiniLM-L6-v2"             # free local embedding model, no API key needed
BATCH_SIZE = 128                            # how many chunks we embed at a time


def get_collection(mode="sentence"):
    """Opens (or creates) the shelf for one chunking mode.
    Separate shelves for 'sentence' and 'fixed' let us compare them later in the experiments."""
    client = chromadb.PersistentClient(path=DB_PATH)
    return client.get_or_create_collection(
        name=f"studymind_{mode}",
        metadata={"hnsw:space": "cosine"},  # compare meaning using cosine similarity
    )


def build_index(data_folder=DATA_DIR, mode="sentence"):
    """Reads every PDF, chunks it, embeds each chunk, and files it in ChromaDB."""
    print(f"Loading embedding model '{MODEL_NAME}' (first run downloads ~90 MB)...")
    model = SentenceTransformer(MODEL_NAME)
    collection = get_collection(mode)

    docs = ingest_all(data_folder)
    total = 0
    for doc in docs:
        chunks = chunk_document(doc, mode)
        print(f"{doc['subject']} | {doc['filename']}: {len(chunks)} chunks")

        for i in range(0, len(chunks), BATCH_SIZE):
            batch = chunks[i:i + BATCH_SIZE]
            texts = [c["text"] for c in batch]
            vectors = model.encode(texts, normalize_embeddings=True).tolist()

            # upsert = add new, or overwrite if the id already exists (safe to re-run)
            collection.upsert(
                ids=[c["chunk_id"] for c in batch],
                documents=texts,
                embeddings=vectors,
                metadatas=[
                    {
                        "subject": c["subject"],
                        "filename": c["filename"],
                        "page_start": c["page_start"],
                        "page_end": c["page_end"],
                    }
                    for c in batch
                ],
            )
        total += len(chunks)

    print(f"\nDone. Stored {total} chunks. Collection now holds {collection.count()} items.")


# Sanity check: build the index, then ask one test question
if __name__ == "__main__":
    build_index(mode="sentence")

    model = SentenceTransformer(MODEL_NAME)
    collection = get_collection("sentence")
    question = "What is a linked list?"
    q_vector = model.encode([question], normalize_embeddings=True).tolist()
    results = collection.query(query_embeddings=q_vector, n_results=3)

    print(f"\nTest question: {question}")
    for text, meta, dist in zip(results["documents"][0], results["metadatas"][0], results["distances"][0]):
        print(f"\n[{meta['filename']} | pages {meta['page_start']}-{meta['page_end']} | distance {dist:.3f}]")
        print(text[:250] + "...")
