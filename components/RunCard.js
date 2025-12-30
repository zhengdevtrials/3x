'use client';

import { useState, useMemo } from 'react';
import Markdown from './Markdown';

export default function RunCard({ run, streamData, isActive, onCancel }) {
  const [expandedSection, setExpandedSection] = useState('synthesis');
  const [selectedAnswerTab, setSelectedAnswerTab] = useState(null);
  const [selectedCritiqueTab, setSelectedCritiqueTab] = useState(null);
  const [showCostBreakdown, setShowCostBreakdown] = useState(false);

  // Merge run data with stream data - stream data takes priority during streaming
  const answers = Object.keys(run.answers || {}).length > 0 ? run.answers : (streamData?.answers || {});
  const critiques = Object.keys(run.critiques || {}).length > 0 ? run.critiques : (streamData?.critiques || {});
  const synthesis = run.synthesis || streamData?.synthesis;
  const phases = streamData?.phases || {};
  const judgeModelKey = run.judgeModelKey || streamData?.judgeModelKey;
  const groundingResults = run.groundingResults || streamData?.groundingResults;

  // Get model keys and sort alphabetically for consistent labeling
  // CRITICAL: This must match the sorting in lib/schemas.js for consistent A, B, C labels
  const modelKeys = useMemo(() => {
    const keys = run.selectedModels || Object.keys(answers);
    return [...keys].sort();
  }, [run.selectedModels, answers]);

  // Set default tabs
  if (!selectedAnswerTab && modelKeys.length > 0) {
    setSelectedAnswerTab(modelKeys[0]);
  }
  if (!selectedCritiqueTab && modelKeys.length > 0) {
    setSelectedCritiqueTab(modelKeys[0]);
  }

  // Create anonymous letter mapping (A, B, C, etc.) - matches the order used in prompts
  const modelLetterMap = useMemo(() => {
    const map = {};
    modelKeys.forEach((key, index) => {
      map[key] = String.fromCharCode(65 + index); // A, B, C, etc.
    });
    return map;
  }, [modelKeys]);

  // Calculate detailed cost breakdown by model and phase
  const costBreakdown = useMemo(() => {
    const breakdown = {
      byModel: {},
      byPhase: {
        answers: { cost: 0, inputTokens: 0, outputTokens: 0 },
        critiques: { cost: 0, inputTokens: 0, outputTokens: 0 },
        synthesis: { cost: 0, inputTokens: 0, outputTokens: 0 },
      },
      total: { cost: 0, inputTokens: 0, outputTokens: 0 },
    };

    // Helper to extract cost info
    const getCostInfo = (item) => {
      if (item?.cost) {
        return {
          cost: item.cost.totalCost || 0,
          inputTokens: item.cost.inputTokens || 0,
          outputTokens: item.cost.outputTokens || 0,
        };
      } else if (item?.usage) {
        return {
          cost: 0,
          inputTokens: item.usage.inputTokens || item.usage.promptTokens || 0,
          outputTokens: item.usage.outputTokens || item.usage.completionTokens || 0,
        };
      }
      return { cost: 0, inputTokens: 0, outputTokens: 0 };
    };

    // Answers
    Object.entries(answers).forEach(([modelKey, answer]) => {
      const info = getCostInfo(answer);
      
      if (!breakdown.byModel[modelKey]) {
        breakdown.byModel[modelKey] = { answer: null, critique: null, total: { cost: 0, inputTokens: 0, outputTokens: 0 } };
      }
      breakdown.byModel[modelKey].answer = info;
      breakdown.byModel[modelKey].total.cost += info.cost;
      breakdown.byModel[modelKey].total.inputTokens += info.inputTokens;
      breakdown.byModel[modelKey].total.outputTokens += info.outputTokens;
      
      breakdown.byPhase.answers.cost += info.cost;
      breakdown.byPhase.answers.inputTokens += info.inputTokens;
      breakdown.byPhase.answers.outputTokens += info.outputTokens;
      
      breakdown.total.cost += info.cost;
      breakdown.total.inputTokens += info.inputTokens;
      breakdown.total.outputTokens += info.outputTokens;
    });

    // Critiques
    Object.entries(critiques).forEach(([modelKey, critique]) => {
      const info = getCostInfo(critique);
      
      if (!breakdown.byModel[modelKey]) {
        breakdown.byModel[modelKey] = { answer: null, critique: null, total: { cost: 0, inputTokens: 0, outputTokens: 0 } };
      }
      breakdown.byModel[modelKey].critique = info;
      breakdown.byModel[modelKey].total.cost += info.cost;
      breakdown.byModel[modelKey].total.inputTokens += info.inputTokens;
      breakdown.byModel[modelKey].total.outputTokens += info.outputTokens;
      
      breakdown.byPhase.critiques.cost += info.cost;
      breakdown.byPhase.critiques.inputTokens += info.inputTokens;
      breakdown.byPhase.critiques.outputTokens += info.outputTokens;
      
      breakdown.total.cost += info.cost;
      breakdown.total.inputTokens += info.inputTokens;
      breakdown.total.outputTokens += info.outputTokens;
    });

    // Synthesis
    if (synthesis) {
      const info = getCostInfo(synthesis);
      breakdown.byPhase.synthesis = info;
      breakdown.total.cost += info.cost;
      breakdown.total.inputTokens += info.inputTokens;
      breakdown.total.outputTokens += info.outputTokens;
    }

    // Fallback to run-level totalCost if available
    if (run.totalCost && breakdown.total.cost === 0) {
      breakdown.total.cost = run.totalCost.cost || run.totalCost.totalCost || 0;
      breakdown.total.inputTokens = run.totalCost.inputTokens || breakdown.total.inputTokens;
      breakdown.total.outputTokens = run.totalCost.outputTokens || breakdown.total.outputTokens;
    }

    return breakdown;
  }, [answers, critiques, synthesis, run.totalCost]);

  // For backwards compatibility
  const totalCost = costBreakdown.total;

  const getPhaseStatus = (phase) => {
    if (phases[phase]) return phases[phase];
    if (run.status === 'completed') return 'completed';
    if (run.currentPhase === phase) return 'running';
    return 'pending';
  };

  const PhaseIndicator = ({ phase, label }) => {
    const status = getPhaseStatus(phase);
    return (
      <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium ${
        status === 'completed' ? 'bg-green-100 text-green-700' :
        status === 'running' ? 'bg-slate-200 text-slate-700' :
        status === 'skipped' ? 'bg-slate-100 text-slate-400' :
        'bg-slate-100 text-slate-400'
      }`}>
        {status === 'running' && (
          <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        )}
        {status === 'completed' && (
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        )}
        {label}
      </div>
    );
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
      {/* User Message */}
      <div className="p-4 bg-slate-50 border-b border-slate-200">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 bg-slate-700 rounded-full flex items-center justify-center flex-shrink-0">
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-slate-800">{run.userMessage}</p>
          </div>
        </div>
      </div>

      {/* Phase Progress (when running) */}
      {isActive && (
        <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-white">
          <div className="flex flex-wrap gap-2">
            {run.groundingSearchEnabled && <PhaseIndicator phase="grounding" label="Grounding" />}
            <PhaseIndicator phase="A" label="Answers" />
            <PhaseIndicator phase="B" label="Review" />
            <PhaseIndicator phase="C" label="Synthesis" />
            {run.webSearchEnabled && <PhaseIndicator phase="D" label="Verify" />}
            <PhaseIndicator phase="E" label="Final" />
          </div>
          {onCancel && (
            <button
              onClick={onCancel}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg text-xs font-medium text-red-600 transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
              Cancel
            </button>
          )}
        </div>
      )}

      {/* Cost Display */}
      {(totalCost.cost > 0 || totalCost.inputTokens > 0) && (
        <div className="border-b border-slate-200 bg-slate-50">
          {/* Summary Row (clickable to expand) */}
          <button
            onClick={() => setShowCostBreakdown(!showCostBreakdown)}
            className="w-full px-4 py-2 flex items-center justify-between text-xs hover:bg-slate-100 transition-colors"
          >
            <div className="flex items-center gap-4 text-slate-500">
              <span className="flex items-center gap-1">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
                </svg>
                <span>{formatTokenCount(totalCost.inputTokens)} in</span>
              </span>
              <span className="flex items-center gap-1">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8V20m0 0l4-4m-4 4l-4-4M7 4v12m0 0l4-4m-4 4l-4-4" />
                </svg>
                <span>{formatTokenCount(totalCost.outputTokens)} out</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 font-medium">
                <span className="text-slate-400">Total:</span>
                <span className={totalCost.cost === 0 ? 'text-green-600' : 'text-slate-700'}>
                  {formatCostDisplay(totalCost.cost)}
                </span>
              </div>
              <svg
                className={`w-4 h-4 text-slate-400 transition-transform ${showCostBreakdown ? 'rotate-180' : ''}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </button>
          
          {/* Breakdown (expanded) */}
          {showCostBreakdown && (
            <div className="px-4 pb-3 pt-1 space-y-3 border-t border-slate-200 bg-white">
              {/* By Model */}
              <div>
                <h4 className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-2">By Model</h4>
                <div className="space-y-1.5">
                  {modelKeys.map((modelKey) => {
                    const modelData = costBreakdown.byModel[modelKey];
                    if (!modelData) return null;
                    const totalTokens = modelData.total.inputTokens + modelData.total.outputTokens;
                    if (totalTokens === 0) return null;
                    
                    return (
                      <div key={modelKey} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-slate-200 text-slate-600 text-[10px] font-bold">
                            {modelLetterMap[modelKey]}
                          </span>
                          <span className="text-slate-600">{getModelDisplayName(modelKey)}</span>
                        </div>
                        <div className="flex items-center gap-3 text-slate-500">
                          <span className="tabular-nums">{formatTokenCount(modelData.total.inputTokens + modelData.total.outputTokens)} tokens</span>
                          <span className={`font-medium tabular-nums ${modelData.total.cost === 0 ? 'text-green-600' : 'text-slate-700'}`}>
                            {formatCostDisplay(modelData.total.cost)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  
                  {/* Synthesis (Judge) */}
                  {costBreakdown.byPhase.synthesis.inputTokens + costBreakdown.byPhase.synthesis.outputTokens > 0 && (
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-amber-100 text-amber-700 text-[10px]">
                          ⚖️
                        </span>
                        <span className="text-slate-600">{judgeModelKey ? getModelDisplayName(judgeModelKey) : 'Judge'}</span>
                        <span className="text-[10px] text-slate-400">(synthesis)</span>
                      </div>
                      <div className="flex items-center gap-3 text-slate-500">
                        <span className="tabular-nums">{formatTokenCount(costBreakdown.byPhase.synthesis.inputTokens + costBreakdown.byPhase.synthesis.outputTokens)} tokens</span>
                        <span className={`font-medium tabular-nums ${costBreakdown.byPhase.synthesis.cost === 0 ? 'text-green-600' : 'text-slate-700'}`}>
                          {formatCostDisplay(costBreakdown.byPhase.synthesis.cost)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              
              {/* By Phase */}
              <div className="pt-2 border-t border-slate-100">
                <h4 className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-2">By Phase</h4>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2 rounded bg-slate-50">
                    <div className="text-slate-400 text-[10px] mb-0.5">Answers</div>
                    <div className="font-medium text-slate-700">{formatCostDisplay(costBreakdown.byPhase.answers.cost)}</div>
                    <div className="text-[10px] text-slate-400">{formatTokenCount(costBreakdown.byPhase.answers.inputTokens + costBreakdown.byPhase.answers.outputTokens)} tokens</div>
                  </div>
                  <div className="p-2 rounded bg-slate-50">
                    <div className="text-slate-400 text-[10px] mb-0.5">Reviews</div>
                    <div className="font-medium text-slate-700">{formatCostDisplay(costBreakdown.byPhase.critiques.cost)}</div>
                    <div className="text-[10px] text-slate-400">{formatTokenCount(costBreakdown.byPhase.critiques.inputTokens + costBreakdown.byPhase.critiques.outputTokens)} tokens</div>
                  </div>
                  <div className="p-2 rounded bg-slate-50">
                    <div className="text-slate-400 text-[10px] mb-0.5">Synthesis</div>
                    <div className="font-medium text-slate-700">{formatCostDisplay(costBreakdown.byPhase.synthesis.cost)}</div>
                    <div className="text-[10px] text-slate-400">{formatTokenCount(costBreakdown.byPhase.synthesis.inputTokens + costBreakdown.byPhase.synthesis.outputTokens)} tokens</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Content Sections */}
      <div className="divide-y divide-slate-200">
        {/* Grounding Search Section (if available or running) */}
        {(groundingResults?.results?.length > 0 || (isActive && run.groundingSearchEnabled && getPhaseStatus('grounding') === 'running')) && (
          <Section
            title="Web Search Context"
            isExpanded={expandedSection === 'grounding'}
            onToggle={() => setExpandedSection(expandedSection === 'grounding' ? null : 'grounding')}
            badge={groundingResults?.results?.length ? `${groundingResults.results.length} sources` : null}
            isLoading={isActive && getPhaseStatus('grounding') === 'running'}
            icon={
              <svg className="w-4 h-4 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
              </svg>
            }
          >
            {groundingResults?.results?.length > 0 ? (
              <GroundingContent groundingResults={groundingResults} />
            ) : (
              <SearchLoadingState />
            )}
          </Section>
        )}

        {/* Answers Section */}
        <Section
          title="Model Answers"
          isExpanded={expandedSection === 'answers'}
          onToggle={() => setExpandedSection(expandedSection === 'answers' ? null : 'answers')}
          badge={`${Object.keys(answers).length} models`}
          isLoading={isActive && getPhaseStatus('A') === 'running'}
        >
          {/* Model Tabs */}
          <div className="flex gap-1 mb-4 overflow-x-auto pb-2">
            {modelKeys.map((key) => {
              const hasAnswer = !!answers[key];
              const isRunning = isActive && getPhaseStatus('A') === 'running' && !hasAnswer;
              
              return (
                <button
                  key={key}
                  onClick={() => setSelectedAnswerTab(key)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                    selectedAnswerTab === key
                      ? 'bg-slate-800 text-white'
                      : hasAnswer
                        ? 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-800'
                        : 'bg-slate-50 text-slate-400 border border-dashed border-slate-300'
                  }`}
                >
                  {isRunning && (
                    <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                  )}
                  <span className={`inline-flex items-center justify-center w-5 h-5 rounded text-xs font-bold ${
                    selectedAnswerTab === key
                      ? 'bg-white/20 text-white'
                      : hasAnswer
                        ? 'bg-slate-300 text-slate-700'
                        : 'bg-slate-200 text-slate-400'
                  }`}>
                    {modelLetterMap[key]}
                  </span>
                  {getModelDisplayName(key)}
                  {isThinkingModel(key) && (
                    <span className="text-[10px] opacity-70">🧠</span>
                  )}
                  {hasAnswer && (
                    <svg className="w-3 h-3 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Answer or Loading State */}
          {selectedAnswerTab && answers[selectedAnswerTab] ? (
            <AnswerContent 
              answer={answers[selectedAnswerTab]} 
              modelKey={selectedAnswerTab}
            />
          ) : selectedAnswerTab && isActive && getPhaseStatus('A') === 'running' ? (
            <ModelLoadingState modelKey={selectedAnswerTab} phase="generating answer" />
          ) : null}
        </Section>

        {/* Critiques Section */}
        <Section
          title="Cross-Review"
          isExpanded={expandedSection === 'critiques'}
          onToggle={() => setExpandedSection(expandedSection === 'critiques' ? null : 'critiques')}
          badge={`${Object.keys(critiques).length} reviews`}
          isLoading={isActive && getPhaseStatus('B') === 'running'}
        >
          {/* Anonymous Review Legend */}
          <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="font-medium">Key:</span>
            {modelKeys.map((key) => (
              <span key={key} className="inline-flex items-center gap-1">
                <span className="font-semibold text-slate-700">{modelLetterMap[key]}</span>
                <span>=</span>
                <span>{getModelDisplayName(key)}</span>
              </span>
            ))}
          </div>

          {/* Model Tabs */}
          <div className="flex gap-1 mb-4 overflow-x-auto pb-2">
            {modelKeys.map((key) => {
              // Get the letters of models this reviewer is critiquing (all except itself)
              const reviewingLetters = modelKeys
                .filter(k => k !== key)
                .map(k => modelLetterMap[k])
                .join(', ');
              
              const hasCritique = !!critiques[key];
              const isRunning = isActive && getPhaseStatus('B') === 'running' && !hasCritique;
              
              return (
                <button
                  key={key}
                  onClick={() => setSelectedCritiqueTab(key)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                    selectedCritiqueTab === key
                      ? 'bg-slate-800 text-white'
                      : hasCritique
                        ? 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-800'
                        : 'bg-slate-50 text-slate-400 border border-dashed border-slate-300'
                  }`}
                >
                  {isRunning && (
                    <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                  )}
                  <span className={`inline-flex items-center justify-center w-5 h-5 rounded text-xs font-bold ${
                    selectedCritiqueTab === key
                      ? 'bg-white/20 text-white'
                      : hasCritique
                        ? 'bg-slate-300 text-slate-700'
                        : 'bg-slate-200 text-slate-400'
                  }`}>
                    {modelLetterMap[key]}
                  </span>
                  {getModelDisplayName(key)}
                  <span className={`text-[10px] ${selectedCritiqueTab === key ? 'text-slate-300' : 'text-slate-400'}`}>
                    → {reviewingLetters}
                  </span>
                  {hasCritique && (
                    <svg className="w-3 h-3 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Critique or Loading State */}
          {selectedCritiqueTab && critiques[selectedCritiqueTab] ? (
            <CritiqueContent 
              critique={critiques[selectedCritiqueTab]} 
              modelKey={selectedCritiqueTab}
            />
          ) : selectedCritiqueTab && isActive && getPhaseStatus('B') === 'running' ? (
            <ModelLoadingState modelKey={selectedCritiqueTab} phase="reviewing other responses" />
          ) : null}
        </Section>

        {/* Synthesis Section */}
        <Section
          title="Council Synthesis"
          isExpanded={expandedSection === 'synthesis'}
          onToggle={() => setExpandedSection(expandedSection === 'synthesis' ? null : 'synthesis')}
          badge={judgeModelKey ? `Judge: ${getModelDisplayName(judgeModelKey)}` : null}
          highlight
          isLoading={isActive && (getPhaseStatus('C') === 'running' || getPhaseStatus('E') === 'running')}
        >
          {synthesis ? (
            <SynthesisContent synthesis={synthesis} judgeModelKey={judgeModelKey} />
          ) : isActive && (getPhaseStatus('C') === 'running' || getPhaseStatus('E') === 'running') ? (
            <ModelLoadingState 
              modelKey={judgeModelKey} 
              phase={getPhaseStatus('E') === 'running' ? 'creating final synthesis' : 'synthesizing responses'} 
            />
          ) : (
            <p className="text-slate-400 text-sm">Synthesis pending...</p>
          )}
        </Section>

        {/* Verification Section (if enabled) */}
        {run.webSearchEnabled && run.verification && (
          <Section
            title="Verification"
            isExpanded={expandedSection === 'verification'}
            onToggle={() => setExpandedSection(expandedSection === 'verification' ? null : 'verification')}
          >
            <VerificationContent verification={run.verification} />
          </Section>
        )}
      </div>
    </div>
  );
}

function Section({ title, isExpanded, onToggle, badge, highlight, icon, isLoading, children }) {
  return (
    <div>
      <button
        onClick={onToggle}
        className={`w-full flex items-center justify-between p-4 text-left hover:bg-slate-50 transition-colors ${
          highlight ? 'bg-slate-50' : ''
        }`}
      >
        <div className="flex items-center gap-3">
          {icon}
          <h3 className={`font-medium ${highlight ? 'text-slate-800' : 'text-slate-800'}`}>{title}</h3>
          {isLoading && (
            <span className="flex items-center gap-1.5 text-xs text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
              <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Running...
            </span>
          )}
          {badge && !isLoading && (
            <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              {badge}
            </span>
          )}
        </div>
        <svg
          className={`w-5 h-5 text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {isExpanded && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}

/**
 * Loading state shown while waiting for a model to respond
 */
function ModelLoadingState({ modelKey, phase }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 text-center">
      <div className="relative mb-4">
        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center">
          <svg className="animate-spin w-6 h-6 text-slate-500" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
        <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-amber-400 flex items-center justify-center">
          <span className="text-[10px]">⏳</span>
        </div>
      </div>
      <p className="text-sm font-medium text-slate-700">
        {modelKey ? getModelDisplayName(modelKey) : 'Model'} is {phase}...
      </p>
      <p className="text-xs text-slate-400 mt-1">
        This may take a moment
      </p>
      <div className="flex gap-1 mt-3">
        <span className="w-1.5 h-1.5 bg-slate-300 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
        <span className="w-1.5 h-1.5 bg-slate-300 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
        <span className="w-1.5 h-1.5 bg-slate-300 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
      </div>
    </div>
  );
}

/**
 * Loading state for web search
 */
function SearchLoadingState() {
  return (
    <div className="flex flex-col items-center justify-center py-8 text-center">
      <div className="relative mb-4">
        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-50 to-blue-100 flex items-center justify-center">
          <svg className="w-6 h-6 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
        <div className="absolute -bottom-1 -right-1">
          <svg className="animate-spin w-5 h-5 text-blue-400" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      </div>
      <p className="text-sm font-medium text-slate-700">Searching the web...</p>
      <p className="text-xs text-slate-400 mt-1">Finding relevant sources for factual grounding</p>
      <div className="flex gap-1 mt-3">
        <span className="w-1.5 h-1.5 bg-blue-300 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
        <span className="w-1.5 h-1.5 bg-blue-300 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
        <span className="w-1.5 h-1.5 bg-blue-300 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
      </div>
    </div>
  );
}

function GroundingContent({ groundingResults }) {
  if (!groundingResults || !groundingResults.results?.length) {
    return <p className="text-slate-400 text-sm">No search results available.</p>;
  }

  return (
    <div className="space-y-4">
      {/* Search Queries */}
      {(groundingResults.queries?.length > 0 || groundingResults.query) && (
        <div className="text-sm">
          <span className="text-slate-500">
            {groundingResults.queries?.length > 1 ? 'Search queries:' : 'Search query:'}
          </span>
          <div className="mt-1 flex flex-wrap gap-2">
            {(groundingResults.queries || [groundingResults.query]).map((q, i) => (
              <span key={i} className="inline-flex items-center px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs font-medium">
                &ldquo;{q}&rdquo;
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      <div className="space-y-3">
        {groundingResults.results.map((result, index) => (
          <div 
            key={index} 
            className="p-3 bg-slate-50 rounded-lg border border-slate-200"
          >
            <div className="flex items-start gap-2">
              <span className="flex-shrink-0 w-5 h-5 bg-blue-100 text-blue-600 rounded text-xs font-medium flex items-center justify-center">
                {index + 1}
              </span>
              <div className="flex-1 min-w-0">
                <a 
                  href={result.url} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-sm font-medium text-blue-600 hover:text-blue-800 hover:underline line-clamp-1"
                >
                  {result.title}
                </a>
                <p className="text-xs text-slate-500 truncate mt-0.5">{result.url}</p>
                {result.snippet && (
                  <p className="text-sm text-slate-600 mt-1.5 line-clamp-3">{result.snippet}</p>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <p className="text-xs text-slate-400 italic">
        These search results were provided to all models as factual context before they answered.
      </p>
    </div>
  );
}

/**
 * Thinking Block Component - shows model's chain-of-thought reasoning
 */
function ThinkingBlock({ thinking, isExpanded: initialExpanded = false }) {
  const [isExpanded, setIsExpanded] = useState(initialExpanded);
  
  if (!thinking) return null;

  return (
    <div className="mb-4 rounded-xl overflow-hidden border border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100/50">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between p-3 text-left hover:bg-purple-100/50 transition-colors"
      >
        <div className="flex items-center gap-2">
          <span className="text-purple-500 text-lg">🧠</span>
          <span className="text-sm font-medium text-purple-700">Model Thinking</span>
          <span className="text-xs text-purple-500 bg-purple-200/50 px-2 py-0.5 rounded-full">
            {thinking.split(/\s+/).length} words
          </span>
        </div>
        <svg
          className={`w-4 h-4 text-purple-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      
      {isExpanded && (
        <div className="px-3 pb-3 border-t border-purple-200">
          <div className="mt-3 p-3 bg-white/70 rounded-lg">
            <pre className="whitespace-pre-wrap font-mono text-xs text-purple-800/80 leading-relaxed max-h-96 overflow-y-auto">
              {thinking}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

function AnswerContent({ answer, modelKey }) {
  if (answer.error) {
    return <p className="text-red-600 text-sm">Error: {answer.error}</p>;
  }

  const content = answer.parsed || answer;
  const markdown = content.answerMarkdown || content.text || JSON.stringify(content);
  const thinking = answer.thinking || content.thinking;

  return (
    <div className="space-y-4">
      {/* Thinking Block */}
      <ThinkingBlock thinking={thinking} />
      
      {/* Response Label */}
      {thinking && (
        <div className="flex items-center gap-2 mb-2">
          <span className="text-emerald-500 text-sm">💬</span>
          <span className="text-xs font-medium text-emerald-600 uppercase tracking-wide">Response</span>
        </div>
      )}

      {/* Main Response */}
      <Markdown>{markdown}</Markdown>

      {content.keyPoints?.length > 0 && (
        <div>
          <h4 className="text-xs font-medium text-slate-500 mb-2">Key Points</h4>
          <ul className="space-y-1">
            {content.keyPoints.map((point, i) => (
              <li key={i} className="text-sm text-slate-600 flex items-start gap-2">
                <span className="text-slate-400">•</span>
                {point}
              </li>
            ))}
          </ul>
        </div>
      )}

      {content.confidence !== undefined && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Confidence:</span>
          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden max-w-32">
            <div
              className="h-full bg-slate-600 rounded-full"
              style={{ width: `${content.confidence * 100}%` }}
            />
          </div>
          <span className="text-xs text-slate-600">{Math.round(content.confidence * 100)}%</span>
        </div>
      )}
    </div>
  );
}

function CritiqueContent({ critique, modelKey }) {
  if (critique.error) {
    return <p className="text-red-600 text-sm">Error: {critique.error}</p>;
  }

  const content = critique.parsed || critique;
  const thinking = critique.thinking || content.thinking;

  return (
    <div className="space-y-4">
      {/* Thinking Block */}
      <ThinkingBlock thinking={thinking} />
      
      {/* Response Label */}
      {thinking && (
        <div className="flex items-center gap-2 mb-2">
          <span className="text-emerald-500 text-sm">💬</span>
          <span className="text-xs font-medium text-emerald-600 uppercase tracking-wide">Review</span>
        </div>
      )}

      {content.disagreements?.length > 0 && (
        <div>
          <h4 className="text-xs font-medium text-red-500 mb-2">Disagreements</h4>
          <ul className="space-y-1">
            {content.disagreements.map((item, i) => (
              <li key={i} className="text-sm text-slate-600">• {item}</li>
            ))}
          </ul>
        </div>
      )}

      {content.missingPoints?.length > 0 && (
        <div>
          <h4 className="text-xs font-medium text-slate-600 mb-2">Missing Points</h4>
          <ul className="space-y-1">
            {content.missingPoints.map((item, i) => (
              <li key={i} className="text-sm text-slate-600">• {item}</li>
            ))}
          </ul>
        </div>
      )}

      {content.bestIdeasFromOthers?.length > 0 && (
        <div>
          <h4 className="text-xs font-medium text-green-600 mb-2">Best Ideas from Others</h4>
          <ul className="space-y-1">
            {content.bestIdeasFromOthers.map((item, i) => (
              <li key={i} className="text-sm text-slate-600">• {item}</li>
            ))}
          </ul>
        </div>
      )}

      {content.suggestedImprovements?.length > 0 && (
        <div>
          <h4 className="text-xs font-medium text-blue-600 mb-2">Suggested Improvements</h4>
          <ul className="space-y-1">
            {content.suggestedImprovements.map((item, i) => (
              <li key={i} className="text-sm text-slate-600">• {item}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function SynthesisContent({ synthesis, judgeModelKey }) {
  const content = synthesis.final?.parsed || synthesis.draft?.parsed || synthesis.parsed || synthesis;
  const markdown = content.finalAnswerMarkdown || content.text || JSON.stringify(content);
  const thinking = synthesis.thinking || content.thinking || synthesis.final?.thinking || synthesis.draft?.thinking;

  return (
    <div className="space-y-4">
      {/* Thinking Block */}
      <ThinkingBlock thinking={thinking} isExpanded={false} />
      
      {/* Response Label */}
      {thinking && (
        <div className="flex items-center gap-2 mb-2">
          <span className="text-slate-500 text-sm">⚖️</span>
          <span className="text-xs font-medium text-slate-600 uppercase tracking-wide">Final Synthesis</span>
        </div>
      )}

      <Markdown>{markdown}</Markdown>

      {content.resolvedDisagreements?.length > 0 && (
        <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
          <h4 className="text-xs font-medium text-green-700 mb-2">Resolved Disagreements</h4>
          <ul className="space-y-1">
            {content.resolvedDisagreements.map((item, i) => (
              <li key={i} className="text-sm text-slate-700">• {item}</li>
            ))}
          </ul>
        </div>
      )}

      {content.remainingUncertainty?.length > 0 && (
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
          <h4 className="text-xs font-medium text-slate-600 mb-2">Remaining Uncertainty</h4>
          <ul className="space-y-1">
            {content.remainingUncertainty.map((item, i) => (
              <li key={i} className="text-sm text-slate-700">• {item}</li>
            ))}
          </ul>
        </div>
      )}

      {content.suggestedNextQuestions?.length > 0 && (
        <div>
          <h4 className="text-xs font-medium text-slate-500 mb-2">Suggested Follow-ups</h4>
          <div className="flex flex-wrap gap-2">
            {content.suggestedNextQuestions.map((q, i) => (
              <span key={i} className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded">
                {q}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function VerificationContent({ verification }) {
  const { results } = verification;

  return (
    <div className="space-y-4">
      {results?.verified?.length > 0 && (
        <div>
          <h4 className="text-xs font-medium text-green-600 mb-2">✓ Verified Claims</h4>
          <ul className="space-y-2">
            {results.verified.map((item, i) => (
              <li key={i} className="text-sm">
                <p className="text-slate-700">{item.claim}</p>
                {item.sources?.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {item.sources.map((url, j) => (
                      <a
                        key={j}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-blue-500 hover:underline truncate max-w-[200px]"
                      >
                        {new URL(url).hostname}
                      </a>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {results?.corrected?.length > 0 && (
        <div>
          <h4 className="text-xs font-medium text-amber-600 mb-2">⚠ Corrected Claims</h4>
          <ul className="space-y-2">
            {results.corrected.map((item, i) => (
              <li key={i} className="text-sm">
                <p className="text-slate-400 line-through">{item.originalClaim}</p>
                <p className="text-slate-700 mt-1">→ {item.correctedClaim}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {results?.unverified?.length > 0 && (
        <div>
          <h4 className="text-xs font-medium text-slate-500 mb-2">? Unverified</h4>
          <ul className="space-y-1">
            {results.unverified.map((claim, i) => (
              <li key={i} className="text-sm text-slate-600">• {claim}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function getModelDisplayName(key) {
  const names = {
    // Latest Flagships (all have reasoning)
    'gpt-5.2': 'GPT-5.2',
    'claude-opus-4.5': 'Opus 4.5',
    'gemini-3-pro': 'Gemini 3 Pro',
    'gemini-3-flash': 'Gemini 3 Flash',
    // Thinking Models (visible reasoning)
    'deepseek-r1': 'DeepSeek R1',
    'deepseek-r1-distill-70b': 'R1 Distill 70B',
    'qwq-32b': 'QwQ 32B',
    'o3-mini': 'o3 Mini',
    'o1': 'o1',
    'o1-mini': 'o1 Mini',
    'gemini-2-flash-thinking': 'Gemini Thinking',
    // Anthropic Claude
    'claude-sonnet-4.5': 'Sonnet 4.5',
    'claude-haiku-4.5': 'Haiku 4.5',
    'claude-sonnet-4': 'Sonnet 4',
    'claude-3.5-sonnet': 'Sonnet 3.5',
    'claude-3-opus': 'Opus 3',
    // OpenAI GPT
    'gpt-5.1': 'GPT-5.1',
    'gpt-4.1': 'GPT-4.1',
    'gpt-4o': 'GPT-4o',
    'gpt-4o-mini': 'GPT-4o Mini',
    'gpt-4-turbo': 'GPT-4 Turbo',
    // Google Gemini
    'gemini-2.5-pro': 'Gemini 2.5 Pro',
    'gemini-2.5-flash': 'Gemini 2.5 Flash',
    'gemini-2-flash': 'Gemini 2 Flash',
    'gemini-1.5-pro': 'Gemini 1.5 Pro',
    'gemini-1.5-flash': 'Gemini 1.5 Flash',
    // xAI Grok
    'grok-4': 'Grok 4',
    'grok-3': 'Grok 3',
    'grok-3-mini': 'Grok 3 Mini',
    'grok-3-mini-beta': 'Grok 3 Mini β',
    'grok-2-1212': 'Grok 2 (1212)',
    'grok-2-vision-1212': 'Grok 2 Vision',
    'grok-2': 'Grok 2',
    // Moonshot Kimi
    'kimi-k2': 'Kimi K2',
    'kimi-k2-thinking': 'Kimi K2 🧠',
  };
  return names[key] || key;
}

function isThinkingModel(key) {
  const thinkingModels = [
    // Visible thinking (DeepSeek, Qwen, Claude, Kimi with tags)
    'deepseek-r1', 'deepseek-r1-distill-70b', 'qwq-32b',
    'claude-opus-4.5', 'claude-sonnet-4.5', 'claude-sonnet-4',
    'kimi-k2-thinking',
    // Hidden thinking (o-series, GPT-5.x, Gemini, Grok)
    'o3-mini', 'o1', 'o1-mini',
    'gpt-5.2', 'gpt-5.1',
    'gemini-3-pro', 'gemini-2.5-pro',
    'gemini-2-flash-thinking',
    'grok-4', 'grok-3', 'grok-3-mini', 'grok-3-mini-beta'
  ];
  return thinkingModels.includes(key);
}

function formatTokenCount(tokens) {
  if (!tokens || tokens === 0) return '0';
  if (tokens < 1000) return tokens.toString();
  if (tokens < 10000) return `${(tokens / 1000).toFixed(1)}K`;
  if (tokens < 1000000) return `${Math.round(tokens / 1000)}K`;
  return `${(tokens / 1000000).toFixed(1)}M`;
}

function formatCostDisplay(cost) {
  if (!cost || cost === 0) return 'FREE';
  if (cost < 0.001) return `$${cost.toFixed(5)}`;
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  if (cost < 0.1) return `$${cost.toFixed(3)}`;
  if (cost < 1) return `$${cost.toFixed(2)}`;
  return `$${cost.toFixed(2)}`;
}
