import { useState, useRef } from 'react';
import { uploadDocument } from '../api/client';

/**
 * Upload modal — create a new KB or add to an existing one.
 *
 * Props:
 *   existingKbs – KnowledgeBase[] for "add to existing" option
 *   onSuccess   – fn(result) after successful upload
 *   onClose     – fn()
 *   onToast     – fn({ type, message })
 */
export default function UploadModal({ existingKbs, onSuccess, onClose, onToast }) {
  const [file, setFile]         = useState(null);
  const [kbName, setKbName]     = useState('');
  const [kbId, setKbId]         = useState('new');   // 'new' or existing kb id
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress]   = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const fileRef = useRef();

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) pickFile(f);
  }

  function pickFile(f) {
    const allowed = ['.pdf', '.txt', '.docx', '.md'];
    const ext = '.' + f.name.split('.').pop().toLowerCase();
    if (!allowed.includes(ext)) {
      onToast({ type: 'error', message: `Unsupported file type. Allowed: ${allowed.join(', ')}` });
      return;
    }
    setFile(f);
    if (!kbName) setKbName(f.name.replace(/\.[^.]+$/, '')); // default KB name from filename
  }

  async function handleUpload() {
    if (!file) return onToast({ type: 'error', message: 'Please select a file.' });
    if (!kbName.trim()) return onToast({ type: 'error', message: 'Please enter a knowledge base name.' });

    setUploading(true);
    setProgress(10);
    setStatusMsg('Uploading file...');

    // Simulate progress stages while server processes
    const timer1 = setTimeout(() => { setProgress(30); setStatusMsg('Extracting text...'); }, 800);
    const timer2 = setTimeout(() => { setProgress(55); setStatusMsg('Chunking document...'); }, 2000);
    const timer3 = setTimeout(() => { setProgress(75); setStatusMsg('Generating embeddings...'); }, 4000);
    const timer4 = setTimeout(() => { setProgress(90); setStatusMsg('Building FAISS index...'); }, 7000);

    try {
      const result = await uploadDocument({
        file,
        kbName: kbName.trim(),
        kbId: kbId === 'new' ? null : kbId,
      });

      clearTimeout(timer1); clearTimeout(timer2); clearTimeout(timer3); clearTimeout(timer4);
      setProgress(100);
      setStatusMsg('Done!');

      onToast({ type: 'success', message: result.message });
      onSuccess(result);
      onClose();
    } catch (err) {
      clearTimeout(timer1); clearTimeout(timer2); clearTimeout(timer3); clearTimeout(timer4);
      onToast({ type: 'error', message: err.message });
      setUploading(false);
      setProgress(0);
      setStatusMsg('');
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => !uploading && e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <div className="modal-title">📤 Upload Document</div>
          {!uploading && <button className="modal-close" onClick={onClose}>✕</button>}
        </div>

        {/* File drop zone */}
        <div
          className={`upload-drop-zone ${dragging ? 'dragging' : ''}`}
          style={{ cursor: 'pointer', marginBottom: 18 }}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => !uploading && fileRef.current.click()}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt,.md,.docx"
            onChange={(e) => e.target.files[0] && pickFile(e.target.files[0])}
          />
          <div className="upload-icon-circle">{file ? '📄' : '📂'}</div>
          <div className="upload-text">
            {file ? (
              <>
                <strong>{file.name}</strong>
                <span>{(file.size / 1024 / 1024).toFixed(2)} MB · Click to change</span>
              </>
            ) : (
              <>
                <strong>Drop your file here or click to browse</strong>
                <span>Supports PDF, DOCX, TXT, Markdown</span>
              </>
            )}
          </div>
        </div>

        {/* KB name */}
        <div className="form-group">
          <label className="form-label">Knowledge Base Name</label>
          <input
            id="kb-name-input"
            className="form-input"
            placeholder="e.g. Company Handbook"
            value={kbName}
            onChange={(e) => setKbName(e.target.value)}
            disabled={uploading}
          />
        </div>

        {/* Add to existing KB */}
        {existingKbs.length > 0 && (
          <div className="form-group">
            <label className="form-label">Add To</label>
            <select
              className="form-input"
              value={kbId}
              onChange={(e) => setKbId(e.target.value)}
              disabled={uploading}
            >
              <option value="new">➕ Create new knowledge base</option>
              {existingKbs.map((kb) => (
                <option key={kb.id} value={kb.id}>{kb.name} ({kb.chunk_count} chunks)</option>
              ))}
            </select>
          </div>
        )}

        {/* Progress */}
        {uploading && (
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{statusMsg}</span>
              <span style={{ fontSize: 12, color: 'var(--accent-cyan)' }}>{progress}%</span>
            </div>
            <div className="upload-progress-bar">
              <div
                className="upload-progress-fill"
                style={{
                  width: `${progress}%`,
                  background: 'linear-gradient(90deg, #7c3aed, #06b6d4, #7c3aed)',
                  backgroundSize: '200% 100%',
                  animation: 'shimmer 1.5s linear infinite',
                }}
              />
            </div>
          </div>
        )}

        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose} disabled={uploading}>Cancel</button>
          <button className="btn-primary" onClick={handleUpload} disabled={!file || uploading}>
            {uploading ? 'Processing...' : 'Upload & Index'}
          </button>
        </div>
      </div>
    </div>
  );
}
