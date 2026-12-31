import { create } from 'zustand';
import { format } from 'date-fns';
import {
  AppSettings,
  Category,
  FocusModeType,
  FocusSession,
  NavRoute,
  Priority,
  SyncQueueItem,
  Task,
  TaskStatus,
  ToastItem,
  UnlockedAchievement,
  XPTransaction,
} from '../types';
import { DEFAULT_CATEGORIES, getLevelInfo, XP_BONUS, XP_VALUES } from '../constants';
import { DEFAULT_SETTINGS, initializeLocalDatabase, localDb } from '../db/localDb';
import { calculateStreaks, getNextRecurringDate, isTaskDueToday } from '../utils/taskUtils';
import { playAlarmChimeOnce, startAlarmLoop, stopAlarmLoop } from '../utils/notifications';

export interface CloudUserInfo {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
}

export interface TaskInput {
  title: string;
  description?: string;
  priority?: Priority;
  status?: TaskStatus;
  category?: string;
  tags?: string[];
  deadline?: string | null;
  reminderAt?: string | null;
  estimatedMinutes?: number;
  subtasks?: Task['subtasks'];
  recurrence?: Task['recurrence'];
  customIntervalDays?: number;
  scheduledStart?: string | null;
}

const FOCUS_DURATIONS: Record<FocusModeType, number> = {
  focus: 25,
  short_break: 5,
  long_break: 15,
};

interface TaskFlowState {
  hydrated: boolean;
  isOnline: boolean;
  activeRoute: NavRoute;
  tasks: Task[];
  categories: Category[];
  focusSessions: FocusSession[];
  xpTransactions: XPTransaction[];
  achievements: UnlockedAchievement[];
  syncQueue: SyncQueueItem[];
  settings: AppSettings;

  // Auth / Cloud status
  cloudUser: CloudUserInfo | null;
  authReady: boolean;
  isSyncing: boolean;

  // UI overlays
  toasts: ToastItem[];
  commandPaletteOpen: boolean;
  aiDrawerOpen: boolean;
  aiDrawerTab: 'chat' | 'assistant' | 'planner' | 'insights';
  taskModalOpen: boolean;
  editingTask: Task | null;
  prefillDateIso: string | null;
  activeAlarmTask: Task | null;

  // Drift-resistant focus timer state
  timerMode: FocusModeType;
  timerRunning: boolean;
  timerEndTimeMs: number | null;
  timerRemainingSec: number;
  timerLinkedTaskId: string | null;

  // Actions
  hydrate: () => Promise<void>;
  setRoute: (route: NavRoute) => void;
  setOnline: (online: boolean) => void;
  setCloudUser: (user: CloudUserInfo | null, authReady?: boolean) => void;
  setIsSyncing: (syncing: boolean) => void;

  // UI actions
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  openAiDrawer: (tab?: 'chat' | 'assistant' | 'planner' | 'insights') => void;
  closeAiDrawer: () => void;
  openTaskModal: (task?: Task | null, prefillDateIso?: string | null) => void;
  closeTaskModal: () => void;

  // Task CRUD
  addTask: (input: TaskInput) => Promise<Task>;
  updateTask: (id: string, patch: Partial<Task>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  toggleTaskComplete: (id: string) => Promise<void>;
  archiveTask: (id: string, archived: boolean) => Promise<void>;
  moveTaskStatus: (id: string, status: TaskStatus) => Promise<void>;
  markReminderFired: (id: string) => Promise<void>;
  triggerAlarm: (task: Task) => void;
  dismissAlarm: () => void;
  snoozeAlarm: (minutes: number) => Promise<void>;

  // Categories
  addCategory: (name: string, color: string) => Promise<Category | null>;
  deleteCategory: (id: string) => Promise<void>;

  // Focus timer
  setTimerMode: (mode: FocusModeType) => void;
  setTimerLinkedTask: (taskId: string | null) => void;
  startTimer: () => void;
  pauseTimer: () => void;
  resetTimer: () => void;
  tickTimer: () => Promise<void>;

  // Settings & backup
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  toggleTheme: () => Promise<void>;
  importWorkspaceData: (tasks: Task[], categories: Category[]) => Promise<void>;
  clearLocalWorkspace: () => Promise<void>;

  // Sync queue management
  replaceFromCloud: (payload: {
    tasks: Task[];
    categories: Category[];
    focusSessions: FocusSession[];
    xpTransactions: XPTransaction[];
  }) => Promise<void>;
  refreshSyncQueue: () => Promise<void>;
}

async function enqueueSync(
  entityType: SyncQueueItem['entityType'],
  entityId: string,
  action: 'upsert' | 'delete',
  payload?: unknown
) {
  const item: SyncQueueItem = {
    id: `${entityType}_${entityId}`,
    entityType,
    entityId,
    action,
    payload,
    attempts: 0,
    updatedAtMs: Date.now(),
  };
  await localDb.syncQueue.put(item);
}

function applyThemeClass(theme: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export const useTaskFlowStore = create<TaskFlowState>((set, get) => ({
  hydrated: false,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  activeRoute: 'dashboard',
  tasks: [],
  categories: DEFAULT_CATEGORIES,
  focusSessions: [],
  xpTransactions: [],
  achievements: [],
  syncQueue: [],
  settings: DEFAULT_SETTINGS,

  cloudUser: null,
  authReady: false,
  isSyncing: false,

  toasts: [],
  commandPaletteOpen: false,
  aiDrawerOpen: false,
  aiDrawerTab: 'chat',
  taskModalOpen: false,
  editingTask: null,
  prefillDateIso: null,
  activeAlarmTask: null,

  timerMode: 'focus',
  timerRunning: false,
  timerEndTimeMs: null,
  timerRemainingSec: FOCUS_DURATIONS.focus * 60,
  timerLinkedTaskId: null,

  hydrate: async () => {
    await initializeLocalDatabase();
    const [tasks, categories, focusSessions, xpTransactions, achievements, syncQueue, savedSettings] =
      await Promise.all([
        localDb.tasks.toArray(),
        localDb.categories.toArray(),
        localDb.focusSessions.orderBy('completedAt').reverse().toArray(),
        localDb.xpTransactions.orderBy('createdAt').reverse().toArray(),
        localDb.achievements.toArray(),
        localDb.syncQueue.toArray(),
        localDb.settings.get('app_settings'),
      ]);

    const settings = savedSettings || DEFAULT_SETTINGS;
    applyThemeClass(settings.theme);

    set({
      hydrated: true,
      tasks,
      categories: categories.length > 0 ? categories : DEFAULT_CATEGORIES,
      focusSessions,
      xpTransactions,
      achievements,
      syncQueue,
      settings,
    });
  },

  setRoute: (route) => set({ activeRoute: route }),
  setOnline: (online) => set({ isOnline: online }),
  setCloudUser: (cloudUser, authReady = true) => set({ cloudUser, authReady }),
  setIsSyncing: (isSyncing) => set({ isSyncing }),

  pushToast: (toast) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    window.setTimeout(() => {
      get().dismissToast(id);
    }, 4200);
  },

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),

  openAiDrawer: (tab = 'chat') =>
    set({ aiDrawerOpen: true, aiDrawerTab: tab }),

  closeAiDrawer: () => set({ aiDrawerOpen: false }),

  openTaskModal: (task = null, prefillDateIso = null) =>
    set({ taskModalOpen: true, editingTask: task, prefillDateIso }),

  closeTaskModal: () =>
    set({ taskModalOpen: false, editingTask: null, prefillDateIso: null }),

  addTask: async (input) => {
    const { settings, cloudUser } = get();
    const now = new Date();
    const nowIso = now.toISOString();
    const task: Task = {
      id: `task_${crypto.randomUUID().slice(0, 12)}`,
      title: input.title.trim().slice(0, 160),
      description: (input.description || '').trim().slice(0, 1500),
      priority: input.priority || settings.defaultPriority,
      status: input.status || 'todo',
      category: input.category || settings.defaultCategory,
      tags: (input.tags || []).slice(0, 8),
      deadline: input.deadline ?? null,
      reminderAt: input.reminderAt ?? null,
      reminderFired: false,
      estimatedMinutes: Math.max(5, Math.min(480, input.estimatedMinutes || 30)),
      subtasks: (input.subtasks || []).slice(0, 25),
      recurrence: input.recurrence || 'none',
      customIntervalDays: input.customIntervalDays,
      recurrenceSeriesId:
        input.recurrence && input.recurrence !== 'none'
          ? `series_${crypto.randomUUID().slice(0, 8)}`
          : undefined,
      scheduledStart: input.scheduledStart ?? null,
      archived: false,
      completedAt: input.status === 'completed' ? nowIso : null,
      createdAt: nowIso,
      updatedAt: nowIso,
      updatedAtMs: Date.now(),
      ownerId: cloudUser?.uid,
      syncStatus: 'pending',
    };

    await localDb.tasks.put(task);
    await enqueueSync('task', task.id, 'upsert', task);
    const syncQueue = await localDb.syncQueue.toArray();
    set((s) => ({ tasks: [task, ...s.tasks], syncQueue }));
    return task;
  },

  updateTask: async (id, patch) => {
    const current = get().tasks.find((t) => t.id === id);
    if (!current) return;
    const nowIso = new Date().toISOString();
    const reminderChanged =
      patch.reminderAt !== undefined && patch.reminderAt !== current.reminderAt;
    const updated: Task = {
      ...current,
      ...patch,
      reminderFired: reminderChanged ? false : patch.reminderFired ?? current.reminderFired,
      id: current.id,
      updatedAt: nowIso,
      updatedAtMs: Date.now(),
      syncStatus: 'pending',
    };
    await localDb.tasks.put(updated);
    await enqueueSync('task', updated.id, 'upsert', updated);
    const syncQueue = await localDb.syncQueue.toArray();
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === id ? updated : t)),
      syncQueue,
    }));
  },

  deleteTask: async (id) => {
    await localDb.tasks.delete(id);
    await enqueueSync('task', id, 'delete');
    const syncQueue = await localDb.syncQueue.toArray();
    set((s) => ({
      tasks: s.tasks.filter((t) => t.id !== id),
      syncQueue,
    }));
  },

  archiveTask: async (id, archived) => {
    await get().updateTask(id, { archived });
    get().pushToast({
      type: 'info',
      message: archived ? 'Task archived' : 'Task restored to active list',
    });
  },

  markReminderFired: async (id) => {
    const current = get().tasks.find((t) => t.id === id);
    if (!current || current.reminderFired) return;
    const updated: Task = { ...current, reminderFired: true };
    await localDb.tasks.put(updated);
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === id ? updated : t)),
    }));
  },

  triggerAlarm: (task) => {
    set({ activeAlarmTask: task });
    if (get().settings.alarmSoundEnabled !== false) {
      startAlarmLoop();
    }
  },

  dismissAlarm: () => {
    stopAlarmLoop();
    set({ activeAlarmTask: null });
  },

  snoozeAlarm: async (minutes) => {
    const target = get().activeAlarmTask;
    stopAlarmLoop();
    set({ activeAlarmTask: null });
    if (!target) return;
    const nextReminderAt = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    await get().updateTask(target.id, { reminderAt: nextReminderAt, reminderFired: false });
    get().pushToast({
      type: 'info',
      message: `Alarm snoozed for ${minutes} min`,
      detail: target.title,
    });
  },

  moveTaskStatus: async (id, status) => {
    const task = get().tasks.find((t) => t.id === id);
    if (!task || task.status === status) return;
    if (status === 'completed') {
      await get().toggleTaskComplete(id);
    } else {
      await get().updateTask(id, { status, completedAt: null });
    }
  },

  toggleTaskComplete: async (id) => {
    const state = get();
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;

    const completing = task.status !== 'completed';
    const now = new Date();
    const nowIso = now.toISOString();

    const updatedTask: Task = {
      ...task,
      status: completing ? 'completed' : 'todo',
      completedAt: completing ? nowIso : null,
      updatedAt: nowIso,
      updatedAtMs: Date.now(),
      syncStatus: 'pending',
    };

    await localDb.tasks.put(updatedTask);
    await enqueueSync('task', updatedTask.id, 'upsert', updatedTask);

    let nextTasks = state.tasks.map((t) => (t.id === id ? updatedTask : t));
    let newXpEntries: XPTransaction[] = [];

    if (completing) {
      // Spawn next recurring instance (prevent duplicates via recurringSpawnedFor)
      if (task.recurrence !== 'none' && !task.recurringSpawnedFor) {
        const nextDue = getNextRecurringDate(
          task.deadline,
          task.recurrence,
          task.customIntervalDays
        );
        if (nextDue) {
          const spawned: Task = {
            ...task,
            id: `task_${crypto.randomUUID().slice(0, 12)}`,
            status: 'todo',
            completedAt: null,
            deadline: nextDue,
            reminderAt: null,
            reminderFired: false,
            recurringSpawnedFor: undefined,
            subtasks: task.subtasks.map((st) => ({ ...st, completed: false })),
            createdAt: nowIso,
            updatedAt: nowIso,
            updatedAtMs: Date.now(),
            syncStatus: 'pending',
          };
          updatedTask.recurringSpawnedFor = spawned.id;
          await localDb.tasks.put(updatedTask);
          await localDb.tasks.put(spawned);
          await enqueueSync('task', spawned.id, 'upsert', spawned);
          nextTasks = [spawned, ...nextTasks.map((t) => (t.id === id ? updatedTask : t))];
          get().pushToast({
            type: 'info',
            message: `Next ${task.recurrence} task scheduled`,
            detail: spawned.title,
          });
        }
      }

      // Award XP (strictly deduplicated by deterministic ledger ID)
      const baseTxId = `task_complete_${task.id}`;
      const alreadyAwarded = await localDb.xpTransactions.get(baseTxId);
      if (!alreadyAwarded) {
        const amount = XP_VALUES[task.priority];
        const tx: XPTransaction = {
          id: baseTxId,
          amount,
          reason:
            task.priority === 'high'
              ? 'task_high'
              : task.priority === 'medium'
              ? 'task_medium'
              : 'task_low',
          label: `Completed: ${task.title}`,
          referenceId: task.id,
          createdAt: nowIso,
        };
        await localDb.xpTransactions.put(tx);
        await enqueueSync('xpTransaction', tx.id, 'upsert', tx);
        newXpEntries.push(tx);
      }

      // Check daily planned bonus (all today's tasks complete, min 3)
      const todayTasks = nextTasks.filter((t) => !t.archived && isTaskDueToday(t));
      const allTodayDone =
        todayTasks.length >= 3 && todayTasks.every((t) => t.status === 'completed');
      const dailyTxId = `daily_bonus_${format(now, 'yyyy-MM-dd')}`;
      if (allTodayDone && !(await localDb.xpTransactions.get(dailyTxId))) {
        const bonusTx: XPTransaction = {
          id: dailyTxId,
          amount: XP_BONUS.DAILY_PLANNED,
          reason: 'daily_plan_bonus',
          label: 'Perfect Day Bonus — All planned tasks finished',
          referenceId: format(now, 'yyyy-MM-dd'),
          createdAt: nowIso,
        };
        await localDb.xpTransactions.put(bonusTx);
        await enqueueSync('xpTransaction', bonusTx.id, 'upsert', bonusTx);
        newXpEntries.push(bonusTx);
      }

      // Check 7-day streak bonus
      const { currentStreak } = calculateStreaks(nextTasks);
      const streakTxId = `streak7_${Math.floor(currentStreak / 7)}`;
      if (currentStreak >= 7 && currentStreak % 7 === 0 && !(await localDb.xpTransactions.get(streakTxId))) {
        const streakTx: XPTransaction = {
          id: streakTxId,
          amount: XP_BONUS.STREAK_7_DAYS,
          reason: 'streak_7_bonus',
          label: `${currentStreak}-Day Productivity Streak Bonus`,
          referenceId: `streak_${currentStreak}`,
          createdAt: nowIso,
        };
        await localDb.xpTransactions.put(streakTx);
        await enqueueSync('xpTransaction', streakTx.id, 'upsert', streakTx);
        newXpEntries.push(streakTx);
      }
    }

    const allXp = [...newXpEntries, ...state.xpTransactions];
    const unlockedNew = await evaluateAndUnlockAchievements(
      nextTasks,
      state.focusSessions,
      allXp,
      state.achievements
    );
    const nextAchievements = [...state.achievements, ...unlockedNew];
    const syncQueue = await localDb.syncQueue.toArray();

    set({
      tasks: nextTasks,
      xpTransactions: allXp,
      achievements: nextAchievements,
      syncQueue,
    });

    if (newXpEntries.length > 0) {
      const totalEarned = newXpEntries.reduce((s, tx) => s + tx.amount, 0);
      get().pushToast({
        type: 'success',
        message: `Task completed · +${totalEarned} XP`,
        detail: newXpEntries.length > 1 ? newXpEntries[1].label : task.title,
      });
    } else if (completing) {
      get().pushToast({ type: 'success', message: 'Task completed', detail: task.title });
    }

    for (const ach of unlockedNew) {
      get().pushToast({
        type: 'success',
        message: 'Achievement unlocked',
        detail: ach.id.replace(/_/g, ' '),
      });
    }
  },

  addCategory: async (name, color) => {
    const trimmed = name.trim().slice(0, 32);
    if (!trimmed) return null;
    if (get().categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      get().pushToast({ type: 'warning', message: 'Category already exists' });
      return null;
    }
    const category: Category = {
      id: `cat_${crypto.randomUUID().slice(0, 8)}`,
      name: trimmed,
      color,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };
    await localDb.categories.put(category);
    await enqueueSync('category', category.id, 'upsert', category);
    const syncQueue = await localDb.syncQueue.toArray();
    set((s) => ({ categories: [...s.categories, category], syncQueue }));
    get().pushToast({ type: 'success', message: `Category "${trimmed}" created` });
    return category;
  },

  deleteCategory: async (id) => {
    const target = get().categories.find((c) => c.id === id);
    if (!target || target.isDefault) return;
    await localDb.categories.delete(id);
    await enqueueSync('category', id, 'delete');
    const syncQueue = await localDb.syncQueue.toArray();
    set((s) => ({
      categories: s.categories.filter((c) => c.id !== id),
      syncQueue,
    }));
  },

  setTimerMode: (mode) =>
    set({
      timerMode: mode,
      timerRunning: false,
      timerEndTimeMs: null,
      timerRemainingSec: FOCUS_DURATIONS[mode] * 60,
    }),

  setTimerLinkedTask: (taskId) => set({ timerLinkedTaskId: taskId }),

  startTimer: () => {
    const { timerRemainingSec } = get();
    const safeRemaining = Math.max(1, timerRemainingSec);
    set({
      timerRunning: true,
      timerEndTimeMs: Date.now() + safeRemaining * 1000,
    });
  },

  pauseTimer: () => {
    const { timerEndTimeMs, timerRemainingSec } = get();
    const remaining = timerEndTimeMs
      ? Math.max(0, Math.round((timerEndTimeMs - Date.now()) / 1000))
      : timerRemainingSec;
    set({
      timerRunning: false,
      timerEndTimeMs: null,
      timerRemainingSec: remaining,
    });
  },

  resetTimer: () => {
    const { timerMode } = get();
    set({
      timerRunning: false,
      timerEndTimeMs: null,
      timerRemainingSec: FOCUS_DURATIONS[timerMode] * 60,
    });
  },

  tickTimer: async () => {
    const state = get();
    if (!state.timerRunning || !state.timerEndTimeMs) return;
    const remaining = Math.max(0, Math.round((state.timerEndTimeMs - Date.now()) / 1000));
    if (remaining > 0) {
      if (remaining !== state.timerRemainingSec) {
        set({ timerRemainingSec: remaining });
      }
      return;
    }

    // Timer completed!
    const completedMode = state.timerMode;
    const durationMinutes = FOCUS_DURATIONS[completedMode];
    const linkedTask = state.tasks.find((t) => t.id === state.timerLinkedTaskId) || null;
    const nowIso = new Date().toISOString();
    const session: FocusSession = {
      id: `focus_${crypto.randomUUID().slice(0, 12)}`,
      taskId: linkedTask?.id || null,
      taskTitle: linkedTask?.title || null,
      mode: completedMode,
      durationMinutes,
      completedAt: nowIso,
      ownerId: state.cloudUser?.uid,
      xpAwarded: completedMode === 'focus',
    };

    await localDb.focusSessions.put(session);
    await enqueueSync('focusSession', session.id, 'upsert', session);

    const nextSessions = [session, ...state.focusSessions];
    let nextXp = state.xpTransactions;
    if (completedMode === 'focus') {
      const tx: XPTransaction = {
        id: `focus_${session.id}`,
        amount: XP_BONUS.FOCUS_SESSION,
        reason: 'focus_session',
        label: linkedTask
          ? `Focus session: ${linkedTask.title}`
          : `Focus session completed (${durationMinutes} min)`,
        referenceId: session.id,
        createdAt: nowIso,
      };
      await localDb.xpTransactions.put(tx);
      await enqueueSync('xpTransaction', tx.id, 'upsert', tx);
      nextXp = [tx, ...state.xpTransactions];
    }

    const unlockedNew = await evaluateAndUnlockAchievements(
      state.tasks,
      nextSessions,
      nextXp,
      state.achievements
    );
    const syncQueue = await localDb.syncQueue.toArray();

    set({
      timerRunning: false,
      timerEndTimeMs: null,
      timerRemainingSec: durationMinutes * 60,
      focusSessions: nextSessions,
      xpTransactions: nextXp,
      achievements: [...state.achievements, ...unlockedNew],
      syncQueue,
    });

    if (state.settings.alarmSoundEnabled !== false) {
      playAlarmChimeOnce(0.24);
    }

    get().pushToast({
      type: 'success',
      message:
        completedMode === 'focus'
          ? `Focus session finished · +${XP_BONUS.FOCUS_SESSION} XP`
          : 'Break finished — ready to focus',
      detail: linkedTask?.title || `${durationMinutes} minutes logged`,
    });
  },

  updateSettings: async (patch) => {
    const next: AppSettings = { ...get().settings, ...patch, id: 'app_settings' };
    await localDb.settings.put(next);
    if (patch.theme) applyThemeClass(patch.theme);
    set({ settings: next });
  },

  toggleTheme: async () => {
    const nextTheme = get().settings.theme === 'dark' ? 'light' : 'dark';
    await get().updateSettings({ theme: nextTheme });
  },

  importWorkspaceData: async (tasks, categories) => {
    await localDb.tasks.bulkPut(tasks);
    if (categories.length > 0) {
      await localDb.categories.bulkPut(categories);
    }
    for (const t of tasks) {
      await enqueueSync('task', t.id, 'upsert', t);
    }
    const [allTasks, allCats, syncQueue] = await Promise.all([
      localDb.tasks.toArray(),
      localDb.categories.toArray(),
      localDb.syncQueue.toArray(),
    ]);
    set({ tasks: allTasks, categories: allCats, syncQueue });
    get().pushToast({
      type: 'success',
      message: `Imported ${tasks.length} tasks`,
    });
  },

  clearLocalWorkspace: async () => {
    await localDb.transaction(
      'rw',
      [
        localDb.tasks,
        localDb.focusSessions,
        localDb.xpTransactions,
        localDb.achievements,
        localDb.syncQueue,
      ],
      async () => {
        await localDb.tasks.clear();
        await localDb.focusSessions.clear();
        await localDb.xpTransactions.clear();
        await localDb.achievements.clear();
        await localDb.syncQueue.clear();
      }
    );
    await localDb.categories.clear();
    await localDb.categories.bulkPut(DEFAULT_CATEGORIES);
    set({
      tasks: [],
      categories: DEFAULT_CATEGORIES,
      focusSessions: [],
      xpTransactions: [],
      achievements: [],
      syncQueue: [],
    });
    get().pushToast({ type: 'info', message: 'Local workspace cleared' });
  },

  replaceFromCloud: async ({ tasks, categories, focusSessions, xpTransactions }) => {
    await localDb.transaction(
      'rw',
      [localDb.tasks, localDb.categories, localDb.focusSessions, localDb.xpTransactions],
      async () => {
        await localDb.tasks.bulkPut(tasks);
        if (categories.length > 0) await localDb.categories.bulkPut(categories);
        if (focusSessions.length > 0) await localDb.focusSessions.bulkPut(focusSessions);
        if (xpTransactions.length > 0) await localDb.xpTransactions.bulkPut(xpTransactions);
      }
    );
    const [allTasks, allCats, allSessions, allXp] = await Promise.all([
      localDb.tasks.toArray(),
      localDb.categories.toArray(),
      localDb.focusSessions.orderBy('completedAt').reverse().toArray(),
      localDb.xpTransactions.orderBy('createdAt').reverse().toArray(),
    ]);
    const unlockedNew = await evaluateAndUnlockAchievements(
      allTasks,
      allSessions,
      allXp,
      get().achievements
    );
    set({
      tasks: allTasks,
      categories: allCats.length > 0 ? allCats : DEFAULT_CATEGORIES,
      focusSessions: allSessions,
      xpTransactions: allXp,
      achievements: [...get().achievements, ...unlockedNew],
    });
  },

  refreshSyncQueue: async () => {
    const syncQueue = await localDb.syncQueue.toArray();
    set({ syncQueue });
  },
}));

async function evaluateAndUnlockAchievements(
  tasks: Task[],
  sessions: FocusSession[],
  xpTransactions: XPTransaction[],
  existing: UnlockedAchievement[]
): Promise<UnlockedAchievement[]> {
  const unlockedIds = new Set(existing.map((a) => a.id));
  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const focusCount = sessions.filter((s) => s.mode === 'focus').length;
  const { currentStreak, longestStreak } = calculateStreaks(tasks);
  const maxStreak = Math.max(currentStreak, longestStreak);
  const totalXp = xpTransactions.reduce((sum, tx) => sum + tx.amount, 0);
  const levelInfo = getLevelInfo(totalXp);
  const todayTasks = tasks.filter((t) => !t.archived && isTaskDueToday(t));
  const perfectDay = todayTasks.length >= 3 && todayTasks.every((t) => t.status === 'completed');

  const checks: Array<[string, boolean]> = [
    ['first_task', completedCount >= 1],
    ['ten_tasks', completedCount >= 10],
    ['fifty_tasks', completedCount >= 50],
    ['streak_7', maxStreak >= 7],
    ['focus_champion', focusCount >= 5],
    ['perfect_day', perfectDay],
    ['productivity_master', levelInfo.level >= 5],
  ];

  const newlyUnlocked: UnlockedAchievement[] = [];
  const nowIso = new Date().toISOString();
  for (const [id, met] of checks) {
    if (met && !unlockedIds.has(id)) {
      const rec = { id, unlockedAt: nowIso };
      await localDb.achievements.put(rec);
      newlyUnlocked.push(rec);
    }
  }
  return newlyUnlocked;
}
