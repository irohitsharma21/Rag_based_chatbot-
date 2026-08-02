"""
Retrieval Service
- Loads FAISS index from disk
- Embeds the user query
- Returns top-K most relevant chunks
"""

import json
import numpy as np
import faiss
from pathlib import Path
from config import settings
from services.ingestion import get_embedding_model
from sentence_transformers.cross_encoder import CrossEncoder


# Cache loaded FAISS indexes in memory (keyed by kb_id)
_index_cache: dict[str, faiss.IndexFlatIP] = {}
_meta_cache: dict[str, dict] = {}
_reranker: CrossEncoder | None = None

def get_reranker() -> CrossEncoder:
    global _reranker
    if _reranker is None:
        print("[Retrieval] Loading CrossEncoder reranker: cross-encoder/ms-marco-MiniLM-L-6-v2")
        _reranker = CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2", max_length=512)
        print("[Retrieval] CrossEncoder loaded.")
    return _reranker


def _load_kb(kb_id: str) -> tuple[faiss.IndexFlatIP, list[dict]]:
    """Load (or return cached) index and chunk metadata for a KB."""
    storage_dir = settings.storage_dir / kb_id
    index_file = storage_dir / "index.faiss"
    meta_file = storage_dir / "metadata.json"

    if not index_file.exists():
        raise ValueError(f"Knowledge base '{kb_id}' not found. Please upload a document first.")

    # Reload if not cached (or could add mtime-based invalidation later)
    if kb_id not in _index_cache:
        _index_cache[kb_id] = faiss.read_index(str(index_file))

    if kb_id not in _meta_cache:
        with open(meta_file, "r", encoding="utf-8") as f:
            _meta_cache[kb_id] = json.load(f)

    return _index_cache[kb_id], _meta_cache[kb_id]["chunks"]


def invalidate_cache(kb_id: str):
    """Call this after adding new documents to a KB."""
    _index_cache.pop(kb_id, None)
    _meta_cache.pop(kb_id, None)


def search_kb(kb_id: str, query: str, top_k: int = 5) -> list[dict]:
    """
    Search a knowledge base for chunks most relevant to the query.
    Uses dense embeddings to get top 20 candidates, then reranks with a CrossEncoder.
    Returns top_k chunks with score, text, page, source.
    """
    model = get_embedding_model()
    reranker = get_reranker()
    index, chunks = _load_kb(kb_id)

    # 1. Embed query (single vector, normalized)
    query_embedding = model.encode(
        [query],
        normalize_embeddings=True,
    ).astype(np.float32)

    # 2. FAISS search — fetch top 20 candidates for reranking
    fetch_k = min(20, len(chunks))
    scores, indices = index.search(query_embedding, fetch_k)

    candidates = []
    for score, idx in zip(scores[0], indices[0]):
        if idx < 0:
            continue
        candidates.append(chunks[idx].copy())

    if not candidates:
        return []

    # 3. Rerank using CrossEncoder
    # Pair the query with each candidate text
    cross_inp = [[query, c["text"]] for c in candidates]
    cross_scores = reranker.predict(cross_inp)

    # Assign scores and sort
    for i in range(len(candidates)):
        candidates[i]["score"] = float(cross_scores[i])

    # Sort descending by CrossEncoder score
    candidates.sort(key=lambda x: x["score"], reverse=True)

    # 4. Return top K
    results = candidates[:top_k]

    return results
