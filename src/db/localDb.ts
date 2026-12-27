import Dexie, { type Table } from 'dexie';
import {
  AppSettings,
  Category,
  FocusShieldConfig,
  FocusSession,
  SyncQueueItem,
  Task,
  UnlockedAchievement,
  XPTransaction,
} from '../types';
import { DEFAULT_CATEGORIES } from '../constants';

export class TaskFlowDatabase extends Dexie {
  tasks!: Table<Task, string>;
  categories!: Table<Category, string>;
  focusSessions!: Table<FocusSession, string>;
  xpTransactions!: Table<XPTransaction, string>;
  achievements!: Table<UnlockedAchievement, string>;
  syncQueue!: Table<SyncQueueItem, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('TaskFlowDB');
    this.version(1).stores({
      tasks: 'id, status, priority, category, deadline, archived, updatedAtMs, recurrenceSeriesId',
      categories: 'id, name',
      focusSessions: 'id, taskId, mode, completedAt',
      xpTransactions: 'id, reason, referenceId, createdAt',
      achievements: 'id, unlockedAt',
      syncQueue: 'id, entityType, entityId, updatedAtMs',
      settings: 'id',
    });
  }
}

export const localDb = new TaskFlowDatabase();

export const DEFAULT_FOCUS_SHIELD: FocusShieldConfig = {
  enabled: true,
  strictDuringFocusOnly: false,
  studyOnlyYouTube: true,
  excludedKeywords: ['shorts', 'reels', 'meme', 'prank', 'gaming', 'vlog', 'gossip', 'trailer'],
  studyTopics: [],
  blockedApps: [
    { id: 'app_instagram', name: 'Instagram', domain: 'instagram.com', androidPackage: 'com.instagram.android', enabled: true },
    { id: 'app_tiktok', name: 'TikTok', domain: 'tiktok.com', androidPackage: 'com.zhiliaoapp.musically', enabled: true },
    { id: 'app_twitter', name: 'X (Twitter)', domain: 'x.com', androidPackage: 'com.twitter.android', enabled: true },
    { id: 'app_facebook', name: 'Facebook', domain: 'facebook.com', androidPackage: 'com.facebook.katana', enabled: true },
    { id: 'app_reddit', name: 'Reddit', domain: 'reddit.com', androidPackage: 'com.reddit.frontpage', enabled: true },
    { id: 'app_snapchat', name: 'Snapchat', domain: 'snapchat.com', androidPackage: 'com.snapchat.android', enabled: true },
    { id: 'app_netflix', name: 'Netflix', domain: 'netflix.com', androidPackage: 'com.netflix.mediaclient', enabled: false },
  ],
};

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app_settings',
  theme: 'light',
  defaultPriority: 'medium',
  defaultCategory: 'Work',
  notificationsEnabled: true,
  alarmSoundEnabled: true,
  dailyGoalTasks: 4,
  username: '',
  bio: '',
  photoURL: '',
  isPublicLeaderboard: true,
  demoSeeded: false,
  lastSyncedAt: null,
  focusShield: DEFAULT_FOCUS_SHIELD,
};

export async function purgeLegacyDemoRecords(): Promise<void> {
  const allTasks = await localDb.tasks.toArray();
  const demoTaskIds = allTasks.filter((t) => t.id.startsWith('task_starter_')).map((t) => t.id);
  if (demoTaskIds.length > 0) {
    await localDb.tasks.bulkDelete(demoTaskIds);
    for (const id of demoTaskIds) {
      await localDb.syncQueue.delete(`task_${id}`);
    }
  }

  const allSessions = await localDb.focusSessions.toArray();
  const demoSessionIds = allSessions
    .filter((s) => s.id.startsWith('focus_starter_'))
    .map((s) => s.id);
  if (demoSessionIds.length > 0) {
    await localDb.focusSessions.bulkDelete(demoSessionIds);
  }

  const allXp = await localDb.xpTransactions.toArray();
  const demoXpIds = allXp
    .filter(
      (tx) =>
        tx.referenceId.startsWith('task_starter_') ||
        tx.referenceId.startsWith('focus_starter_')
    )
    .map((tx) => tx.id);
  if (demoXpIds.length > 0) {
    await localDb.xpTransactions.bulkDelete(demoXpIds);
  }

  const remainingTasks = await localDb.tasks.count();
  if (remainingTasks === 0) {
    await localDb.achievements.clear();
  }
}

export async function initializeLocalDatabase(): Promise<void> {
  const existingCats = await localDb.categories.toArray();
  if (existingCats.length === 0) {
    await localDb.categories.bulkPut(DEFAULT_CATEGORIES);
  } else {
    const legacyColorMap: Record<string, string> = {
      '#635BFF': '#18181B',
      '#0066CC': '#18181B',
      '#8B5CF6': '#52525B',
      '#334155': '#52525B',
      '#0284C7': '#0F766E',
      '#0EA5E9': '#0F766E',
      '#EC4899': '#0F766E',
    };
    const migrated = existingCats
      .filter((c) => legacyColorMap[c.color.toUpperCase()])
      .map((c) => ({ ...c, color: legacyColorMap[c.color.toUpperCase()] }));
    if (migrated.length > 0) {
      await localDb.categories.bulkPut(migrated);
    }
  }

  await purgeLegacyDemoRecords();

  const existingSettings = await localDb.settings.get('app_settings');
  if (!existingSettings) {
    await localDb.settings.put(DEFAULT_SETTINGS);
  } else if (existingSettings.username === 'Demo Workspace User') {
    await localDb.settings.put({
      ...existingSettings,
      username: '',
      bio: '',
      demoSeeded: false,
    });
  }
}
