import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { isTaskOverdue } from '../utils/taskUtils';
import { TaskRow } from '../components/TaskRow';
import { EASE_OUT, SPRING_SNAPPY } from '../utils/motion';

type CalendarMode = 'month' | 'week' | 'day';

export function CalendarView() {
  const tasks = useTaskFlowStore((s) => s.tasks);
  const openTaskModal = useTaskFlowStore((s) => s.openTaskModal);

  const [viewMode, setViewMode] = useState<CalendarMode>('month');
  const [cursorDate, setCursorDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());

  const activeTasks = useMemo(
    () => tasks.filter((t) => !t.archived && t.deadline),
    [tasks]
  );

  const tasksByDateKey = useMemo(() => {
    const map = new Map<string, typeof activeTasks>();
    for (const t of activeTasks) {
      const d = parseISO(t.deadline!);
      if (Number.isNaN(d.getTime())) continue;
      const key = format(d, 'yyyy-MM-dd');
      const arr = map.get(key) || [];
      arr.push(t);
      map.set(key, arr);
    }
    return map;
  }, [activeTasks]);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorDate));
    const end = endOfWeek(endOfMonth(cursorDate));
    return eachDayOfInterval({ start, end });
  }, [cursorDate]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(cursorDate);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [cursorDate]);

  const selectedKey = format(selectedDate, 'yyyy-MM-dd');
  const selectedDayTasks = tasksByDateKey.get(selectedKey) || [];

  const handlePrev = () => {
    if (viewMode === 'month') setCursorDate((d) => subMonths(d, 1));
    else if (viewMode === 'week') setCursorDate((d) => subWeeks(d, 1));
    else {
      setCursorDate((d) => addDays(d, -1));
      setSelectedDate((d) => addDays(d, -1));
    }
  };

  const handleNext = () => {
    if (viewMode === 'month') setCursorDate((d) => addMonths(d, 1));
    else if (viewMode === 'week') setCursorDate((d) => addWeeks(d, 1));
    else {
      setCursorDate((d) => addDays(d, 1));
      setSelectedDate((d) => addDays(d, 1));
    }
  };

  const handleToday = () => {
    const today = new Date();
    setCursorDate(today);
    setSelectedDate(today);
  };

  const headingLabel =
    viewMode === 'month'
      ? format(cursorDate, 'MMMM yyyy')
      : viewMode === 'week'
      ? `${format(weekDays[0], 'MMM d')} – ${format(weekDays[6], 'MMM d, yyyy')}`
      : format(selectedDate, 'EEEE, MMMM d, yyyy');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111113] dark:text-zinc-100 tracking-tight">
            Calendar
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Visualize deadlines across day, week, and month views.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-[#141416] border border-zinc-200 dark:border-zinc-800 rounded-lg">
            {(['day', 'week', 'month'] as const).map((m) => {
              const active = viewMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setViewMode(m);
                    if (m === 'day') setCursorDate(selectedDate);
                  }}
                  className={`relative px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer transition-colors ${
                    active
                      ? 'text-[#111113] dark:text-zinc-100'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111113] dark:hover:text-zinc-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="calendarModeIndicator"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-md bg-white dark:bg-[#27272A] shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{m}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => openTaskModal(null, selectedDate.toISOString())}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add task
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 glass-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
            <h2 className="font-display text-sm sm:text-base font-semibold text-[#111113] dark:text-zinc-100">
              {headingLabel}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleToday}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous period"
                className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next period"
                className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${viewMode}_${format(viewMode === 'day' ? selectedDate : cursorDate, 'yyyy-MM-dd')}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: EASE_OUT }}
            >
          {viewMode === 'month' && (
            <>
              <div className="grid grid-cols-7 border-b border-zinc-100 dark:border-zinc-800">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div
                    key={d}
                    className="py-2 text-center text-[11px] font-medium text-zinc-400"
                  >
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {monthDays.map((day) => {
                  const key = format(day, 'yyyy-MM-dd');
                  const dayTasks = tasksByDateKey.get(key) || [];
                  const hasOverdue = dayTasks.some((t) => isTaskOverdue(t));
                  const isSelected = isSameDay(day, selectedDate);
                  const currentMonth = isSameMonth(day, cursorDate);
                  const today = isToday(day);

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedDate(day)}
                      className={`min-h-[82px] sm:min-h-[96px] p-2 border-b border-r border-zinc-100 dark:border-zinc-800/80 text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-zinc-50/70 dark:bg-zinc-950/30'
                          : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                      } ${!currentMonth ? 'opacity-40' : ''}`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className={`text-xs font-mono tabular-nums w-6 h-6 rounded-full flex items-center justify-center ${
                            today
                              ? 'bg-[#111113] dark:bg-white text-white dark:text-[#111113] font-semibold'
                              : 'text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          {format(day, 'd')}
                        </span>
                        {dayTasks.length > 0 && (
                          <span
                            className={`text-[10px] font-mono tabular-nums ${
                              hasOverdue ? 'text-[#EF4444] font-semibold' : 'text-zinc-400'
                            }`}
                          >
                            {dayTasks.length}
                          </span>
                        )}
                      </div>
                      <div className="space-y-0.5 w-full overflow-hidden">
                        {dayTasks.slice(0, 2).map((t) => (
                          <div
                            key={t.id}
                            className={`text-[10px] truncate px-1.5 py-0.5 rounded ${
                              t.status === 'completed'
                                ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 line-through'
                                : isTaskOverdue(t)
                                ? 'bg-red-50 dark:bg-red-950/40 text-[#EF4444]'
                                : 'bg-zinc-50 dark:bg-zinc-950/40 text-[#111113] dark:text-zinc-200'
                            }`}
                          >
                            {t.title}
                          </div>
                        ))}
                        {dayTasks.length > 2 && (
                          <span className="text-[10px] text-zinc-400 pl-1">
                            +{dayTasks.length - 2} more
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {viewMode === 'week' && (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {weekDays.map((day) => {
                const key = format(day, 'yyyy-MM-dd');
                const dayTasks = tasksByDateKey.get(key) || [];
                const isSelected = isSameDay(day, selectedDate);
                return (
                  <div
                    key={key}
                    onClick={() => setSelectedDate(day)}
                    className={`p-4 flex flex-col sm:flex-row sm:items-start gap-4 cursor-pointer transition-colors ${
                      isSelected ? 'bg-zinc-50/50 dark:bg-zinc-950/20' : 'hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30'
                    }`}
                  >
                    <div className="sm:w-28 shrink-0">
                      <p className="text-xs text-zinc-400">{format(day, 'EEEE')}</p>
                      <p
                        className={`font-display text-sm font-semibold tabular-nums ${
                          isToday(day) ? 'text-[#111113] dark:text-zinc-100' : 'text-[#111113] dark:text-zinc-100'
                        }`}
                      >
                        {format(day, 'MMM d')}
                      </p>
                    </div>
                    <div className="flex-1 space-y-2">
                      {dayTasks.length === 0 ? (
                        <p className="text-xs text-zinc-400 py-1">No deadlines</p>
                      ) : (
                        dayTasks.map((t) => <TaskRow key={t.id} task={t} compact />)
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'day' && (
            <div className="p-5 space-y-3">
              {selectedDayTasks.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm font-medium text-[#111113] dark:text-zinc-100">
                    Nothing scheduled for {format(selectedDate, 'MMMM d')}
                  </p>
                  <button
                    type="button"
                    onClick={() => openTaskModal(null, selectedDate.toISOString())}
                    className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-xs font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Schedule a task
                  </button>
                </div>
              ) : (
                selectedDayTasks.map((t) => <TaskRow key={t.id} task={t} />)
              )}
            </div>
          )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Selected day panel */}
        <aside className="glass-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2 pb-4 border-b border-zinc-100 dark:border-zinc-800">
            <div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Selected date</p>
              <h3 className="font-display text-base font-semibold text-[#111113] dark:text-zinc-100 mt-0.5">
                {format(selectedDate, 'EEEE, MMM d')}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => openTaskModal(null, selectedDate.toISOString())}
              aria-label="Add task for selected date"
              className="p-2 rounded-lg bg-zinc-900/[0.06] dark:bg-white/[0.08] text-[#111113] dark:text-zinc-100 hover:bg-zinc-900/[0.1] dark:hover:bg-white/[0.14] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="pt-4 space-y-2.5 flex-1">
            {selectedDayTasks.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 py-8 text-center">
                No tasks due on {format(selectedDate, 'MMM d')}. Click + to add one.
              </p>
            ) : (
              selectedDayTasks.map((t) => <TaskRow key={t.id} task={t} compact />)
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
