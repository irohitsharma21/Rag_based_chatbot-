"""
Upload Router — handles file upload and KB ingestion
"""

import os
import uuid
import aiofiles
from pathlib import Path
from fastapi import APIRouter, UploadFile, File, Form, HTTPException

from services.ingestion import create_or_update_kb
from services.retrieval import invalidate_cache

router = APIRouter()

ALLOWED_EXTENSIONS = {".pdf", ".txt", ".md", ".docx"}
MAX_FILE_SIZE_MB = 200


@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    kb_name: str = Form(...),
    kb_id: str = Form(None),
):
    """
    Upload a document (PDF/DOCX/TXT/MD) and ingest it into a knowledge base.
    - If kb_id is provided, adds to existing KB.
    - If kb_id is omitted, creates a new KB with a generated ID.
    """
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(ALLOWED_EXTENSIONS)}",
        )

    # Generate new KB ID if not provided
    if not kb_id or kb_id.strip() == "":
        kb_id = str(uuid.uuid4())[:8]

    # Save file to temp path
    tmp_dir = Path("tmp")
    tmp_dir.mkdir(exist_ok=True)
    tmp_path = tmp_dir / f"{uuid.uuid4()}{ext}"

    try:
        content = await file.read()

        size_mb = len(content) / (1024 * 1024)
        if size_mb > MAX_FILE_SIZE_MB:
            raise HTTPException(
                status_code=413,
                detail=f"File too large ({size_mb:.1f}MB). Maximum: {MAX_FILE_SIZE_MB}MB",
            )

        async with aiofiles.open(tmp_path, "wb") as f:
            await f.write(content)

        # Run ingestion (CPU-bound but fast enough for async context)
        result = create_or_update_kb(
            kb_id=kb_id,
            kb_name=kb_name.strip(),
            file_path=str(tmp_path),
            filename=file.filename,
        )

        # Invalidate retrieval cache so next query uses fresh index
        invalidate_cache(kb_id)

        return {
            "kb_id": result["kb_id"],
            "name": result["name"],
            "chunks_created": result["chunks_created"],
            "total_chunks": result["total_chunks"],
            "message": f"✅ Successfully ingested '{file.filename}' — {result['chunks_created']} chunks indexed.",
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {str(e)}")
    finally:
        if tmp_path.exists():
            os.remove(tmp_path)
