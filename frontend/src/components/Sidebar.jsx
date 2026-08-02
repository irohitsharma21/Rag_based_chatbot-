import { deleteKnowledgeBase } from '../api/client';

/**
 * Sidebar component — logo, KB list, settings button.
 *
 * Props:
 *   kbs           – KnowledgeBase[]
 *   activeKbId    – string | null
 *   onSelectKb    – fn(kb)
 *   onNewKb       – fn() → open upload modal for new KB
 *   onRefresh     – fn() → refresh KB list
 *   onOpenSettings – fn()
 *   onToast       – fn({ type, message })
 */
export default function Sidebar({
  kbs,
  activeKbId,
  onSelectKb,
  onNewKb,
  onRefresh,
  onOpenSettings,
  onToast,
}) {
  async function handleDelete(e, kbId) {
    e.stopPropagation();
    if (!confirm('Delete this knowledge base? This cannot be undone.')) return;
    try {
      await deleteKnowledgeBase(kbId);
      onToast({ type: 'success', message: 'Knowledge base deleted.' });
      onRefresh();
    } catch (err) {
      onToast({ type: 'error', message: err.message });
    }
  }

  return (
    <aside className="sidebar">
      {/* Logo */}
      <div className="sidebar-header">
        <div className="logo">
          <div className="logo-icon">⚡</div>
          <div>
            <div className="logo-text">RAG Chat</div>
            <div className="logo-sub">Powered by Groq + FAISS</div>
          </div>
        </div>

        <button className="new-kb-btn" onClick={onNewKb}>
          <span>＋</span> New Knowledge Base
        </button>
      </div>

      {/* KB list */}
      <div className="sidebar-section-title">Knowledge Bases</div>
      <div className="kb-list">
        {kbs.length === 0 ? (
          <div className="kb-empty">
            No knowledge bases yet.<br />Upload a document to get started.
          </div>
        ) : (
          kbs.map((kb) => (
            <div
              key={kb.id}
              className={`kb-item ${activeKbId === kb.id ? 'active' : ''}`}
              onClick={() => onSelectKb(kb)}
            >
              <div className="kb-icon">📚</div>
              <div className="kb-info">
                <div className="kb-name">{kb.name}</div>
                <div className="kb-meta">
                  {kb.chunk_count.toLocaleString()} chunks · {kb.documents?.length ?? 0} doc{kb.documents?.length !== 1 ? 's' : ''}
                </div>
              </div>
              <button
                className="kb-delete-btn"
                onClick={(e) => handleDelete(e, kb.id)}
                title="Delete"
              >
                🗑
              </button>
            </div>
          ))
        )}
      </div>

      {/* Footer */}
      <div className="sidebar-footer">
        <button className="settings-btn" onClick={onOpenSettings}>
          ⚙️ &nbsp;Settings &amp; API Key
        </button>
      </div>
    </aside>
  );
}
