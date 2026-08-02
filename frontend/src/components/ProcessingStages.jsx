import { useState } from 'react';

const STAGES = [
  { id: 'searching',  icon: '🔍', label: 'Searching Knowledge Base' },
  { id: 'extracting', icon: '📄', label: 'Extracting Relevant Passages' },
  { id: 'thinking',   icon: '🧠', label: 'Analyzing with AI' },
  { id: 'generating', icon: '✨', label: 'Generating Response' },
];

/**
 * Animated pipeline stage display.
 *
 * Props:
 *   currentStage  – string: active stage id (or null when done/idle)
 *   stageMessage  – string: contextual message from backend (e.g. "Found 5 passages...")
 *   completedStages – string[]: list of stage ids already completed
 */
export default function ProcessingStages({ currentStage, stageMessage, completedStages }) {
  return (
    <div className="processing-container">
      <div className="stages-list">
        {STAGES.map((stage) => {
          const isActive = currentStage === stage.id;
          const isDone   = completedStages.includes(stage.id);
          const isPending = !isActive && !isDone;

          return (
            <div
              key={stage.id}
              className={`stage-row ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}`}
              data-stage={stage.id}
            >
              {/* Icon / check */}
              {isDone ? (
                <div className="stage-done-check">✓</div>
              ) : (
                <div className="stage-icon-wrap">{stage.icon}</div>
              )}

              {/* Text */}
              <div className="stage-text">
                <span className="stage-label">{stage.label}</span>
                {isActive && stageMessage && (
                  <span className="stage-message">{stageMessage}</span>
                )}
              </div>

              {/* Spinner only on active */}
              {isActive && <div className="stage-spinner" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
