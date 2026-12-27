import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarClock,
  Check,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { format, setHours, setMinutes } from 'date-fns';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import {
  extractTasksWithAI,
  fetchProductivityInsights,
  generateSmartPlanWithAI,
  ProductivityInsightsResponse,
} from '../services/aiService';
import { AIProposedTask, SmartPlanBlock } from '../types';
import { computeDashboardStats } from '../utils/taskUtils';

const SAMPLE_PROMPT =
  'I need to complete my science assignment by tomorrow, prepare an English presentation, and organize my weekly study schedule.';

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

  const [tab, setTab] = useState<'assistant' | 'planner' | 'insights'>(initialTab);
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Extract tasks state
  const [extractSummary, setExtractSummary] = useState('');
  const [proposedTasks, setProposedTasks] = useState<AIProposedTask[]>([]);

  // Smart planner state
  const [startTime, setStartTime] = useState('09:00');
  const [availableHours, setAvailableHours] = useState(6);
  const [planNote, setPlanNote] = useState('');
  const [planBlocks, setPlanBlocks] = useState<SmartPlanBlock[]>([]);

  // Insights state
  const [insights, setInsights] = useState<ProductivityInsightsResponse | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError('');
    }
  }, [open, initialTab]);

  const activeTab = tab;

  const handleTabSwitch = (next: 'assistant' | 'planner' | 'insights') => {
    setTab(next);
    setError('');
  };

  const handleExtract = async () => {
    const clean = prompt.trim();
    if (!clean) {
      setError('Describe what you need to accomplish first.');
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
      setError(err instanceof Error ? err.message : 'Unable to reach Eastud AI.');
    } finally {
      setLoading(false);
    }
  };

  const handleApproveProposed = async () => {
    const chosen = proposedTasks.filter((t) => t.selected);
    if (chosen.length === 0) return;
    for (const item of chosen) {
      await addTask({
        title: item.title,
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
      message: `Added ${chosen.length} task${chosen.length > 1 ? 's' : ''} from Eastud AI`,
    });
    setProposedTasks([]);
    setExtractSummary('');
    setPrompt('');
  };

  const handleGeneratePlan = async () => {
    const pending = tasks.filter((t) => !t.archived && t.status !== 'completed');
    if (pending.length === 0) {
      setError('Add at least one pending task to generate a daily schedule.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await generateSmartPlanWithAI(pending, startTime, availableHours);
      setPlanNote(res.note);
      setPlanBlocks(res.blocks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate daily plan.');
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptBlock = async (block: SmartPlanBlock) => {
    const [hStr, mStr] = block.startTime.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    if (!Number.isNaN(h) && !Number.isNaN(m)) {
      const scheduledIso = setMinutes(setHours(new Date(), h), m).toISOString();
      await updateTask(block.taskId, { scheduledStart: scheduledIso });
    }
    setPlanBlocks((prev) =>
      prev.map((b) => (b.taskId === block.taskId ? { ...b, status: 'accepted' } : b))
    );
    pushToast({ type: 'success', message: 'Schedule block applied', detail: `${block.startTime} · ${block.taskTitle}` });
  };

  const handleLoadInsights = async () => {
    setLoading(true);
    setError('');
    try {
      const stats = computeDashboardStats(tasks, focusSessions, xpTransactions);
      const data = await fetchProductivityInsights(tasks, {
        totalTasks: stats.total,
        completedTasks: stats.completed,
        pendingTasks: stats.pending,
        overdueTasks: stats.overdue,
        completionRate: stats.completionRate,
        focusHours: stats.focusHours,
        currentStreak: stats.currentStreak,
      });
      setInsights(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate insights.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            className="absolute inset-0 bg-zinc-900/40 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-lg glass-panel border-l h-full flex flex-col shadow-2xl"
          >
            <div className="px-6 py-4 border-b border-zinc-200/60 dark:border-zinc-700/40 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-zinc-900/[0.06] dark:bg-white/[0.08] text-[#111113] dark:text-zinc-100 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100">
                    Eastud AI
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Review & approve before anything is saved
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Close AI assistant"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 pt-3 pb-2 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-[#0E0E10] rounded-lg">
                {(
                  [
                    ['assistant', 'Extract Tasks'],
                    ['planner', 'Daily Planner'],
                    ['insights', 'Insights'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleTabSwitch(id)}
                    className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      activeTab === id
                        ? 'bg-white dark:bg-[#191F33] text-[#111113] dark:text-zinc-100 shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111113] dark:hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {error && (
                <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-xs text-[#EF4444]">
                  {error}
                </div>
              )}

              {activeTab === 'assistant' && (
                <>
                  <div className="space-y-2.5">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300">
                      Describe your goals or tasks in plain language
                    </label>
                    <textarea
                      rows={4}
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder={SAMPLE_PROMPT}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:ring-zinc-500/40 resize-none"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setPrompt(SAMPLE_PROMPT)}
                        className="text-xs text-zinc-500 hover:text-[#111113] dark:text-zinc-100 cursor-pointer"
                      >
                        Try sample prompt
                      </button>
                      <button
                        type="button"
                        onClick={handleExtract}
                        disabled={loading}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        {loading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Sparkles className="w-4 h-4" />
                        )}
                        Analyze tasks
                      </button>
                    </div>
                  </div>

                  {proposedTasks.length > 0 && (
                    <div className="space-y-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                      <p className="text-xs text-zinc-600 dark:text-zinc-300">{extractSummary}</p>
                      <div className="space-y-2.5">
                        {proposedTasks.map((pt) => (
                          <div
                            key={pt.tempId}
                            className={`p-3.5 rounded-xl border transition-colors ${
                              pt.selected
                                ? 'border-[#111113] dark:border-zinc-400 bg-zinc-50 dark:bg-zinc-900'
                                : 'border-zinc-200 dark:border-zinc-800 opacity-65'
                            }`}
                          >
                            <label className="flex items-start gap-2.5 cursor-pointer">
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
                                className="mt-1 w-4 h-4 accent-[#111113] dark:accent-white cursor-pointer"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-[#111113] dark:text-zinc-100">
                                  {pt.title}
                                </p>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                                  {pt.description}
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5 tabular-nums">
                                  {pt.priority} · {pt.category} · {pt.estimatedMinutes}m
                                  {pt.suggestedDeadline
                                    ? ` · Due ${format(new Date(pt.suggestedDeadline), 'MMM d')}`
                                    : ''}
                                </p>
                                {pt.subtasks.length > 0 && (
                                  <ul className="mt-2 space-y-1 text-xs text-zinc-600 dark:text-zinc-400 pl-3 list-disc">
                                    {pt.subtasks.map((st, idx) => (
                                      <li key={idx}>{st}</li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            </label>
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
                          Approve & add selected ({proposedTasks.filter((t) => t.selected).length})
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {activeTab === 'planner' && (
                <>
                  <div className="space-y-4">
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      Generate a non-overlapping schedule from your pending tasks based on deadlines, priority, and estimated duration. Existing deadlines are never overwritten.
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
                          className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 tabular-nums"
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
                          className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 tabular-nums"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleGeneratePlan}
                      disabled={loading}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-60 cursor-pointer"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CalendarClock className="w-4 h-4" />
                      )}
                      Generate daily schedule
                    </button>
                  </div>

                  {planBlocks.length > 0 && (
                    <div className="space-y-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                      <p className="text-xs text-zinc-600 dark:text-zinc-300">{planNote}</p>
                      <div className="space-y-2.5">
                        {planBlocks.map((block) => (
                          <div
                            key={`${block.taskId}_${block.startTime}`}
                            className={`p-3.5 rounded-xl border ${
                              block.status === 'accepted'
                                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20'
                                : block.status === 'rejected'
                                ? 'border-zinc-200 dark:border-zinc-800 opacity-50'
                                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0E0E10]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="font-mono text-xs text-[#111113] dark:text-zinc-100 tabular-nums">
                                  {block.startTime} – {block.endTime} · {block.durationMinutes}m
                                </p>
                                <p className="text-sm font-medium text-[#111113] dark:text-zinc-100 mt-0.5">
                                  {block.taskTitle}
                                </p>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                                  {block.reason}
                                </p>
                              </div>
                            </div>
                            <div className="mt-3 flex items-center gap-2">
                              {block.status === 'accepted' ? (
                                <span className="text-xs font-medium text-[#16A34A]">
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
                                  className="text-xs text-[#111113] dark:text-zinc-100 cursor-pointer"
                                >
                                  Restore
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleAcceptBlock(block)}
                                    className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#111113] dark:bg-white text-white dark:text-[#111113] cursor-pointer"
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
                                    className="px-3 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                                  >
                                    Reject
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

              {activeTab === 'insights' && (
                <div className="space-y-4">
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    Analyze your current pending tasks, completion rate, and focus logs to identify what to tackle next.
                  </p>
                  <button
                    type="button"
                    onClick={handleLoadInsights}
                    disabled={loading}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Generate productivity review
                  </button>

                  {insights && (
                    <div className="space-y-4 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                      <div className="p-4 rounded-xl bg-zinc-50/60 dark:bg-zinc-950/25 border border-zinc-200/70 dark:border-zinc-900/50">
                        <p className="text-xs font-medium text-[#111113] dark:text-zinc-100">
                          Recommended next task
                        </p>
                        <p className="text-sm font-semibold text-[#111113] dark:text-zinc-100 mt-1">
                          {insights.recommendedNextTask}
                        </p>
                        <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
                          {insights.recommendedReason}
                        </p>
                      </div>

                      <div>
                        <h4 className="text-xs font-semibold text-[#111113] dark:text-zinc-100 mb-1">
                          Pending summary
                        </h4>
                        <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                          {insights.pendingSummary}
                        </p>
                      </div>

                      <div>
                        <h4 className="text-xs font-semibold text-[#111113] dark:text-zinc-100 mb-1">
                          Weekly reflection
                        </h4>
                        <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                          {insights.weeklyReflection}
                        </p>
                      </div>

                      {insights.actionTips.length > 0 && (
                        <div>
                          <h4 className="text-xs font-semibold text-[#111113] dark:text-zinc-100 mb-1.5">
                            Suggested focus steps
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
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
