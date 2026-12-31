import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Archive,
  ArchiveRestore,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Pencil,
  Repeat,
  Timer,
  Trash2,
} from 'lucide-react';
import { Task } from '../types';
import { PRIORITY_LABEL } from '../constants';
import { formatDeadlineLabel, getSubtaskProgress, isTaskOverdue } from '../utils/taskUtils';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { EASE_OUT, SPRING_POP } from '../utils/motion';

interface TaskRowProps {
  task: Task;
  compact?: boolean;
}

export function TaskRow({ task, compact = false }: TaskRowProps) {
  const toggleTaskComplete = useTaskFlowStore((s) => s.toggleTaskComplete);
  const updateTask = useTaskFlowStore((s) => s.updateTask);
  const deleteTask = useTaskFlowStore((s) => s.deleteTask);
  const archiveTask = useTaskFlowStore((s) => s.archiveTask);
  const openTaskModal = useTaskFlowStore((s) => s.openTaskModal);
  const setTimerLinkedTask = useTaskFlowStore((s) => s.setTimerLinkedTask);
  const setRoute = useTaskFlowStore((s) => s.setRoute);
  const pushToast = useTaskFlowStore((s) => s.pushToast);

  const [expanded, setExpanded] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const completed = task.status === 'completed';
  const overdue = isTaskOverdue(task);
  const subtaskProgress = getSubtaskProgress(task);

  const priorityColor =
    task.priority === 'high'
      ? 'text-[#EF4444]'
      : task.priority === 'medium'
      ? 'text-[#D97706] dark:text-[#F59E0B]'
      : 'text-[#16A34A]';

  const handleSubtaskToggle = async (subId: string) => {
    const next = task.subtasks.map((st) =>
      st.id === subId ? { ...st, completed: !st.completed } : st
    );
    await updateTask(task.id, { subtasks: next });
  };

  const handleStartFocus = () => {
    setTimerLinkedTask(task.id);
    setRoute('focus');
  };

  const handleDelete = async () => {
    await deleteTask(task.id);
    pushToast({ type: 'info', message: 'Task deleted', detail: task.title });
  };

  return (
    <div
      className={`group rounded-2xl transition-all ${
        completed
          ? 'glass-subtle opacity-80'
          : 'glass-card glass-card-hover'
      }`}
    >
      <div className={`flex items-start gap-3 ${compact ? 'px-3.5 py-2.5' : 'px-4 py-3.5'}`}>
        <motion.button
          type="button"
          whileTap={{ scale: 0.86 }}
          onClick={() => toggleTaskComplete(task.id)}
          aria-label={completed ? `Reopen ${task.title}` : `Complete ${task.title}`}
          className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 dark:focus-visible:ring-zinc-500 ${
            completed
              ? 'bg-[#16A34A] border-[#16A34A] text-white'
              : task.priority === 'high'
              ? 'border-red-400 hover:bg-red-50 dark:border-red-500/70 dark:hover:bg-red-950/40'
              : 'border-zinc-300 dark:border-zinc-600 hover:border-[#111113] dark:hover:border-zinc-300 hover:bg-zinc-50/60 dark:hover:bg-zinc-950/30'
          }`}
        >
          <AnimatePresence initial={false}>
            {completed && (
              <motion.span
                key="check"
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.4, opacity: 0 }}
                transition={SPRING_POP}
                className="flex items-center justify-center"
              >
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <button
              type="button"
              onClick={() => openTaskModal(task)}
              className="text-left min-w-0 flex-1 cursor-pointer focus-visible:outline-none"
            >
              <p
                className={`text-sm font-medium leading-snug break-words ${
                  completed
                    ? 'line-through text-zinc-400 dark:text-zinc-500'
                    : 'text-[#111113] dark:text-zinc-100'
                }`}
              >
                {task.title}
              </p>
              {!compact && task.description && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-1">
                  {task.description}
                </p>
              )}
            </button>

            <div className="flex items-center gap-0.5 shrink-0 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              {!completed && !task.archived && (
                <button
                  type="button"
                  onClick={handleStartFocus}
                  title="Focus on this task"
                  aria-label="Focus on this task"
                  className="p-1.5 rounded-md text-zinc-400 hover:text-[#111113] dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-950/40 cursor-pointer"
                >
                  <Timer className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => openTaskModal(task)}
                title="Edit task"
                aria-label="Edit task"
                className="p-1.5 rounded-md text-zinc-400 hover:text-[#111113] dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => archiveTask(task.id, !task.archived)}
                title={task.archived ? 'Restore task' : 'Archive task'}
                aria-label={task.archived ? 'Restore task' : 'Archive task'}
                className="p-1.5 rounded-md text-zinc-400 hover:text-[#111113] dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {task.archived ? (
                  <ArchiveRestore className="w-3.5 h-3.5" />
                ) : (
                  <Archive className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete((v) => !v)}
                title="Delete task"
                aria-label="Delete task"
                className="p-1.5 rounded-md text-zinc-400 hover:text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Unboxed typographic metadata line */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            <span className={`font-medium ${priorityColor}`}>
              {PRIORITY_LABEL[task.priority]}
            </span>
            <span aria-hidden="true">·</span>
            <span>{task.category}</span>
            {task.deadline && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={`inline-flex items-center gap-1 tabular-nums ${
                    overdue ? 'text-[#EF4444] font-medium' : ''
                  }`}
                >
                  <Calendar className="w-3 h-3" />
                  {formatDeadlineLabel(task.deadline, task.status)}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3 h-3" />
              {task.estimatedMinutes}m
            </span>
            {task.recurrence !== 'none' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 capitalize text-[#111113] dark:text-zinc-100">
                  <Repeat className="w-3 h-3" />
                  {task.recurrence === 'custom'
                    ? `Every ${task.customIntervalDays || 2}d`
                    : task.recurrence}
                </span>
              </>
            )}
            {task.status === 'in_progress' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#111113] dark:text-zinc-100 font-medium">In progress</span>
              </>
            )}
            {task.tags.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-zinc-400 dark:text-zinc-500 truncate max-w-[200px]">
                  {task.tags.map((t) => `#${t}`).join(' ')}
                </span>
              </>
            )}
          </div>

          {/* Subtasks toggle & linear progress */}
          {subtaskProgress.total > 0 && (
            <div className="mt-2.5">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 hover:text-[#111113] dark:hover:text-zinc-100 cursor-pointer"
              >
                {expanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                <span className="tabular-nums font-medium">
                  {subtaskProgress.done}/{subtaskProgress.total} subtasks
                </span>
                <div className="w-20 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <motion.div
                    initial={false}
                    animate={{ scaleX: subtaskProgress.percent / 100 }}
                    transition={{ duration: 0.3, ease: EASE_OUT }}
                    className="h-full w-full bg-[#18181B] dark:bg-zinc-200 origin-left"
                  />
                </div>
                <span className="tabular-nums text-zinc-400">{subtaskProgress.percent}%</span>
              </button>

              <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                    className="mt-2 pl-5 space-y-1.5"
                  >
                    {task.subtasks.map((st) => (
                      <label
                        key={st.id}
                        className="flex items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={st.completed}
                          onChange={() => handleSubtaskToggle(st.id)}
                          className="w-3.5 h-3.5 rounded border-zinc-300 accent-[#111113] dark:accent-white cursor-pointer"
                        />
                        <span className={st.completed ? 'line-through text-zinc-400' : ''}>
                          {st.title}
                        </span>
                      </label>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <AnimatePresence initial={false}>
            {confirmDelete && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.15, ease: EASE_OUT }}
                className="mt-3 pt-2.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3"
              >
                <span className="text-xs text-[#EF4444] font-medium">Delete this task permanently?</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2.5 py-1 text-xs rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="px-2.5 py-1 text-xs rounded-md bg-[#EF4444] text-white font-medium hover:bg-red-600 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
