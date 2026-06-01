# PROMPTS.md

## Why This File Exists

One of the goals of this project was to treat prompting as part of the engineering process instead of treating the AI model like a black box.

I wanted the system to feel less like a generic chatbot and more like a lightweight reliability investigation assistant.

While building the project, I noticed that small changes in prompting style significantly changed:

- the quality of debugging suggestions
- the realism of operational reasoning
- how confidently the model guessed root causes
- whether responses felt genuinely useful or just verbose

This file documents the prompting philosophy and reasoning behavior used in the project.

---

# Core Prompting Goals

The system prompt was designed around a few major ideas.

## 1. Structured Reliability Reasoning

Generic assistant prompts often produced shallow or overly broad debugging advice.

To improve this, the prompt encourages the model to reason using a structured investigation format:

1. Incident Summary
2. Likely Causes
3. Recommended Checks
4. Possible Mitigations
5. Risk Assessment

This structure helped the responses feel more operational and easier to follow during longer incident investigations.

---

## 2. Probabilistic Thinking Instead of Fake Certainty

One thing I quickly noticed while testing was that language models often overcommit to a single explanation even when evidence is incomplete.

I wanted to avoid that.

The prompt explicitly encourages probabilistic reasoning patterns such as:

- “This may indicate…”
- “One possibility is…”
- “This pattern resembles…”
- “This suggests…”

instead of:

- “This is definitely caused by…”

This made the responses feel much more realistic.

In real incidents, engineers rarely know the exact root cause immediately.

---

## 3. Avoiding Hallucinated Infrastructure Details

Another major goal was preventing the AI from inventing logs, metrics, deployments, or internal systems that were never mentioned.

The prompt specifically tells the model:

- not to hallucinate metrics
- not to fabricate infrastructure details
- not to assume hidden systems exist
- to ask follow-up questions when important context is missing

This ended up being extremely important.

Without these constraints, the responses sometimes sounded confident but unrealistic.

---

## 4. Human-Aware Operational Communication

I wanted the responses to feel technical but still human.

A lot of operational tooling sounds either:

- too robotic
- too corporate
- or too emotionally disconnected from the situation

The prompt encourages the AI to:

- acknowledge operational pressure naturally
- communicate clearly during incidents
- avoid excessive jargon
- focus on practical debugging steps

I did not want the system to sound like a generic “AI assistant.”

---

## 5. Reliability-Focused Identity

The agent is intentionally scoped around:

- retry storms
- latency regressions
- deployment failures
- cascading failures
- connection pool exhaustion
- downstream dependency degradation
- distributed systems instability

Keeping the scope narrower helped the reasoning quality significantly.

The responses became much stronger once the system prompt focused on reliability engineering specifically instead of trying to answer everything.

---

# Prompt Evolution During Development

The prompt changed a lot while building the project.

Initially, the AI behaved too much like a standard support chatbot.

It gave:

- generic troubleshooting advice
- repetitive suggestions
- unrealistic confidence
- shallow incident analysis

Over time, I experimented with:

- stronger operational constraints
- clearer reasoning structure
- uncertainty handling
- more realistic incident language
- mitigation-focused thinking

That gradually made the responses feel more like operational investigations instead of general conversations.

---

# Dashboard State Extraction

One of the more interesting parts of the project was making the UI evolve alongside the AI reasoning.

The dashboard currently updates dynamically based on lightweight parsing of AI responses.

The system extracts signals related to:

- severity
- blast radius
- retry storms
- deployment regressions
- connection pool exhaustion
- dependency degradation
- cascading failures

Originally, I planned to hardcode most of the interface.

Later, I experimented with using the AI responses themselves as operational state signals.

That ended up making the project feel much more alive.

---

# Why Lightweight Parsing Instead of Complex NLP

I intentionally avoided building a large NLP classification pipeline.

Partly because I wanted to keep the project understandable and lightweight.

But also because I became interested in how far simple heuristic extraction could go when combined with well-structured prompting.

For this project, lightweight parsing actually worked surprisingly well.

---

# Reasoning Trace Design

The application also exposes operational reasoning traces.

I added this because I found it interesting to see:

- what assumptions the model was making
- how it interpreted incident patterns
- why it escalated severity
- what information it considered missing

This made the system feel much more transparent during testing.

---

# One Thing That Surprised Me

One thing that genuinely surprised me while building this project was how quickly retry-related incidents escalate.

Even simple scenarios became chaotic once:

- retries
- timeouts
- queueing
- slow downstream dependencies
- and shared resource contention

started interacting together.

Before building this, retry storms were mostly theoretical concepts to me.

Trying to model them operationally inside an AI system made the behavior feel much more real.

---

# Future Prompting Ideas

Some prompting ideas I would love to explore further:

- confidence scoring
- incident phase detection
- automated postmortem generation
- distinguishing symptoms vs. root causes more explicitly
- adaptive questioning based on missing telemetry
- integrating observability traces directly into reasoning
- prompting for operational tradeoff analysis

I also think there is a lot of interesting work around how AI systems should communicate uncertainty during stressful debugging situations.

---

# Final Thoughts

This project made me realize that prompt design is much closer to systems design than I originally expected.

Small wording changes significantly affected:

- operational realism
- debugging quality
- hallucination behavior
- mitigation usefulness
- and overall trustworthiness

The most interesting part for me was not just getting the AI to answer questions, but trying to make the reasoning feel operationally believable.
