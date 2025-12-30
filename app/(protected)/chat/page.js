'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useThreads } from '../layout';
import MessageComposer from '@/components/MessageComposer';

export default function ChatPage() {
  const router = useRouter();
  const { createThread } = useThreads();
  const [isCreating, setIsCreating] = useState(false);

  const handleSubmit = async (config) => {
    if (isCreating) return;
    setIsCreating(true);

    try {
      // Create new thread
      const thread = await createThread();
      
      if (thread) {
        // Send the message to the new thread
        const res = await fetch(`/api/thread/${thread.id}/message`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(config),
        });

        if (res.ok) {
          // Navigate to the thread (the thread page will handle the SSE connection)
          router.push(`/thread/${thread.id}`);
        }
      }
    } catch (error) {
      console.error('Failed to create chat:', error);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 bg-white">
      {/* Welcome message */}
      <div className="max-w-2xl w-full text-center mb-8">
        <h1 className="text-4xl font-bold text-slate-800 mb-4">
          3x
        </h1>
        <p className="text-lg text-slate-600">
          AI Council Research Chat
        </p>
        <p className="text-sm text-slate-500 mt-2">
          Ask a question and get answers from multiple AI models, cross-reviewed and synthesized.
        </p>
      </div>

      {/* Feature cards */}
      <div className="max-w-2xl w-full grid grid-cols-1 md:grid-cols-3 gap-4 mb-12">
        <FeatureCard
          icon={
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          }
          title="Multi-Model"
          description="Claude, GPT-4, Gemini answer independently"
        />
        <FeatureCard
          icon={
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
          title="Cross-Review"
          description="Models critique each other's answers"
        />
        <FeatureCard
          icon={
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          }
          title="Synthesis"
          description="Best ideas combined into one answer"
        />
      </div>

      {/* Composer */}
      <div className="max-w-3xl w-full">
        <MessageComposer
          onSubmit={handleSubmit}
          disabled={isCreating}
          isNewChat={true}
        />
      </div>
    </div>
  );
}

function FeatureCard({ icon, title, description }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 text-center">
      <div className="w-10 h-10 bg-slate-100 rounded-lg flex items-center justify-center mx-auto mb-3 text-slate-600">
        {icon}
      </div>
      <h3 className="text-sm font-medium text-slate-800 mb-1">{title}</h3>
      <p className="text-xs text-slate-500">{description}</p>
    </div>
  );
}
