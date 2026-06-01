# ARCHITECTURE.md

## Overview

This project was intentionally designed as a lightweight AI-driven reliability investigation system rather than a large backend-heavy platform.

A major goal during development was keeping the architecture understandable while still experimenting with:

- AI-assisted incident reasoning
- persistent conversational memory
- operational state extraction
- dynamic incident dashboards
- streaming AI interactions

I wanted the project to feel technically thoughtful without pretending to be a full enterprise observability platform.

---

# High-Level Architecture

```text
User Input
    ↓
React Frontend (app.tsx)
    ↓
Cloudflare Agent SDK
    ↓
Workers AI Model
    ↓
Structured Incident Reasoning
    ↓
Dynamic Operational State Parsing
    ↓
Live Incident Dashboard Updates
```

---

# Core Components

## 1. Frontend UI (`app.tsx`)

The frontend is primarily responsible for:

- rendering the operational console UI
- streaming AI responses
- maintaining dynamic incident state
- rendering timelines and mitigation actions
- updating operational dashboards in real time

The frontend was intentionally kept inside a single main component during early development to keep iteration speed high while experimenting with the interaction model.

---

## 2. Client Entry (`client.tsx`)

The React application is mounted through a very small client entry file.

```text
client.tsx
→ mounts React app
→ loads styles
→ initializes UI rendering
```

This part of the architecture is intentionally simple.

---

## 3. AI Agent Layer (`server.ts`)

The server layer is where most of the AI orchestration happens.

Responsibilities include:

- connecting to Workers AI
- maintaining conversational memory
- processing chat messages
- defining AI tools
- scheduling tasks
- orchestrating structured reasoning
- streaming responses back to the frontend

The system currently uses:

```text
Cloudflare Workers AI
+
Cloudflare Agents SDK
```

for the core AI infrastructure.

---

# AI Interaction Flow

The interaction pipeline works roughly like this:

```text
User submits incident
        ↓
Conversation history retrieved
        ↓
System prompt injected
        ↓
Workers AI generates response
        ↓
Streaming response returned
        ↓
Frontend parses operational signals
        ↓
Dashboard state updates dynamically
```

One interesting part of the project is that the dashboard does not rely on a separate backend classification system.

Instead, lightweight parsing extracts operational signals directly from AI responses.

---

# Memory Handling

The project uses persistent conversational memory through the Cloudflare Agents SDK.

This allows the AI to:

- remember earlier incident context
- reason about escalation patterns
- track operational progression
- avoid treating each prompt independently

Without memory, the incident investigations felt much less realistic.

---

# Dynamic Dashboard State

One of the more experimental parts of the architecture is the dashboard state extraction system.

The frontend parses AI responses to identify patterns related to:

- severity
- retry storms
- deployment regressions
- dependency failures
- cascading incidents
- connection pool exhaustion

Those signals then update:

- incident severity
- blast radius
- timeline events
- mitigation recommendations
- live incident snapshots

This created a much more operational feeling than a standard chatbot interface.

---

# Why Lightweight Parsing Was Chosen

I intentionally avoided building a more complicated NLP classification layer.

Partly because I wanted the architecture to remain understandable.

But also because I became interested in how far structured prompting plus lightweight heuristics could go.

For this project, that tradeoff worked surprisingly well.

---

# Streaming Responses

The application uses streaming AI responses instead of waiting for full completions.

This helped the experience feel:

- more conversational
- more responsive
- more operationally alive

especially during longer incident investigations.

---

# Operational Reasoning Philosophy

The AI behavior was intentionally designed around:

- probabilistic reasoning
- uncertainty handling
- structured debugging workflows
- avoiding hallucinated infrastructure details
- realistic operational language

The system prompt strongly discourages:

- fake certainty
- fabricated metrics
- invented deployments
- unrealistic root-cause claims

This ended up improving response quality significantly.

---

# Frontend Design Philosophy

The UI was designed to feel closer to a lightweight operational console than a normal chat application.

Design priorities included:

- readability during incidents
- evolving operational context
- live investigation feeling
- clear hierarchy
- minimal clutter

One thing I learned during development is that operational tooling becomes overwhelming very quickly if too much information competes for attention.

A lot of the UI work became more about simplification than feature expansion.

---

# State Synchronization Challenges

One of the harder engineering problems in the project was keeping:

- AI reasoning
- dashboard state
- timeline progression
- mitigation recommendations

operationally consistent with each other.

Early versions often produced mismatches where:

- the AI described a retry storm
- but the dashboard still showed a generic dependency issue

The state extraction logic was later redesigned using higher-priority incident signals to improve consistency.

---

# Tradeoffs

Some intentional tradeoffs made during development:

| Decision                                   | Reason                                             |
| ------------------------------------------ | -------------------------------------------------- |
| Lightweight parsing instead of complex NLP | Simpler architecture and easier experimentation    |
| Frontend-heavy state updates               | Faster iteration while exploring operational UX    |
| Narrow reliability-focused scope           | Improved reasoning quality                         |
| Human-readable UI over dense metrics       | Better readability during incident simulations     |
| Operational realism over feature quantity  | Avoided turning the project into a generic chatbot |

---

# Current Limitations

The project is intentionally lightweight and exploratory.

Current limitations include:

- no real observability pipeline integration
- no production telemetry ingestion
- no real infrastructure metrics
- heuristic-based state extraction
- no persistent incident database
- no authentication or multi-user support

Most incident data is currently user-provided rather than system-generated.

---

# Future Architecture Ideas

Some architecture ideas I would love to explore further:

- OpenTelemetry integration
- real log ingestion
- trace visualization
- multi-agent coordination
- incident replay systems
- synthetic outage simulations
- topology-aware reasoning
- automatic postmortem generation

I would also like to experiment with how AI systems should communicate uncertainty more effectively during operational incidents.

---

# Final Thoughts

One of the most interesting parts of building this project was realizing how quickly operational systems become complex once:

- retries
- queueing
- shared dependencies
- latency spikes
- and failure propagation

start interacting together.

The project began as a simple AI experiment but gradually became much more about operational reasoning, system behavior, and incident communication.
