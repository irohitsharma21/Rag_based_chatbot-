const API_BASE = 'http://localhost:8000/api';

export async function fetchKnowledgeBases() {
  const res = await fetch(`${API_BASE}/knowledge-bases`);
  if (!res.ok) throw new Error('Failed to fetch knowledge bases');
  return res.json();
}

export async function deleteKnowledgeBase(kbId) {
  const res = await fetch(`${API_BASE}/knowledge-bases/${kbId}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete knowledge base');
  return res.json();
}

export async function uploadDocument({ file, kbName, kbId = null }) {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('kb_name', kbName);
  if (kbId) formData.append('kb_id', kbId);

  const res = await fetch(`${API_BASE}/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Upload failed' }));
    throw new Error(err.detail || 'Upload failed');
  }
  return res.json();
}

/**
 * Stream a chat response from the RAG pipeline.
 * Calls onEvent(event) for each SSE event received.
 *
 * Event shapes:
 *   { type: 'stage',   stage: string, message: string }
 *   { type: 'token',   content: string }
 *   { type: 'sources', sources: Source[] }
 *   { type: 'done' }
 *   { type: 'error',   message: string }
 */
export async function streamChat({ query, kbId, groqApiKey, model, onEvent, signal }) {
  const res = await fetch(`${API_BASE}/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      kb_id: kbId,
      groq_api_key: groqApiKey,
      model,
    }),
    signal,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Request failed' }));
    throw new Error(err.detail || 'Chat request failed');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    // SSE lines end with \n\n — process complete events
    const parts = buffer.split('\n\n');
    buffer = parts.pop(); // keep incomplete last chunk

    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith('data: ')) continue;
      try {
        const data = JSON.parse(line.slice(6));
        onEvent(data);
      } catch {
        // skip malformed lines
      }
    }
  }
}
