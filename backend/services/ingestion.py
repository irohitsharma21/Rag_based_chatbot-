"""
Ingestion Service
- Parses PDF/DOCX/TXT files
- Chunks text with overlap
- Embeds chunks using sentence-transformers (all-MiniLM-L6-v2)
- Builds and persists FAISS index
"""

import fitz  # PyMuPDF
import json
import numpy as np
import faiss
import os
from pathlib import Path
from datetime import datetime
from sentence_transformers import SentenceTransformer
from langchain_text_splitters import RecursiveCharacterTextSplitter
from config import settings

# --- Singleton embedding model (loaded once) ---
_model: SentenceTransformer | None = None


def get_embedding_model() -> SentenceTransformer:
    global _model
    if _model is None:
        print(f"[Ingestion] Loading embedding model: {settings.embedding_model}")
        _model = SentenceTransformer(settings.embedding_model)
        print("[Ingestion] Embedding model loaded.")
    return _model


# --- Text Extraction ---

def extract_text_from_pdf(file_path: str) -> list[dict]:
    """Extract text page-by-page using PyMuPDF (very fast)."""
    doc = fitz.open(file_path)
    pages = []
    for page_num, page in enumerate(doc, start=1):
        text = page.get_text("text")
        cleaned = " ".join(text.split())  # normalize whitespace
        if cleaned.strip():
            pages.append({"text": cleaned, "page": page_num})
    doc.close()
    return pages


def extract_text_from_txt(file_path: str) -> list[dict]:
    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
        text = f.read()
    return [{"text": text, "page": 1}]


def extract_text_from_docx(file_path: str) -> list[dict]:
    from docx import Document
    doc = Document(file_path)
    text = "\n".join([p.text for p in doc.paragraphs if p.text.strip()])
    return [{"text": text, "page": 1}]


def extract_text(file_path: str, filename: str) -> list[dict]:
    ext = Path(filename).suffix.lower()
    if ext == ".pdf":
        return extract_text_from_pdf(file_path)
    elif ext in (".txt", ".md"):
        return extract_text_from_txt(file_path)
    elif ext == ".docx":
        return extract_text_from_docx(file_path)
    else:
        raise ValueError(f"Unsupported file type: {ext}")


# --- Chunking ---

def chunk_pages(pages: list[dict], chunk_size: int, chunk_overlap: int) -> list[dict]:
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        separators=[
            "\nArticle ", "\nSection ", "\nChapter ", "\nPart ", "\nSchedule ", 
            "\n\n", "\n", ". ", " ", ""
        ],
    )
    chunks = []
    for page in pages:
        page_chunks = splitter.split_text(page["text"])
        for chunk in page_chunks:
            stripped = chunk.strip()
            if stripped and len(stripped) > 20:  # skip tiny fragments
                chunks.append({"text": stripped, "page": page["page"]})
    return chunks


# --- FAISS Index ---

def build_faiss_index(embeddings: np.ndarray) -> faiss.IndexFlatIP:
    """Build inner-product (cosine, since embeddings are normalized) FAISS index."""
    dimension = embeddings.shape[1]
    index = faiss.IndexFlatIP(dimension)
    index.add(embeddings.astype(np.float32))
    return index


# --- Main ingestion entry point ---

def create_or_update_kb(kb_id: str, kb_name: str, file_path: str, filename: str) -> dict:
    """
    Process a file and add it to a knowledge base.
    If the KB already exists, merges with existing chunks and rebuilds the FAISS index.
    Returns info dict with counts.
    """
    model = get_embedding_model()
    storage_dir = settings.storage_dir / kb_id
    storage_dir.mkdir(parents=True, exist_ok=True)

    meta_file = storage_dir / "metadata.json"

    # Load existing KB metadata if it exists
    if meta_file.exists():
        with open(meta_file, "r", encoding="utf-8") as f:
            kb_meta = json.load(f)
        existing_chunks: list[dict] = kb_meta.get("chunks", [])
    else:
        kb_meta = {
            "id": kb_id,
            "name": kb_name,
            "created_at": datetime.now().isoformat(),
            "documents": [],
            "chunks": [],
        }
        existing_chunks = []

    # --- Extract & chunk new file ---
    print(f"[Ingestion] Extracting text from: {filename}")
    pages = extract_text(file_path, filename)
    print(f"[Ingestion] Extracted {len(pages)} pages/sections. Chunking...")
    new_chunks = chunk_pages(pages, settings.chunk_size, settings.chunk_overlap)

    for chunk in new_chunks:
        chunk["source"] = filename

    print(f"[Ingestion] Created {len(new_chunks)} chunks. Embedding...")

    all_chunks = existing_chunks + new_chunks

    # --- Embed all chunks (batch for speed) ---
    texts = [c["text"] for c in all_chunks]
    embeddings = model.encode(
        texts,
        batch_size=64,
        show_progress_bar=False,
        normalize_embeddings=True,  # required for cosine via IndexFlatIP
    )

    # --- Build and save FAISS index ---
    index = build_faiss_index(embeddings)
    faiss.write_index(index, str(storage_dir / "index.faiss"))
    print(f"[Ingestion] FAISS index saved. Total chunks: {len(all_chunks)}")

    # --- Update and save metadata ---
    kb_meta["chunks"] = all_chunks
    docs = kb_meta.get("documents", [])
    if filename not in docs:
        docs.append(filename)
    kb_meta["documents"] = docs
    kb_meta["chunk_count"] = len(all_chunks)
    kb_meta["updated_at"] = datetime.now().isoformat()
    kb_meta["name"] = kb_name  # allow rename on update

    with open(meta_file, "w", encoding="utf-8") as f:
        json.dump(kb_meta, f, indent=2, ensure_ascii=False)

    return {
        "kb_id": kb_id,
        "name": kb_name,
        "chunks_created": len(new_chunks),
        "total_chunks": len(all_chunks),
    }
