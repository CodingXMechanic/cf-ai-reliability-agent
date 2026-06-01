# Reliability Incident Analysis Agent

An AI-powered reliability investigation assistant built using Cloudflare Workers AI and the Cloudflare Agents SDK.

This project started from a simple question:

> Could an AI system help reason through reliability incidents in a more structured and operational way?

While learning more about distributed systems and infrastructure failures, I kept noticing how difficult incident debugging becomes once retries, timeouts, queueing, and cascading failures start interacting with each other.

I wanted to experiment with building something that felt less like a generic chatbot and more like a lightweight operational copilot.

So I built this.

---

## What This Project Does

The Reliability Incident Analysis Agent accepts infrastructure or production-incident style inputs and responds with structured operational reasoning.

It can analyze scenarios involving:

- latency spikes
- retry storms
- deployment regressions
- API failures
- 5xx error surges
- connection pool exhaustion
- dependency slowdowns
- cascading failures
- regional outages
- distributed systems instability

The system maintains conversational memory between messages and updates a live operational dashboard alongside the AI reasoning.

Instead of only generating text responses, the UI evolves dynamically as the incident evolves.

---

## Features

### AI Incident Analysis

The agent analyzes incidents using structured reliability reasoning instead of generic conversational responses.

It tries to:

- separate observations from assumptions
- avoid hallucinating infrastructure details
- reason probabilistically
- identify likely failure patterns
- suggest realistic mitigations
- ask follow-up questions when important information is missing

---

### Persistent Conversation Memory

The application remembers earlier parts of the investigation and keeps incident context between messages.

This allows the agent to reason about escalation patterns over time instead of treating every prompt independently.

---

### Dynamic Operational Dashboard

The UI updates automatically based on the AI reasoning.

The dashboard currently tracks:

- incident severity
- blast radius
- likely failure pattern
- operational status
- evolving incident timeline
- mitigation recommendations
- live incident snapshots

This was one of the most interesting parts of the project to build.

I originally planned to keep the interface mostly static, but later experimented with lightweight response parsing so the dashboard could evolve alongside the AI analysis itself.

---

### Reliability-Focused UX

I wanted the application to feel closer to an operational console than a standard chatbot.

The interface was designed around:

- readability during stressful incidents
- evolving operational context
- structured debugging workflows
- live investigation feeling
- clear information hierarchy

One thing I underestimated initially was how difficult it is to make AI responses and UI state stay operationally coherent across a long-running investigation.

---

## Tech Stack

### Frontend

- React
- TypeScript
- TailwindCSS
- Cloudflare Kumo UI components

### AI + Backend

- Cloudflare Workers AI
- Cloudflare Agents SDK
- Workers AI streaming responses
- Persistent chat memory
- MCP-ready architecture

### AI Model

Currently using:

- `@cf/moonshotai/kimi-k2.6`

---

## Why I Built This

I became increasingly interested in reliability engineering concepts while learning more about distributed systems.

Retry storms and cascading failures especially stood out to me because small issues can suddenly become system-wide incidents surprisingly quickly.

Before building this project, many of those concepts were mostly theoretical to me.

Actually trying to model incident escalation behavior inside an AI system changed how I think about infrastructure failures and operational tooling.

This project was also an experiment in making AI systems feel operationally aware instead of conversational-only.

---

## Example Incident Scenarios

The agent can reason through situations like:

- "API latency jumped from 200ms to 10s after deployment"
- "Retries increased by 600% and 503s are spreading"
- "Only EU users are affected"
- "Database CPU is normal but connection pools are exhausted"
- "Payment service latency increased after a third-party API slowdown"

The system responds with:

- incident assessment
- likely failure patterns
- investigation priorities
- mitigation recommendations
- operational risk analysis

---

## Running Locally

### Install dependencies

```bash
npm install
```

### Start local development server

```bash
npm run dev
```

### Run Cloudflare worker locally

```bash
npx wrangler dev
```

---

## Deployment

This project is deployed using Cloudflare Workers.

Deploy command:

```bash
npx wrangler deploy
```

---

## Project Structure

```text
src/
├── app.tsx        # Main frontend UI and dashboard logic
├── client.tsx     # React entry point
├── server.ts      # AI agent logic and Workers AI orchestration
└── styles.css     # Global styling
```

---

## Challenges I Ran Into

A few parts of the project were much harder than I expected.

### Keeping AI State Consistent

One surprisingly difficult challenge was making the operational dashboard stay aligned with the AI reasoning itself.

For example:

- the AI might identify a retry storm
- the UI might still show a generic dependency issue

I ended up redesigning parts of the state extraction logic so that higher-priority incident patterns take precedence over weaker signals.

---

### Avoiding Overengineering

I intentionally tried to keep the architecture lightweight.

It was tempting to continuously add more systems, parsing layers, and backend complexity, but I wanted the project to remain understandable and student-built rather than pretending to be a full enterprise platform.

---

### Designing Incident UX

I also realized that operational interfaces are very different from normal chat applications.

Too much information quickly becomes overwhelming during an incident.

A lot of the UI work ended up being about simplifying the experience instead of adding more features.

---

## Future Ideas

Some things I would genuinely love to explore further:

- parsing real observability logs and traces
- integrating OpenTelemetry data
- visual retry storm simulation
- generating incident postmortems automatically
- infrastructure topology visualization
- real-time metrics streaming
- multi-agent incident collaboration
- synthetic outage simulation

I would also like to experiment with how AI systems can communicate operational uncertainty more naturally during high-pressure debugging situations.

---

## Disclaimer

This project is an educational exploration of reliability engineering workflows and AI-assisted incident reasoning.

It is not intended to replace production observability tooling or real SRE processes.

---

## Final Thoughts

This project ended up teaching me much more about distributed systems behavior than I initially expected.

The most interesting part was realizing how quickly small reliability issues can escalate once retries, queueing, latency, and shared dependencies start interacting with each other.

Building the system also made me think much more carefully about how AI should communicate uncertainty during operational incidents.

There is still a lot I would improve and experiment with, but that was part of the fun of building it.
