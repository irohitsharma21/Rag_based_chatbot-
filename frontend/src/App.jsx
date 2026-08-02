import { useState, useEffect, useRef, useCallback } from 'react';
import Sidebar from './components/Sidebar';
import MessageBubble from './components/MessageBubble';
import SettingsModal from './components/SettingsModal';
import UploadModal from './components/UploadModal';
import { fetchKnowledgeBases, streamChat } from './api/client';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function Toast({ toasts }) {
  return (
    <div className="toast-container">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.type}`}>
          <span>{t.type === 'success' ? '✓' : t.type === 'error' ? '✕' : 'ℹ'}</span>
          {t.message}
        </div>
      ))}
    </div>
  );
}

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [kbs, setKbs]               = useState([]);
  const [activeKb, setActiveKb]     = useState(null);
  const [messages, setMessages]     = useState([]);
  const [input, setInput]           = useState('');
  const [isLoading, setIsLoading]   = useState(false);
  const [toasts, setToasts]         = useState([]);
  const [showSettings, setShowSettings] = useState(false);
  const [showUpload, setShowUpload]     = useState(false);
  const [groqApiKey, setGroqApiKey] = useState(() => sessionStorage.getItem('groq_key') || '');
  const [selectedModel, setSelectedModel] = useState('llama-3.1-8b-instant');

  const chatEndRef   = useRef(null);
  const inputRef     = useRef(null);
  const abortRef     = useRef(null);

  // ── Toast system ─────────────────────────────────────────────────
  const addToast = useCallback(({ type, message }) => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  // ── Load KBs ─────────────────────────────────────────────────────
  const loadKbs = useCallback(async () => {
    try {
      const data = await fetchKnowledgeBases();
      setKbs(data);
      // Auto-select first KB if none selected
      if (!activeKb && data.length > 0) {
        setActiveKb(data[0]);
      }
    } catch {
      // backend might not be running yet — silent
    }
  }, [activeKb]);

  useEffect(() => { loadKbs(); }, []);

  // ── Auto-scroll ───────────────────────────────────────────────────
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ── Save Groq key to session storage ─────────────────────────────
  useEffect(() => {
    sessionStorage.setItem('groq_key', groqApiKey);
  }, [groqApiKey]);

  // ── Send message ──────────────────────────────────────────────────
  async function handleSend() {
    const query = input.trim();
    if (!query || isLoading) return;

    if (!activeKb) {
      addToast({ type: 'error', message: 'Please select or create a knowledge base first.' });
      return;
    }
    if (!groqApiKey) {
      addToast({ type: 'info', message: 'Please set your Groq API key in Settings.' });
      setShowSettings(true);
      return;
    }

    setInput('');
    setIsLoading(true);

    // Add user message
    const userMsgId = Date.now();
    setMessages((prev) => [...prev, { id: userMsgId, role: 'user', content: query }]);

    // Add AI placeholder
    const aiMsgId = Date.now() + 1;
    setMessages((prev) => [
      ...prev,
      {
        id: aiMsgId,
        role: 'ai',
        content: '',
        isStreaming: true,
        stages: { current: 'searching', message: 'Searching knowledge base...', completed: [] },
        sources: [],
      },
    ]);

    abortRef.current = new AbortController();

    try {
      await streamChat({
        query,
        kbId: activeKb.id,
        groqApiKey,
        model: selectedModel,
        signal: abortRef.current.signal,
        onEvent: (event) => {
          switch (event.type) {
            case 'stage':
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === aiMsgId
                    ? {
                        ...m,
                        stages: {
                          current: event.stage,
                          message: event.message,
                          completed: m.stages
                            ? [...m.stages.completed, ...(m.stages.current && m.stages.current !== event.stage ? [m.stages.current] : [])]
                            : [],
                        },
                      }
                    : m
                )
              );
              break;

            case 'token':
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === aiMsgId
                    ? { ...m, content: m.content + event.content, stages: null }
                    : m
                )
              );
              break;

            case 'sources':
              setMessages((prev) =>
                prev.map((m) => (m.id === aiMsgId ? { ...m, sources: event.sources } : m))
              );
              break;

            case 'done':
              setMessages((prev) =>
                prev.map((m) => (m.id === aiMsgId ? { ...m, isStreaming: false, stages: null } : m))
              );
              setIsLoading(false);
              break;

            case 'error':
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === aiMsgId
                    ? { ...m, content: `⚠️ ${event.message}`, isStreaming: false, stages: null }
                    : m
                )
              );
              setIsLoading(false);
              addToast({ type: 'error', message: event.message });
              break;
          }
        },
      });
    } catch (err) {
      if (err.name !== 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId
              ? { ...m, content: `⚠️ ${err.message}`, isStreaming: false, stages: null }
              : m
          )
        );
        addToast({ type: 'error', message: err.message });
      }
      setIsLoading(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  function handleSaveSettings({ groqApiKey: key, model }) {
    setGroqApiKey(key);
    setSelectedModel(model);
    addToast({ type: 'success', message: 'Settings saved.' });
  }

  return (
    <div className="app">
      {/* Sidebar */}
      <Sidebar
        kbs={kbs}
        activeKbId={activeKb?.id}
        onSelectKb={(kb) => { setActiveKb(kb); setMessages([]); }}
        onNewKb={() => setShowUpload(true)}
        onRefresh={loadKbs}
        onOpenSettings={() => setShowSettings(true)}
        onToast={addToast}
      />

      {/* Main content */}
      <div className="main-area">
        {/* Topbar */}
        <div className="topbar">
          <div className="topbar-left">
            {activeKb ? (
              <div className="topbar-kb-badge">
                <div className="kb-indicator" />
                {activeKb.name}
                <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                  · {activeKb.chunk_count?.toLocaleString()} chunks
                </span>
              </div>
            ) : (
              <div className="topbar-no-kb">No knowledge base selected</div>
            )}
          </div>

          <select
            id="model-select"
            className="model-selector"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
          >
            <option value="llama-3.1-8b-instant">Llama 3.1 8B (Fast)</option>
            <option value="llama-3.3-70b-versatile">Llama 3.3 70B (Best)</option>
            <option value="mixtral-8x7b-32768">Mixtral 8x7B (32K ctx)</option>
          </select>
        </div>

        {/* Chat area */}
        <div className="chat-area" id="chat-area">
          {messages.length === 0 ? (
            <div className="welcome-screen">
              <div className="welcome-orb">⚡</div>
              <h1 className="welcome-title">RAG Chat</h1>
              <p className="welcome-sub">
                Upload your documents and ask anything. Powered by FAISS semantic search and Groq's ultra-fast LLM inference.
              </p>
              <div className="welcome-steps">
                <div className="welcome-step"><span>1️⃣</span> Upload a PDF or document</div>
                <div className="welcome-step"><span>2️⃣</span> Select a knowledge base</div>
                <div className="welcome-step"><span>3️⃣</span> Ask anything about it</div>
              </div>
              {!activeKb && (
                <button
                  className="btn-primary"
                  style={{ marginTop: 8 }}
                  onClick={() => setShowUpload(true)}
                >
                  📤 Upload Your First Document
                </button>
              )}
            </div>
          ) : (
            messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                role={msg.role}
                content={msg.content}
                isStreaming={msg.isStreaming}
                stages={msg.stages}
                sources={msg.sources}
              />
            ))
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Input area */}
        <div className="input-area">
          <div className="input-wrapper">
            {/* Drop zone for uploading to active KB */}
            <label
              className={`upload-drop-zone`}
              htmlFor="quick-upload"
              style={{ cursor: 'pointer' }}
            >
              <input
                id="quick-upload"
                type="file"
                accept=".pdf,.txt,.md,.docx"
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files[0]) setShowUpload(true);
                }}
              />
              <div className="upload-icon-circle">📄</div>
              <div className="upload-text">
                <strong>Upload document</strong>
                <span>PDF, DOCX, TXT, Markdown · Click or drag</span>
              </div>
              <button
                className="btn-secondary"
                style={{ fontSize: 12, padding: '6px 14px' }}
                onClick={(e) => { e.preventDefault(); setShowUpload(true); }}
              >
                Browse
              </button>
            </label>

            {/* Chat input */}
            <div className="chat-input-row">
              <textarea
                id="chat-input"
                ref={inputRef}
                className="chat-input"
                placeholder={activeKb ? `Ask anything about "${activeKb.name}"...` : 'Select a knowledge base to start chatting...'}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isLoading || !activeKb}
                rows={1}
                style={{ resize: 'none' }}
              />
              <button
                id="send-btn"
                className="send-btn"
                onClick={handleSend}
                disabled={isLoading || !input.trim() || !activeKb}
                title="Send (Enter)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      {showSettings && (
        <SettingsModal
          groqApiKey={groqApiKey}
          selectedModel={selectedModel}
          onSave={handleSaveSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showUpload && (
        <UploadModal
          existingKbs={kbs}
          onSuccess={(result) => {
            loadKbs();
            // Auto-switch to the newly created/updated KB
            setActiveKb({ id: result.kb_id, name: result.name, chunk_count: result.total_chunks });
            setMessages([]);
          }}
          onClose={() => setShowUpload(false)}
          onToast={addToast}
        />
      )}

      {/* Toast notifications */}
      <Toast toasts={toasts} />
    </div>
  );
}
