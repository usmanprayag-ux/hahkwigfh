import { AnimatePresence, motion } from 'framer-motion';
import { BellRing, Check, Clock, X } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { SPRING_MODAL } from '../utils/motion';

export function AlarmModal() {
  const activeAlarmTask = useTaskFlowStore((s) => s.activeAlarmTask);
  const dismissAlarm = useTaskFlowStore((s) => s.dismissAlarm);
  const snoozeAlarm = useTaskFlowStore((s) => s.snoozeAlarm);
  const toggleTaskComplete = useTaskFlowStore((s) => s.toggleTaskComplete);

  const handleComplete = async () => {
    if (!activeAlarmTask) return;
    const id = activeAlarmTask.id;
    dismissAlarm();
    await toggleTaskComplete(id);
  };

  const dueText = (() => {
    if (!activeAlarmTask?.deadline) return null;
    const d = parseISO(activeAlarmTask.deadline);
    if (Number.isNaN(d.getTime())) return null;
    return format(d, 'MMM d, h:mm a');
  })();

  return (
    <AnimatePresence>
      {activeAlarmTask && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="task-alarm-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="absolute inset-0 bg-zinc-950/45 backdrop-blur-[3px]"
            onClick={dismissAlarm}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={SPRING_MODAL}
            className="relative z-10 w-full max-w-md rounded-3xl glass-panel border border-zinc-300 dark:border-zinc-700 shadow-2xl p-6 overflow-hidden"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="relative shrink-0">
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-2xl border-2 border-[#111113]/50 dark:border-white/50 alarm-ripple"
                  />
                  <motion.div
                    animate={{ rotate: [0, -14, 14, -10, 10, 0] }}
                    transition={{ duration: 0.7, repeat: Infinity, repeatDelay: 0.9 }}
                    className="relative w-11 h-11 rounded-2xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] flex items-center justify-center shadow-lg shadow-zinc-500/30"
                  >
                    <BellRing className="w-5 h-5" />
                  </motion.div>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#111113] dark:text-zinc-200">
                    Task Reminder Alarm
                  </p>
                  <h2
                    id="task-alarm-title"
                    className="font-display text-lg font-bold text-[#111113] dark:text-zinc-100 leading-snug"
                  >
                    {activeAlarmTask.title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissAlarm}
                aria-label="Dismiss alarm"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeAlarmTask.description && (
              <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed line-clamp-3">
                {activeAlarmTask.description}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
              {dueText && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-[#111113] dark:text-zinc-100" />
                  Due {dueText}
                </span>
              )}
              <span className="capitalize">Priority: {activeAlarmTask.priority}</span>
              <span>{activeAlarmTask.category}</span>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => snoozeAlarm(5)}
                className="px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white/80 dark:bg-zinc-900/60 text-xs font-semibold text-[#111113] dark:text-zinc-100 hover:border-[#111113] dark:hover:border-zinc-400 cursor-pointer transition-colors"
              >
                Snooze 5 min
              </button>
              <button
                type="button"
                onClick={() => snoozeAlarm(15)}
                className="px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white/80 dark:bg-zinc-900/60 text-xs font-semibold text-[#111113] dark:text-zinc-100 hover:border-[#111113] dark:hover:border-zinc-400 cursor-pointer transition-colors"
              >
                Snooze 15 min
              </button>
              <button
                type="button"
                onClick={dismissAlarm}
                className="px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer transition-colors"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={handleComplete}
                className="px-3.5 py-2.5 rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                Mark done
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
