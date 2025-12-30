'use client';

import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// Custom code block component with copy button
function CodeBlock({ children, className, ...props }) {
  const [copied, setCopied] = useState(false);
  const language = className?.replace('language-', '') || '';
  const codeString = String(children).replace(/\n$/, '');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeString);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  return (
    <div className="relative group">
      <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity z-10">
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 px-2 py-1 text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 rounded transition-colors"
        >
          {copied ? (
            <>
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              Copied!
            </>
          ) : (
            <>
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
              Copy
            </>
          )}
        </button>
      </div>
      {language && (
        <div className="absolute left-3 top-2 text-xs text-slate-400 font-mono">
          {language}
        </div>
      )}
      <pre className={`${language ? 'pt-8' : ''} overflow-x-auto`}>
        <code className={className} {...props}>
          {children}
        </code>
      </pre>
    </div>
  );
}

// Inline code (no copy button needed)
function InlineCode({ children, ...props }) {
  return (
    <code className="bg-slate-100 px-1.5 py-0.5 rounded text-sm font-mono text-slate-800" {...props}>
      {children}
    </code>
  );
}

// Helper to extract text content from AST node
function extractTextContent(node) {
  if (!node) return '';
  if (node.type === 'text') return node.value || '';
  if (node.children) {
    return node.children.map(extractTextContent).join('');
  }
  return '';
}

// Markdown components configuration
const markdownComponents = {
  // Handle pre blocks - render CodeBlock for the inner code
  pre({ children, node, ...props }) {
    // Extract the code element from children
    const codeElement = node?.children?.[0];
    const className = codeElement?.properties?.className?.[0] || '';
    // Extract all text content from the code element
    const codeContent = extractTextContent(codeElement);
    
    return <CodeBlock className={className}>{codeContent}</CodeBlock>;
  },
  // Handle code elements - ONLY inline code should reach here
  // Code blocks are handled by the pre component above
  code({ node, className, children, ...props }) {
    // Inline code: just render a simple <code> element
    // Code blocks are handled by pre, so anything here is inline
    // Never return block-level elements (div, pre) from here to avoid hydration errors
    return <InlineCode {...props}>{children}</InlineCode>;
  },
};

/**
 * Markdown renderer with copy button on code blocks
 */
export default function Markdown({ children, className = '' }) {
  return (
    <div className={`prose prose-sm prose-slate max-w-none ${className}`}>
      <ReactMarkdown 
        remarkPlugins={[remarkGfm]} 
        components={markdownComponents}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

