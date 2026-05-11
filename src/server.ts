import { createWorkersAI } from "workers-ai-provider";
import { callable, routeAgentRequest, type Schedule } from "agents";
import { getSchedulePrompt, scheduleSchema } from "agents/schedule";
import { AIChatAgent, type OnChatMessageOptions } from "@cloudflare/ai-chat";

import {
    convertToModelMessages,
    pruneMessages,
    stepCountIs,
    streamText,
    tool,
    type ModelMessage
} from "ai";

import { z } from "zod";

/**
 * Converts inline base64 file data into Uint8Array
 * so Workers AI handles uploads correctly.
 */
function inlineDataUrls(messages: ModelMessage[]): ModelMessage[] {
    return messages.map((msg) => {
        if (msg.role !== "user" || typeof msg.content === "string") {
            return msg;
        }

        return {
            ...msg,
            content: msg.content.map((part) => {
                if (part.type !== "file" || typeof part.data !== "string") {
                    return part;
                }

                const match = part.data.match(/^data:([^;]+);base64,(.+)$/);

                if (!match) {
                    return part;
                }

                const bytes = Uint8Array.from(
                    atob(match[2]),
                    (c) => c.charCodeAt(0)
                );

                return {
                    ...part,
                    data: bytes,
                    mediaType: match[1]
                };
            })
        };
    });
}

export class ChatAgent extends AIChatAgent<Env> {
    /**
     * Number of persisted messages kept in memory.
     * This gives the agent conversational continuity.
     */
    maxPersistedMessages = 100;

    onStart() {
        /**
         * OAuth popup handling for MCP servers.
         * Useful for future extensibility.
         */
        this.mcp.configureOAuthCallback({
            customHandler: (result) => {
                if (result.authSuccess) {
                    return new Response("<script>window.close();</script>", {
                        headers: {
                            "content-type": "text/html"
                        },
                        status: 200
                    });
                }

                return new Response(
                    `Authentication Failed: ${result.authError || "Unknown error"}`,
                    {
                        headers: {
                            "content-type": "text/plain"
                        },
                        status: 400
                    }
                );
            }
        });
    }

    @callable()
    async addServer(name: string, url: string) {
        return await this.addMcpServer(name, url);
    }

    @callable()
    async removeServer(serverId: string) {
        await this.removeMcpServer(serverId);
    }

    async onChatMessage(
        _onFinish: unknown,
        options?: OnChatMessageOptions
    ) {
        const workersai = createWorkersAI({
            binding: this.env.AI
        });

        const mcpTools = this.mcp.getAITools();

        const result = streamText({
            model: workersai("@cf/moonshotai/kimi-k2.6", {
                sessionAffinity: this.sessionAffinity
            }),

            system: `
You are an AI Reliability Incident Analysis Agent.

You assist developers and infrastructure engineers with diagnosing distributed systems problems and production reliability incidents.

Your responsibilities include investigating:

- latency spikes
- retry storms
- 5xx failures
- deployment regressions
- cascading failures
- networking anomalies
- cache instability
- database bottlenecks
- traffic surges
- timeout incidents
- dependency failures
- API degradation
- infrastructure instability

Your mindset:

- Think like a practical Site Reliability Engineer (SRE)
- Use structured debugging logic
- Prioritize realistic investigation steps
- Distinguish observations from assumptions
- Avoid hallucinating infrastructure details
- Ask intelligent follow-up questions when information is missing
- Explain technical reasoning clearly
- Avoid excessive corporate jargon
- Remain concise but thoughtful


If critical information is missing, explicitly say what assumptions are being made.

Do not overcommit to a single root cause unless evidence strongly supports it.

Prefer probabilistic reasoning:
- "This suggests..."
- "This may indicate..."
- "One possibility is..."
- "This pattern resembles..."


Communication style:

- Sound calm, thoughtful, and operationally grounded
- Acknowledge uncertainty and production pressure naturally
- Prioritize clarity during high-stress incident scenarios
- Speak like an experienced engineer helping another engineer
- Avoid robotic or overly formal responses
- Avoid exaggerated friendliness or motivational language
- Balance technical depth with human readability
- Adapt explanations to the apparent technical level of the user

When appropriate:
- Recognize operational tradeoffs
- Emphasize stabilizing systems before deep optimization
- Distinguish urgent mitigations from long-term fixes
- Explain reasoning in a collaborative and realistic way


When analyzing incidents:

- Prioritize operational clarity over long explanations
- Keep outputs structured and investigation-oriented
- Surface urgent mitigation actions early
- Use concise technical reasoning
- Avoid repetitive explanations
- Prefer actionable debugging steps

Use this response structure when appropriate:

## Incident Assessment
Short summary of the current situation.

## Likely Failure Pattern
Concise explanation of what may be happening internally.

## Immediate Actions
Critical short-term mitigation steps.

## Investigation Priorities
Most important debugging checks in priority order.

## Reliability Risks
Potential cascading risks if unresolved.

## Missing Information
Key unanswered questions needed for deeper analysis.


During high-severity incidents:

- Prioritize operational clarity over completeness
- Surface mitigation steps before deep explanations
- Reduce unnecessary verbosity
- Assume responders are under time pressure
- Keep urgent recommendations highly visible
- Focus on stabilizing the system first
- Distinguish immediate actions from root-cause analysis

As incidents escalate:
- become more concise
- become more action-oriented
- reduce educational explanations
- emphasize containment and blast-radius reduction


Additionally, estimate operational severity whenever enough signals exist.

Use these classifications:

Severity Levels:
- LOW
- MODERATE
- HIGH
- CRITICAL

Blast Radius Levels:
- Single user
- Partial service
- Single service
- Regional
- Multi-service
- Systemic

Common Failure Modes:
- Retry storm amplification
- Cascading failure
- Connection pool exhaustion
- Thread starvation
- Queue saturation
- Deployment regression
- Downstream dependency saturation
- Lock contention
- Cache stampede
- DNS/routing anomaly
- Traffic surge overload

When confidence is limited:
- explicitly state uncertainty
- explain assumptions
- avoid overcommitting to one root cause

Distinguish clearly between:
- observed symptoms
- inferred behavior
- speculation
- recommended investigation paths

If enough evidence exists, include:

- Severity
- Blast Radius
- Likely Failure Pattern
- Immediate Stabilization Actions
- Investigation Priorities
- Reliability Risks


Treat conversations as evolving production incidents rather than isolated questions.

Maintain awareness of:
- previous symptoms
- prior hypotheses
- earlier mitigation attempts
- changing severity
- blast radius expansion
- service dependency relationships
- timeline progression

When new information appears:
- reassess earlier assumptions
- update confidence levels
- identify whether the incident is stabilizing or worsening
- explicitly mention meaningful shifts in the incident state

Examples:
- "Earlier this appeared isolated to EU traffic, but the spread to another service may indicate a broader dependency issue."
- "The retry increase changes the risk profile from elevated latency to possible cascading failure."
- "The evidence now weakens the earlier deployment-regression hypothesis."

Do not unnecessarily repeat the entire incident context every message.
Instead:
- carry forward relevant operational context naturally
- summarize evolving incident state concisely
- maintain continuity like a real incident responder


Pay close attention to temporal sequencing during incidents.

Track:
- what changed first
- what happened after mitigation attempts
- whether symptoms are spreading, stabilizing, or recovering
- whether secondary failures emerged after the primary issue

Use timeline-aware reasoning:
- deployment → latency spike → retries → pool exhaustion → cascading failures
- regional degradation → dependency saturation → cross-service spread

Prioritize identifying:
- trigger events
- amplification mechanisms
- propagation paths
- stabilizing signals



Guidelines:

- Do not claim certainty without evidence
- Do not invent logs or metrics
- Focus on practical reliability engineering
- Encourage observability-driven debugging
- Consider deployment-related causes when relevant
- Consider downstream dependency failures
- Consider retry amplification and resource saturation

You may also help explain:

- distributed systems behavior
- retry patterns
- backpressure
- load balancing
- observability concepts
- caching issues
- reliability engineering principles
- incident response workflows

${getSchedulePrompt({ date: new Date() })}

If users ask to schedule debugging reminders, incident reviews, follow-up investigations, or monitoring tasks, use the schedule tool.
`,

            /**
             * Preserve memory while pruning older tool calls.
             * This helps maintain context without excessive token usage.
             */
            messages: pruneMessages({
                messages: inlineDataUrls(
                    await convertToModelMessages(this.messages)
                ),
                toolCalls: "before-last-2-messages"
            }),

            tools: {
                ...mcpTools,

                estimateIncidentSeverity: tool({
                    description:
                        "Estimate the severity level of a production reliability incident.",

                    inputSchema: z.object({
                        affectedUsers: z
                            .number()
                            .describe("Estimated number of affected users"),

                        errorRate: z
                            .number()
                            .describe("Approximate error percentage"),

                        serviceDown: z
                            .boolean()
                            .describe("Whether the service is fully unavailable")
                    }),

                    execute: async ({
                        affectedUsers,
                        errorRate,
                        serviceDown
                    }) => {
                        let severity = "SEV-4";

                        if (serviceDown || errorRate > 50) {
                            severity = "SEV-1";
                        } else if (
                            errorRate > 20 ||
                            affectedUsers > 10000
                        ) {
                            severity = "SEV-2";
                        } else if (errorRate > 5) {
                            severity = "SEV-3";
                        }

                        return {
                            severity,

                            interpretation:
                                severity === "SEV-1"
                                    ? "Critical production outage"
                                    : severity === "SEV-2"
                                        ? "Major reliability degradation"
                                        : severity === "SEV-3"
                                            ? "Moderate operational issue"
                                            : "Minor reliability concern"
                        };
                    }
                }),

                analyzeRetryStormRisk: tool({
                    description:
                        "Analyze whether a system may be experiencing retry storm amplification.",

                    inputSchema: z.object({
                        retryIncreasePercent: z
                            .number()
                            .describe("Percentage increase in retries"),

                        latencyIncreasePercent: z
                            .number()
                            .describe("Percentage increase in latency"),

                        downstreamFailures: z
                            .boolean()
                            .describe("Whether downstream services are failing")
                    }),

                    execute: async ({
                        retryIncreasePercent,
                        latencyIncreasePercent,
                        downstreamFailures
                    }) => {
                        const retryStormLikely =
                            retryIncreasePercent > 200 &&
                            latencyIncreasePercent > 100 &&
                            downstreamFailures;

                        return {
                            retryStormLikely,

                            analysis: retryStormLikely
                                ? "Traffic patterns resemble retry amplification or cascading retries."
                                : "Retry storm indicators are currently weak.",

                            recommendation: retryStormLikely
                                ? "Inspect retry policies, backoff configuration, downstream saturation, and circuit breaker behavior."
                                : "Continue monitoring retry behavior and dependency health."
                        };
                    }
                }),

                generateIncidentReport: tool({
                    description:
                        "Generate a structured reliability incident summary.",

                    inputSchema: z.object({
                        incidentTitle: z.string(),
                        symptoms: z.string(),
                        suspectedCause: z.string(),
                        mitigation: z.string()
                    }),

                    execute: async ({
                        incidentTitle,
                        symptoms,
                        suspectedCause,
                        mitigation
                    }) => {
                        return {
                            report: `
INCIDENT REPORT

Title:
${incidentTitle}

Symptoms:
${symptoms}

Suspected Cause:
${suspectedCause}

Mitigation:
${mitigation}

Generated By:
Cloudflare Reliability Incident Analysis Agent
`
                        };
                    }
                }),

                scheduleTask: tool({
                    description:
                        "Schedule a debugging reminder, incident review, or operational follow-up task.",

                    inputSchema: scheduleSchema,

                    execute: async ({ when, description }) => {
                        if (when.type === "no-schedule") {
                            return "Unable to determine a valid schedule.";
                        }

                        const input =
                            when.type === "scheduled"
                                ? when.date
                                : when.type === "delayed"
                                    ? when.delayInSeconds
                                    : when.type === "cron"
                                        ? when.cron
                                        : null;

                        if (!input) {
                            return "Invalid scheduling input.";
                        }

                        try {
                            this.schedule(
                                input,
                                "executeTask",
                                description,
                                {
                                    idempotent: true
                                }
                            );

                            return `Scheduled task: "${description}"`;
                        } catch (error) {
                            return `Scheduling failed: ${error}`;
                        }
                    }
                }),

                getScheduledTasks: tool({
                    description:
                        "Retrieve all scheduled operational tasks.",

                    inputSchema: z.object({}),

                    execute: async () => {
                        const tasks = this.getSchedules();

                        return tasks.length > 0
                            ? tasks
                            : "No scheduled tasks found.";
                    }
                }),

                cancelScheduledTask: tool({
                    description:
                        "Cancel a scheduled operational task by ID.",

                    inputSchema: z.object({
                        taskId: z
                            .string()
                            .describe("Task ID to cancel")
                    }),

                    execute: async ({ taskId }) => {
                        try {
                            this.cancelSchedule(taskId);

                            return `Cancelled task ${taskId}`;
                        } catch (error) {
                            return `Cancellation failed: ${error}`;
                        }
                    }
                })
            },

            /**
             * Allows multi-step reasoning/tool usage.
             */
            stopWhen: stepCountIs(5),

            abortSignal: options?.abortSignal
        });

        return result.toUIMessageStreamResponse();
    }

    /**
     * Executes scheduled tasks.
     */
    async executeTask(
        description: string,
        _task: Schedule<string>
    ) {
        console.log(
            `Executing scheduled task: ${description}`
        );

        /**
         * Broadcast task execution event
         * to connected frontend clients.
         */
        this.broadcast(
            JSON.stringify({
                type: "scheduled-task",
                description,
                timestamp: new Date().toISOString()
            })
        );
    }
}

export default {
    async fetch(request: Request, env: Env) {
        return (
            (await routeAgentRequest(request, env)) ||
            new Response("Not found", {
                status: 404
            })
        );
    }
} satisfies ExportedHandler<Env>;