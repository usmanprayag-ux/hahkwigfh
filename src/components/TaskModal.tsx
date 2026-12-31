import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, Trash2, X } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Priority, RecurrenceFrequency, Subtask, TaskStatus } from '../types';
import { CATEGORY_COLOR_PALETTE } from '../constants';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { SPRING_MODAL } from '../utils/motion';
import { unlockAlarmAudio } from '../utils/notifications';

function toLocalDateInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = parseISO(iso);
  if (Number.isNaN(d.getTime())) return '';
  return format(d, 'yyyy-MM-dd');
}

function toLocalTimeInput(iso: string | null | undefined): string {
  if (!iso) return '17:00';
  const d = parseISO(iso);
  if (Number.isNaN(d.getTime())) return '17:00';
  return format(d, 'HH:mm');
}

export function TaskModal() {
  const open = useTaskFlowStore((s) => s.taskModalOpen);
  const editingTask = useTaskFlowStore((s) => s.editingTask);
  const prefillDateIso = useTaskFlowStore((s) => s.prefillDateIso);
  const closeTaskModal = useTaskFlowStore((s) => s.closeTaskModal);
  const addTask = useTaskFlowStore((s) => s.addTask);
  const updateTask = useTaskFlowStore((s) => s.updateTask);
  const deleteTask = useTaskFlowStore((s) => s.deleteTask);
  const categories = useTaskFlowStore((s) => s.categories);
  const addCategory = useTaskFlowStore((s) => s.addCategory);
  const settings = useTaskFlowStore((s) => s.settings);
  const pushToast = useTaskFlowStore((s) => s.pushToast);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [category, setCategory] = useState('Work');
  const [tagsText, setTagsText] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('17:00');
  const [reminderOffset, setReminderOffset] = useState<'none' | '0' | '5' | '15' | '30' | '60'>('none');
  const [estimatedMinutes, setEstimatedMinutes] = useState(30);
  const [recurrence, setRecurrence] = useState<RecurrenceFrequency>('none');
  const [customIntervalDays, setCustomIntervalDays] = useState(2);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmDelete(false);
    setShowNewCat(false);
    setNewCatName('');
    setNewSubtaskTitle('');

    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setPriority(editingTask.priority);
      setStatus(editingTask.status);
      setCategory(editingTask.category);
      setTagsText(editingTask.tags.join(', '));
      setDueDate(toLocalDateInput(editingTask.deadline));
      setDueTime(toLocalTimeInput(editingTask.deadline));
      if (editingTask.deadline && editingTask.reminderAt) {
        const diffMin = Math.round(
          (Date.parse(editingTask.deadline) - Date.parse(editingTask.reminderAt)) / 60000
        );
        if (diffMin <= 0) setReminderOffset('0');
        else if (diffMin <= 5) setReminderOffset('5');
        else if (diffMin <= 15) setReminderOffset('15');
        else if (diffMin <= 30) setReminderOffset('30');
        else setReminderOffset('60');
      } else {
        setReminderOffset('none');
      }
      setEstimatedMinutes(editingTask.estimatedMinutes);
      setRecurrence(editingTask.recurrence);
      setCustomIntervalDays(editingTask.customIntervalDays || 2);
      setSubtasks(editingTask.subtasks);
    } else {
      setTitle('');
      setDescription('');
      setPriority(settings.defaultPriority);
      setStatus('todo');
      setCategory(settings.defaultCategory);
      setTagsText('');
      setDueDate(prefillDateIso ? toLocalDateInput(prefillDateIso) : '');
      setDueTime('17:00');
      setReminderOffset('none');
      setEstimatedMinutes(30);
      setRecurrence('none');
      setCustomIntervalDays(2);
      setSubtasks([]);
    }
  }, [open, editingTask, prefillDateIso, settings.defaultCategory, settings.defaultPriority]);

  const handleAddSubtask = () => {
    const t = newSubtaskTitle.trim();
    if (!t) return;
    setSubtasks((prev) => [
      ...prev,
      { id: `st_${crypto.randomUUID().slice(0, 8)}`, title: t.slice(0, 120), completed: false },
    ]);
    setNewSubtaskTitle('');
  };

  const handleCreateCategory = async () => {
    if (!newCatName.trim()) return;
    const color = CATEGORY_COLOR_PALETTE[categories.length % CATEGORY_COLOR_PALETTE.length];
    const created = await addCategory(newCatName.trim(), color);
    if (created) {
      setCategory(created.name);
      setNewCatName('');
      setShowNewCat(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Please enter a task title.');
      return;
    }

    let deadline: string | null = null;
    let reminderAt: string | null = null;
    if (dueDate) {
      const combined = new Date(`${dueDate}T${dueTime || '17:00'}:00`);
      if (Number.isNaN(combined.getTime())) {
        setError('Invalid deadline date or time.');
        return;
      }
      deadline = combined.toISOString();
      if (reminderOffset !== 'none') {
        unlockAlarmAudio();
        const offsetMs = Number(reminderOffset) * 60 * 1000;
        reminderAt = new Date(combined.getTime() - offsetMs).toISOString();
      }
    }

    const tags = tagsText
      .split(',')
      .map((s) => s.trim().toLowerCase().replace(/^#/, '').slice(0, 24))
      .filter(Boolean)
      .slice(0, 8);

    const payload = {
      title: cleanTitle,
      description: description.trim(),
      priority,
      status,
      category,
      tags,
      deadline,
      reminderAt,
      estimatedMinutes: Math.max(5, Math.min(480, Number(estimatedMinutes) || 30)),
      recurrence,
      customIntervalDays: recurrence === 'custom' ? Math.max(1, Math.min(365, customIntervalDays)) : undefined,
      subtasks,
    };

    try {
      if (editingTask) {
        await updateTask(editingTask.id, {
          ...payload,
          completedAt:
            payload.status === 'completed'
              ? editingTask.completedAt || new Date().toISOString()
              : null,
        });
        pushToast({ type: 'success', message: 'Task updated', detail: cleanTitle });
      } else {
        await addTask(payload);
        pushToast({ type: 'success', message: 'Task created', detail: cleanTitle });
      }
      closeTaskModal();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save task.';
      setError(msg);
      pushToast({ type: 'error', message: 'Could not save task', detail: msg });
    }
  };

  const handleDelete = async () => {
    if (!editingTask) return;
    try {
      await deleteTask(editingTask.id);
      pushToast({ type: 'info', message: 'Task deleted', detail: editingTask.title });
      closeTaskModal();
    } catch (err) {
      pushToast({
        type: 'error',
        message: 'Could not delete task',
        detail: err instanceof Error ? err.message : undefined,
      });
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="task-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeTaskModal}
            className="absolute inset-0 bg-zinc-900/45 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.965 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={SPRING_MODAL}
            className="relative w-full max-w-xl max-h-[90vh] flex flex-col glass-panel border rounded-3xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200/60 dark:border-zinc-700/40">
              <h2
                id="task-modal-title"
                className="font-display text-base font-semibold text-[#111113] dark:text-zinc-100"
              >
                {editingTask ? 'Edit Task' : 'New Task'}
              </h2>
              <button
                type="button"
                onClick={closeTaskModal}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
              {error && (
                <div className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-[#EF4444]">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                  Task title
                </label>
                <input
                  type="text"
                  autoFocus
                  maxLength={160}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Prepare sprint review slides"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:focus:ring-zinc-500/40 focus:border-[#111113] dark:focus:border-zinc-400"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Add context, links, or notes..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:focus:ring-zinc-500/40 focus:border-[#111113] dark:focus:border-zinc-400 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as Priority)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:focus:ring-zinc-500/40"
                  >
                    <option value="low">Low (+10 XP)</option>
                    <option value="medium">Medium (+20 XP)</option>
                    <option value="high">High (+30 XP)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:focus:ring-zinc-500/40"
                  >
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                      Category
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowNewCat((v) => !v)}
                      className="text-[11px] font-medium text-[#111113] dark:text-zinc-100 hover:underline cursor-pointer"
                    >
                      {showNewCat ? 'Cancel' : '+ Custom'}
                    </button>
                  </div>
                  {!showNewCat ? (
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:focus:ring-zinc-500/40"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleCreateCategory();
                          }
                        }}
                        placeholder="Category"
                        className="min-w-0 flex-1 px-2.5 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100"
                      />
                      <button
                        type="button"
                        onClick={handleCreateCategory}
                        className="px-2.5 py-2 text-xs font-medium rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                    Deadline date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                    Time
                  </label>
                  <input
                    type="time"
                    value={dueTime}
                    disabled={!dueDate}
                    onChange={(e) => setDueTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 disabled:opacity-45 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                    Estimate (min)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={480}
                    step={5}
                    value={estimatedMinutes}
                    onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                    Recurrence
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={recurrence}
                      onChange={(e) => setRecurrence(e.target.value as RecurrenceFrequency)}
                      className="flex-1 px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100"
                    >
                      <option value="none">Does not repeat</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="custom">Custom interval</option>
                    </select>
                    {recurrence === 'custom' && (
                      <input
                        type="number"
                        min={1}
                        max={365}
                        value={customIntervalDays}
                        onChange={(e) => setCustomIntervalDays(Number(e.target.value))}
                        title="Repeat every N days"
                        className="w-20 px-2.5 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 tabular-nums"
                      />
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                    Reminder alarm
                  </label>
                  <select
                    value={reminderOffset}
                    disabled={!dueDate}
                    onChange={(e) =>
                      setReminderOffset(e.target.value as 'none' | '0' | '5' | '15' | '30' | '60')
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 disabled:opacity-45"
                  >
                    <option value="none">No alarm</option>
                    <option value="0">At exact time</option>
                    <option value="5">5 min before</option>
                    <option value="15">15 min before</option>
                    <option value="30">30 min before</option>
                    <option value="60">1 hour before</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
                  Tags (comma separated)
                </label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="sprint, design, research"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 placeholder:text-zinc-400"
                />
              </div>

              {/* Subtasks */}
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-2">
                  Subtasks ({subtasks.filter((s) => s.completed).length}/{subtasks.length})
                </label>
                <div className="flex gap-2 mb-2.5">
                  <input
                    type="text"
                    value={newSubtaskTitle}
                    onChange={(e) => setNewSubtaskTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSubtask();
                      }
                    }}
                    placeholder="Add a subtask step..."
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 placeholder:text-zinc-400"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubtask}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add
                  </button>
                </div>

                {subtasks.length > 0 && (
                  <div className="space-y-1.5">
                    {subtasks.map((st) => (
                      <div
                        key={st.id}
                        className="flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-zinc-50 dark:bg-[#0E0E10]"
                      >
                        <input
                          type="checkbox"
                          checked={st.completed}
                          onChange={() =>
                            setSubtasks((prev) =>
                              prev.map((item) =>
                                item.id === st.id ? { ...item, completed: !item.completed } : item
                              )
                            )
                          }
                          className="w-4 h-4 rounded accent-[#111113] dark:accent-white cursor-pointer"
                        />
                        <input
                          type="text"
                          value={st.title}
                          onChange={(e) =>
                            setSubtasks((prev) =>
                              prev.map((item) =>
                                item.id === st.id ? { ...item, title: e.target.value } : item
                              )
                            )
                          }
                          className={`flex-1 bg-transparent text-sm focus:outline-none ${
                            st.completed
                              ? 'line-through text-zinc-400'
                              : 'text-[#111113] dark:text-zinc-100'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSubtasks((prev) => prev.filter((item) => item.id !== st.id))
                          }
                          aria-label="Delete subtask"
                          className="text-zinc-400 hover:text-[#EF4444] p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                {editingTask ? (
                  confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#EF4444] font-medium">Confirm delete?</span>
                      <button
                        type="button"
                        onClick={handleDelete}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#EF4444] text-white cursor-pointer"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2.5 py-1.5 text-xs rounded-lg text-zinc-500 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </button>
                  )
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeTaskModal}
                    className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors cursor-pointer"
                  >
                    {editingTask ? 'Save changes' : 'Create task'}
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
