import { useMemo } from 'react';
import { format, parseISO } from 'date-fns';
import { Award, CheckCircle2, Lock } from 'lucide-react';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { ACHIEVEMENTS, getLevelInfo } from '../constants';
import { computeDashboardStats, isTaskDueToday } from '../utils/taskUtils';

export function AchievementsView() {
  const tasks = useTaskFlowStore((s) => s.tasks);
  const focusSessions = useTaskFlowStore((s) => s.focusSessions);
  const xpTransactions = useTaskFlowStore((s) => s.xpTransactions);
  const unlocked = useTaskFlowStore((s) => s.achievements);

  const stats = useMemo(
    () => computeDashboardStats(tasks, focusSessions, xpTransactions),
    [tasks, focusSessions, xpTransactions]
  );

  const levelInfo = useMemo(() => getLevelInfo(stats.totalXp), [stats.totalXp]);
  const unlockedMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const u of unlocked) m.set(u.id, u.unlockedAt);
    return m;
  }, [unlocked]);

  const focusCount = focusSessions.filter((s) => s.mode === 'focus').length;
  const todayTasks = tasks.filter((t) => !t.archived && isTaskDueToday(t));
  const todayDone = todayTasks.filter((t) => t.status === 'completed').length;

  const progressFor = (id: string): number => {
    switch (id) {
      case 'first_task':
      case 'ten_tasks':
      case 'fifty_tasks':
        return stats.completed;
      case 'streak_7':
        return Math.max(stats.currentStreak, stats.longestStreak);
      case 'focus_champion':
        return focusCount;
      case 'perfect_day':
        return todayTasks.length >= 3 && todayDone === todayTasks.length ? 3 : Math.min(2, todayDone);
      case 'productivity_master':
        return stats.totalXp;
      default:
        return 0;
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#111113] dark:text-zinc-100 tracking-tight">
          Achievements & XP
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
          {unlocked.length} of {ACHIEVEMENTS.length} badges unlocked · Level {levelInfo.level} ({levelInfo.title})
        </p>
      </div>

      {/* Level overview */}
      <div className="glass-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] flex items-center justify-center shrink-0">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <p className="font-display text-lg font-bold text-[#111113] dark:text-zinc-100">
              Level {levelInfo.level} · {levelInfo.title}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {stats.totalXp.toLocaleString()} XP total
              {levelInfo.nextLevelXp ? ` · ${levelInfo.xpToNext} XP to next level` : ' · Max rank'}
            </p>
          </div>
        </div>
        <div className="w-full sm:w-64">
          <div className="flex justify-between text-xs text-zinc-400 mb-1.5 tabular-nums">
            <span>Progress</span>
            <span>{levelInfo.progressPercent}%</span>
          </div>
          <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-[#18181B] dark:bg-zinc-200 rounded-full transition-all"
              style={{ width: `${levelInfo.progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Badge Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {ACHIEVEMENTS.map((ach) => {
          const unlockedAt = unlockedMap.get(ach.id);
          const current = progressFor(ach.id);
          const pct = Math.min(100, Math.round((current / ach.target) * 100));

          return (
            <div
              key={ach.id}
              className={`rounded-2xl p-5 transition-all ${
                unlockedAt
                  ? 'glass-card border-zinc-300 dark:border-zinc-600'
                  : 'glass-subtle opacity-85'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    unlockedAt
                      ? 'bg-zinc-900/[0.06] dark:bg-white/[0.08] text-[#111113] dark:text-zinc-100'
                      : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {unlockedAt ? <CheckCircle2 className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                </div>
                <span className="font-mono text-xs text-zinc-400 tabular-nums">
                  {unlockedAt ? format(parseISO(unlockedAt), 'MMM d, yyyy') : `${Math.min(current, ach.target)}/${ach.target}`}
                </span>
              </div>

              <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100 mt-4">
                {ach.title}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                {ach.description}
              </p>

              <div className="mt-4 h-1.5 rounded-full bg-zinc-200/70 dark:bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${unlockedAt ? 'bg-[#16A34A]' : 'bg-[#18181B] dark:bg-zinc-200'}`}
                  style={{ width: `${unlockedAt ? 100 : pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* XP Transaction Ledger */}
      <div className="glass-card rounded-2xl p-5">
        <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100 mb-3">
          XP transaction history
        </h2>
        {xpTransactions.length === 0 ? (
          <p className="text-xs text-zinc-400 py-6 text-center">
            Complete tasks or focus sessions to earn XP.
          </p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-80 overflow-y-auto">
            {xpTransactions.slice(0, 30).map((tx) => (
              <div key={tx.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                <div className="min-w-0">
                  <p className="text-[#111113] dark:text-zinc-200 truncate text-xs font-medium">
                    {tx.label}
                  </p>
                  <p className="text-[11px] text-zinc-400 tabular-nums">
                    {format(parseISO(tx.createdAt), 'MMM d, yyyy · h:mm a')}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#16A34A] shrink-0 tabular-nums">
                  +{tx.amount} XP
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
