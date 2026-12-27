import {
  addDays,
  addMonths,
  addWeeks,
  endOfDay,
  format,
  isBefore,
  isSameDay,
  isToday,
  isTomorrow,
  parseISO,
  startOfDay,
  subDays,
} from 'date-fns';
import {
  FocusSession,
  Priority,
  RecurrenceFrequency,
  Task,
  TaskFilter,
  TaskSort,
  XPTransaction,
} from '../types';
import { PRIORITY_ORDER } from '../constants';

export function isTaskOverdue(task: Task, now = new Date()): boolean {
  if (task.status === 'completed' || task.archived || !task.deadline) return false;
  const due = parseISO(task.deadline);
  if (Number.isNaN(due.getTime())) return false;
  return isBefore(due, now);
}

export function isTaskDueToday(task: Task): boolean {
  if (!task.deadline || task.archived) return false;
  const due = parseISO(task.deadline);
  if (Number.isNaN(due.getTime())) return false;
  return isToday(due);
}

export function isTaskUpcoming(task: Task, now = new Date()): boolean {
  if (!task.deadline || task.archived || task.status === 'completed') return false;
  const due = parseISO(task.deadline);
  if (Number.isNaN(due.getTime())) return false;
  return due > endOfDay(now);
}

export function formatDeadlineLabel(deadline: string | null, status: Task['status']): string {
  if (!deadline) return 'No deadline';
  const due = parseISO(deadline);
  if (Number.isNaN(due.getTime())) return 'No deadline';
  const timeStr = format(due, 'HH:mm');
  const hasSpecificTime = timeStr !== '23:59' && timeStr !== '00:00';
  const suffix = hasSpecificTime ? ` · ${format(due, 'h:mm a')}` : '';

  if (isToday(due)) return `Today${suffix}`;
  if (isTomorrow(due)) return `Tomorrow${suffix}`;
  if (status !== 'completed' && isBefore(due, new Date())) {
    return `Overdue (${format(due, 'MMM d')}${suffix})`;
  }
  return `${format(due, 'MMM d')}${suffix}`;
}

export function getNextRecurringDate(
  deadlineIso: string | null,
  recurrence: RecurrenceFrequency,
  customIntervalDays?: number
): string | null {
  if (recurrence === 'none') return null;
  const base = deadlineIso ? parseISO(deadlineIso) : new Date();
  const safeBase = Number.isNaN(base.getTime()) ? new Date() : base;

  let next: Date;
  switch (recurrence) {
    case 'daily':
      next = addDays(safeBase, 1);
      break;
    case 'weekly':
      next = addWeeks(safeBase, 1);
      break;
    case 'monthly':
      next = addMonths(safeBase, 1);
      break;
    case 'custom':
      next = addDays(safeBase, Math.max(1, Math.min(365, customIntervalDays || 2)));
      break;
    default:
      return null;
  }
  return next.toISOString();
}

export function filterAndSortTasks(
  tasks: Task[],
  filter: TaskFilter,
  searchQuery: string,
  sort: TaskSort,
  categoryFilter = 'all'
): Task[] {
  const q = searchQuery.trim().toLowerCase();
  const now = new Date();

  const filtered = tasks.filter((task) => {
    if (filter === 'archived') {
      if (!task.archived) return false;
    } else if (task.archived) {
      return false;
    }

    if (categoryFilter !== 'all' && task.category.toLowerCase() !== categoryFilter.toLowerCase()) {
      return false;
    }

    switch (filter) {
      case 'pending':
        if (task.status === 'completed') return false;
        break;
      case 'completed':
        if (task.status !== 'completed') return false;
        break;
      case 'today':
        if (!isTaskDueToday(task)) return false;
        break;
      case 'upcoming':
        if (!isTaskUpcoming(task, now)) return false;
        break;
      case 'overdue':
        if (!isTaskOverdue(task, now)) return false;
        break;
      case 'high':
      case 'medium':
      case 'low':
        if (task.priority !== filter) return false;
        break;
      default:
        break;
    }

    if (!q) return true;
    const inTitle = task.title.toLowerCase().includes(q);
    const inDesc = task.description.toLowerCase().includes(q);
    const inCat = task.category.toLowerCase().includes(q);
    const inTags = task.tags.some((t) => t.toLowerCase().includes(q));
    return inTitle || inDesc || inCat || inTags;
  });

  return filtered.sort((a, b) => {
    switch (sort) {
      case 'deadline': {
        if (!a.deadline && !b.deadline) return b.updatedAtMs - a.updatedAtMs;
        if (!a.deadline) return 1;
        if (!b.deadline) return -1;
        return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      }
      case 'priority': {
        const diff = PRIORITY_ORDER[b.priority] - PRIORITY_ORDER[a.priority];
        if (diff !== 0) return diff;
        return b.updatedAtMs - a.updatedAtMs;
      }
      case 'createdAt':
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      case 'updatedAt':
      default:
        return b.updatedAtMs - a.updatedAtMs;
    }
  });
}

export function getSubtaskProgress(task: Task): { done: number; total: number; percent: number } {
  const total = task.subtasks.length;
  if (total === 0) return { done: 0, total: 0, percent: task.status === 'completed' ? 100 : 0 };
  const done = task.subtasks.filter((s) => s.completed).length;
  return { done, total, percent: Math.round((done / total) * 100) };
}

export function calculateStreaks(tasks: Task[]): { currentStreak: number; longestStreak: number } {
  const completedDayKeys = new Set<string>();
  for (const t of tasks) {
    if (t.status === 'completed' && t.completedAt) {
      const d = parseISO(t.completedAt);
      if (!Number.isNaN(d.getTime())) {
        completedDayKeys.add(format(startOfDay(d), 'yyyy-MM-dd'));
      }
    }
  }
  if (completedDayKeys.size === 0) return { currentStreak: 0, longestStreak: 0 };

  // Current streak: check today or yesterday backwards
  let currentStreak = 0;
  let cursor = startOfDay(new Date());
  if (!completedDayKeys.has(format(cursor, 'yyyy-MM-dd'))) {
    cursor = subDays(cursor, 1);
  }
  while (completedDayKeys.has(format(cursor, 'yyyy-MM-dd'))) {
    currentStreak += 1;
    cursor = subDays(cursor, 1);
  }

  // Longest streak
  const sortedDates = Array.from(completedDayKeys)
    .sort()
    .map((k) => startOfDay(parseISO(k)));

  let longestStreak = 0;
  let running = 0;
  for (let i = 0; i < sortedDates.length; i++) {
    if (i === 0) {
      running = 1;
    } else {
      const expected = addDays(sortedDates[i - 1], 1);
      if (isSameDay(sortedDates[i], expected)) {
        running += 1;
      } else {
        running = 1;
      }
    }
    if (running > longestStreak) longestStreak = running;
  }

  return { currentStreak, longestStreak };
}

export function computeDashboardStats(tasks: Task[], sessions: FocusSession[], xpLedger: XPTransaction[]) {
  const active = tasks.filter((t) => !t.archived);
  const total = active.length;
  const completed = active.filter((t) => t.status === 'completed').length;
  const pending = total - completed;
  const overdue = active.filter((t) => isTaskOverdue(t)).length;

  const todayTasks = active.filter((t) => isTaskDueToday(t));
  const todayCompleted = todayTasks.filter((t) => t.status === 'completed').length;
  const dailyCompletionPct =
    todayTasks.length > 0 ? Math.round((todayCompleted / todayTasks.length) * 100) : 0;

  const weekStart = startOfDay(subDays(new Date(), 6));
  const completedLast7 = active.filter(
    (t) => t.status === 'completed' && t.completedAt && parseISO(t.completedAt) >= weekStart
  ).length;
  const weeklyProductivityPct =
    total > 0 ? Math.min(100, Math.round((completedLast7 / Math.max(total, 1)) * 100)) : 0;

  const focusMinutes = sessions
    .filter((s) => s.mode === 'focus')
    .reduce((sum, s) => sum + s.durationMinutes, 0);
  const focusHours = Math.round((focusMinutes / 60) * 10) / 10;

  const { currentStreak, longestStreak } = calculateStreaks(tasks);
  const totalXp = xpLedger.reduce((sum, tx) => sum + tx.amount, 0);

  // Productivity score blends completion rate, overdue penalty, streak, and focus hours (0..100)
  const completionRate = total > 0 ? (completed / total) * 100 : 0;
  const overduePenalty = Math.min(25, overdue * 5);
  const streakBonus = Math.min(20, currentStreak * 3);
  const focusBonus = Math.min(20, focusHours * 5);
  const productivityScore =
    total === 0 && sessions.length === 0
      ? 0
      : Math.max(0, Math.min(100, Math.round(completionRate * 0.6 + streakBonus + focusBonus - overduePenalty)));

  return {
    total,
    completed,
    pending,
    overdue,
    todayTotal: todayTasks.length,
    todayCompleted,
    dailyCompletionPct,
    completedLast7,
    weeklyProductivityPct,
    completionRate: Math.round(completionRate),
    focusMinutes,
    focusHours,
    currentStreak,
    longestStreak,
    totalXp,
    productivityScore,
  };
}

export function computeAnalyticsSeries(tasks: Task[], sessions: FocusSession[]) {
  const active = tasks.filter((t) => !t.archived);
  const now = new Date();

  // Last 14 days daily completion + focus minutes
  const dailySeries = Array.from({ length: 14 }, (_, idx) => {
    const day = subDays(now, 13 - idx);
    const key = format(day, 'yyyy-MM-dd');
    const completedCount = active.filter(
      (t) => t.status === 'completed' && t.completedAt && format(parseISO(t.completedAt), 'yyyy-MM-dd') === key
    ).length;
    const focusMin = sessions
      .filter((s) => s.mode === 'focus' && format(parseISO(s.completedAt), 'yyyy-MM-dd') === key)
      .reduce((acc, s) => acc + s.durationMinutes, 0);
    return {
      date: key,
      label: format(day, 'MMM d'),
      shortDay: format(day, 'EEE'),
      completed: completedCount,
      focusMinutes: focusMin,
      focusHours: Math.round((focusMin / 60) * 10) / 10,
    };
  });

  // Priority distribution
  const priorityMap: Record<Priority, number> = { high: 0, medium: 0, low: 0 };
  for (const t of active) {
    priorityMap[t.priority] += 1;
  }
  const prioritySeries = [
    { name: 'High', value: priorityMap.high, color: '#EF4444' },
    { name: 'Medium', value: priorityMap.medium, color: '#F59E0B' },
    { name: 'Low', value: priorityMap.low, color: '#16A34A' },
  ];

  // Category distribution
  const catCounts = new Map<string, { name: string; total: number; completed: number }>();
  for (const t of active) {
    const current = catCounts.get(t.category) || { name: t.category, total: 0, completed: 0 };
    current.total += 1;
    if (t.status === 'completed') current.completed += 1;
    catCounts.set(t.category, current);
  }
  const categorySeries = Array.from(catCounts.values()).sort((a, b) => b.total - a.total);

  // 70-day activity heatmap (10 weeks x 7 days)
  const heatmapDays = Array.from({ length: 70 }, (_, idx) => {
    const day = subDays(now, 69 - idx);
    const key = format(day, 'yyyy-MM-dd');
    const count =
      active.filter(
        (t) => t.status === 'completed' && t.completedAt && format(parseISO(t.completedAt), 'yyyy-MM-dd') === key
      ).length +
      sessions.filter(
        (s) => s.mode === 'focus' && format(parseISO(s.completedAt), 'yyyy-MM-dd') === key
      ).length;
    return {
      date: key,
      label: format(day, 'MMM d, yyyy'),
      count,
      level: count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 5 ? 3 : 4,
    };
  });

  // Monthly productivity (last 6 months)
  const monthlySeries = Array.from({ length: 6 }, (_, idx) => {
    const d = addMonths(startOfDay(new Date(now.getFullYear(), now.getMonth(), 1)), idx - 5);
    const ym = format(d, 'yyyy-MM');
    const completed = active.filter(
      (t) => t.status === 'completed' && t.completedAt && format(parseISO(t.completedAt), 'yyyy-MM') === ym
    ).length;
    const focusHrs =
      Math.round(
        (sessions
          .filter((s) => s.mode === 'focus' && format(parseISO(s.completedAt), 'yyyy-MM') === ym)
          .reduce((acc, s) => acc + s.durationMinutes, 0) /
          60) *
          10
      ) / 10;
    return {
      month: format(d, 'MMM'),
      completed,
      focusHours: focusHrs,
    };
  });

  return {
    dailySeries,
    weeklySeries: dailySeries.slice(-7),
    monthlySeries,
    prioritySeries,
    categorySeries,
    heatmapDays,
  };
}

export function validateImportPayload(raw: unknown): {
  valid: boolean;
  error?: string;
  tasks: Task[];
  categories: Array<{ id: string; name: string; color: string; isDefault?: boolean; createdAt: string }>;
} {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'File must contain a valid JSON object.', tasks: [], categories: [] };
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.tasks)) {
    return { valid: false, error: 'Missing required "tasks" array in backup file.', tasks: [], categories: [] };
  }
  if (obj.tasks.length > 2000) {
    return { valid: false, error: 'Backup exceeds safe import limit (2,000 tasks).', tasks: [], categories: [] };
  }

  const sanitizedTasks: Task[] = [];
  for (const item of obj.tasks) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Record<string, unknown>;
    const title = typeof t.title === 'string' ? t.title.trim().slice(0, 160) : '';
    if (!title) continue;
    const priority: Priority =
      t.priority === 'high' || t.priority === 'medium' || t.priority === 'low' ? t.priority : 'medium';
    const status: Task['status'] =
      t.status === 'todo' || t.status === 'in_progress' || t.status === 'completed' ? t.status : 'todo';
    const nowIso = new Date().toISOString();
    sanitizedTasks.push({
      id: typeof t.id === 'string' && /^[a-zA-Z0-9_-]+$/.test(t.id) ? t.id.slice(0, 80) : `imp_${crypto.randomUUID().slice(0, 12)}`,
      title,
      description: typeof t.description === 'string' ? t.description.slice(0, 1500) : '',
      priority,
      status,
      category: typeof t.category === 'string' ? t.category.slice(0, 40) : 'Personal',
      tags: Array.isArray(t.tags)
        ? t.tags.filter((x): x is string => typeof x === 'string').slice(0, 8).map((x) => x.slice(0, 24))
        : [],
      deadline: typeof t.deadline === 'string' && !Number.isNaN(Date.parse(t.deadline)) ? t.deadline : null,
      reminderAt: typeof t.reminderAt === 'string' && !Number.isNaN(Date.parse(t.reminderAt)) ? t.reminderAt : null,
      estimatedMinutes: typeof t.estimatedMinutes === 'number' ? Math.max(5, Math.min(480, Math.round(t.estimatedMinutes))) : 30,
      subtasks: Array.isArray(t.subtasks)
        ? t.subtasks
            .filter((s): s is Record<string, unknown> => !!s && typeof s === 'object' && typeof (s as Record<string, unknown>).title === 'string')
            .slice(0, 25)
            .map((s) => ({
              id: typeof s.id === 'string' ? s.id.slice(0, 50) : `st_${crypto.randomUUID().slice(0, 8)}`,
              title: String(s.title).slice(0, 120),
              completed: Boolean(s.completed),
            }))
        : [],
      recurrence:
        t.recurrence === 'daily' ||
        t.recurrence === 'weekly' ||
        t.recurrence === 'monthly' ||
        t.recurrence === 'custom'
          ? t.recurrence
          : 'none',
      customIntervalDays: typeof t.customIntervalDays === 'number' ? Math.max(1, Math.min(365, t.customIntervalDays)) : undefined,
      archived: Boolean(t.archived),
      completedAt: typeof t.completedAt === 'string' ? t.completedAt : status === 'completed' ? nowIso : null,
      createdAt: typeof t.createdAt === 'string' ? t.createdAt : nowIso,
      updatedAt: nowIso,
      updatedAtMs: Date.now(),
      syncStatus: 'pending',
    });
  }

  const sanitizedCats: Array<{ id: string; name: string; color: string; isDefault?: boolean; createdAt: string }> = [];
  if (Array.isArray(obj.categories)) {
    for (const c of obj.categories.slice(0, 40)) {
      if (!c || typeof c !== 'object') continue;
      const cat = c as Record<string, unknown>;
      const name = typeof cat.name === 'string' ? cat.name.trim().slice(0, 32) : '';
      if (!name) continue;
      sanitizedCats.push({
        id: typeof cat.id === 'string' && /^[a-zA-Z0-9_-]+$/.test(cat.id) ? cat.id : `cat_${crypto.randomUUID().slice(0, 8)}`,
        name,
        color: typeof cat.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(cat.color) ? cat.color : '#18181B',
        isDefault: Boolean(cat.isDefault),
        createdAt: typeof cat.createdAt === 'string' ? cat.createdAt : new Date().toISOString(),
      });
    }
  }

  return { valid: true, tasks: sanitizedTasks, categories: sanitizedCats };
}
