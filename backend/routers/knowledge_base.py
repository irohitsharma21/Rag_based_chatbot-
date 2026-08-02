"""
Knowledge Base Router — list and delete knowledge bases
"""

import json
import shutil
from pathlib import Path
from fastapi import APIRouter, HTTPException
from config import settings
from services.retrieval import invalidate_cache

router = APIRouter()


@router.get("/knowledge-bases")
async def list_knowledge_bases():
    """Return all knowledge bases with their metadata."""
    storage_dir = settings.storage_dir
    if not storage_dir.exists():
        return []

    kbs = []
    for kb_dir in storage_dir.iterdir():
        if not kb_dir.is_dir():
            continue
        meta_file = kb_dir / "metadata.json"
        if not meta_file.exists():
            continue
        try:
            with open(meta_file, "r", encoding="utf-8") as f:
                meta = json.load(f)
            kbs.append({
                "id": meta["id"],
                "name": meta["name"],
                "documents": meta.get("documents", []),
                "chunk_count": meta.get("chunk_count", 0),
                "created_at": meta.get("created_at", ""),
                "updated_at": meta.get("updated_at", meta.get("created_at", "")),
            })
        except Exception:
            continue  # skip corrupted entries

    # Sort by most recently updated first
    kbs.sort(key=lambda x: x.get("updated_at", ""), reverse=True)
    return kbs


@router.delete("/knowledge-bases/{kb_id}")
async def delete_knowledge_base(kb_id: str):
    """Delete a knowledge base and all its files."""
    kb_dir = settings.storage_dir / kb_id
    if not kb_dir.exists():
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_id}' not found.")
    shutil.rmtree(kb_dir)
    invalidate_cache(kb_id)
    return {"message": f"Knowledge base '{kb_id}' deleted successfully."}


@router.get("/knowledge-bases/{kb_id}")
async def get_knowledge_base(kb_id: str):
    """Get detailed info about a single KB."""
    meta_file = settings.storage_dir / kb_id / "metadata.json"
    if not meta_file.exists():
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_id}' not found.")
    with open(meta_file, "r", encoding="utf-8") as f:
        return json.load(f)
