import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { format, parseISO } from 'date-fns';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Flame,
  Plus,
  Sparkles,
  Timer,
} from 'lucide-react';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { computeDashboardStats, isTaskOverdue } from '../utils/taskUtils';
import { getLevelInfo } from '../constants';
import { TaskRow } from '../components/TaskRow';

const cardAnim = (delay: number) => ({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.18, delay, ease: [0.22, 1, 0.36, 1] as const },
});

export function DashboardView() {
  const tasks = useTaskFlowStore((s) => s.tasks);
  const focusSessions = useTaskFlowStore((s) => s.focusSessions);
  const xpTransactions = useTaskFlowStore((s) => s.xpTransactions);
  const settings = useTaskFlowStore((s) => s.settings);
  const cloudUser = useTaskFlowStore((s) => s.cloudUser);
  const setRoute = useTaskFlowStore((s) => s.setRoute);
  const openTaskModal = useTaskFlowStore((s) => s.openTaskModal);
  const openAiDrawer = useTaskFlowStore((s) => s.openAiDrawer);

  const stats = useMemo(
    () => computeDashboardStats(tasks, focusSessions, xpTransactions),
    [tasks, focusSessions, xpTransactions]
  );

  const levelInfo = useMemo(() => getLevelInfo(stats.totalXp), [stats.totalXp]);

  const upcomingDeadlines = useMemo(() => {
    return tasks
      .filter((t) => !t.archived && t.status !== 'completed' && t.deadline)
      .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime())
      .slice(0, 5);
  }, [tasks]);

  const recentlyCompleted = useMemo(() => {
    return tasks
      .filter((t) => !t.archived && t.status === 'completed' && t.completedAt)
      .sort((a, b) => parseISO(b.completedAt!).getTime() - parseISO(a.completedAt!).getTime())
      .slice(0, 4);
  }, [tasks]);

  const scheduledToday = useMemo(() => {
    return tasks
      .filter((t) => !t.archived && t.scheduledStart && t.status !== 'completed')
      .sort((a, b) => new Date(a.scheduledStart!).getTime() - new Date(b.scheduledStart!).getTime());
  }, [tasks]);

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const displayName = settings.username || cloudUser?.displayName || 'there';
  const firstName = displayName.split(' ')[0];

  return (
    <div className="space-y-6">
      {/* Clean Executive Header Card */}
      <motion.section
        {...cardAnim(0)}
        className="glass-card rounded-2xl px-6 py-6 sm:px-8 sm:py-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-l-4 border-l-[#111113] dark:border-l-zinc-200"
      >
        <div className="max-w-xl">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {format(new Date(), 'EEEE, MMMM d, yyyy')}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111113] dark:text-zinc-100 mt-1.5 text-balance">
            {greeting}, {firstName}
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1.5">
            {stats.todayTotal > 0
              ? `${stats.todayCompleted} of ${stats.todayTotal} tasks due today completed · ${stats.overdue > 0 ? `${stats.overdue} overdue needing attention` : 'all deadlines on track'}.`
              : 'Your workspace is ready. Create a task or plan your day with structured time blocks.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openAiDrawer('assistant')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#171C26] text-sm font-medium text-[#111113] dark:text-zinc-100 hover:border-[#111113] dark:border-zinc-300 hover:text-[#111113] dark:text-zinc-100 dark:hover:text-zinc-400 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#111113] dark:text-zinc-100" />
            Smart Assistant
          </button>
          <button
            type="button"
            onClick={() => openTaskModal(null)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add task
          </button>
        </div>
      </motion.section>

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.div {...cardAnim(0.02)} className="glass-card glass-card-hover rounded-2xl p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total tasks</p>
          <p className="font-mono text-2xl font-semibold text-[#111113] dark:text-zinc-100 mt-1.5 tabular-nums">
            {stats.total}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            {stats.completed} done · {stats.pending} pending
          </p>
        </motion.div>

        <motion.div {...cardAnim(0.04)} className="glass-card glass-card-hover rounded-2xl p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Overdue</p>
          <p
            className={`font-mono text-2xl font-semibold mt-1.5 tabular-nums ${
              stats.overdue > 0 ? 'text-[#DC2626]' : 'text-[#15803D] dark:text-emerald-400'
            }`}
          >
            {stats.overdue}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {stats.overdue > 0 ? 'Needs review today' : 'All deadlines on track'}
          </p>
        </motion.div>

        <motion.div {...cardAnim(0.06)} className="glass-card glass-card-hover rounded-2xl p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Daily completion</p>
          <p className="font-mono text-2xl font-semibold text-[#111113] dark:text-zinc-100 mt-1.5 tabular-nums">
            {stats.dailyCompletionPct}%
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${stats.dailyCompletionPct}%` }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="h-full bg-[#18181B] dark:bg-zinc-200 rounded-full"
            />
          </div>
        </motion.div>

        <motion.div {...cardAnim(0.08)} className="glass-card glass-card-hover rounded-2xl p-5">
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Productivity score</p>
          <p className="font-mono text-2xl font-semibold text-[#111113] dark:text-zinc-100 mt-1.5 tabular-nums">
            {stats.productivityScore}
            <span className="text-sm font-normal text-zinc-400">/100</span>
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            {stats.weeklyProductivityPct}% weekly pace
          </p>
        </motion.div>
      </section>

      {/* Secondary live metrics strip */}
      <motion.section {...cardAnim(0.1)} className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card rounded-2xl px-5 py-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Focus time logged</p>
            <p className="font-mono text-xl font-semibold text-[#111113] dark:text-zinc-100 tabular-nums mt-0.5">
              {stats.focusHours}h
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRoute('focus')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-subtle text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:border-[#111113] dark:border-zinc-300 cursor-pointer whitespace-nowrap"
          >
            <Timer className="w-3.5 h-3.5 text-[#111113] dark:text-zinc-100" />
            Start focus
          </button>
        </div>

        <div className="glass-card rounded-2xl px-5 py-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Current streak</p>
            <p className="font-mono text-xl font-semibold text-[#111113] dark:text-zinc-100 tabular-nums mt-0.5">
              {stats.currentStreak} day{stats.currentStreak === 1 ? '' : 's'}
            </p>
          </div>
          <Flame className="w-6 h-6 text-zinc-500 dark:text-zinc-400 shrink-0" />
        </div>

        <div className="glass-card rounded-2xl px-5 py-4 flex flex-col justify-center">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#111113] dark:text-zinc-100">
              Level {levelInfo.level} · {levelInfo.title}
            </span>
            <span className="font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
              {stats.totalXp} XP
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${levelInfo.progressPercent}%` }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="h-full bg-[#18181B] dark:bg-zinc-200 rounded-full"
            />
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            {levelInfo.nextLevelXp
              ? `${levelInfo.xpToNext} XP to next level`
              : 'Maximum level reached'}
          </p>
        </div>
      </motion.section>

      {/* Main content split */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#111113] dark:text-zinc-100">
                Upcoming deadlines
              </h2>
              <button
                type="button"
                onClick={() => setRoute('tasks')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#111113] dark:text-zinc-100 hover:underline cursor-pointer"
              >
                View all
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {upcomingDeadlines.length === 0 ? (
              <div className="glass-card rounded-2xl p-8 text-center">
                <p className="text-sm font-medium text-[#111113] dark:text-zinc-100">
                  No upcoming deadlines
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Add a task with a deadline and reminder alarm to track it here.
                </p>
                <button
                  type="button"
                  onClick={() => openTaskModal(null)}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create task
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingDeadlines.map((t) => (
                  <TaskRow key={t.id} task={t} compact />
                ))}
              </div>
            )}
          </section>

          {scheduledToday.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-base font-semibold text-[#111113] dark:text-zinc-100">
                Planned time blocks
              </h2>
              <div className="glass-card rounded-2xl divide-y divide-zinc-200/70 dark:divide-zinc-700/40">
                {scheduledToday.map((t) => (
                  <div
                    key={t.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#111113] dark:text-zinc-100 truncate">
                        {t.title}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {t.category} · {t.estimatedMinutes} min
                      </p>
                    </div>
                    <span className="font-mono text-xs text-[#111113] dark:text-zinc-100 tabular-nums shrink-0">
                      {format(parseISO(t.scheduledStart!), 'HH:mm')}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="space-y-6">
          <section className="glass-card rounded-2xl p-5">
            <div className="flex items-center gap-2.5 mb-2">
              <CalendarClock className="w-4 h-4 text-[#111113] dark:text-zinc-100" />
              <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100">
                Smart Daily Planner
              </h2>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Automatically build a realistic time-blocked schedule from your deadlines, priorities, and available hours.
            </p>
            <button
              type="button"
              onClick={() => openAiDrawer('planner')}
              className="mt-4 w-full px-4 py-2 rounded-xl glass-subtle text-xs font-medium text-[#111113] dark:text-zinc-100 hover:border-[#111113] dark:border-zinc-300 transition-colors cursor-pointer"
            >
              Plan my day
            </button>
          </section>

          <section className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100">
                Recently completed
              </h2>
              <span className="text-xs text-zinc-400 tabular-nums">
                {stats.completed} total
              </span>
            </div>

            {recentlyCompleted.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center">
                Complete a task to see your recent wins here.
              </p>
            ) : (
              <div className="space-y-3">
                {recentlyCompleted.map((t) => (
                  <div key={t.id} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm text-[#111113] dark:text-zinc-200 truncate">
                        {t.title}
                      </p>
                      <p className="text-xs text-zinc-400 tabular-nums">
                        {t.completedAt ? format(parseISO(t.completedAt), 'MMM d · h:mm a') : ''}
                        {isTaskOverdue(t) ? ' · overdue' : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
