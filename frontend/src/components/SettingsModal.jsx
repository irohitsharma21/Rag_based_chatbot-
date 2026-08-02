import { useState } from 'react';

const MODELS = [
  {
    id: 'llama-3.1-8b-instant',
    name: 'Llama 3.1 8B Instant',
    desc: 'Best for most questions. Fastest response.',
    speed: '⚡ ~500 tokens/sec',
  },
  {
    id: 'llama-3.3-70b-versatile',
    name: 'Llama 3.3 70B Versatile',
    desc: 'Highest quality. Best for complex reasoning.',
    speed: '🚀 ~200 tokens/sec',
  },
  {
    id: 'mixtral-8x7b-32768',
    name: 'Mixtral 8x7B (32K context)',
    desc: 'Large context window. Great for long documents.',
    speed: '⚡ ~300 tokens/sec',
  },
];

/**
 * Settings modal — configure Groq API key and default model.
 *
 * Props:
 *   groqApiKey     – string
 *   selectedModel  – string (model id)
 *   onSave         – fn({ groqApiKey, model })
 *   onClose        – fn()
 */
export default function SettingsModal({ groqApiKey, selectedModel, onSave, onClose }) {
  const [key, setKey] = useState(groqApiKey);
  const [model, setModel] = useState(selectedModel);

  function handleSave() {
    onSave({ groqApiKey: key.trim(), model });
    onClose();
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <div className="modal-title">⚙️ Settings</div>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        {/* Groq API Key */}
        <div className="form-group">
          <label className="form-label">Groq API Key</label>
          <input
            id="groq-api-key-input"
            className="form-input"
            type="password"
            placeholder="gsk_xxxxxxxxxxxxxxxxxxxxxxxxxxxx"
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <div className="form-hint">
            Get your key at{' '}
            <a href="https://console.groq.com" target="_blank" rel="noreferrer"
               style={{ color: 'var(--accent-cyan)' }}>
              console.groq.com
            </a>
            . Stored only in your browser session.
          </div>
        </div>

        {/* Model selection */}
        <div className="form-group">
          <label className="form-label">LLM Model</label>
          {MODELS.map((m) => (
            <div
              key={m.id}
              className={`model-option-card ${model === m.id ? 'selected' : ''}`}
              onClick={() => setModel(m.id)}
            >
              <div className="model-option-name">{m.name}</div>
              <div className="model-option-desc">{m.desc}</div>
              <div className="model-option-speed">{m.speed}</div>
            </div>
          ))}
        </div>

        <div className="modal-actions">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" onClick={handleSave}>Save Settings</button>
        </div>
      </div>
    </div>
  );
}
