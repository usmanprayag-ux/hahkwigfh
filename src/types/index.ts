export type Priority = 'low' | 'medium' | 'high';
export type TaskStatus = 'todo' | 'in_progress' | 'completed';
export type RecurrenceFrequency = 'none' | 'daily' | 'weekly' | 'monthly' | 'custom';

export type NavRoute =
  | 'dashboard'
  | 'tasks'
  | 'today'
  | 'upcoming'
  | 'calendar'
  | 'kanban'
  | 'focus'
  | 'shield'
  | 'analytics'
  | 'leaderboard'
  | 'achievements'
  | 'profile'
  | 'settings';

export type TaskFilter =
  | 'all'
  | 'pending'
  | 'completed'
  | 'today'
  | 'upcoming'
  | 'overdue'
  | 'high'
  | 'medium'
  | 'low'
  | 'archived';

export type TaskSort = 'deadline' | 'priority' | 'createdAt' | 'updatedAt';

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  status: TaskStatus;
  category: string;
  tags: string[];
  deadline: string | null; // ISO string or null
  reminderAt: string | null; // ISO string or null
  reminderFired?: boolean;
  estimatedMinutes: number;
  subtasks: Subtask[];
  recurrence: RecurrenceFrequency;
  customIntervalDays?: number;
  recurrenceSeriesId?: string;
  recurringSpawnedFor?: string;
  scheduledStart?: string | null; // ISO string for Smart Planner time block
  archived: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  updatedAtMs: number;
  ownerId?: string;
  syncStatus?: 'synced' | 'pending' | 'error';
}

export interface Category {
  id: string;
  name: string;
  color: string;
  isDefault?: boolean;
  createdAt: string;
}

export type FocusModeType = 'focus' | 'short_break' | 'long_break';

export interface FocusSession {
  id: string;
  taskId: string | null;
  taskTitle: string | null;
  mode: FocusModeType;
  durationMinutes: number;
  completedAt: string;
  ownerId?: string;
  xpAwarded: boolean;
}

export type XPTransactionReason =
  | 'task_low'
  | 'task_medium'
  | 'task_high'
  | 'daily_plan_bonus'
  | 'focus_session'
  | 'streak_7_bonus';

export interface XPTransaction {
  id: string; // Deterministic ID prevents duplicate awards
  amount: number;
  reason: XPTransactionReason;
  label: string;
  referenceId: string;
  createdAt: string;
}

export interface UnlockedAchievement {
  id: string;
  unlockedAt: string;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  target: number;
  category: 'tasks' | 'streak' | 'focus' | 'mastery';
  xpHint: number;
}

export interface SyncQueueItem {
  id: string; // `${entityType}_${entityId}`
  entityType: 'task' | 'category' | 'focusSession' | 'xpTransaction';
  entityId: string;
  action: 'upsert' | 'delete';
  payload?: unknown;
  attempts: number;
  lastError?: string;
  updatedAtMs: number;
}

export interface BlockedAppItem {
  id: string;
  name: string;
  domain: string;
  androidPackage: string;
  enabled: boolean;
}

export interface FocusShieldConfig {
  enabled: boolean;
  strictDuringFocusOnly: boolean;
  studyOnlyYouTube: boolean;
  excludedKeywords: string[];
  studyTopics: string[];
  blockedApps: BlockedAppItem[];
}

export interface AppSettings {
  id: 'app_settings';
  theme: 'light' | 'dark';
  defaultPriority: Priority;
  defaultCategory: string;
  notificationsEnabled: boolean;
  alarmSoundEnabled?: boolean;
  dailyGoalTasks: number;
  username: string;
  bio: string;
  photoURL: string;
  isPublicLeaderboard: boolean;
  demoSeeded: boolean;
  lastSyncedAt: string | null;
  focusShield?: FocusShieldConfig;
}

export interface LeaderboardEntry {
  uid: string;
  username: string;
  photoURL: string;
  xp: number;
  dailyXp?: number;
  weeklyXp?: number;
  monthlyXp?: number;
  level: number;
  levelTitle: string;
  completedCount: number;
  currentStreak: number;
  isPublic: boolean;
  isDemo?: boolean;
  isCurrentUser?: boolean;
  updatedAt?: string;
}

export interface FriendRequestDoc {
  id: string;
  fromUid: string;
  fromName: string;
  fromPhoto: string;
  toUid: string;
  toName: string;
  toPhoto: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface FriendshipDoc {
  id: string;
  memberIds: string[];
  membersInfo: Record<string, { username: string; photoURL: string }>;
  createdAt: string;
}

export interface AIProposedTask {
  tempId: string;
  title: string;
  description: string;
  priority: Priority;
  category: string;
  suggestedDeadline: string | null;
  estimatedMinutes: number;
  subtasks: string[];
  tags: string[];
  selected: boolean;
}

export interface SmartPlanBlock {
  taskId: string;
  taskTitle: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  priority: Priority;
  reason: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
  detail?: string;
}
