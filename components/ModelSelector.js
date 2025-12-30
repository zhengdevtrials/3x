'use client';

import { useState, useRef, useEffect } from 'react';

export default function ModelSelector({ availableModels, selectedModels, onChange, disabled, compact = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (ref.current && !ref.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleModel = (modelKey) => {
    if (selectedModels.includes(modelKey)) {
      // Don't allow removing the last model
      if (selectedModels.length > 1) {
        onChange(selectedModels.filter((k) => k !== modelKey));
      }
    } else {
      onChange([...selectedModels, modelKey]);
    }
  };

  const getSelectedDisplay = () => {
    if (selectedModels.length === 0) return 'Select models';
    if (selectedModels.length === 1) {
      const model = availableModels.find((m) => m.key === selectedModels[0]);
      return model?.displayName || selectedModels[0];
    }
    return `${selectedModels.length} models`;
  };

  // Group models by type
  const thinkingModels = availableModels.filter((m) => m.isThinkingModel);
  const standardModels = availableModels.filter((m) => !m.isThinkingModel);

  return (
    <div className="relative" ref={ref}>
      {compact ? (
        // Compact mode - just a plus button
        <button
          type="button"
          onClick={() => !disabled && setIsOpen(!isOpen)}
          disabled={disabled}
          className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 transition-colors disabled:opacity-50"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
        </button>
      ) : (
        // Full button mode
        <button
          type="button"
          onClick={() => !disabled && setIsOpen(!isOpen)}
          disabled={disabled}
          className="flex items-center gap-2 bg-white hover:bg-slate-50 disabled:bg-slate-100 disabled:opacity-50 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 transition-colors shadow-sm"
        >
          <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
          </svg>
          <span className="max-w-[120px] truncate">{getSelectedDisplay()}</span>
          <svg className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      )}

      {isOpen && (
        <div className="absolute bottom-full left-0 mb-2 w-80 bg-white border border-slate-200 rounded-xl shadow-2xl z-[100]">
          <div className="p-3 border-b border-slate-200">
            <h4 className="text-sm font-medium text-slate-800">Select Council Models</h4>
            <p className="text-xs text-slate-500 mt-1">Choose 2+ models for best results</p>
          </div>
          
          <div className="max-h-80 overflow-y-auto">
            {/* Thinking Models Section */}
            {thinkingModels.length > 0 && (
              <div className="p-2">
                <div className="flex items-center gap-2 px-3 py-2">
                  <span className="text-purple-500">🧠</span>
                  <span className="text-xs font-medium text-purple-600 uppercase tracking-wide">Reasoning Models</span>
                </div>
                {thinkingModels.map((model) => (
                  <ModelButton
                    key={model.key}
                    model={model}
                    isSelected={selectedModels.includes(model.key)}
                    onToggle={toggleModel}
                    isThinking
                  />
                ))}
              </div>
            )}
            
            {/* Standard Models Section */}
            {standardModels.length > 0 && (
              <div className="p-2 border-t border-slate-200">
                <div className="flex items-center gap-2 px-3 py-2">
                  <span className="text-slate-400">💬</span>
                  <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Standard Models</span>
                </div>
                {standardModels.map((model) => (
                  <ModelButton
                    key={model.key}
                    model={model}
                    isSelected={selectedModels.includes(model.key)}
                    onToggle={toggleModel}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ModelButton({ model, isSelected, onToggle, isThinking = false }) {
  // Format price for display
  const formatPrice = (price) => {
    if (price === 0) return 'FREE';
    if (price < 0.1) return `$${price.toFixed(3)}`;
    if (price < 1) return `$${price.toFixed(2)}`;
    return `$${price.toFixed(2)}`;
  };

  const inputPrice = model.pricing?.input || 0;
  const outputPrice = model.pricing?.output || 0;
  const isFree = inputPrice === 0 && outputPrice === 0;

  return (
    <button
      type="button"
      onClick={() => onToggle(model.key)}
      className={`w-full flex items-start gap-3 p-3 rounded-lg text-left transition-colors ${
        isSelected
          ? isThinking
            ? 'bg-purple-50 border border-purple-200'
            : 'bg-slate-50 border border-slate-200'
          : 'hover:bg-slate-50 border border-transparent'
      }`}
    >
      <div
        className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 mt-0.5 ${
          isSelected
            ? isThinking
              ? 'bg-purple-500 border-purple-500'
              : 'bg-slate-700 border-slate-700'
            : 'border-slate-300'
        }`}
      >
        {isSelected && (
          <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
          </svg>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={`text-sm font-medium ${
              isSelected 
                ? isThinking ? 'text-purple-700' : 'text-slate-800'
                : 'text-slate-800'
            }`}>
              {model.displayName}
            </span>
            {isThinking && (
              <span className="text-[10px] bg-purple-100 text-purple-600 px-1.5 py-0.5 rounded-full">
                shows thinking
              </span>
            )}
          </div>
          {/* Pricing Badge */}
          <div className={`text-[10px] px-1.5 py-0.5 rounded ${
            isFree 
              ? 'bg-green-100 text-green-700' 
              : outputPrice > 10 
                ? 'bg-amber-50 text-amber-700'
                : 'bg-slate-100 text-slate-600'
          }`}>
            {isFree ? 'FREE' : `$${inputPrice}/${outputPrice}`}
          </div>
        </div>
        <div className="text-xs text-slate-500 mt-0.5">
          {model.description}
        </div>
        {/* Detailed pricing tooltip */}
        {!isFree && (
          <div className="text-[10px] text-slate-400 mt-1">
            {formatPrice(inputPrice)}/M in · {formatPrice(outputPrice)}/M out
          </div>
        )}
      </div>
    </button>
  );
}
