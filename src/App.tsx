import { useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { onAuthStateChanged } from 'firebase/auth';
import { isToday, parseISO, subDays } from 'date-fns';
import {
  Award,
  BarChart3,
  Calendar,
  CalendarClock,
  CheckSquare,
  Columns3,
  Home,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  SunMedium,
  Timer,
  Trophy,
  User,
  WifiOff,
} from 'lucide-react';
import { useTaskFlowStore } from './store/useTaskFlowStore';
import { NavRoute } from './types';
import { BrandMark } from './components/BrandMark';
import { EASE_OUT, ROUTE_TRANSITION, SPRING_SNAPPY } from './utils/motion';
import { auth, hasFirebaseConfig, testConnection } from './firebase/config';
import {
  publishLeaderboardSummary,
  pullUserCloudWorkspace,
  resolveGoogleRedirectResult,
  syncLocalQueueToCloud,
  syncPrivateProfile,
} from './firebase/cloudService';
import { computeDashboardStats } from './utils/taskUtils';
import { sendLocalNotification, unlockAlarmAudio } from './utils/notifications';

import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { ToastContainer } from './components/ToastContainer';
import { TaskModal } from './components/TaskModal';
import { AlarmModal } from './components/AlarmModal';
import { CommandPalette } from './components/CommandPalette';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { Avatar } from './components/Avatar';

import { DashboardView } from './views/DashboardView';
import { TasksView } from './views/TasksView';
import { CalendarView } from './views/CalendarView';
import { KanbanView } from './views/KanbanView';
import { FocusView } from './views/FocusView';
import { FocusShieldView } from './views/FocusShieldView';
import { AnalyticsView } from './views/AnalyticsView';
import { LeaderboardView } from './views/LeaderboardView';
import { AchievementsView } from './views/AchievementsView';
import { ProfileView } from './views/ProfileView';
import { SettingsView } from './views/SettingsView';

const SIDEBAR_ITEMS: Array<{ id: NavRoute; label: string; icon: typeof Home }> = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'tasks', label: 'My Tasks', icon: CheckSquare },
  { id: 'today', label: 'My Day', icon: SunMedium },
  { id: 'upcoming', label: 'Upcoming', icon: CalendarClock },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'kanban', label: 'Kanban', icon: Columns3 },
  { id: 'focus', label: 'Focus Mode', icon: Timer },
  { id: 'shield', label: 'Focus Shield', icon: ShieldCheck },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { id: 'achievements', label: 'Achievements', icon: Award },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_NAV: Array<{ id: NavRoute; label: string; icon: typeof Home }> = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'leaderboard', label: 'Rank', icon: Trophy },
  { id: 'profile', label: 'Profile', icon: User },
];

function TaskFlowShell() {
  const hydrated = useTaskFlowStore((s) => s.hydrated);
  const hydrate = useTaskFlowStore((s) => s.hydrate);
  const activeRoute = useTaskFlowStore((s) => s.activeRoute);
  const setRoute = useTaskFlowStore((s) => s.setRoute);
  const isOnline = useTaskFlowStore((s) => s.isOnline);
  const setOnline = useTaskFlowStore((s) => s.setOnline);
  const settings = useTaskFlowStore((s) => s.settings);
  const toggleTheme = useTaskFlowStore((s) => s.toggleTheme);
  const setCommandPaletteOpen = useTaskFlowStore((s) => s.setCommandPaletteOpen);
  const openTaskModal = useTaskFlowStore((s) => s.openTaskModal);
  const openAiDrawer = useTaskFlowStore((s) => s.openAiDrawer);
  const tasks = useTaskFlowStore((s) => s.tasks);
  const syncQueue = useTaskFlowStore((s) => s.syncQueue);
  const cloudUser = useTaskFlowStore((s) => s.cloudUser);
  const authReady = useTaskFlowStore((s) => s.authReady);
  const setCloudUser = useTaskFlowStore((s) => s.setCloudUser);
  const replaceFromCloud = useTaskFlowStore((s) => s.replaceFromCloud);
  const refreshSyncQueue = useTaskFlowStore((s) => s.refreshSyncQueue);
  const updateSettings = useTaskFlowStore((s) => s.updateSettings);
  const timerRunning = useTaskFlowStore((s) => s.timerRunning);
  const tickTimer = useTaskFlowStore((s) => s.tickTimer);
  const markReminderFired = useTaskFlowStore((s) => s.markReminderFired);
  const triggerAlarm = useTaskFlowStore((s) => s.triggerAlarm);
  const pushToast = useTaskFlowStore((s) => s.pushToast);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      pushToast({ type: 'info', message: 'Back online — syncing queued updates' });
    };
    const onOffline = () => {
      setOnline(false);
      pushToast({ type: 'warning', message: 'Offline mode — changes are saved locally' });
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [pushToast, setOnline]);

  useEffect(() => {
    if (!hasFirebaseConfig) {
      setCloudUser(null, true);
      return;
    }
    testConnection();
    resolveGoogleRedirectResult()
      .then((user) => {
        if (user) {
          setCloudUser(
            {
              uid: user.uid,
              displayName: user.displayName || 'Eastud User',
              email: user.email || '',
              photoURL: user.photoURL || '',
            },
            true
          );
        }
      })
      .catch((err) => {
        const code =
          err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code) : '';
        const msg = err instanceof Error ? err.message : String(err || '');
        const combined = `${code} ${msg}`;
        if (
          combined.includes('popup-closed-by-user') ||
          combined.includes('cancelled-popup-request')
        ) {
          return;
        }
        console.error('Google redirect sign-in failed:', err);
        pushToast({
          type: 'error',
          message: 'Google sign-in did not complete',
          detail: code || 'Please try signing in again.',
        });
      });
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setCloudUser(null, true);
        return;
      }
      const userInfo = {
        uid: user.uid,
        displayName: user.displayName || 'Eastud User',
        email: user.email || '',
        photoURL: user.photoURL || '',
      };
      setCloudUser(userInfo, true);

      try {
        await syncLocalQueueToCloud(user.uid);
        const cloud = await pullUserCloudWorkspace(user.uid);
        if (
          cloud.tasks.length > 0 ||
          cloud.categories.length > 0 ||
          cloud.focusSessions.length > 0 ||
          cloud.xpTransactions.length > 0
        ) {
          await replaceFromCloud(cloud);
        }
        await refreshSyncQueue();
        const st = useTaskFlowStore.getState();
        if (!st.settings.username) {
          await updateSettings({ username: userInfo.displayName, photoURL: userInfo.photoURL });
        }
        await syncPrivateProfile(user.uid, {
          email: userInfo.email,
          defaultPriority: st.settings.defaultPriority,
          defaultCategory: st.settings.defaultCategory,
          notificationsEnabled: st.settings.notificationsEnabled,
          theme: st.settings.theme,
        });
        await updateSettings({ lastSyncedAt: new Date().toISOString() });
      } catch (err) {
        console.warn('Initial cloud sync deferred (local data preserved):', err);
      }
    });
    return () => unsub();
  }, [refreshSyncQueue, replaceFromCloud, setCloudUser, updateSettings]);

  useEffect(() => {
    if (!cloudUser || !isOnline || syncQueue.length === 0) return;
    const timer = window.setTimeout(async () => {
      try {
        await syncLocalQueueToCloud(cloudUser.uid);
        await refreshSyncQueue();
        const st = useTaskFlowStore.getState();
        const stats = computeDashboardStats(st.tasks, st.focusSessions, st.xpTransactions);
        const now = new Date();
        let dailyXp = 0;
        let weeklyXp = 0;
        let monthlyXp = 0;
        for (const tx of st.xpTransactions) {
          const d = parseISO(tx.createdAt);
          if (Number.isNaN(d.getTime())) continue;
          if (isToday(d)) dailyXp += tx.amount;
          if (d >= subDays(now, 7)) weeklyXp += tx.amount;
          if (d >= subDays(now, 30)) monthlyXp += tx.amount;
        }
        await publishLeaderboardSummary({
          uid: cloudUser.uid,
          username: st.settings.username || cloudUser.displayName,
          photoURL: cloudUser.photoURL || st.settings.photoURL,
          xp: stats.totalXp,
          dailyXp,
          weeklyXp,
          monthlyXp,
          completedCount: stats.completed,
          currentStreak: stats.currentStreak,
          isPublic: st.settings.isPublicLeaderboard,
        });
      } catch (err) {
        console.warn('Background sync skipped; local data safe:', err);
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [cloudUser, isOnline, refreshSyncQueue, syncQueue.length]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      tickTimer();
    }, 1000);
    return () => window.clearInterval(id);
  }, [tickTimer, timerRunning]);

  // Unlock Web Audio API on first user interaction so reminder alarms can ring immediately
  useEffect(() => {
    const unlock = () => unlockAlarmAudio();
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Exact 1-second reminder alarm watcher (+ immediate check on mount / tab refocus)
  useEffect(() => {
    if (!settings.notificationsEnabled || !cloudUser) return;
    const checkDueReminders = () => {
      const nowMs = Date.now();
      for (const task of useTaskFlowStore.getState().tasks) {
        if (
          !task.archived &&
          task.status !== 'completed' &&
          task.reminderAt &&
          !task.reminderFired
        ) {
          const rMs = Date.parse(task.reminderAt);
          if (!Number.isNaN(rMs) && rMs <= nowMs) {
            markReminderFired(task.id);
            triggerAlarm(task);
            sendLocalNotification('Eastud Alarm', task.title, task.id, true);
            pushToast({ type: 'warning', message: 'Task reminder alarm', detail: task.title });
            break; // Ring one task alarm cleanly at a time
          }
        }
      }
    };

    checkDueReminders();
    const id = window.setInterval(checkDueReminders, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkDueReminders();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [cloudUser, markReminderFired, pushToast, settings.notificationsEnabled, triggerAlarm]);

  const activeLabel = useMemo(
    () => SIDEBAR_ITEMS.find((i) => i.id === activeRoute)?.label || 'Dashboard',
    [activeRoute]
  );

  const overdueCount = useMemo(
    () =>
      tasks.filter(
        (t) =>
          !t.archived &&
          t.status !== 'completed' &&
          t.deadline &&
          new Date(t.deadline) < new Date()
      ).length,
    [tasks]
  );

  const routeOrderMap = useMemo(() => {
    const map = new Map<NavRoute, number>();
    SIDEBAR_ITEMS.forEach((item, idx) => map.set(item.id, idx));
    return map;
  }, []);

  const prevRouteRef = useRef<NavRoute>(activeRoute);
  const routeDirection = useMemo(() => {
    const prevIdx = routeOrderMap.get(prevRouteRef.current) ?? 0;
    const nextIdx = routeOrderMap.get(activeRoute) ?? 0;
    return nextIdx >= prevIdx ? 1 : -1;
  }, [activeRoute, routeOrderMap]);

  useEffect(() => {
    prevRouteRef.current = activeRoute;
  }, [activeRoute]);

  // Loading state while hydrating local DB + verifying auth session
  if (!hydrated || !authReady) {
    return (
      <div className="min-h-screen taskflow-canvas relative flex items-center justify-center p-6">
        <div aria-hidden="true" className="eastud-glass-backdrop" />
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.22, ease: EASE_OUT }}
          className="relative z-10 glass-panel border rounded-3xl px-8 py-7 flex flex-col items-center gap-3"
        >
          <BrandMark className="w-12 h-12" />
          <p className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100">
            Preparing Eastud…
          </p>
        </motion.div>
      </div>
    );
  }

  // Strict mandatory account gate — no demo or guest bypass allowed
  if (!cloudUser) {
    return (
      <>
        <AuthGate />
        <ToastContainer />
      </>
    );
  }

  return (
    <div className="min-h-screen taskflow-canvas text-[#111113] dark:text-zinc-100 flex relative overflow-x-clip">
      {/* Fixed GPU-cached studio lighting layer behind frosted glass */}
      <div aria-hidden="true" className="eastud-glass-backdrop" />

      {/* Glass Desktop Sidebar */}
      <aside className="hidden md:flex md:w-[252px] lg:w-[264px] shrink-0 flex-col glass-panel border-r sticky top-0 h-screen z-20">
        <div className="px-5 h-16 flex items-center gap-2.5 border-b border-zinc-200/50 dark:border-zinc-700/35">
          <BrandMark className="w-7 h-7" />
          <span className="font-display text-base font-bold tracking-tight text-[#111113] dark:text-zinc-100 whitespace-nowrap">
            Eastud
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                className={`relative w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-[#111113] dark:text-zinc-200'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111113] dark:hover:text-zinc-100'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sidebarActiveIndicator"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-xl bg-zinc-900/[0.06] dark:bg-white/[0.1] border border-zinc-900/[0.08] dark:border-white/[0.12]"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'tasks' && overdueCount > 0 && (
                  <span className="relative z-10 font-mono text-[11px] text-[#EF4444] tabular-nums">
                    {overdueCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-zinc-200/50 dark:border-zinc-700/35 space-y-2">
          {!isOnline && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 text-[11px] text-amber-700 dark:text-amber-300">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>Offline — saved locally</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setRoute('profile')}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/60 dark:hover:bg-white/5 transition-colors text-left cursor-pointer"
          >
            <Avatar src={cloudUser.photoURL} name={settings.username || cloudUser.displayName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#111113] dark:text-zinc-100 truncate">
                {settings.username || cloudUser.displayName}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                Synced{syncQueue.length > 0 ? ` · ${syncQueue.length} pending` : ''}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Glass Top Bar */}
        <header className="sticky top-0 z-30 h-14 md:h-16 glass-panel border-b px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark className="w-6 h-6 md:hidden" />
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={activeLabel}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14, ease: EASE_OUT }}
                className="font-display text-sm sm:text-base font-semibold text-[#111113] dark:text-zinc-100 truncate"
              >
                {activeLabel}
              </motion.span>
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Open command palette"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl glass-subtle text-xs text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-600 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden lg:inline font-mono text-[10px] text-zinc-400 ml-1">⌘K</kbd>
            </button>

            <motion.button
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => openAiDrawer('chat')}
              aria-label="Open Eastud"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl glass-subtle text-xs font-medium text-[#111113] dark:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Eastud</span>
            </motion.button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Instant Zero-Lag Directional Route Transition */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10">
          <motion.div
            key={activeRoute}
            initial={{ opacity: 0, y: routeDirection * 12, scale: 0.994 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={ROUTE_TRANSITION}
          >
            {activeRoute === 'dashboard' && <DashboardView />}
            {activeRoute === 'tasks' && <TasksView mode="all" />}
            {activeRoute === 'today' && <TasksView mode="today" />}
            {activeRoute === 'upcoming' && <TasksView mode="upcoming" />}
            {activeRoute === 'calendar' && <CalendarView />}
            {activeRoute === 'kanban' && <KanbanView />}
            {activeRoute === 'focus' && <FocusView />}
            {activeRoute === 'shield' && <FocusShieldView />}
            {activeRoute === 'analytics' && <AnalyticsView />}
            {activeRoute === 'leaderboard' && <LeaderboardView />}
            {activeRoute === 'achievements' && <AchievementsView />}
            {activeRoute === 'profile' && <ProfileView />}
            {activeRoute === 'settings' && <SettingsView />}
          </motion.div>
        </main>
      </div>

      {/* Floating Add Task Button (Mobile) */}
      <motion.button
        whileTap={{ scale: 0.92 }}
        type="button"
        onClick={() => openTaskModal(null)}
        aria-label="Add new task"
        className="md:hidden fixed bottom-18 right-4 z-40 w-12 h-12 rounded-full bg-[#111113] dark:bg-white text-white dark:text-[#111113] shadow-lg shadow-zinc-500/35 flex items-center justify-center hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer"
      >
        <Plus className="w-5 h-5" />
      </motion.button>

      {/* Mobile Glass Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 glass-panel border-t grid grid-cols-5"
      >
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setRoute(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                active
                  ? 'text-[#111113] dark:text-zinc-100'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="mobileNavActiveDot"
                  className="absolute top-0 h-0.5 w-8 rounded-full bg-[#18181B] dark:bg-zinc-200"
                />
              )}
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Global Overlays */}
      <TaskModal />
      <AlarmModal />
      <CommandPalette />
      <AiAssistantDrawer />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <TaskFlowShell />
      </ErrorBoundary>
    </MotionConfig>
  );
}
