import { AchievementDefinition, Category, Priority } from '../types';

export const APP_ICON_URL = '/src/assets/images/taskflow_mono_icon_1798377712717.jpg';
export const SPLASH_BANNER_URL = '/src/assets/images/taskflow_splash_banner_1798374724831.jpg';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_work', name: 'Work', color: '#18181B', isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_personal', name: 'Personal', color: '#52525B', isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_study', name: 'Study', color: '#0F766E', isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_health', name: 'Health', color: '#15803D', isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_shopping', name: 'Shopping', color: '#B45309', isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_other', name: 'Other', color: '#71717A', isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
];

export const CATEGORY_COLOR_PALETTE = [
  '#18181B',
  '#52525B',
  '#0F766E',
  '#15803D',
  '#B45309',
  '#DC2626',
  '#71717A',
  '#3F3F46',
];

export const XP_VALUES: Record<Priority, number> = {
  low: 10,
  medium: 20,
  high: 30,
};

export const XP_BONUS = {
  DAILY_PLANNED: 50,
  FOCUS_SESSION: 15,
  STREAK_7_DAYS: 100,
};

export interface LevelInfo {
  level: number;
  title: string;
  minXp: number;
  maxXp: number | null;
}

export const LEVELS: LevelInfo[] = [
  { level: 1, title: 'Beginner', minXp: 0, maxXp: 150 },
  { level: 2, title: 'Explorer', minXp: 150, maxXp: 400 },
  { level: 3, title: 'Achiever', minXp: 400, maxXp: 850 },
  { level: 4, title: 'Pro', minXp: 850, maxXp: 1500 },
  { level: 5, title: 'Productivity Master', minXp: 1500, maxXp: 2500 },
  { level: 6, title: 'Elite Performer', minXp: 2500, maxXp: null },
];

export function getLevelInfo(xp: number): {
  level: number;
  title: string;
  currentMinXp: number;
  nextLevelXp: number | null;
  progressPercent: number;
  xpToNext: number;
} {
  let active = LEVELS[0];
  for (const lvl of LEVELS) {
    if (xp >= lvl.minXp) active = lvl;
  }
  if (active.maxXp === null) {
    return {
      level: active.level,
      title: active.title,
      currentMinXp: active.minXp,
      nextLevelXp: null,
      progressPercent: 100,
      xpToNext: 0,
    };
  }
  const span = active.maxXp - active.minXp;
  const gained = Math.max(0, xp - active.minXp);
  return {
    level: active.level,
    title: active.title,
    currentMinXp: active.minXp,
    nextLevelXp: active.maxXp,
    progressPercent: Math.min(100, Math.round((gained / span) * 100)),
    xpToNext: Math.max(0, active.maxXp - xp),
  };
}

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first_task',
    title: 'First Task',
    description: 'Complete your very first task in Eastud.',
    target: 1,
    category: 'tasks',
    xpHint: 10,
  },
  {
    id: 'ten_tasks',
    title: 'Momentum Builder',
    description: 'Complete 10 tasks across any category.',
    target: 10,
    category: 'tasks',
    xpHint: 20,
  },
  {
    id: 'fifty_tasks',
    title: 'Complete 50 Tasks',
    description: 'Finish 50 tasks to prove consistent execution.',
    target: 50,
    category: 'tasks',
    xpHint: 30,
  },
  {
    id: 'streak_7',
    title: 'Seven-Day Streak',
    description: 'Complete at least one task for 7 consecutive days.',
    target: 7,
    category: 'streak',
    xpHint: 100,
  },
  {
    id: 'focus_champion',
    title: 'Focus Champion',
    description: 'Finish 5 deep focus timer sessions.',
    target: 5,
    category: 'focus',
    xpHint: 15,
  },
  {
    id: 'perfect_day',
    title: 'Perfect Day',
    description: 'Complete every task scheduled for today (minimum 3).',
    target: 3,
    category: 'mastery',
    xpHint: 50,
  },
  {
    id: 'productivity_master',
    title: 'Productivity Master',
    description: 'Reach Level 5 (1,500 XP) through tasks and focus.',
    target: 1500,
    category: 'mastery',
    xpHint: 100,
  },
];

export const PRIORITY_ORDER: Record<Priority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const STATUS_LABEL: Record<'todo' | 'in_progress' | 'completed', string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  completed: 'Completed',
};
