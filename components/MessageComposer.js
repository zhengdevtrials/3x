'use client';

import { useState, useEffect, useRef } from 'react';
import ModelSelector from './ModelSelector';

export default function MessageComposer({ onSubmit, disabled, isNewChat, initialConfig }) {
  const [message, setMessage] = useState('');
  const [selectedModels, setSelectedModels] = useState([]);
  const [judgeMode, setJudgeMode] = useState('auto');
  const [judgeModelKey, setJudgeModelKey] = useState(null);
  const [webSearchEnabled, setWebSearchEnabled] = useState(false); // Verification (Phase D)
  const [groundingSearchEnabled, setGroundingSearchEnabled] = useState(false); // Grounding (Phase 0)
  const [depth, setDepth] = useState('fast');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [availableModels, setAvailableModels] = useState([]);
  const [defaultModels, setDefaultModels] = useState([]);
  const [searchAvailable, setSearchAvailable] = useState(false);
  const [hasInitialized, setHasInitialized] = useState(false);
  const textareaRef = useRef(null);

  useEffect(() => {
    fetchModels();
  }, []);

  // Apply initial config when provided (for persisting settings in a thread)
  useEffect(() => {
    if (initialConfig && availableModels.length > 0 && !hasInitialized) {
      if (initialConfig.selectedModels?.length > 0) {
        // Only use models that are still available
        const validModels = initialConfig.selectedModels.filter(
          m => availableModels.some(am => am.key === m)
        );
        if (validModels.length > 0) {
          setSelectedModels(validModels);
        }
      }
      if (initialConfig.judgeMode) {
        setJudgeMode(initialConfig.judgeMode);
      }
      if (initialConfig.judgeModelKey) {
        setJudgeModelKey(initialConfig.judgeModelKey);
      }
      if (initialConfig.webSearchEnabled !== undefined) {
        setWebSearchEnabled(initialConfig.webSearchEnabled);
      }
      if (initialConfig.groundingSearchEnabled !== undefined) {
        setGroundingSearchEnabled(initialConfig.groundingSearchEnabled);
      }
      if (initialConfig.depth) {
        setDepth(initialConfig.depth);
      }
      setHasInitialized(true);
    }
  }, [initialConfig, availableModels, hasInitialized]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + 'px';
    }
  }, [message]);

  const fetchModels = async () => {
    try {
      const res = await fetch('/api/models');
      if (res.ok) {
        const data = await res.json();
        setAvailableModels(data.models);
        setDefaultModels(data.defaultModels);
        // Only set defaults if no initialConfig provided
        if (!initialConfig?.selectedModels?.length) {
          setSelectedModels(data.defaultModels);
        }
        setSearchAvailable(data.search?.available || false);
      }
    } catch (error) {
      console.error('Failed to fetch models:', error);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!message.trim() || disabled) return;

    onSubmit({
      message: message.trim(),
      selectedModels,
      judgeMode,
      judgeModelKey: judgeMode === 'fixed' ? judgeModelKey : null,
      webSearchEnabled,
      groundingSearchEnabled,
      depth,
    });

    setMessage('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const removeModel = (modelKey) => {
    if (selectedModels.length > 1) {
      setSelectedModels(selectedModels.filter(k => k !== modelKey));
    }
  };

  const getModelDisplayName = (key) => {
    const model = availableModels.find(m => m.key === key);
    return model?.displayName || key;
  };

  const isThinkingModel = (key) => {
    const model = availableModels.find(m => m.key === key);
    return model?.isThinkingModel || false;
  };

  return (
    <div className={`border-t border-slate-200 bg-white ${isNewChat ? '' : 'sticky bottom-0 z-30'}`}>
      <div className={`${isNewChat ? '' : 'max-w-4xl mx-auto'} px-4 py-3 overflow-visible`}>
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl shadow-lg">
          {/* Selected Models as Cards */}
          {selectedModels.length > 0 && (
            <div className="px-3 pt-3 flex flex-wrap gap-1.5">
              {selectedModels.map((key) => (
                <div
                  key={key}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-medium border ${
                    isThinkingModel(key)
                      ? 'bg-purple-50 text-purple-700 border-purple-200'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {isThinkingModel(key) && <span className="text-[10px]">🧠</span>}
                  {getModelDisplayName(key)}
                  {selectedModels.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeModel(key)}
                      className={`ml-0.5 hover:bg-slate-100 rounded p-0.5 transition-colors ${
                        isThinkingModel(key) ? 'text-purple-400' : 'text-slate-400'
                      }`}
                    >
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>
              ))}
              
              {/* Add Model Button */}
              <ModelSelector
                availableModels={availableModels}
                selectedModels={selectedModels}
                onChange={setSelectedModels}
                disabled={disabled}
                compact
              />
            </div>
          )}

          {/* Input Row */}
          <div className="flex items-end gap-2 p-3">
            <textarea
              ref={textareaRef}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={isNewChat ? "Ask your research question..." : "Message..."}
              disabled={disabled}
              rows={1}
              className="flex-1 bg-transparent text-slate-800 placeholder-slate-400 resize-none focus:outline-none text-sm leading-6 max-h-[200px]"
            />
            
            {/* Submit Button */}
            <button
              type="submit"
              disabled={disabled || !message.trim() || selectedModels.length === 0}
              className="flex-shrink-0 w-8 h-8 flex items-center justify-center bg-slate-800 hover:bg-slate-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-lg transition-colors"
            >
              {disabled ? (
                <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                </svg>
              )}
            </button>
          </div>

          {/* Bottom Bar */}
          <div className="flex items-center justify-between px-3 py-2 border-t border-slate-100 bg-white rounded-b-2xl">
            <div className="flex items-center gap-2">
              {/* Options Toggle */}
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className={`text-xs px-2 py-1 rounded-md transition-colors flex items-center gap-1 ${
                  showAdvanced ? 'bg-slate-100 text-slate-700' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                }`}
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                </svg>
                Options
              </button>

              {/* Quick indicators */}
              {groundingSearchEnabled && (
                <span className="text-xs text-slate-600 bg-slate-100 px-2 py-0.5 rounded">🌐 Grounding</span>
              )}
              {webSearchEnabled && (
                <span className="text-xs text-slate-600 bg-slate-100 px-2 py-0.5 rounded">✓ Verify</span>
              )}
              {depth === 'thorough' && (
                <span className="text-xs text-slate-600 bg-slate-100 px-2 py-0.5 rounded">🔬 Thorough</span>
              )}
            </div>

            <span className="text-[10px] text-slate-400">
              Enter to send · Shift+Enter for new line
            </span>
          </div>

          {/* Advanced Options */}
          {showAdvanced && (
            <div className="px-3 py-3 border-t border-slate-200 bg-white rounded-b-2xl grid grid-cols-2 md:grid-cols-4 gap-3">
              {/* Judge Mode */}
              <div>
                <label className="block text-xs text-slate-500 mb-1">Judge</label>
                <select
                  value={judgeMode}
                  onChange={(e) => setJudgeMode(e.target.value)}
                  disabled={disabled}
                  className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300"
                >
                  <option value="auto">Auto Select</option>
                  <option value="fixed">Choose Model</option>
                </select>
              </div>

              {/* Judge Model (if fixed) */}
              {judgeMode === 'fixed' && (
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Judge Model</label>
                  <select
                    value={judgeModelKey || ''}
                    onChange={(e) => setJudgeModelKey(e.target.value)}
                    disabled={disabled}
                    className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300"
                  >
                    <option value="">Select...</option>
                    {selectedModels.map((key) => (
                      <option key={key} value={key}>
                        {getModelDisplayName(key)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Depth */}
              <div>
                <label className="block text-xs text-slate-500 mb-1">Depth</label>
                <select
                  value={depth}
                  onChange={(e) => setDepth(e.target.value)}
                  disabled={disabled}
                  className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300"
                >
                  <option value="fast">Fast</option>
                  <option value="thorough">Thorough</option>
                </select>
              </div>

              {/* Grounding Search (Phase 0) */}
              <div>
                <label className="block text-xs text-slate-500 mb-1" title="Search for current facts before models answer">
                  🌐 Grounding
                </label>
                <button
                  type="button"
                  onClick={() => setGroundingSearchEnabled(!groundingSearchEnabled)}
                  disabled={disabled || !searchAvailable}
                  className={`w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors border ${
                    groundingSearchEnabled
                      ? 'bg-blue-50 text-blue-700 border-blue-300'
                      : 'bg-white text-slate-600 border-slate-200'
                  } ${!searchAvailable ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                  </svg>
                  {groundingSearchEnabled ? 'On' : searchAvailable ? 'Off' : 'N/A'}
                </button>
              </div>

              {/* Verification Search (Phase D) */}
              <div>
                <label className="block text-xs text-slate-500 mb-1" title="Verify claims after synthesis">
                  ✓ Verify
                </label>
                <button
                  type="button"
                  onClick={() => setWebSearchEnabled(!webSearchEnabled)}
                  disabled={disabled || !searchAvailable}
                  className={`w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors border ${
                    webSearchEnabled
                      ? 'bg-green-50 text-green-700 border-green-300'
                      : 'bg-white text-slate-600 border-slate-200'
                  } ${!searchAvailable ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {webSearchEnabled ? 'On' : searchAvailable ? 'Off' : 'N/A'}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
