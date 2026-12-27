import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  Calendar,
  CheckSquare,
  Columns3,
  Home,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  Timer,
  Trophy,
  User,
} from 'lucide-react';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { NavRoute } from '../types';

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
        label: 'Open Eastud AI Assistant',
        group: 'Quick Actions',
        icon: Sparkles,
        run: () => {
          setOpen(false);
          openAiDrawer('assistant');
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
      nav('tasks', 'My Tasks', CheckSquare),
      nav('calendar', 'Calendar', Calendar),
      nav('kanban', 'Kanban Board', Columns3),
      nav('focus', 'Focus Mode', Timer),
      nav('analytics', 'Analytics', BarChart3),
      nav('leaderboard', 'Leaderboard', Trophy),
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
            className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.98, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-lg glass-panel border rounded-3xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200/60 dark:border-slate-700/40">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tasks, jump to a page, or run a command..."
                className="flex-1 bg-transparent text-sm text-[#171923] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-[11px] font-mono text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                ESC
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
              {filteredActions.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[11px] font-medium text-slate-400">Actions & Pages</p>
                  {filteredActions.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.run}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 text-left cursor-pointer"
                      >
                        <Icon className="w-4 h-4 text-slate-400" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {matchedTasks.length > 0 && (
                <div>
                  <p className="px-2.5 py-1 text-[11px] font-medium text-slate-400">Tasks</p>
                  {matchedTasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        openTaskModal(t);
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80 text-left cursor-pointer"
                    >
                      <span className="truncate">{t.title}</span>
                      <span className="text-xs text-slate-400 shrink-0">{t.category}</span>
                    </button>
                  ))}
                </div>
              )}

              {filteredActions.length === 0 && matchedTasks.length === 0 && (
                <div className="px-4 py-8 text-center text-sm text-slate-400">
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
