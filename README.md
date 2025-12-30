# 3x - AI Council Research Chat

A multi-model AI research assistant that gets answers from multiple LLMs, has them cross-review each other anonymously, and synthesizes the best response.

## How It Works

### The Council Workflow

1. **Phase 0: Grounding Search** (optional) - Before models answer, an LLM extracts optimized search queries from your question and fetches current information from the web. This grounds answers in up-to-date facts.

2. **Phase A: Independent Answers** - Your question is sent to multiple AI models (e.g., GPT-4o, Claude, Gemini) in parallel. Each model answers independently without seeing others' responses. If grounding search is enabled, all models receive the same factual context.

3. **Phase B: Anonymous Cross-Review** - Each model critiques the other answers anonymously (labeled as "Response A", "Response B", etc.) to prevent bias. They identify disagreements, missing points, and best ideas from others.

4. **Phase C: Judge Synthesis** - A judge model (auto-selected or user-chosen) synthesizes the best answer by combining insights from all models and resolving disagreements.

5. **Phase D: Verification Search** (optional) - Key claims from the synthesis are verified against web search results. Corrections are made if needed.

6. **Phase E: Final Answer + Summary** - The final synthesis is produced along with a per-run research summary and suggested follow-up questions.

### Web Search Integration

Two independent search toggles:

- **Grounding Search** - Runs *before* models answer to provide current factual context (great for questions about recent events, version updates, pricing, etc.)
- **Verification Search** - Runs *after* synthesis to fact-check claims

The search uses **LLM-powered query extraction** to convert your conversational question into 1-3 focused search queries for better results. Full page content is retrieved (not just snippets) for thorough analysis.

### Follow-up Questions

When you ask follow-up questions, models receive:
- The accumulated **Living Summary** of your research
- **Open questions** suggested by the previous synthesis
- Your new question

This keeps context without sending full conversation history.

## Getting Started

### Prerequisites

- Node.js 20+ 
- MongoDB (local or cloud)
- OpenRouter API key
- Tavily API key (optional, for web search)

### Installation

```bash
# Clone and install
git clone <repo>
cd 3x
npm install

# Set up environment
cp .env.example .env.local
```

### Configure `.env.local`

```env
# MongoDB connection
MONGODB_URI=mongodb://localhost:27017/3x

# OpenRouter API key (get from https://openrouter.ai/keys)
OPENROUTER_API_KEY=sk-or-v1-your-key-here

# Web search (optional - get from https://tavily.com)
TAVILY_API_KEY=tvly-your-key-here
```

### Run

```bash
# Start MongoDB (if local)
mongod

# Start the dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Features

### Core
- **Multi-Model Council** - GPT-4o, Claude Opus/Sonnet, Gemini Pro/Flash, DeepSeek, Grok 4, Kimi, and more
- **Anonymous Review** - Models critique each other without knowing the source, eliminating brand bias
- **Thinking Models** - See chain-of-thought reasoning from models like DeepSeek R1, Claude with extended thinking, Gemini 2.5 Pro
- **Living Summary** - Maintains research context across follow-up questions
- **Suggested Follow-ups** - AI-generated next questions to explore

### Search & Grounding
- **Grounding Search** - Ground answers in current web information before models respond
- **Verification Search** - Fact-check synthesis claims against web sources
- **LLM Query Extraction** - Converts questions into optimized search queries
- **Full Content Retrieval** - Gets complete page content, not just snippets

### UI/UX
- **Real-time Streaming** - Watch answers stream in as models generate them
- **Loading Indicators** - Visual feedback showing which models are running
- **Cost Breakdown** - Per-model and per-phase token cost tracking
- **Code Copy Button** - One-click copy for code blocks in responses
- **Thread Renaming** - Rename chats directly in the sidebar
- **Model Pricing** - See input/output costs per million tokens in model selector

## Supported Models

| Provider | Models |
|----------|--------|
| OpenAI | GPT-4.1, GPT-4o, GPT-4o Mini, GPT-4 Turbo |
| Anthropic | Claude Opus 4.5, Claude Sonnet 4, Claude Sonnet 3.5 |
| Google | Gemini 2.5 Pro, Gemini 2.5 Flash, Gemini 2.0 Flash, Gemini 1.5 Pro |
| DeepSeek | DeepSeek R1, DeepSeek V3, DeepSeek Chat |
| xAI | Grok 4, Grok 3 Mini, Grok 2 |
| Moonshot | Kimi K2 |
| Qwen | Qwen3 235B, QwQ 32B |

## Project Structure

```
├── app/
│   ├── (protected)/       # Main app routes
│   │   ├── chat/          # New chat page
│   │   └── thread/[id]/   # Thread view
│   └── api/               # API routes
│       ├── thread/        # Thread CRUD
│       ├── run/           # Run management + SSE streaming
│       └── models/        # Available models
├── components/
│   ├── MessageComposer.js # Input + model selection + search toggles
│   ├── ModelSelector.js   # Model picker with pricing
│   ├── RunCard.js         # Displays answers, critiques, synthesis, costs
│   ├── Markdown.js        # Markdown renderer with code copy
│   └── Sidebar.js         # Thread navigation with rename
├── lib/
│   ├── models.js          # Model registry + pricing + API calls
│   ├── mongodb.js         # Database connection
│   ├── schemas.js         # Prompts + JSON parsing
│   ├── search.js          # Web search + LLM query extraction
│   └── orchestrator/
│       ├── runCouncil.js  # Main workflow orchestrator
│       ├── phases.js      # Individual phase implementations
│       └── judge.js       # Judge selection logic
```

## Tech Stack

- **Framework**: Next.js 15 (App Router)
- **Database**: MongoDB
- **AI**: OpenRouter API via Vercel AI SDK
- **Search**: Tavily API (with full content + AI answers)
- **Styling**: Tailwind CSS 4
- **Streaming**: Server-Sent Events (SSE)
