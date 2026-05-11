import {
    Suspense,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ClipboardEvent,
    type DragEvent,
    type ReactNode
} from "react";

import { useAgent } from "agents/react";
import { useAgentChat } from "@cloudflare/ai-chat/react";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import type { MCPServersState } from "agents";
import type { ChatAgent } from "./server";

import {
    Badge,
    Button,
    InputArea,
    Surface,
    Switch,
    Text
} from "@cloudflare/kumo";

import {
    Toasty,
    useKumoToastManager
} from "@cloudflare/kumo/components/toast";

import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";

import {
    PaperPlaneRightIcon,
    StopIcon,
    TrashIcon,
    CircleIcon,
    MoonIcon,
    SunIcon,
    CheckCircleIcon,
    XCircleIcon,
    BrainIcon,
    CaretDownIcon,
    BugIcon,
    XIcon,
    WrenchIcon,
    PaperclipIcon,
    ImageIcon,
    GearIcon
} from "@phosphor-icons/react";

type MessagePart = UIMessage["parts"][number];
type TextPart = Extract<MessagePart, { type: "text" }>;
type FilePart = Extract<MessagePart, { type: "file" }>;
type ReasoningPart = Extract<MessagePart, { type: "reasoning" }>;

const INCIDENT_PROMPTS = [
    "Our API latency jumped from 200ms to 10s after deployment.",
    "Database CPU is normal but connection pools are exhausted.",
    "Payment service latency increased after a third-party API slowdown.",
    "Only EU users are seeing elevated latency.",
    "The issue now spread to another service."
] as const;

/* -------------------------------------------------------------------------- */
/*                                   Helpers                                  */
/* -------------------------------------------------------------------------- */

interface Attachment {
    id: string;
    file: File;
    preview: string;
    mediaType: string;
}

function createAttachment(file: File): Attachment {
    return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        preview: URL.createObjectURL(file),
        mediaType: file.type || "application/octet-stream"
    };
}

function fileToDataUri(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;

        reader.readAsDataURL(file);
    });
}

function isTextPart(part: MessagePart): part is TextPart {
    return part.type === "text";
}

function isFilePart(part: MessagePart): part is FilePart {
    return part.type === "file";
}

function isReasoningPart(part: MessagePart): part is ReasoningPart {
    return part.type === "reasoning";
}

/* -------------------------------------------------------------------------- */
/*                                Theme Toggle                                */
/* -------------------------------------------------------------------------- */

function ThemeToggle() {
    const [dark, setDark] = useState(() => {
        const mode = document.documentElement.getAttribute("data-mode");
        return mode !== "light";
    });

    useEffect(() => {
        const mode = dark ? "dark" : "light";

        document.documentElement.setAttribute("data-mode", mode);
        document.documentElement.style.colorScheme = mode;

        localStorage.setItem("theme", mode);
    }, [dark]);

    return (
        <Button
            variant="secondary"
            shape="square"
            icon={dark ? <SunIcon size={16} /> : <MoonIcon size={16} />}
            onClick={() => setDark((v) => !v)}
            aria-label="Toggle theme"
        />
    );
}

/* -------------------------------------------------------------------------- */
/*                               Metric Card                                  */
/* -------------------------------------------------------------------------- */

function MetricCard({
    label,
    value,
    detail,
    icon
}: {
    label: string;
    value: string;
    detail: string;
    icon?: ReactNode;
}) {
    return (
        <Surface className="incident-card p-4">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <Text size="xs" variant="secondary" bold>
                        {label}
                    </Text>

                    <div className="mt-2 text-2xl font-semibold tracking-tight text-white">
                        {value}
                    </div>

                    <div className="mt-1 text-xs text-white/55">
                        {detail}
                    </div>
                </div>

                {icon ? (
                    <div className="rounded-2xl border border-white/10 bg-white/5 p-2 text-cyan-200">
                        {icon}
                    </div>
                ) : null}
            </div>
        </Surface>
    );
}

/* -------------------------------------------------------------------------- */
/*                               Prompt Chip                                  */
/* -------------------------------------------------------------------------- */

function PromptChip({
    prompt,
    disabled,
    onClick
}: {
    prompt: string;
    disabled?: boolean;
    onClick: () => void;
}) {
    return (
        <Button
            type="button"
            variant="secondary"
            size="sm"
            className="rounded-full border border-white/10 bg-white/5 text-white hover:bg-white/10"
            disabled={disabled}
            onClick={onClick}
        >
            {prompt}
        </Button>
    );
}

/* -------------------------------------------------------------------------- */
/*                              Tool Rendering                                */
/* -------------------------------------------------------------------------- */

function ToolPartView({
    part,
    addToolApprovalResponse
}: {
    part: MessagePart;
    addToolApprovalResponse: (response: {
        id: string;
        approved: boolean;
    }) => void;
}) {
    if (!isToolUIPart(part)) return null;

    const toolName = getToolName(part);

    const outputText =
        typeof part.output === "string"
            ? part.output
            : JSON.stringify(part.output, null, 2);

    if (part.state === "output-available") {
        return (
            <div className="flex justify-start">
                <div className="max-w-[92%] rounded-2xl border border-white/10 bg-white/[0.035] px-4 py-3 shadow-xl shadow-black/20">
                    <div className="mb-2 flex items-center gap-2">
                        <GearIcon size={14} className="text-cyan-300" />

                        <Text size="xs" variant="secondary" bold>
                            {toolName}
                        </Text>

                        <Badge variant="secondary">
                            Complete
                        </Badge>
                    </div>

                    <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-black/25 p-3 text-xs leading-relaxed text-white/80">
                        {outputText}
                    </pre>
                </div>
            </div>
        );
    }

    if ("approval" in part && part.state === "approval-requested") {
        const approvalId = (part.approval as { id?: string })?.id;

        return (
            <div className="flex justify-start">
                <div className="max-w-[92%] rounded-2xl border border-amber-400/25 bg-amber-500/8 px-4 py-3 shadow-xl shadow-black/20">
                    <div className="mb-2 flex items-center gap-2">
                        <GearIcon size={14} className="text-amber-300" />

                        <Text size="sm" bold>
                            Approval needed: {toolName}
                        </Text>
                    </div>

                    <pre className="mb-3 overflow-x-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-black/25 p-3 text-xs leading-relaxed text-white/80">
                        {JSON.stringify(part.input, null, 2)}
                    </pre>

                    <div className="flex gap-2">
                        <Button
                            variant="primary"
                            size="sm"
                            icon={<CheckCircleIcon size={14} />}
                            onClick={() => {
                                if (approvalId) {
                                    addToolApprovalResponse({
                                        id: approvalId,
                                        approved: true
                                    });
                                }
                            }}
                        >
                            Approve
                        </Button>

                        <Button
                            variant="secondary"
                            size="sm"
                            icon={<XCircleIcon size={14} />}
                            onClick={() => {
                                if (approvalId) {
                                    addToolApprovalResponse({
                                        id: approvalId,
                                        approved: false
                                    });
                                }
                            }}
                        >
                            Reject
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    if (
        part.state === "input-available" ||
        part.state === "input-streaming"
    ) {
        return (
            <div className="flex justify-start">
                <div className="max-w-[92%] rounded-2xl border border-white/10 bg-white/[0.035] px-4 py-3 shadow-xl shadow-black/20">
                    <div className="flex items-center gap-2">
                        <GearIcon
                            size={14}
                            className="animate-spin text-cyan-300"
                        />

                        <Text size="xs" variant="secondary">
                            Running {toolName}...
                        </Text>
                    </div>
                </div>
            </div>
        );
    }

    return null;
}

/* -------------------------------------------------------------------------- */
/*                                    Chat                                    */
/* -------------------------------------------------------------------------- */

function Chat() {
    const [connected, setConnected] = useState(false);
    const [input, setInput] = useState("");
    const [showDebug, setShowDebug] = useState(false);
    const [attachments, setAttachments] = useState<Attachment[]>([]);
    const [isDragging, setIsDragging] = useState(false);

    const [showMcpPanel, setShowMcpPanel] = useState(false);  // Reserved for future MCP integrations

    const [incidentState, setIncidentState] = useState({
        severity: "MODERATE",
        blastRadius: "Single Service",
        failurePattern: "Investigating",
        incidentStatus: "Active Investigation"
    });

    const [timelineEvents, setTimelineEvents] = useState<string[]>([
        "Deployment completed",
        "Monitoring incident signals"
    ]);

    const [recommendedActions, setRecommendedActions] = useState<string[]>([
        "Investigating incident conditions",
        "Collecting operational signals"
    ]);

    const [incidentSnapshot, setIncidentSnapshot] = useState({
        summary: "Monitoring live operational conditions",
        primaryRisk: "Evaluating infrastructure stability",
        likelyCause: "Incident analysis in progress"
    });

    const [mcpName, setMcpName] = useState("");
    const [mcpUrl, setMcpUrl] = useState("");

    const [isAddingServer, setIsAddingServer] = useState(false);

    const messagesEndRef = useRef<HTMLDivElement>(null);

    const textareaRef = useRef<any>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const mcpPanelRef = useRef<HTMLDivElement>(null);   // Reserved for future MCP integrations

    const toasts = useKumoToastManager();

    const [mcpState, setMcpState] = useState<MCPServersState>({
        prompts: [],
        resources: [],
        servers: {},
        tools: []
    });

    const agent = useAgent<ChatAgent>({
        agent: "ChatAgent",

        onOpen: useCallback(() => {
            setConnected(true);
        }, []),

        onClose: useCallback(() => {
            setConnected(false);
        }, []),

        onError: useCallback((error: Event) => {
            console.error("WebSocket error:", error);
            setConnected(false);
        }, []),

        onMcpUpdate: useCallback((state: MCPServersState) => {
            setMcpState(state);
        }, []),

        onMessage: useCallback(
            (message: MessageEvent) => {
                try {
                    const data = JSON.parse(String(message.data));

                    if (data.type === "scheduled-task") {
                        toasts.add({
                            title: "Scheduled task completed",
                            description: data.description,
                            timeout: 0
                        });
                    }
                } catch {
                    // ignore
                }
            },
            [toasts]
        )
    });

    const {
        messages,
        sendMessage,
        clearHistory,
        addToolApprovalResponse,
        stop,
        status
    } = useAgentChat({
        agent
    });

    const isStreaming =
        status === "streaming" || status === "submitted";

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({
            behavior: "smooth"
        });
    }, [messages]);

    useEffect(() => {
        if (!isStreaming && textareaRef.current) {
            textareaRef.current.focus();
        }
    }, [isStreaming]);

    useEffect(() => {
        if (!showMcpPanel) return;

        function handleClickOutside(e: MouseEvent) {
            if (
                mcpPanelRef.current &&
                !mcpPanelRef.current.contains(e.target as Node)
            ) {
                setShowMcpPanel(false);
            }
        }

        document.addEventListener(
            "mousedown",
            handleClickOutside
        );

        return () => {
            document.removeEventListener(
                "mousedown",
                handleClickOutside
            );
        };
    }, [showMcpPanel]);

    const serverEntries = useMemo(
        () => Object.entries(mcpState.servers),
        [mcpState.servers]
    );

    const activeToolCount = mcpState.tools.length;

    const readyServerCount = serverEntries.filter(
        ([, server]) => server.state === "ready"
    ).length;

    const messageCount = messages.length;

    const statusLabel = (() => {
        if (!connected) {
            return "Disconnected";
        }

        if (isStreaming) {
            return "Analyzing incident";
        }

        return "Connected";
    })();


    useEffect(() => {

        const lastAssistantMessage = [...messages]
            .reverse()
            .find((m) => m.role === "assistant");

        if (!lastAssistantMessage) return;

        const text = lastAssistantMessage.parts
            .filter(isTextPart)
            .map((p) => p.text)
            .join(" ")
            .toLowerCase();

        let severity = "MODERATE";
        let blastRadius = "Single Service";
        let failurePattern = "Investigating";
        let incidentStatus = "Active Investigation";

        // Severity Detection

        if (
            text.includes("critical") ||
            text.includes("cascading failure") ||
            text.includes("systemic outage") ||
            text.includes("severe degradation")
        ) {
            severity = "CRITICAL";
            incidentStatus = "Escalating Incident";
        }
        else if (
            text.includes("high") ||
            text.includes("retry storm") ||
            text.includes("pool exhaustion") ||
            text.includes("503")
        ) {
            severity = "HIGH";
        }
        else if (
            text.includes("moderate")
        ) {
            severity = "MODERATE";
        }
        else if (
            text.includes("low")
        ) {
            severity = "LOW";
        }

        // Blast Radius Detection

        if (
            text.includes("multi-service") ||
            text.includes("cross-service") ||
            text.includes("spread to another service")
        ) {
            blastRadius = "Multi-Service";
        }
        else if (
            text.includes("regional") ||
            text.includes("eu users")
        ) {
            blastRadius = "Regional";
        }
        else if (
            text.includes("system-wide") ||
            text.includes("global outage")
        ) {
            blastRadius = "Systemic";
        }

        // Failure Pattern Detection

        if (
            text.includes("retry storm")
        ) {
            failurePattern = "Retry Storm";
        }
        else if (
            text.includes("pool exhaustion") ||
            text.includes("connection pools are exhausted")
        ) {
            failurePattern = "Pool Exhaustion";
        }
        else if (
            text.includes("deployment regression") ||
            text.includes("after deployment")
        ) {
            failurePattern = "Deployment Regression";
        }
        else if (
            text.includes("dependency") ||
            text.includes("third-party api")
        ) {
            failurePattern = "Dependency Saturation";
        }
        else if (
            text.includes("latency spike")
        ) {
            failurePattern = "Latency Escalation";
        }
        else if (
            text.includes("timeout")
        ) {
            failurePattern = "Timeout Cascade";
        }

        // Recovery / Stabilization Signals

        if (
            text.includes("recovered") ||
            text.includes("stabilized") ||
            text.includes("mitigated")
        ) {
            incidentStatus = "Stabilizing";
        }

        setIncidentState({
            severity,
            blastRadius,
            failurePattern,
            incidentStatus
        });

        const events: string[] = [];

        if (text.includes("deployment")) {
            events.push("Deployment regression suspected");
        }

        if (text.includes("latency")) {
            events.push("Latency spike detected");
        }

        if (text.includes("retry")) {
            events.push("Retry amplification observed");
        }

        if (
            text.includes("another service") ||
            text.includes("cross-service")
        ) {
            events.push("Cross-service propagation detected");
        }

        if (text.includes("503")) {
            events.push("503 surge detected");
        }

        if (
            text.includes("pool exhaustion") ||
            text.includes("connection pools")
        ) {
            events.push("Connection pool exhaustion identified");
        }

        if (
            text.includes("third-party") ||
            text.includes("dependency")
        ) {
            events.push("Downstream dependency degradation");
        }

        if (
            text.includes("regional") ||
            text.includes("eu users")
        ) {
            events.push("Regional impact confirmed");
        }

        if (events.length > 0) {
            setTimelineEvents(events);
        }

        const actions: string[] = [];

        if (text.includes("retry storm")) {
            actions.push("Reduce retry amplification");
            actions.push("Enable circuit breaking");
        }

        if (
            text.includes("deployment") ||
            text.includes("deployment regression")
        ) {
            actions.push("Evaluate rollback safety");
            actions.push("Compare deployment diffs");
        }

        if (
            text.includes("pool exhaustion") ||
            text.includes("connection pools")
        ) {
            actions.push("Inspect connection leaks");
            actions.push("Check pool utilization");
        }

        if (
            text.includes("dependency") ||
            text.includes("third-party")
        ) {
            actions.push("Fail fast on degraded dependencies");
            actions.push("Reduce downstream timeout duration");
        }

        if (
            text.includes("503") ||
            text.includes("cascading failure")
        ) {
            actions.push("Shed excess traffic");
            actions.push("Protect critical services");
        }

        if (actions.length > 0) {
            setRecommendedActions(actions);
        }

        let summary = "Monitoring operational conditions";
        let primaryRisk = "Infrastructure instability";
        let likelyCause = "Investigation in progress";

        // Highest Priority Signals

        if (
            text.includes("retry storm") ||
            text.includes("cascading failure")
        ) {

            summary = "Retry storm amplification detected";

            primaryRisk = "Cascading multi-service failure";

            likelyCause = "Deployment-triggered retry amplification";
        }
        else if (
            text.includes("pool exhaustion") ||
            text.includes("connection pools")
        ) {

            summary = "Connection pool saturation detected";

            primaryRisk = "Request starvation and timeout escalation";

            likelyCause = "Pool exhaustion or blocked transactions";
        }
        else if (
            text.includes("deployment")
        ) {

            summary = "Deployment-correlated degradation detected";

            primaryRisk = "Production instability after rollout";

            likelyCause = "Deployment regression";
        }
        else if (
            text.includes("third-party") ||
            text.includes("dependency")
        ) {

            summary = "Downstream dependency degradation";

            primaryRisk = "Service saturation risk";

            likelyCause = "External API slowdown";
        }
        else if (
            text.includes("regional") ||
            text.includes("eu users")
        ) {

            summary = "Regional degradation confirmed";

            primaryRisk = "Cross-region instability";

            likelyCause = "Regional routing or dependency issue";
        }
        else if (
            text.includes("503")
        ) {

            summary = "503 surge detected";

            primaryRisk = "Service instability";

            likelyCause = "Overloaded upstream services";
        }

        setIncidentSnapshot({
            summary,
            primaryRisk,
            likelyCause
        });

    }, [messages]);


    const handleAddServer = useCallback(async () => {
        if (!mcpName.trim() || !mcpUrl.trim()) return;      // Reserved for future MCP integrations

        setIsAddingServer(true);

        try {
            await agent.stub.addServer(
                mcpName.trim(),
                mcpUrl.trim()
            );

            setMcpName("");
            setMcpUrl("");
        } catch (error) {
            console.error(error);
        } finally {
            setIsAddingServer(false);
        }
    }, [agent.stub, mcpName, mcpUrl]);

    const handleRemoveServer = useCallback(      // Reserved for future MCP integrations
        async (serverId: string) => {
            try {
                await agent.stub.removeServer(serverId);
            } catch (error) {
                console.error(error);
            }
        },
        [agent.stub]
    );

    const addFiles = useCallback((files: FileList | File[]) => {
        const images = Array.from(files).filter((f) =>
            f.type.startsWith("image/")
        );

        if (images.length === 0) return;

        setAttachments((prev) => [
            ...prev,
            ...images.map(createAttachment)
        ]);
    }, []);

    const removeAttachment = useCallback((id: string) => {
        setAttachments((prev) => {
            const attachment = prev.find((a) => a.id === id);

            if (attachment) {
                URL.revokeObjectURL(attachment.preview);
            }

            return prev.filter((a) => a.id !== id);
        });
    }, []);

    const send = useCallback(async () => {
        const text = input.trim();

        if ((!text && attachments.length === 0) || isStreaming) {
            return;
        }

        setInput("");

        const parts: Array<
            | {
                type: "text";
                text: string;
            }
            | {
                type: "file";
                mediaType: string;
                url: string;
            }
        > = [];

        if (text) {
            parts.push({
                type: "text",
                text
            });
        }

        const fileParts = await Promise.all(
            attachments.map(async (att) => ({
                type: "file" as const,
                mediaType: att.mediaType,
                url: await fileToDataUri(att.file)
            }))
        );

        parts.push(...fileParts);

        attachments.forEach((att) => {
            URL.revokeObjectURL(att.preview);
        });

        setAttachments([]);

        sendMessage({
            role: "user",
            parts
        });

        if (textareaRef.current) {
            textareaRef.current.style.height = "auto";
        }
    }, [attachments, input, isStreaming, sendMessage]);

    const handleDragOver = useCallback(
        (e: DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            setIsDragging(true);
        },
        []
    );

    const handleDragLeave = useCallback(
        (e: DragEvent<HTMLDivElement>) => {
            e.preventDefault();

            if (e.currentTarget === e.target) {
                setIsDragging(false);
            }
        },
        []
    );

    const handleDrop = useCallback(
        (e: DragEvent<HTMLDivElement>) => {
            e.preventDefault();

            setIsDragging(false);

            if (e.dataTransfer.files.length > 0) {
                addFiles(e.dataTransfer.files);
            }
        },
        [addFiles]
    );

    const handlePaste = useCallback(
        (e: ClipboardEvent<HTMLTextAreaElement>) => {
            const items = e.clipboardData?.items;

            if (!items) return;

            const files: File[] = [];

            for (const item of items) {
                if (item.kind === "file") {
                    const file = item.getAsFile();

                    if (file) files.push(file);
                }
            }

            if (files.length > 0) {
                e.preventDefault();
                addFiles(files);
            }
        },
        [addFiles]
    );

    return (
        <div
            className="relative flex h-screen flex-col overflow-hidden text-white"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >

            {isDragging && (
                <div className="absolute inset-0 z-50 flex items-center justify-center bg-cyan-500/10 backdrop-blur-sm">

                    <div className="rounded-3xl border border-cyan-300/30 bg-slate-950/90 px-10 py-8 text-center shadow-2xl">

                        <div className="mb-3 flex justify-center">
                            <ImageIcon
                                size={40}
                                className="text-cyan-300"
                            />
                        </div>

                        <div className="text-xl font-semibold text-white">
                            Drop incident screenshots
                        </div>

                        <div className="mt-2 text-sm text-white/50">
                            Upload logs, graphs, dashboards, or traces
                        </div>

                    </div>

                </div>
            )}

            {/* Background */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-24 left-[-6rem] h-[32rem] w-[32rem] rounded-full bg-cyan-400/10 blur-3xl" />

                <div className="absolute bottom-[-8rem] right-[-4rem] h-[28rem] w-[28rem] rounded-full bg-blue-500/10 blur-3xl" />

                <div
                    className="absolute inset-0 opacity-[0.045]"
                    style={{
                        backgroundImage:
                            "linear-gradient(rgba(255,255,255,0.09) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.09) 1px, transparent 1px)",
                        backgroundSize: "32px 32px"
                    }}
                />
            </div>

            {/* Header */}
            <header className="relative z-10 border-b border-white/10 bg-slate-950/70 backdrop-blur-2xl">
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">
                    <div className="flex items-start gap-3">
                        <div className="mt-1 flex h-10 w-10 items-center justify-center rounded-2xl border border-cyan-300/20 bg-cyan-400/10 shadow-lg shadow-cyan-400/10">
                            <BrainIcon
                                size={20}
                                className="text-cyan-300"
                            />
                        </div>

                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-lg font-semibold tracking-tight text-white">
                                    Reliability Incident Analysis Console
                                </h1>

                                <Badge variant="secondary">
                                    {statusLabel}
                                </Badge>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/55">
                                <span>Cloudflare Workers AI</span>
                                <span>•</span>
                                <span>Persistent memory</span>
                                <span>•</span>
                                <span>Operational reasoning</span>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Switch
                            checked={showDebug}
                            onCheckedChange={setShowDebug}
                            size="sm"
                        />

                        <ThemeToggle />

                        <Button
                            variant="secondary"
                            icon={<TrashIcon size={16} />}
                            onClick={clearHistory}
                        >
                            Clear
                        </Button>
                    </div>
                </div>

                <div className="mx-auto grid max-w-7xl gap-3 px-5 pb-4 md:grid-cols-2 xl:grid-cols-4">
                    <MetricCard
                        label="Connection"
                        value={connected ? "Live" : "Offline"}
                        detail={
                            connected
                                ? "Agent socket active"
                                : "Waiting for connection"
                        }
                        icon={<CircleIcon size={18} weight="fill" />}
                    />

                    <MetricCard
                        label="Memory"
                        value={messageCount > 0 ? "Active" : "Empty"}
                        detail={`${messageCount} messages stored`}
                        icon={<BrainIcon size={18} />}
                    />

                    <MetricCard
                        label="Tools"
                        value={`${activeToolCount}`}
                        detail={`${readyServerCount} MCP servers ready`}
                        icon={<WrenchIcon size={18} />}
                    />

                    <MetricCard
                        label="Mode"
                        value={isStreaming ? "Analyzing" : "Ready"}
                        detail={
                            isStreaming
                                ? "Reasoning in progress"
                                : "Standing by"
                        }
                        icon={<BugIcon size={18} />}
                    />
                </div>
            </header>

            {/* Main */}
            <main className="relative z-10 flex-1 overflow-hidden">
                <div className="mx-auto grid h-full max-w-7xl gap-6 px-5 py-5 xl:grid-cols-[minmax(0,1fr)_340px]">
                    {/* Chat Section */}
                    <section className="flex min-h-0 flex-col gap-4">
                        <Surface className="incident-card p-5">
                            <div className="flex flex-wrap gap-2">
                                {INCIDENT_PROMPTS.map((prompt) => (
                                    <PromptChip
                                        key={prompt}
                                        prompt={prompt}
                                        disabled={!connected || isStreaming}
                                        onClick={() =>
                                            sendMessage({
                                                role: "user",
                                                parts: [
                                                    {
                                                        type: "text",
                                                        text: prompt
                                                    }
                                                ]
                                            })
                                        }
                                    />
                                ))}
                            </div>
                        </Surface>

                        {messages.length > 0 && (
                            <div className="mb-1 flex items-center gap-2 px-1">
                                <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />

                                <span className="text-xs uppercase tracking-[0.25em] text-white/45">
                                    Live Incident Session
                                </span>
                            </div>
                        )}

                        {/* Messages */}
                        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                            <div className="space-y-5 pb-2">

                                {messages.map((message, index) => {
                                    const isUser = message.role === "user";

                                    const textParts =
                                        message.parts.filter(isTextPart);

                                    const reasoningParts =
                                        message.parts.filter(isReasoningPart);

                                    const combinedText = textParts
                                        .map((p) => p.text)
                                        .join("\n\n")
                                        .trim();

                                    return (
                                        <div
                                            key={message.id}
                                            className="space-y-3"
                                        >
                                            {showDebug && (
                                                <pre className="max-h-64 overflow-auto rounded-2xl border border-white/10 bg-black/25 p-3 text-[11px] text-white/65">
                                                    {JSON.stringify(message, null, 2)}
                                                </pre>
                                            )}

                                            {message.parts
                                                .filter(isToolUIPart)
                                                .map((part) => (
                                                    <ToolPartView
                                                        key={part.toolCallId}
                                                        part={part}
                                                        addToolApprovalResponse={
                                                            addToolApprovalResponse
                                                        }
                                                    />
                                                ))}

                                            {reasoningParts.map((part, i) => (
                                                <div
                                                    key={`${message.id}-${i}`}
                                                    className="flex justify-start"
                                                >
                                                    <details
                                                        className="w-full max-w-[92%] rounded-2xl border border-cyan-400/15 bg-gradient-to-r from-cyan-500/8 to-fuchsia-500/8"
                                                        open={index === messages.length - 1}
                                                    >
                                                        <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm">
                                                            <BrainIcon
                                                                size={15}
                                                                className="text-cyan-300"
                                                            />

                                                            <span className="font-medium text-white">
                                                                Operational reasoning trace
                                                            </span>

                                                            <CaretDownIcon
                                                                size={14}
                                                                className="ml-auto text-white/45"
                                                            />
                                                        </summary>

                                                        <pre className="max-h-72 overflow-auto whitespace-pre-wrap border-t border-white/10 px-4 py-3 text-xs leading-relaxed text-white/75">
                                                            {part.text}
                                                        </pre>
                                                    </details>
                                                </div>
                                            ))}

                                            {combinedText && (
                                                <div
                                                    className={`flex ${isUser
                                                            ? "justify-end"
                                                            : "justify-start"
                                                        }`}
                                                >
                                                    {isUser ? (
                                                        <div className="max-w-[92%] rounded-[1.75rem] rounded-br-md border border-cyan-300/20 bg-gradient-to-br from-cyan-500 to-blue-600 px-4 py-3 shadow-2xl shadow-cyan-500/20">
                                                            <div className="mb-1 text-[10px] uppercase tracking-[0.35em] text-white/70">
                                                                Operator
                                                            </div>

                                                            <div className="whitespace-pre-wrap leading-relaxed text-white">
                                                                {combinedText}
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div className="max-w-[92%] overflow-hidden rounded-[1.75rem] rounded-bl-md border border-white/10 bg-white/[0.04] shadow-2xl shadow-black/25">
                                                            <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2 text-xs uppercase tracking-[0.3em] text-cyan-300/80">
                                                                <BrainIcon size={14} />

                                                                <span>
                                                                    Reliability agent
                                                                </span>
                                                            </div>

                                                            <Streamdown
                                                                className="sd-theme px-4 py-4"
                                                                plugins={{ code }}
                                                            >
                                                                {combinedText}
                                                            </Streamdown>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}

                                <div ref={messagesEndRef} />
                            </div>
                        </div>
                    </section>

                    {/* Sidebar */}
                    <aside className="hidden min-h-0 overflow-y-auto pr-1 flex-col gap-4 xl:flex">

                        {messages.length === 0 && (
                            <Surface className="incident-card p-6">
                                <Text size="xs" variant="secondary" bold>
                                    Operational posture
                                </Text>

                                <h3 className="mt-1 text-xl font-semibold tracking-tight text-white">
                                    Stabilize first, explain second.
                                </h3>

                                <p className="mt-2 text-sm leading-6 text-white/60">
                                    Human-aware incident reasoning with
                                    structured debugging workflows.
                                </p>
                            </Surface>
                        )}


                        {/* Live Incident Snapshot */}

                        <Surface className="incident-card p-5">

                            <Text size="xs" variant="secondary" bold>
                                Live Incident Snapshot
                            </Text>

                            <div className="mt-4 space-y-4">

                                <div>
                                    <div className="text-[11px] uppercase tracking-[0.3em] text-cyan-300/70">
                                        Current Summary
                                    </div>

                                    <div className="mt-1 text-sm font-medium leading-relaxed text-white">
                                        {incidentSnapshot.summary}
                                    </div>
                                </div>

                                <div>
                                    <div className="text-[11px] uppercase tracking-[0.3em] text-rose-300/70">
                                        Primary Risk
                                    </div>

                                    <div className="mt-1 text-sm font-medium leading-relaxed text-white">
                                        {incidentSnapshot.primaryRisk}
                                    </div>
                                </div>

                                <div>
                                    <div className="text-[11px] uppercase tracking-[0.3em] text-amber-300/70">
                                        Most Likely Cause
                                    </div>

                                    <div className="mt-1 text-sm font-medium leading-relaxed text-white">
                                        {incidentSnapshot.likelyCause}
                                    </div>
                                </div>

                            </div>

                        </Surface>



                        {/* Incident State */}

                        <Surface className="incident-card p-5">
                            <Text size="xs" variant="secondary" bold>
                                Incident State
                            </Text>

                            <div className="mt-4 space-y-3">

                                <div className="rounded-2xl border border-rose-400/20 bg-rose-500/10 p-3">
                                    <div className="text-[11px] uppercase tracking-[0.3em] text-rose-300/70">
                                        Severity
                                    </div>

                                    <div className="mt-1 text-lg font-semibold text-white">
                                        HIGH
                                    </div>
                                </div>

                                <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 p-3">
                                    <div className="text-[11px] uppercase tracking-[0.3em] text-amber-300/70">
                                        Blast Radius
                                    </div>

                                    <div className="mt-1 text-lg font-semibold text-white">
                                        Multi-Service
                                    </div>
                                </div>

                                <div className="rounded-2xl border border-cyan-400/20 bg-cyan-500/10 p-3">
                                    <div className="text-[11px] uppercase tracking-[0.3em] text-cyan-300/70">
                                        Failure Pattern
                                    </div>

                                    <div className="mt-1 text-sm font-medium leading-relaxed text-white">
                                        Retry Storm Amplification
                                    </div>
                                </div>

                                <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-3">
                                    <div className="text-[11px] uppercase tracking-[0.3em] text-emerald-300/70">
                                        Incident State
                                    </div>

                                    <div className="mt-1 text-sm font-medium text-white">
                                        Active Investigation
                                    </div>
                                </div>

                            </div>
                        </Surface>

                        {/* Incident Timeline */}

                        <Surface className="incident-card p-5">
                            <Text size="xs" variant="secondary" bold>
                                Incident Timeline
                            </Text>

                            <div className="mt-4 space-y-4">

                                {timelineEvents.map((event, index) => (

                                    <div
                                        key={`${event}-${index}`}
                                        className="flex gap-3"
                                    >

                                        <div className="mt-1 h-2 w-2 rounded-full bg-cyan-300" />

                                        <div>

                                            <div className="text-sm font-medium text-white">
                                                {event}
                                            </div>

                                            <div className="text-xs text-white/45">
                                                Incident timeline event
                                            </div>

                                        </div>

                                    </div>

                                ))}

                            </div>
                        </Surface>

                        {/* Recommended Immediate Actions */}

                        <Surface className="incident-card p-5">
                            <Text size="xs" variant="secondary" bold>
                                Recommended Immediate Actions
                            </Text>

                            <div className="mt-4 space-y-3">

                                {recommendedActions.map((action, index) => (

                                    <div
                                        key={`${action}-${index}`}
                                        className="flex items-start gap-3"
                                    >

                                        <CheckCircleIcon
                                            size={18}
                                            className="mt-0.5 text-emerald-300"
                                        />

                                        <div>

                                            <div className="text-sm font-medium text-white">
                                                {action}
                                            </div>

                                            <div className="text-xs text-white/45">
                                                AI-generated mitigation recommendation
                                            </div>

                                        </div>

                                    </div>

                                ))}

                            </div>
                        </Surface>

                        {/* Reliability Focus */}

                        {messages.length === 0 && (
                            <Surface className="incident-card p-5">
                            <Text size="xs" variant="secondary" bold>
                                Reliability Focus
                            </Text>

                            <ul className="mt-3 space-y-2 text-sm leading-6 text-white/60">
                                <li>• Retry storms</li>
                                <li>• Cascading failures</li>
                                <li>• Latency regressions</li>
                                <li>• Pool exhaustion</li>
                                <li>• Distributed systems debugging</li>
                            </ul>
                        </Surface>
                        )}

                    </aside>
                </div>
            </main>

            {/* Footer */}
            <footer className="relative z-10 border-t border-white/10 bg-slate-950/80 backdrop-blur-2xl">
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        void send();
                    }}
                    className="mx-auto max-w-7xl px-5 py-4"
                >
                    <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                            if (e.target.files) {
                                addFiles(e.target.files);
                            }

                            e.target.value = "";
                        }}
                    />

                    {/* Attachments */}
                    {attachments.length > 0 && (
                        <div className="mb-3 flex flex-wrap gap-2">
                            {attachments.map((att) => (
                                <div
                                    key={att.id}
                                    className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/5"
                                >
                                    <img
                                        src={att.preview}
                                        alt={att.file.name}
                                        className="h-16 w-16 object-cover"
                                    />

                                    <button
                                        type="button"
                                        onClick={() =>
                                            removeAttachment(att.id)
                                        }
                                        className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
                                    >
                                        <XIcon size={10} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Input */}
                    <div className="rounded-[1.65rem] border border-white/10 bg-white/[0.04] p-3 shadow-2xl shadow-black/30 backdrop-blur-xl">
                        <div className="flex items-end gap-3">
                            <Button
                                type="button"
                                variant="ghost"
                                shape="square"
                                aria-label="Attach image"
                                icon={<PaperclipIcon size={18} />}
                                onClick={() =>
                                    fileInputRef.current?.click()
                                }
                                disabled={!connected || isStreaming}
                            />

                            <InputArea
                                ref={textareaRef}
                                value={input}
                                onValueChange={setInput}
                                onKeyDown={(e) => {
                                    if (
                                        e.key === "Enter" &&
                                        !e.shiftKey
                                    ) {
                                        e.preventDefault();
                                        void send();
                                    }
                                }}
                                onPaste={handlePaste}
                                placeholder="Describe the incident, symptoms, or debugging question..."
                                disabled={!connected || isStreaming}
                                rows={1}
                                className="max-h-40 flex-1 resize-none bg-transparent!"
                            />

                            {isStreaming ? (
                                <Button
                                    type="button"
                                    variant="secondary"
                                    shape="square"
                                    aria-label="Stop generation"
                                    icon={<StopIcon size={18} />}
                                    onClick={stop}
                                />
                            ) : (
                                    <Button
                                        type="submit"
                                        variant="primary"
                                        shape="square"
                                        aria-label="Send message"
                                        disabled={
                                            (!input.trim() &&
                                                attachments.length === 0) ||
                                            !connected
                                        }
                                        icon={
                                            <PaperPlaneRightIcon size={18} />
                                        }
                                    />
                            )}
                        </div>

                        <div className="mt-2 flex items-center justify-between text-[11px] text-white/40">
                            <span>
                                Shift+Enter for new line
                            </span>

                            <span>
                                {connected
                                    ? "Memory enabled"
                                    : "Reconnecting..."}
                            </span>
                        </div>
                    </div>
                </form>
            </footer>
        </div>
    );
}

/* -------------------------------------------------------------------------- */
/*                                   Export                                   */
/* -------------------------------------------------------------------------- */

export default function App() {
    return (
        <Toasty>
            <Suspense
                fallback={
                    <div className="flex h-screen items-center justify-center text-white/55">
                        Loading reliability console...
                    </div>
                }
            >
                <Chat />
            </Suspense>
        </Toasty>
    );
}