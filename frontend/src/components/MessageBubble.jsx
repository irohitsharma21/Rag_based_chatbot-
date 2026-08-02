import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import ProcessingStages from './ProcessingStages';

/**
 * Single message bubble — handles user, AI (streaming), and AI (complete) states.
 *
 * Props:
 *   role        – 'user' | 'ai'
 *   content     – string (final or streaming text)
 *   isStreaming – bool: true while tokens are still arriving
 *   stages      – { current, message, completed } pipeline stage state
 *   sources     – Source[] for citations
 */
export default function MessageBubble({ role, content, isStreaming, stages, sources }) {
  const [expandedSource, setExpandedSource] = useState(null);

  if (role === 'user') {
    return (
      <div className="message-group user">
        <div className="message-sender">You</div>
        <div className="message-bubble user">{content}</div>
      </div>
    );
  }

  // AI message
  const showStages = stages && (isStreaming || stages.current === 'searching');
  const showContent = content.length > 0;
  const showSources = !isStreaming && sources && sources.length > 0;

  return (
    <div className="message-group ai">
      <div className="message-sender">✦ RAG Assistant</div>

      {/* Pipeline stage animation (shown while processing) */}
      {showStages && !showContent && (
        <ProcessingStages
          currentStage={stages.current}
          stageMessage={stages.message}
          completedStages={stages.completed}
        />
      )}

      {/* AI response bubble */}
      {showContent && (
        <div className="message-bubble ai">
          <ReactMarkdown>{content}</ReactMarkdown>
          {isStreaming && <span className="typing-cursor" />}

          {/* Sources section */}
          {showSources && (
            <div className="sources-section">
              <div className="sources-title">📌 Sources ({sources.length})</div>
              <div className="sources-grid">
                {sources.map((src, i) => (
                  <div
                    key={i}
                    className={`source-card ${expandedSource === i ? 'expanded' : ''}`}
                    onClick={() => setExpandedSource(expandedSource === i ? null : i)}
                  >
                    <div className="source-card-header">
                      <span className="source-badge">#{i + 1}</span>
                      <span className="source-file">📄 {src.source}</span>
                      {src.page && (
                        <span className="source-file">· Page {src.page}</span>
                      )}
                      <span className="source-score">
                        {Math.round(src.score * 100)}% match
                      </span>
                    </div>
                    <div className="source-text">{src.text}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
