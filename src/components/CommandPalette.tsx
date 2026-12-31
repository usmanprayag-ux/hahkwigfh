import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  BarChart3,
  Calendar,
  CalendarDays,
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
} from 'lucide-react';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { NavRoute } from '../types';
import { SPRING_MODAL } from '../utils/motion';

export function CommandPalette() {
  const open = useTaskFlowStore((s) => s.commandPaletteOpen);
  const setOpen = useTaskFlowStore((s) => s.setCommandPaletteOpen);
  const tasks = useTaskFlowStore((s) => s.tasks);
  const setRoute = useTaskFlowStore((s) => s.setRoute);
  const openTaskModal = useTaskFlowStore((s) => s.openTaskModal);
  const openAiDrawer = useTaskFlowStore((s) => s.openAiDrawer);
  const toggleTheme = useTaskFlowStore((s) => s.toggleTheme);
  const theme = useTaskFlowStore((s) => s.settings.theme);

  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useTaskFlowStore.getState().commandPaletteOpen);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const actions = useMemo(() => {
    const nav = (route: NavRoute, label: string, icon: typeof Home) => ({
      id: `nav_${route}`,
      label,
      group: 'Navigate',
      icon,
      run: () => {
        setRoute(route);
        setOpen(false);
      },
    });
    return [
      {
        id: 'act_new_task',
        label: 'Create new task',
        group: 'Quick Actions',
        icon: Plus,
        run: () => {
          setOpen(false);
          openTaskModal(null);
        },
      },
      {
        id: 'act_ai',
        label: 'Open Eastud',
        group: 'Quick Actions',
        icon: MessageSquare,
        run: () => {
          setOpen(false);
          openAiDrawer('chat');
        },
      },
      {
        id: 'act_theme',
        label: theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
        group: 'Quick Actions',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => {
          toggleTheme();
          setOpen(false);
        },
      },
      nav('dashboard', 'Dashboard', Home),
      nav('today', 'My Day', SunMedium),
      nav('upcoming', 'Upcoming', CalendarDays),
      nav('tasks', 'My Tasks', CheckSquare),
      nav('calendar', 'Calendar', Calendar),
      nav('kanban', 'Kanban Board', Columns3),
      nav('focus', 'Focus Mode', Timer),
      nav('shield', 'Focus Shield', ShieldCheck),
      nav('analytics', 'Analytics', BarChart3),
      nav('leaderboard', 'Leaderboard', Trophy),
      nav('achievements', 'Achievements', Award),
      nav('profile', 'Profile', User),
      nav('settings', 'Settings', Settings),
    ];
  }, [openAiDrawer, openTaskModal, setOpen, setRoute, theme, toggleTheme]);

  const q = query.trim().toLowerCase();
  const filteredActions = actions.filter((a) => !q || a.label.toLowerCase().includes(q));
  const matchedTasks = useMemo(() => {
    if (!q) return tasks.filter((t) => !t.archived).slice(0, 4);
    return tasks
      .filter(
        (t) =>
          !t.archived &&
          (t.title.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            t.tags.some((tag) => tag.toLowerCase().includes(q)))
      )
      .slice(0, 6);
  }, [tasks, q]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={SPRING_MODAL}
            className="relative w-full max-w-lg glass-panel border rounded-3xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-zinc-200/70 dark:border-zinc-800">
              <Search className="w-4 h-4 text-zinc-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tasks, jump to a page, or run a command..."
                className="flex-1 bg-transparent text-sm text-[#111113] dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-[11px] font-mono text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                ESC
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
              {filteredActions.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[11px] font-medium text-zinc-400">Actions & Pages</p>
                  {filteredActions.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.run}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 text-left cursor-pointer"
                      >
                        <Icon className="w-4 h-4 text-zinc-400" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {matchedTasks.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[11px] font-medium text-zinc-400">Tasks</p>
                  {matchedTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        openTaskModal(t);
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 text-left cursor-pointer"
                    >
                      <span className="truncate">{t.title}</span>
                      <span className="text-xs text-zinc-400 shrink-0">{t.category}</span>
                    </button>
                  ))}
                </div>
              )}

              {filteredActions.length === 0 && matchedTasks.length === 0 && (
                <div className="px-4 py-8 text-center text-sm text-zinc-400">
                  No matches found for &ldquo;{query}&rdquo;
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
