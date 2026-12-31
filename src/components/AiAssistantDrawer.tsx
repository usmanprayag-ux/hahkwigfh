import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUp,
  CalendarClock,
  Check,
  CheckCheck,
  Copy,
  ListChecks,
  Loader2,
  Play,
  RotateCcw,
  ShieldCheck,
  Timer,
  X,
} from 'lucide-react';
import { format, setHours, setMinutes } from 'date-fns';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import {
  ChatMessage,
  extractTasksWithAI,
  fetchProductivityInsights,
  generateSmartPlanWithAI,
  ProductivityInsightsResponse,
  sendChatMessage,
} from '../services/aiService';
import { AIProposedTask, Priority, SmartPlanBlock } from '../types';
import { computeDashboardStats } from '../utils/taskUtils';
import { BrandMark } from './BrandMark';
import { EASE_OUT, SPRING_DRAWER, SPRING_SNAPPY } from '../utils/motion';

type DrawerTab = 'chat' | 'assistant' | 'planner' | 'insights';

const CHAT_STARTERS = [
  'What should I tackle first right now?',
  'Help me break down my hardest task',
  'Build a 2-hour study sprint with breaks',
  'I feel distracted — get me started in 2 minutes',
];

const EXTRACT_STARTERS = [
  {
    label: 'Exam prep',
    text: 'Revise chapters 4 and 5 for physics by Thursday, solve 2 past question papers, and make summary flashcards for key formulas tonight.',
  },
  {
    label: 'Project sprint',
    text: 'Finish the main presentation deck by tomorrow afternoon, review feedback notes from the team, and send the final PDF before Friday.',
  },
  {
    label: 'Weekly reset',
    text: 'Organize my study schedule for the week, clear overdue assignments, and plan three 45-minute deep work sessions.',
  },
];

// Safe inline bold + line/bullet renderer (no raw HTML injection)
function renderFormattedLine(line: string, keyPrefix: string) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}_${idx}`} className="font-semibold text-[#111113] dark:text-zinc-50">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={`${keyPrefix}_${idx}`}>{part}</Fragment>;
  });
}

function RichReply({ content }: { content: string }) {
  const lines = content.split('\n');
  const blocks: Array<{ type: 'p'; text: string } | { type: 'ul'; items: string[] }> = [];

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const isBullet = /^[-*•]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed);
    if (isBullet) {
      const cleaned = trimmed.replace(/^([-*•]|\d+\.)\s+/, '');
      const last = blocks[blocks.length - 1];
      if (last && last.type === 'ul') {
        last.items.push(cleaned);
      } else {
        blocks.push({ type: 'ul', items: [cleaned] });
      }
    } else {
      blocks.push({ type: 'p', text: trimmed });
    }
  }

  return (
    <div className="space-y-2 text-[13.5px] leading-relaxed text-zinc-700 dark:text-zinc-200">
      {blocks.map((block, bIdx) =>
        block.type === 'ul' ? (
          <ul key={bIdx} className="space-y-1.5 pl-4 list-disc marker:text-zinc-400 dark:marker:text-zinc-500">
            {block.items.map((item, iIdx) => (
              <li key={iIdx}>{renderFormattedLine(item, `${bIdx}_${iIdx}`)}</li>
            ))}
          </ul>
        ) : (
          <p key={bIdx}>{renderFormattedLine(block.text, `${bIdx}_p`)}</p>
        )
      )}
    </div>
  );
}

export function AiAssistantDrawer() {
  const open = useTaskFlowStore((s) => s.aiDrawerOpen);
  const initialTab = useTaskFlowStore((s) => s.aiDrawerTab);
  const close = useTaskFlowStore((s) => s.closeAiDrawer);
  const tasks = useTaskFlowStore((s) => s.tasks);
  const categories = useTaskFlowStore((s) => s.categories);
  const focusSessions = useTaskFlowStore((s) => s.focusSessions);
  const xpTransactions = useTaskFlowStore((s) => s.xpTransactions);
  const addTask = useTaskFlowStore((s) => s.addTask);
  const updateTask = useTaskFlowStore((s) => s.updateTask);
  const pushToast = useTaskFlowStore((s) => s.pushToast);
  const setRoute = useTaskFlowStore((s) => s.setRoute);
  const setTimerLinkedTask = useTaskFlowStore((s) => s.setTimerLinkedTask);
  const setTimerMode = useTaskFlowStore((s) => s.setTimerMode);
  const startTimer = useTaskFlowStore((s) => s.startTimer);

  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Extract tasks state
  const [prompt, setPrompt] = useState('');
  const [extractSummary, setExtractSummary] = useState('');
  const [proposedTasks, setProposedTasks] = useState<AIProposedTask[]>([]);

  // Smart planner state
  const [startTime, setStartTime] = useState('09:00');
  const [availableHours, setAvailableHours] = useState(6);
  const [planNote, setPlanNote] = useState('');
  const [planBlocks, setPlanBlocks] = useState<SmartPlanBlock[]>([]);

  // Insights state
  const [insights, setInsights] = useState<ProductivityInsightsResponse | null>(null);

  const liveStats = useMemo(
    () => computeDashboardStats(tasks, focusSessions, xpTransactions),
    [tasks, focusSessions, xpTransactions]
  );

  const openTaskCount = useMemo(
    () => tasks.filter((t) => !t.archived && t.status !== 'completed').length,
    [tasks]
  );

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError('');
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (tab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, loading, tab]);

  const handleTabSwitch = (next: DrawerTab) => {
    setTab(next);
    setError('');
  };

  const handleSendChat = async (preset?: string) => {
    const text = (preset ?? chatInput).trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setChatInput('');
    setLoading(true);
    setError('');

    try {
      const reply = await sendChatMessage(
        nextHistory.map((m) => ({ role: m.role, content: m.content })),
        tasks,
        {
          totalTasks: liveStats.total,
          completedTasks: liveStats.completed,
          pendingTasks: liveStats.pending,
          overdueTasks: liveStats.overdue,
          completionRate: liveStats.completionRate,
          focusHours: liveStats.focusHours,
          currentStreak: liveStats.currentStreak,
        }
      );

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: reply,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Eastud right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleChatKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendChat();
    }
  };

  const handleCopyReply = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1800);
    } catch {
      pushToast({ type: 'warning', message: 'Could not copy message' });
    }
  };

  const handleExtract = async () => {
    const clean = prompt.trim();
    if (!clean) {
      setError('Describe what you need to finish first.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await extractTasksWithAI(
        clean,
        categories.map((c) => c.name)
      );
      setExtractSummary(result.summary);
      setProposedTasks(result.tasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to organize tasks right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleApproveProposed = async () => {
    const chosen = proposedTasks.filter((t) => t.selected && t.title.trim().length > 0);
    if (chosen.length === 0) return;
    for (const item of chosen) {
      await addTask({
        title: item.title.trim(),
        description: item.description,
        priority: item.priority,
        category: item.category,
        deadline: item.suggestedDeadline,
        estimatedMinutes: item.estimatedMinutes,
        tags: item.tags,
        subtasks: item.subtasks.map((st, idx) => ({
          id: `st_${Date.now()}_${idx}`,
          title: st,
          completed: false,
        })),
      });
    }
    pushToast({
      type: 'success',
      message: `Added ${chosen.length} task${chosen.length > 1 ? 's' : ''} with Eastud`,
    });
    setProposedTasks([]);
    setExtractSummary('');
    setPrompt('');
  };

  const handleGeneratePlan = async () => {
    const pending = tasks.filter((t) => !t.archived && t.status !== 'completed');
    if (pending.length === 0) {
      setError('Add at least one pending task to build a daily schedule.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await generateSmartPlanWithAI(pending, startTime, availableHours);
      setPlanNote(res.note);
      setPlanBlocks(res.blocks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build daily plan.');
    } finally {
      setLoading(false);
    }
  };

  const applyBlockToSchedule = async (block: SmartPlanBlock) => {
    const [hStr, mStr] = block.startTime.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (!Number.isNaN(h) && !Number.isNaN(m)) {
      const scheduledIso = setMinutes(setHours(new Date(), h), m).toISOString();
      await updateTask(block.taskId, { scheduledStart: scheduledIso });
    }
  };

  const handleAcceptBlock = async (block: SmartPlanBlock) => {
    await applyBlockToSchedule(block);
    setPlanBlocks((prev) =>
      prev.map((b) => (b.taskId === block.taskId ? { ...b, status: 'accepted' } : b))
    );
    pushToast({
      type: 'success',
      message: 'Schedule block applied',
      detail: `${block.startTime} · ${block.taskTitle}`,
    });
  };

  const handleAcceptAllBlocks = async () => {
    const pendingBlocks = planBlocks.filter((b) => b.status === 'pending');
    if (pendingBlocks.length === 0) return;
    for (const block of pendingBlocks) {
      await applyBlockToSchedule(block);
    }
    setPlanBlocks((prev) =>
      prev.map((b) => (b.status === 'pending' ? { ...b, status: 'accepted' } : b))
    );
    pushToast({
      type: 'success',
      message: `Scheduled ${pendingBlocks.length} focus block${pendingBlocks.length > 1 ? 's' : ''} for today`,
    });
  };

  const handleLoadInsights = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchProductivityInsights(tasks, {
        totalTasks: liveStats.total,
        completedTasks: liveStats.completed,
        pendingTasks: liveStats.pending,
        overdueTasks: liveStats.overdue,
        completionRate: liveStats.completionRate,
        focusHours: liveStats.focusHours,
        currentStreak: liveStats.currentStreak,
      });
      setInsights(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your review.');
    } finally {
      setLoading(false);
    }
  };

  const handleStartFocusOnTask = (taskId?: string) => {
    const matched = taskId
      ? tasks.find((t) => t.id === taskId && !t.archived && t.status !== 'completed')
      : tasks.find((t) => !t.archived && t.status !== 'completed');
    if (matched) {
      setTimerLinkedTask(matched.id);
    }
    setTimerMode('focus');
    startTimer();
    setRoute('focus');
    close();
  };

  const pendingBlockCount = planBlocks.filter((b) => b.status === 'pending').length;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Eastud Assistant">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={close}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={SPRING_DRAWER}
            className="relative w-full max-w-lg glass-drawer border-l border-zinc-200/80 dark:border-white/10 h-full flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <BrandMark className="w-8 h-8" />
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-bold text-[#111113] dark:text-zinc-50 leading-tight">
                    Eastud
                  </h2>
                  <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                    {openTaskCount} open · {liveStats.overdue} overdue · {liveStats.currentStreak}d streak
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {tab === 'chat' && messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setError('');
                    }}
                    title="Clear conversation"
                    aria-label="Clear conversation"
                    className="p-2 rounded-lg text-zinc-500 hover:text-[#111113] dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close Eastud"
                  className="p-2 rounded-lg text-zinc-500 hover:text-[#111113] dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Clean Monochrome Segmented Tabs */}
            <div className="px-5 pt-3 pb-2.5 border-b border-zinc-200 dark:border-zinc-800">
              <div className="grid grid-cols-4 gap-1 p-1 bg-zinc-100 dark:bg-[#0A0A0B] border border-zinc-200/70 dark:border-zinc-800/80 rounded-xl">
                {(
                  [
                    ['chat', 'Chat'],
                    ['assistant', 'Extract'],
                    ['planner', 'Planner'],
                    ['insights', 'Review'],
                  ] as const
                ).map(([id, label]) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleTabSwitch(id)}
                      className={`relative px-2 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'text-white dark:text-[#111113]'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111113] dark:hover:text-zinc-100'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="aiDrawerTabIndicator"
                          transition={SPRING_SNAPPY}
                          className="absolute inset-0 rounded-lg bg-[#111113] dark:bg-white"
                        />
                      )}
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              {error && (
                <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-red-600 dark:text-red-400">
                  {error}
                </div>
              )}

              {/* TAB 1: Interactive Eastud Chat */}
              {tab === 'chat' && (
                <div className="flex flex-col min-h-full justify-between gap-4">
                  {messages.length === 0 ? (
                    <div className="space-y-6 my-auto py-2">
                      <div className="space-y-2">
                        <p className="font-display text-xl font-bold tracking-tight text-[#111113] dark:text-zinc-50">
                          Ready when you are.
                        </p>
                        <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                          Ask what to prioritize, break down a tough topic, or plan a distraction-free study block using your real task list.
                        </p>
                      </div>

                      <div className="space-y-2">
                        {CHAT_STARTERS.map((starter) => (
                          <button
                            key={starter}
                            type="button"
                            onClick={() => handleSendChat(starter)}
                            disabled={loading}
                            className="w-full text-left px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#18181B] text-[13px] font-medium text-[#111113] dark:text-zinc-200 hover:border-zinc-400 dark:hover:border-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors cursor-pointer"
                          >
                            {starter}
                          </button>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleStartFocusOnTask()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600 cursor-pointer"
                        >
                          <Timer className="w-3.5 h-3.5" />
                          Start 25m focus
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRoute('shield');
                            close();
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Open Focus Shield
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4 pb-2">
                      {messages.map((msg) => (
                        <motion.div
                          key={msg.id}
                          initial={{ opacity: 0, y: 10, scale: 0.985 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ duration: 0.2, ease: EASE_OUT }}
                          className={`flex flex-col ${
                            msg.role === 'user' ? 'items-end' : 'items-start'
                          }`}
                        >
                          {msg.role === 'user' ? (
                            <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#111113] dark:bg-white text-white dark:text-[#111113] px-4 py-2.5 text-[13.5px] leading-relaxed">
                              {msg.content}
                            </div>
                          ) : (
                            <div className="w-full rounded-2xl rounded-bl-sm bg-zinc-50 dark:bg-[#18181B] border border-zinc-200/80 dark:border-zinc-800 px-4 py-3 space-y-2.5">
                              <RichReply content={msg.content} />
                              <div className="flex items-center justify-between pt-1.5 border-t border-zinc-200/60 dark:border-zinc-800/80">
                                <span className="text-[11px] font-medium text-zinc-400">Eastud</span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyReply(msg)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-zinc-500 hover:text-[#111113] dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer"
                                  >
                                    {copiedId === msg.id ? (
                                      <>
                                        <Check className="w-3 h-3" />
                                        Copied
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        Copy
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleStartFocusOnTask()}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-zinc-500 hover:text-[#111113] dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer"
                                  >
                                    <Play className="w-3 h-3" />
                                    Focus
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </motion.div>
                      ))}

                      {loading && (
                        <motion.div
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.16, ease: EASE_OUT }}
                          className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-zinc-50 dark:bg-[#18181B] border border-zinc-200/80 dark:border-zinc-800 w-fit text-xs text-zinc-500 dark:text-zinc-400"
                        >
                          <span className="inline-flex items-center gap-1" aria-hidden="true">
                            <span className="w-1.5 h-1.5 rounded-full bg-zinc-500 dark:bg-zinc-400 typing-dot" />
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-zinc-500 dark:bg-zinc-400 typing-dot"
                              style={{ animationDelay: '160ms' }}
                            />
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-zinc-500 dark:bg-zinc-400 typing-dot"
                              style={{ animationDelay: '320ms' }}
                            />
                          </span>
                          <span>Eastud is thinking…</span>
                        </motion.div>
                      )}
                      <div ref={chatEndRef} />
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: Extract Tasks */}
              {tab === 'assistant' && (
                <>
                  <div className="space-y-3">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                      Dump your goals, deadlines, or study topics
                    </label>
                    <textarea
                      rows={4}
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="Example: Finish calculus problem set by tomorrow, outline history essay, and review biology notes for 45 minutes."
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0A0A0B] text-[#111113] dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400/30 focus:border-zinc-400 dark:focus:border-zinc-600 resize-none"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      {EXTRACT_STARTERS.map((s) => (
                        <button
                          key={s.label}
                          type="button"
                          onClick={() => setPrompt(s.text)}
                          className="px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11.5px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-[#111113] dark:hover:text-zinc-100 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleExtract}
                      disabled={loading}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ListChecks className="w-4 h-4" />
                      )}
                      Turn into tasks
                    </button>
                  </div>

                  {proposedTasks.length > 0 && (
                    <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">{extractSummary}</p>
                      <div className="space-y-2.5">
                        {proposedTasks.map((pt) => (
                          <div
                            key={pt.tempId}
                            className={`p-3.5 rounded-xl border transition-colors ${
                              pt.selected
                                ? 'border-[#111113] dark:border-zinc-500 bg-zinc-50 dark:bg-[#18181B]'
                                : 'border-zinc-200 dark:border-zinc-800 opacity-55'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={pt.selected}
                                onChange={() =>
                                  setProposedTasks((prev) =>
                                    prev.map((x) =>
                                      x.tempId === pt.tempId ? { ...x, selected: !x.selected } : x
                                    )
                                  )
                                }
                                className="mt-1.5 w-4 h-4 accent-[#111113] dark:accent-white cursor-pointer shrink-0"
                              />
                              <div className="min-w-0 flex-1 space-y-2">
                                <input
                                  type="text"
                                  value={pt.title}
                                  onChange={(e) =>
                                    setProposedTasks((prev) =>
                                      prev.map((x) =>
                                        x.tempId === pt.tempId ? { ...x, title: e.target.value } : x
                                      )
                                    )
                                  }
                                  aria-label="Edit task title"
                                  className="w-full bg-transparent text-sm font-semibold text-[#111113] dark:text-zinc-100 border-b border-transparent focus:border-zinc-400 dark:focus:border-zinc-600 focus:outline-none pb-0.5"
                                />
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                                  {pt.description}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                                  <select
                                    aria-label="Priority"
                                    value={pt.priority}
                                    onChange={(e) =>
                                      setProposedTasks((prev) =>
                                        prev.map((x) =>
                                          x.tempId === pt.tempId
                                            ? { ...x, priority: e.target.value as Priority }
                                            : x
                                        )
                                      )
                                    }
                                    className="bg-zinc-200/70 dark:bg-zinc-800 text-[#111113] dark:text-zinc-200 rounded-md px-1.5 py-0.5 focus:outline-none cursor-pointer"
                                  >
                                    <option value="high">high</option>
                                    <option value="medium">medium</option>
                                    <option value="low">low</option>
                                  </select>
                                  <span>·</span>
                                  <span>{pt.category}</span>
                                  <span>·</span>
                                  <input
                                    type="number"
                                    min={10}
                                    max={240}
                                    step={5}
                                    value={pt.estimatedMinutes}
                                    onChange={(e) =>
                                      setProposedTasks((prev) =>
                                        prev.map((x) =>
                                          x.tempId === pt.tempId
                                            ? { ...x, estimatedMinutes: Math.max(5, Number(e.target.value) || 30) }
                                            : x
                                        )
                                      )
                                    }
                                    aria-label="Estimated minutes"
                                    className="w-12 bg-zinc-200/70 dark:bg-zinc-800 text-[#111113] dark:text-zinc-200 rounded-md px-1.5 py-0.5 text-center focus:outline-none tabular-nums"
                                  />
                                  <span>min</span>
                                  {pt.suggestedDeadline && (
                                    <>
                                      <span>·</span>
                                      <span>Due {format(new Date(pt.suggestedDeadline), 'MMM d')}</span>
                                    </>
                                  )}
                                </div>
                                {pt.subtasks.length > 0 && (
                                  <ul className="pt-1 space-y-1 text-xs text-zinc-600 dark:text-zinc-400 pl-3.5 list-disc">
                                    {pt.subtasks.map((st, idx) => (
                                      <li key={idx}>{st}</li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setProposedTasks([])}
                          className="px-3.5 py-2 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                        >
                          Discard
                        </button>
                        <button
                          type="button"
                          onClick={handleApproveProposed}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Add selected ({proposedTasks.filter((t) => t.selected).length})
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* TAB 3: Daily Planner */}
              {tab === 'planner' && (
                <>
                  <div className="space-y-4">
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Build a non-overlapping schedule from your pending tasks with 10-minute recovery buffers. Existing deadlines are never overwritten.
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                          Start time
                        </label>
                        <input
                          type="time"
                          value={startTime}
                          onChange={(e) => setStartTime(e.target.value)}
                          className="w-full px-3 py-2 text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0A0A0B] text-[#111113] dark:text-zinc-100 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                          Available hours
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={14}
                          value={availableHours}
                          onChange={(e) => setAvailableHours(Number(e.target.value))}
                          className="w-full px-3 py-2 text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0A0A0B] text-[#111113] dark:text-zinc-100 tabular-nums"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleGeneratePlan}
                      disabled={loading}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-60 cursor-pointer"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CalendarClock className="w-4 h-4" />
                      )}
                      Build daily schedule
                    </button>
                  </div>

                  {planBlocks.length > 0 && (
                    <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed flex-1">
                          {planNote}
                        </p>
                        {pendingBlockCount > 1 && (
                          <button
                            type="button"
                            onClick={handleAcceptAllBlocks}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-[11px] font-medium shrink-0 cursor-pointer whitespace-nowrap"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            Accept all ({pendingBlockCount})
                          </button>
                        )}
                      </div>

                      <div className="space-y-2.5">
                        {planBlocks.map((block) => (
                          <div
                            key={`${block.taskId}_${block.startTime}`}
                            className={`p-3.5 rounded-xl border transition-colors ${
                              block.status === 'accepted'
                                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20'
                                : block.status === 'rejected'
                                ? 'border-zinc-200 dark:border-zinc-800 opacity-50'
                                : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#18181B]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-mono text-xs font-medium text-[#111113] dark:text-zinc-200 tabular-nums">
                                {block.startTime} – {block.endTime} · {block.durationMinutes}m · {block.priority}
                              </p>
                              <p className="text-sm font-semibold text-[#111113] dark:text-zinc-50 mt-1">
                                {block.taskTitle}
                              </p>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                                {block.reason}
                              </p>
                            </div>
                            <div className="mt-3 flex items-center gap-2">
                              {block.status === 'accepted' ? (
                                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                  Scheduled for today
                                </span>
                              ) : block.status === 'rejected' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPlanBlocks((prev) =>
                                      prev.map((b) =>
                                        b.taskId === block.taskId ? { ...b, status: 'pending' } : b
                                      )
                                    )
                                  }
                                  className="text-xs font-medium text-[#111113] dark:text-zinc-100 cursor-pointer"
                                >
                                  Restore
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleAcceptBlock(block)}
                                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] cursor-pointer"
                                  >
                                    Accept
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPlanBlocks((prev) =>
                                        prev.map((b) =>
                                          b.taskId === block.taskId ? { ...b, status: 'rejected' } : b
                                        )
                                      )
                                    }
                                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                                  >
                                    Skip
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* TAB 4: Review / Insights */}
              {tab === 'insights' && (
                <div className="space-y-4">
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Get an honest read on your workload, streak, and focus logs — plus the single highest-impact task to start next.
                  </p>
                  <button
                    type="button"
                    onClick={handleLoadInsights}
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Timer className="w-4 h-4" />}
                    Run productivity review
                  </button>

                  {insights && (
                    <div className="space-y-4 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                      <div className="p-4 rounded-xl bg-zinc-50 dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Start here
                        </p>
                        <p className="text-sm font-bold text-[#111113] dark:text-zinc-50">
                          {insights.recommendedNextTask}
                        </p>
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                          {insights.recommendedReason}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleStartFocusOnTask(insights.recommendedTaskId)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-xs font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Start focus on this task
                        </button>
                      </div>

                      <div className="space-y-1">
                        <h4 className="text-xs font-semibold text-[#111113] dark:text-zinc-100">
                          Workload snapshot
                        </h4>
                        <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                          {insights.pendingSummary}
                        </p>
                      </div>

                      <div className="space-y-1">
                        <h4 className="text-xs font-semibold text-[#111113] dark:text-zinc-100">
                          Weekly momentum
                        </h4>
                        <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                          {insights.weeklyReflection}
                        </p>
                      </div>

                      {insights.actionTips.length > 0 && (
                        <div className="space-y-1.5">
                          <h4 className="text-xs font-semibold text-[#111113] dark:text-zinc-100">
                            Next moves for today
                          </h4>
                          <ul className="space-y-1.5 text-sm text-zinc-600 dark:text-zinc-300 list-disc pl-5">
                            {insights.actionTips.map((tip, i) => (
                              <li key={i}>{tip}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Pinned Chat Composer */}
            {tab === 'chat' && (
              <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113]">
                <div className="flex items-end gap-2 rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-[#18181B] px-3 py-2 focus-within:border-[#111113] dark:focus-within:border-zinc-400 transition-colors">
                  <textarea
                    rows={1}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={handleChatKeyDown}
                    placeholder="Ask Eastud anything about your day…"
                    className="flex-1 bg-transparent text-sm text-[#111113] dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none resize-none max-h-28 py-1"
                  />
                  <button
                    type="button"
                    onClick={() => handleSendChat()}
                    disabled={loading || !chatInput.trim()}
                    aria-label="Send message"
                    className="w-8 h-8 rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] flex items-center justify-center shrink-0 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-35 transition-colors cursor-pointer"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ArrowUp className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <p className="text-[10.5px] text-zinc-400 text-center mt-2">
                  Enter to send · Shift+Enter for new line
                </p>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
