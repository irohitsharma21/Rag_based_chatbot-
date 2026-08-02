"""
Chat Router — SSE streaming with animated pipeline stages
"""

import json
import asyncio
from fastapi import APIRouter
from fastapi.responses import StreamingResponse

from models.schemas import ChatRequest
from services.retrieval import search_kb
from services.llm import stream_response
from config import settings

router = APIRouter()


def _sse(data: dict) -> str:
    """Format a dict as an SSE data line."""
    return f"data: {json.dumps(data)}\n\n"


async def generate_stream(query: str, kb_id: str, groq_api_key: str, model: str):
    """
    Full RAG pipeline as an async SSE generator.

    Emits stage events so the UI can animate each step:
      { type: "stage", stage: "searching"|"extracting"|"thinking"|"generating", message: str }
      { type: "token",  content: str }
      { type: "sources", sources: [...] }
      { type: "done" }
      { type: "error",  message: str }
    """
    try:
        # ── Stage 1: Searching ──────────────────────────────────────────────
        yield _sse({"type": "stage", "stage": "searching", "message": "Searching knowledge base..."})

        chunks = search_kb(kb_id, query, top_k=settings.top_k)

        if not chunks:
            yield _sse({
                "type": "error",
                "message": "No relevant content found in the knowledge base for this question. Try rephrasing or upload more documents."
            })
            return

        # ── Stage 2: Extracting ─────────────────────────────────────────────
        yield _sse({
            "type": "stage",
            "stage": "extracting",
            "message": f"Found {len(chunks)} relevant passage{'s' if len(chunks) != 1 else ''}...",
        })
        await asyncio.sleep(0.15)  # brief pause so UI can render the stage

        # ── Stage 3: Thinking ───────────────────────────────────────────────
        yield _sse({"type": "stage", "stage": "thinking", "message": "Analyzing context with AI..."})
        await asyncio.sleep(0.2)

        # ── Stage 4: Generating ─────────────────────────────────────────────
        yield _sse({"type": "stage", "stage": "generating", "message": "Generating your answer..."})

        # Stream LLM tokens from Groq
        async for token in stream_response(query, chunks, groq_api_key, model):
            yield _sse({"type": "token", "content": token})

        # ── Sources ─────────────────────────────────────────────────────────
        sources = [
            {
                "text": c["text"][:300] + ("..." if len(c["text"]) > 300 else ""),
                "page": c.get("page"),
                "source": c.get("source", "Unknown"),
                "score": c.get("score", 0.0),
            }
            for c in chunks
        ]
        yield _sse({"type": "sources", "sources": sources})

        # ── Done ─────────────────────────────────────────────────────────────
        yield _sse({"type": "done"})

    except Exception as e:
        yield _sse({"type": "error", "message": str(e)})


@router.post("/chat/stream")
async def chat_stream(request: ChatRequest):
    """
    POST /api/chat/stream
    Returns a Server-Sent Events stream with pipeline stage updates and LLM tokens.
    """
    return StreamingResponse(
        generate_stream(
            query=request.query,
            kb_id=request.kb_id,
            groq_api_key=request.groq_api_key or "",
            model=request.model or settings.default_model,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )
