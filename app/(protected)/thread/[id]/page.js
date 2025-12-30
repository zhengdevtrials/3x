'use client';

import { useState, useEffect, useRef, use } from 'react';
import { useThreads } from '../../layout';
import MessageComposer from '@/components/MessageComposer';
import RunCard from '@/components/RunCard';
import Markdown from '@/components/Markdown';

export default function ThreadPage({ params }) {
  const { id } = use(params);
  const { updateThreadTitle } = useThreads();
  const [thread, setThread] = useState(null);
  const [runs, setRuns] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeRun, setActiveRun] = useState(null);
  const [streamData, setStreamData] = useState({});
  const [lastConfig, setLastConfig] = useState(null); // Persist model selection
  const bottomRef = useRef(null);

  useEffect(() => {
    fetchThread();
    
    // Cleanup on unmount
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [id]);

  useEffect(() => {
    // Scroll to bottom when new runs are added
    if (runs.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [runs.length]);

  // Check for pending runs on load - only connect if run is recent (< 2 minutes old)
  useEffect(() => {
    const pendingRun = runs.find(r => r.status === 'pending' || r.status === 'running');
    if (pendingRun && !activeRun) {
      const runCreatedAt = new Date(pendingRun.createdAt);
      const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
      
      if (runCreatedAt > twoMinutesAgo) {
        // Run is recent, try to connect
        connectToStream(pendingRun.id);
      } else {
        // Run is stale, mark it locally as failed
        console.log('Found stale run, not reconnecting:', pendingRun.id);
        setRuns((prev) =>
          prev.map((r) => (r.id === pendingRun.id ? { ...r, status: 'failed', error: 'Stale run' } : r))
        );
      }
    }
  }, [runs, activeRun]);

  // Helper: convert arrays to objects keyed by modelKey
  const arrayToObject = (arr) => {
    if (!arr || !Array.isArray(arr)) return {};
    return arr.reduce((acc, item) => {
      if (item.modelKey) {
        acc[item.modelKey] = item;
      }
      return acc;
    }, {});
  };

  const fetchThread = async () => {
    try {
      const res = await fetch(`/api/thread/${id}`);
      if (res.ok) {
        const data = await res.json();
        setThread(data);
        // Convert arrays to objects for runs
        const processedRuns = (data.runs || []).map(run => ({
          ...run,
          answers: arrayToObject(run.answers),
          critiques: arrayToObject(run.critiques),
        }));
        setRuns(processedRuns.reverse()); // Oldest first
        
        // Extract config from the most recent run to persist model selection
        if (data.runs?.length > 0) {
          const latestRun = data.runs[data.runs.length - 1];
          setLastConfig({
            selectedModels: latestRun.selectedModels,
            judgeMode: latestRun.judgeMode,
            judgeModelKey: latestRun.judgeModelKey,
            webSearchEnabled: latestRun.webSearchEnabled,
            groundingSearchEnabled: latestRun.groundingSearchEnabled,
            depth: latestRun.depth,
          });
        }
      }
    } catch (error) {
      console.error('Failed to fetch thread:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const eventSourceRef = useRef(null);
  const connectionClosedRef = useRef(false);

  const connectToStream = (runId) => {
    // Close any existing connection
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    connectionClosedRef.current = false;
    setActiveRun(runId);
    
    const eventSource = new EventSource(`/api/run/${runId}/stream`);
    eventSourceRef.current = eventSource;

    const closeConnection = () => {
      if (!connectionClosedRef.current) {
        connectionClosedRef.current = true;
        eventSource.close();
        eventSourceRef.current = null;
        setActiveRun(null);
      }
    };

    eventSource.addEventListener('started', (event) => {
      const data = JSON.parse(event.data);
      handleStreamUpdate(runId, { phase: 'started', ...data });
    });

    eventSource.addEventListener('grounding', (event) => {
      const data = JSON.parse(event.data);
      handleStreamUpdate(runId, { phase: 'grounding', ...data });
    });

    eventSource.addEventListener('already_running', (event) => {
      // Run is already in progress on another connection
      console.log('Run already in progress');
      closeConnection();
    });

    eventSource.addEventListener('A', (event) => {
      const data = JSON.parse(event.data);
      handleStreamUpdate(runId, { phase: 'A', ...data });
    });

    eventSource.addEventListener('B', (event) => {
      const data = JSON.parse(event.data);
      handleStreamUpdate(runId, { phase: 'B', ...data });
    });

    eventSource.addEventListener('C', (event) => {
      const data = JSON.parse(event.data);
      handleStreamUpdate(runId, { phase: 'C', ...data });
    });

    eventSource.addEventListener('D', (event) => {
      const data = JSON.parse(event.data);
      handleStreamUpdate(runId, { phase: 'D', ...data });
    });

    eventSource.addEventListener('E', (event) => {
      const data = JSON.parse(event.data);
      handleStreamUpdate(runId, { phase: 'E', ...data });
    });

    eventSource.addEventListener('judge', (event) => {
      const data = JSON.parse(event.data);
      handleStreamUpdate(runId, { phase: 'judge', ...data });
    });

    eventSource.addEventListener('complete', (event) => {
      closeConnection();
      fetchRunData(runId);
      fetchThread();
    });

    eventSource.addEventListener('failed', (event) => {
      const data = JSON.parse(event.data);
      closeConnection();
      setRuns((prev) =>
        prev.map((r) => (r.id === runId ? { ...r, status: 'failed', error: data.error } : r))
      );
    });

    // Error event fires when connection closes - only treat as error if we haven't already closed
    eventSource.addEventListener('error', () => {
      if (!connectionClosedRef.current) {
        // Connection closed unexpectedly
        closeConnection();
        setRuns((prev) =>
          prev.map((r) => (r.id === runId && r.status !== 'completed' ? { ...r, status: 'failed' } : r))
        );
      }
      // If connection was already closed (e.g., after 'complete'), this is expected - do nothing
    });

    eventSource.onerror = () => {
      // Handled by the error event listener above
    };
  };

  const cancelRun = async (runId) => {
    try {
      // Close the SSE connection
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }

      // Call cancel API
      await fetch(`/api/run/${runId}/cancel`, { method: 'POST' });

      setActiveRun(null);
      setRuns((prev) =>
        prev.map((r) => (r.id === runId ? { ...r, status: 'cancelled' } : r))
      );
    } catch (error) {
      console.error('Failed to cancel run:', error);
    }
  };

  const handleSubmit = async (config) => {
    try {
      const res = await fetch(`/api/thread/${id}/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });

      if (!res.ok) throw new Error('Failed to start run');

      const { runId } = await res.json();

      // Save config for next message (persist model selection)
      setLastConfig({
        selectedModels: config.selectedModels,
        judgeMode: config.judgeMode,
        judgeModelKey: config.judgeModelKey,
        webSearchEnabled: config.webSearchEnabled,
        groundingSearchEnabled: config.groundingSearchEnabled,
        depth: config.depth,
      });

      // Add pending run to the list
      const newRun = {
        id: runId,
        userMessage: config.message,
        selectedModels: config.selectedModels,
        webSearchEnabled: config.webSearchEnabled,
        groundingSearchEnabled: config.groundingSearchEnabled,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      setRuns((prev) => [...prev, newRun]);

      // Connect to SSE stream
      connectToStream(runId);

      // Update thread title in sidebar if this is first message
      if (thread?.title === 'New Research Thread') {
        const newTitle = config.message.slice(0, 100) + (config.message.length > 100 ? '...' : '');
        updateThreadTitle(id, newTitle);
      }
    } catch (error) {
      console.error('Failed to submit message:', error);
    }
  };

  const handleStreamUpdate = (runId, data) => {
    setStreamData((prev) => {
      const runData = prev[runId] || { phases: {}, answers: {}, critiques: {}, synthesis: null, groundingResults: null };
      
      // Handle grounding search results
      if (data.phase === 'grounding' && data.status === 'completed') {
        runData.groundingResults = {
          queries: data.queries || [],  // Now an array of optimized queries
          results: data.results || [],
        };
      }

      if (data.status === 'chunk' && data.phase === 'A') {
        runData.answers[data.modelKey] = {
          ...runData.answers[data.modelKey],
          text: data.fullText,
          streaming: true,
        };
      } else if (data.status === 'model_complete' && data.phase === 'A') {
        runData.answers[data.modelKey] = {
          ...data.answer,
          streaming: false,
        };
      } else if (data.status === 'model_complete' && data.phase === 'B') {
        runData.critiques[data.modelKey] = data.critique;
      } else if (data.status === 'chunk' && (data.phase === 'C' || data.phase === 'E')) {
        runData.synthesis = {
          ...runData.synthesis,
          text: data.fullText,
          streaming: true,
        };
      } else if (data.status === 'completed' && (data.phase === 'C' || data.phase === 'E')) {
        runData.synthesis = {
          ...data.synthesis,
          streaming: false,
        };
      } else if (data.phase === 'judge' && data.status === 'selected') {
        runData.judgeModelKey = data.judgeModelKey;
      }

      if (data.status === 'started' || data.status === 'completed' || data.status === 'skipped') {
        runData.phases[data.phase] = data.status;
      }

      return { ...prev, [runId]: runData };
    });
  };

  const fetchRunData = async (runId) => {
    try {
      const res = await fetch(`/api/run/${runId}`);
      if (res.ok) {
        const runData = await res.json();
        
        // Merge with existing stream data to preserve answers/critiques
        setRuns((prev) =>
          prev.map((r) => {
            if (r.id === runId) {
              // Get stream data for this run
              const existingStreamData = streamData[runId] || {};
              
              return {
                ...r,
                ...runData,
                // Convert arrays to objects and merge with existing stream data
                answers: {
                  ...existingStreamData.answers,
                  ...arrayToObject(runData.answers),
                },
                critiques: {
                  ...existingStreamData.critiques,
                  ...arrayToObject(runData.critiques),
                },
                status: 'completed',
              };
            }
            return r;
          })
        );
      }
    } catch (error) {
      console.error('Failed to fetch run data:', error);
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <svg className="animate-spin w-8 h-8 text-amber-500" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-screen bg-white">
      {/* Thread content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-4 py-6">
          {/* Runs */}
          <div className="space-y-6">
            {runs.length === 0 ? (
              <div className="text-center py-16">
                <p className="text-slate-400">
                  Ask your first question to start the AI Council research
                </p>
              </div>
            ) : (
              <>
                {/* Separate completed runs from active run for proper ordering */}
                {(() => {
                  const completedRuns = runs.filter(r => r.id !== activeRun);
                  const currentActiveRun = runs.find(r => r.id === activeRun);
                  const lastCompletedRun = completedRuns.length > 0 ? completedRuns[completedRuns.length - 1] : null;
                  
                  return (
                    <>
                      {/* Completed runs with their summary snapshots */}
                      {completedRuns.map((run, index) => {
                        const isLastCompleted = index === completedRuns.length - 1;
                        
                        return (
                          <div key={run.id}>
                            <RunCard
                              run={run}
                              streamData={streamData[run.id]}
                              isActive={false}
                              onCancel={null}
                            />
                            
                            {/* Summary snapshot for this run */}
                            {run.summarySnapshot && (
                              <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
                                <h3 className="text-xs font-medium text-slate-600 mb-3 uppercase tracking-wide">
                                  Research Summary
                                </h3>
                                <Markdown>{run.summarySnapshot}</Markdown>
                              </div>
                            )}
                            
                            {/* Suggested follow-ups - only show after last completed run, when no active run */}
                            {isLastCompleted && !activeRun && run.openQuestionsSnapshot?.length > 0 && (
                              <div className="py-4">
                                <p className="text-xs text-slate-500 mb-3">Suggested follow-ups</p>
                                <div className="flex flex-wrap gap-2">
                                  {run.openQuestionsSnapshot.slice(0, 4).map((q, i) => (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => {
                                        const textarea = document.querySelector('textarea');
                                        if (textarea) {
                                          textarea.value = q;
                                          textarea.dispatchEvent(new Event('input', { bubbles: true }));
                                          textarea.focus();
                                        }
                                      }}
                                      className="text-sm text-slate-600 hover:text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 px-4 py-2 rounded-xl transition-colors"
                                    >
                                      {q}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                      
                      {/* Active run last - follow-up appears below previous summary */}
                      {currentActiveRun && (
                        <RunCard
                          key={currentActiveRun.id}
                          run={currentActiveRun}
                          streamData={streamData[currentActiveRun.id]}
                          isActive={true}
                          onCancel={() => cancelRun(currentActiveRun.id)}
                        />
                      )}
                    </>
                  );
                })()}
              </>
            )}
            
            <div ref={bottomRef} className="h-24" />
          </div>
        </div>
      </div>

      {/* Composer */}
      <MessageComposer
        onSubmit={handleSubmit}
        disabled={!!activeRun}
        isNewChat={false}
        initialConfig={lastConfig}
      />
    </div>
  );
}
