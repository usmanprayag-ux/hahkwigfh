import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ListChecks, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { TaskFilter, TaskSort } from '../types';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { filterAndSortTasks } from '../utils/taskUtils';
import { TaskRow } from '../components/TaskRow';
import { SPRING_SNAPPY } from '../utils/motion';

interface TasksViewProps {
  mode: 'all' | 'today' | 'upcoming';
}

const FILTER_OPTIONS: Array<{ id: TaskFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'completed', label: 'Completed' },
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
  { id: 'archived', label: 'Archived' },
];

export function TasksView({ mode }: TasksViewProps) {
  const tasks = useTaskFlowStore((s) => s.tasks);
  const categories = useTaskFlowStore((s) => s.categories);
  const openTaskModal = useTaskFlowStore((s) => s.openTaskModal);
  const openAiDrawer = useTaskFlowStore((s) => s.openAiDrawer);

  const [filter, setFilter] = useState<TaskFilter>(
    mode === 'today' ? 'today' : mode === 'upcoming' ? 'upcoming' : 'all'
  );
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<TaskSort>('deadline');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const effectiveFilter: TaskFilter = mode === 'all' ? filter : mode;

  const visibleTasks = useMemo(
    () => filterAndSortTasks(tasks, effectiveFilter, search, sort, categoryFilter),
    [tasks, effectiveFilter, search, sort, categoryFilter]
  );

  const title =
    mode === 'today' ? 'My Day' : mode === 'upcoming' ? 'Upcoming' : 'My Tasks';
  const subtitle =
    mode === 'today'
      ? 'Tasks scheduled with a deadline today.'
      : mode === 'upcoming'
      ? 'Scheduled work coming up after today.'
      : 'Search, filter, organize, and track every task.';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111113] dark:text-zinc-100 tracking-tight">
            {title}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
            {subtitle} · {visibleTasks.length} shown
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openAiDrawer('assistant')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#141416] text-sm font-medium text-[#111113] dark:text-zinc-100 hover:border-[#111113] dark:hover:border-zinc-400 cursor-pointer whitespace-nowrap"
          >
            <ListChecks className="w-4 h-4 text-[#111113] dark:text-zinc-100" />
            Quick Breakdown
          </button>
          <button
            type="button"
            onClick={() =>
              openTaskModal(
                null,
                mode === 'today' ? new Date().toISOString() : null
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add task
          </button>
        </div>
      </div>

      {/* Search + Category + Sort toolbar */}
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, description, category, or tag..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141416] text-[#111113] dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:focus:ring-zinc-500/30 focus:border-[#111113] dark:focus:border-zinc-400"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2.5 text-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141416] text-[#111113] dark:text-zinc-100 focus:outline-none"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141416]">
            <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <select
              aria-label="Sort tasks"
              value={sort}
              onChange={(e) => setSort(e.target.value as TaskSort)}
              className="bg-transparent text-sm text-[#111113] dark:text-zinc-100 focus:outline-none"
            >
              <option value="deadline">Deadline</option>
              <option value="priority">Priority</option>
              <option value="createdAt">Created date</option>
              <option value="updatedAt">Recently updated</option>
            </select>
          </div>
        </div>
      </div>

      {/* Interactive Filter Tabs (only on All Tasks view) */}
      {mode === 'all' && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`relative px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-white dark:text-[#111113]'
                    : 'glass-card text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="tasksFilterIndicator"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-lg bg-[#111113] dark:bg-white"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Task List */}
      {visibleTasks.length === 0 ? (
        <div className="bg-white dark:bg-[#141416] border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-12 text-center">
          <p className="font-display text-base font-semibold text-[#111113] dark:text-zinc-100">
            No tasks match this view
          </p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1.5 max-w-sm mx-auto">
            {search
              ? 'Try clearing your search or switching filters.'
              : 'Create a new task or open Eastud to turn your goals into structured tasks.'}
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            {(search || categoryFilter !== 'all' || (mode === 'all' && filter !== 'all')) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('all');
                  if (mode === 'all') setFilter('all');
                }}
                className="px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Clear filters
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                openTaskModal(null, mode === 'today' ? new Date().toISOString() : null)
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New task
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleTasks.map((task) => (
            <TaskRow key={task.id} task={task} />
          ))}
        </div>
      )}
    </div>
  );
}
