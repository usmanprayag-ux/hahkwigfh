import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { format, parseISO } from 'date-fns';
import { Pause, Play, RotateCcw, ShieldCheck, Timer } from 'lucide-react';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { FocusModeType } from '../types';
import { SPRING_SNAPPY } from '../utils/motion';

const MODE_OPTIONS: Array<{ id: FocusModeType; label: string; minutes: number }> = [
  { id: 'focus', label: 'Focus', minutes: 25 },
  { id: 'short_break', label: 'Short Break', minutes: 5 },
  { id: 'long_break', label: 'Long Break', minutes: 15 },
];

export function FocusView() {
  const timerMode = useTaskFlowStore((s) => s.timerMode);
  const timerRunning = useTaskFlowStore((s) => s.timerRunning);
  const timerRemainingSec = useTaskFlowStore((s) => s.timerRemainingSec);
  const timerLinkedTaskId = useTaskFlowStore((s) => s.timerLinkedTaskId);
  const tasks = useTaskFlowStore((s) => s.tasks);
  const focusSessions = useTaskFlowStore((s) => s.focusSessions);
  const setTimerMode = useTaskFlowStore((s) => s.setTimerMode);
  const setTimerLinkedTask = useTaskFlowStore((s) => s.setTimerLinkedTask);
  const startTimer = useTaskFlowStore((s) => s.startTimer);
  const pauseTimer = useTaskFlowStore((s) => s.pauseTimer);
  const resetTimer = useTaskFlowStore((s) => s.resetTimer);
  const setRoute = useTaskFlowStore((s) => s.setRoute);

  const pendingTasks = useMemo(
    () => tasks.filter((t) => !t.archived && t.status !== 'completed'),
    [tasks]
  );

  const totalSec = (MODE_OPTIONS.find((m) => m.id === timerMode)?.minutes || 25) * 60;
  const mins = Math.floor(timerRemainingSec / 60);
  const secs = timerRemainingSec % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const progress = Math.max(0, Math.min(1, (totalSec - timerRemainingSec) / totalSec));
  const radius = 112;
  const circumference = 2 * Math.PI * radius;

  const totalFocusMinutes = focusSessions
    .filter((s) => s.mode === 'focus')
    .reduce((sum, s) => sum + s.durationMinutes, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#111113] dark:text-zinc-100 tracking-tight">
          Focus Mode
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          Drift-resistant timer that stays accurate even if you switch tabs or apps.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-card rounded-2xl p-6 sm:p-10 flex flex-col items-center">
          {/* Mode selector */}
          <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-[#0E0E10] rounded-lg mb-8">
            {MODE_OPTIONS.map((opt) => {
              const active = timerMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTimerMode(opt.id)}
                  className={`relative px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'text-[#111113] dark:text-zinc-100'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111113] dark:hover:text-zinc-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="focusModeIndicator"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-md bg-white dark:bg-zinc-800 shadow-sm"
                    />
                  )}
                  <span className="relative z-10">
                    {opt.label} ({opt.minutes}m)
                  </span>
                </button>
              );
            })}
          </div>

          {/* Timer Ring */}
          <div className="relative w-64 h-64 flex items-center justify-center">
            {timerRunning && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-2 rounded-full border-2 focus-breathe ${
                  timerMode === 'focus'
                    ? 'border-[#111113]/40 dark:border-white/40'
                    : 'border-[#16A34A]/50'
                }`}
              />
            )}
            <svg className="relative z-10 w-full h-full -rotate-90" viewBox="0 0 256 256">
              <circle
                cx="128"
                cy="128"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="8"
                className="text-zinc-100 dark:text-zinc-800"
              />
              <circle
                cx="128"
                cy="128"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - progress)}
                className={`transition-[stroke-dashoffset] duration-300 ${
                  timerMode === 'focus' ? 'text-[#111113] dark:text-white' : 'text-[#16A34A]'
                }`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-5xl font-semibold text-[#111113] dark:text-zinc-100 tabular-nums tracking-tight">
                {formattedTime}
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400 mt-2">
                {timerRunning
                  ? timerMode === 'focus'
                    ? 'Stay focused'
                    : 'Rest your eyes'
                  : timerMode === 'focus'
                  ? 'Ready · +15 XP'
                  : 'Break timer'}
              </span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-3 mt-8">
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={timerRunning ? pauseTimer : startTimer}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {timerRunning ? 'Pause' : timerRemainingSec < totalSec ? 'Resume' : 'Start'}
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={resetTimer}
              aria-label="Reset timer"
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </motion.button>
          </div>

          {/* Associated Task */}
          <div className="w-full max-w-sm mt-8">
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5 text-center">
              Associate with task
            </label>
            <select
              value={timerLinkedTaskId || ''}
              onChange={(e) => setTimerLinkedTask(e.target.value || null)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100"
            >
              <option value="">No specific task</option>
              {pendingTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Session stats + history */}
        <div className="space-y-4">
          <div className="glass-card rounded-2xl p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#111113] dark:text-zinc-100 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Focus Shield
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Block Instagram & filter YouTube to study tasks
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRoute('shield')}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-[#111113] dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
            >
              Open
            </button>
          </div>

          <div className="glass-card rounded-2xl p-5">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Total focus logged</p>
            <p className="font-mono text-2xl font-semibold text-[#111113] dark:text-zinc-100 tabular-nums mt-1">
              {(totalFocusMinutes / 60).toFixed(1)}h
              <span className="text-xs font-normal text-zinc-400 ml-2">
                ({totalFocusMinutes} min)
              </span>
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
              {focusSessions.filter((s) => s.mode === 'focus').length} completed focus sessions
            </p>
          </div>

          <div className="glass-card rounded-2xl p-5">
            <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100 mb-3">
              Session history
            </h2>
            {focusSessions.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-400">
                <Timer className="w-6 h-6 mx-auto mb-2 opacity-50" />
                No sessions completed yet.
              </div>
            ) : (
              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {focusSessions.slice(0, 15).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-start justify-between gap-3 pb-3 border-b border-zinc-100 dark:border-zinc-800 last:border-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#111113] dark:text-zinc-100 truncate">
                        {s.taskTitle || (s.mode === 'focus' ? 'Deep focus session' : 'Break')}
                      </p>
                      <p className="text-[11px] text-zinc-400 tabular-nums mt-0.5">
                        {format(parseISO(s.completedAt), 'MMM d · h:mm a')} · {s.durationMinutes}m
                      </p>
                    </div>
                    {s.xpAwarded && (
                      <span className="font-mono text-[11px] text-[#16A34A] shrink-0">+15 XP</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
