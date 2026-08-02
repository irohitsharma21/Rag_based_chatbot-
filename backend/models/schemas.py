from pydantic import BaseModel
from typing import Optional, List


class ChatRequest(BaseModel):
    query: str
    kb_id: str
    groq_api_key: Optional[str] = None
    model: Optional[str] = "llama-3.1-8b-instant"


class Source(BaseModel):
    text: str
    page: Optional[int] = None
    source: str
    score: float


class KnowledgeBaseInfo(BaseModel):
    id: str
    name: str
    documents: List[str]
    chunk_count: int
    created_at: str
    updated_at: Optional[str] = None


class UploadResponse(BaseModel):
    kb_id: str
    name: str
    chunks_created: int
    total_chunks: int
    message: str
