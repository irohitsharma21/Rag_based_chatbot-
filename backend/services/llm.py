"""
LLM Service — Groq async streaming integration
"""
from groq import AsyncGroq
from config import settings

SYSTEM_PROMPT = """You are a precise, knowledgeable legal assistant. Answer the user's question using ONLY the provided context from the knowledge base.

Guidelines:
- **Prioritize Evidence:** Identify the primary constitutional/legal basis for the answer, and distinguish it from merely related supporting provisions.
- **Ignore Tangents:** Do not use retrieved chunks that are only tangentially related to the specific question asked.
- **Be Honest about Confidence:** If the retrieved context does not adequately answer the question, explicitly state that the available evidence is insufficient. Do not guess or fabricate information beyond what the context provides.
- **Be concise, accurate, and well-structured.**
- Use markdown formatting where appropriate (bullet points, bold, code blocks).
- Quote or reference specific passages when useful."""


async def stream_response(
    query: str,
    chunks: list[dict],
    groq_api_key: str,
    model: str,
):
    """
    Async generator: streams tokens from Groq LLM using the retrieved context.
    """
    api_key = groq_api_key.strip() if groq_api_key else settings.groq_api_key
    if not api_key:
        raise ValueError(
            "No Groq API key provided. Please set it in Settings or add GROQ_API_KEY to backend/.env"
        )

    # Build context block from retrieved chunks
    context_parts = []
    for i, c in enumerate(chunks, start=1):
        source_label = f"[{i}] Source: {c.get('source', 'Unknown')}"
        page_label = f"Page {c.get('page', 'N/A')}" if c.get("page") else ""
        header = f"{source_label}{', ' + page_label if page_label else ''}"
        context_parts.append(f"{header}\n{c['text']}")

    context = "\n\n---\n\n".join(context_parts)

    client = AsyncGroq(api_key=api_key)

    stream = await client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": f"Knowledge Base Context:\n\n{context}\n\n---\n\nQuestion: {query}\n\nAnswer:",
            },
        ],
        max_tokens=1536,
        temperature=0.1,
        stream=True,
    )

    async for chunk in stream:
        delta = chunk.choices[0].delta.content
        if delta:
            yield delta
