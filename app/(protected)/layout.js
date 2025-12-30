'use client';

import { useState, useEffect, createContext, useContext } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Sidebar from '@/components/Sidebar';

// Context for sharing thread state across components
export const ThreadContext = createContext();

export function useThreads() {
  return useContext(ThreadContext);
}

export default function ProtectedLayout({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [threads, setThreads] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Get current thread ID from pathname
  const currentThreadId = pathname.startsWith('/thread/') 
    ? pathname.split('/thread/')[1] 
    : null;

  useEffect(() => {
    fetchThreads();
  }, []);

  const fetchThreads = async () => {
    try {
      const res = await fetch('/api/thread');
      if (res.ok) {
        const data = await res.json();
        setThreads(data.threads);
      }
    } catch (error) {
      console.error('Failed to fetch threads:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const createThread = async (initialMessage = null) => {
    try {
      const res = await fetch('/api/thread', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'New Research Thread' }),
      });

      if (res.ok) {
        const thread = await res.json();
        setThreads(prev => [thread, ...prev]);
        router.push(`/thread/${thread.id}`);
        return thread;
      }
    } catch (error) {
      console.error('Failed to create thread:', error);
    }
    return null;
  };

  const deleteThread = async (threadId) => {
    try {
      const res = await fetch(`/api/thread/${threadId}`, {
        method: 'DELETE',
      });

      if (res.ok) {
        setThreads(prev => prev.filter(t => t.id !== threadId));
        if (currentThreadId === threadId) {
          router.push('/chat');
        }
      }
    } catch (error) {
      console.error('Failed to delete thread:', error);
    }
  };

  const updateThreadTitle = (threadId, title) => {
    setThreads(prev => prev.map(t => 
      t.id === threadId ? { ...t, title } : t
    ));
  };

  const contextValue = {
    threads,
    currentThreadId,
    isLoading,
    createThread,
    deleteThread,
    updateThreadTitle,
    refreshThreads: fetchThreads,
  };

  return (
    <ThreadContext.Provider value={contextValue}>
      <div className="h-screen flex bg-white">
        {/* Sidebar */}
        <Sidebar 
          isOpen={sidebarOpen} 
          onToggle={() => setSidebarOpen(!sidebarOpen)}
        />

        {/* Main content */}
        <main className={`flex-1 flex flex-col transition-all duration-300 ${sidebarOpen ? 'ml-64' : 'ml-0'}`}>
          {/* Mobile header with menu button */}
          {!sidebarOpen && (
            <button
              onClick={() => setSidebarOpen(true)}
              className="fixed top-4 left-4 z-40 p-2 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors border border-slate-200"
            >
              <svg className="w-5 h-5 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          )}
          
          {children}
        </main>
      </div>
    </ThreadContext.Provider>
  );
}
