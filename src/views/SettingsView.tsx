import React, { useRef, useState } from 'react';
import {
  Bell,
  Download,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { Priority } from '../types';
import { CATEGORY_COLOR_PALETTE } from '../constants';
import { BrandMark } from '../components/BrandMark';
import { validateImportPayload } from '../utils/taskUtils';
import {
  getNotificationPermission,
  playAlarmChimeOnce,
  requestNotificationPermission,
  sendLocalNotification,
  unlockAlarmAudio,
} from '../utils/notifications';
import { syncLocalQueueToCloud } from '../firebase/cloudService';

export function SettingsView() {
  const settings = useTaskFlowStore((s) => s.settings);
  const updateSettings = useTaskFlowStore((s) => s.updateSettings);
  const tasks = useTaskFlowStore((s) => s.tasks);
  const categories = useTaskFlowStore((s) => s.categories);
  const focusSessions = useTaskFlowStore((s) => s.focusSessions);
  const xpTransactions = useTaskFlowStore((s) => s.xpTransactions);
  const syncQueue = useTaskFlowStore((s) => s.syncQueue);
  const cloudUser = useTaskFlowStore((s) => s.cloudUser);
  const isOnline = useTaskFlowStore((s) => s.isOnline);
  const addCategory = useTaskFlowStore((s) => s.addCategory);
  const deleteCategory = useTaskFlowStore((s) => s.deleteCategory);
  const importWorkspaceData = useTaskFlowStore((s) => s.importWorkspaceData);
  const clearLocalWorkspace = useTaskFlowStore((s) => s.clearLocalWorkspace);
  const refreshSyncQueue = useTaskFlowStore((s) => s.refreshSyncQueue);
  const pushToast = useTaskFlowStore((s) => s.pushToast);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [newCatName, setNewCatName] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);

  const [notifPermission, setNotifPermission] = useState(getNotificationPermission());

  const handleEnableNotifications = async () => {
    const res = await requestNotificationPermission();
    setNotifPermission(res);
    if (res === 'granted') {
      await updateSettings({ notificationsEnabled: true });
      sendLocalNotification('Eastud reminders enabled', 'You will receive alerts before task deadlines.');
      pushToast({ type: 'success', message: 'Notifications enabled' });
    } else if (res === 'denied') {
      pushToast({ type: 'warning', message: 'Notifications blocked in browser settings — using in-app reminders.' });
    } else {
      pushToast({ type: 'info', message: 'In-app reminders active' });
    }
  };

  const handleExport = () => {
    const payload = {
      app: 'Eastud',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      tasks,
      categories,
      focusSessions,
      xpTransactions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eastud-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    pushToast({ type: 'success', message: 'Backup exported as JSON' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const result = validateImportPayload(parsed);
      if (!result.valid) {
        pushToast({ type: 'error', message: 'Invalid backup file', detail: result.error });
        return;
      }
      await importWorkspaceData(result.tasks, result.categories);
    } catch {
      pushToast({ type: 'error', message: 'Could not read JSON backup file' });
    } finally {
      e.target.value = '';
    }
  };

  const handleManualSync = async () => {
    if (!cloudUser) {
      pushToast({ type: 'info', message: 'Sign in to sync your workspace.' });
      return;
    }
    if (!isOnline) {
      pushToast({ type: 'warning', message: 'You are offline — changes remain queued locally.' });
      return;
    }
    setSyncingNow(true);
    try {
      const res = await syncLocalQueueToCloud(cloudUser.uid);
      await refreshSyncQueue();
      await updateSettings({ lastSyncedAt: new Date().toISOString() });
      pushToast({
        type: res.failed > 0 ? 'warning' : 'success',
        message: `Synced ${res.synced} changes${res.failed > 0 ? ` (${res.failed} kept queued offline)` : ''}`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        message: 'Cloud sync failed',
        detail: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSyncingNow(false);
    }
  };

  const handleCreateCat = async () => {
    if (!newCatName.trim()) return;
    const color = CATEGORY_COLOR_PALETTE[categories.length % CATEGORY_COLOR_PALETTE.length];
    await addCategory(newCatName.trim(), color);
    setNewCatName('');
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#111113] dark:text-zinc-100 tracking-tight">
          Settings
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          Appearance, notifications, defaults, backup, and sync preferences.
        </p>
      </div>

      {/* Appearance & Defaults */}
      <section className="glass-card rounded-2xl p-6 space-y-5">
        <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100">
          Preferences
        </h2>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#111113] dark:text-zinc-100">Theme</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Switch between light and dark workspace surfaces.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-[#0E0E10] rounded-lg">
            <button
              type="button"
              onClick={() => updateSettings({ theme: 'light' })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                settings.theme === 'light'
                  ? 'bg-white text-[#111113] shadow-sm'
                  : 'text-zinc-500'
              }`}
            >
              <Sun className="w-3.5 h-3.5" /> Light
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ theme: 'dark' })}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                settings.theme === 'dark'
                  ? 'bg-[#27272A] text-zinc-100 shadow-sm'
                  : 'text-zinc-500'
              }`}
            >
              <Moon className="w-3.5 h-3.5" /> Dark
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-zinc-100 dark:border-zinc-800">
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
              Default priority
            </label>
            <select
              value={settings.defaultPriority}
              onChange={(e) => updateSettings({ defaultPriority: e.target.value as Priority })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
              Default category
            </label>
            <select
              value={settings.defaultCategory}
              onChange={(e) => updateSettings({ defaultCategory: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Notifications & Alarm */}
      <section className="glass-card rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Bell className="w-5 h-5 text-[#111113] dark:text-zinc-100 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100">
                Reminders & alarm sound
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Browser permission: <span className="capitalize font-medium">{notifPermission}</span>. Eastud checks reminders every second and rings a looping alarm with Snooze and Dismiss while open.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                unlockAlarmAudio();
                playAlarmChimeOnce(0.24);
                pushToast({ type: 'info', message: 'Alarm chime test played' });
              }}
              className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-[#111113] dark:text-zinc-100 hover:border-[#111113] dark:hover:border-zinc-400 cursor-pointer whitespace-nowrap"
            >
              Test alarm
            </button>
            <button
              type="button"
              onClick={handleEnableNotifications}
              className="px-3.5 py-2 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-xs font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer whitespace-nowrap"
            >
              Enable alerts
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#111113] dark:text-zinc-100">Ring alarm sound</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Play a repeating chime when a task reminder or focus timer reaches zero.
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={settings.alarmSoundEnabled !== false}
              onChange={(e) => {
                if (e.target.checked) unlockAlarmAudio();
                updateSettings({ alarmSoundEnabled: e.target.checked });
              }}
              className="sr-only peer"
            />
            <div className="w-10 h-6 bg-zinc-300 dark:bg-zinc-700 rounded-full peer-checked:bg-[#111113] dark:peer-checked:bg-white transition-colors after:content-[''] after:absolute after:top-1 after:left-1 after:bg-white dark:peer-checked:after:bg-[#111113] after:rounded-full after:w-4 after:h-4 after:transition-transform peer-checked:after:translate-x-4" />
          </label>
        </div>
      </section>

      {/* Custom Categories */}
      <section className="glass-card rounded-2xl p-6 space-y-4">
        <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100">
          Categories
        </h2>
        <div className="flex gap-2">
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleCreateCat()}
            placeholder="New custom category name..."
            className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={handleCreateCat}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </div>
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {categories.map((c) => (
            <div key={c.id} className="py-2 flex items-center justify-between text-sm">
              <span className="flex items-center gap-2.5 text-[#111113] dark:text-zinc-200">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                {c.name}
                {c.isDefault && <span className="text-[11px] text-zinc-400">Default</span>}
              </span>
              {!c.isDefault && (
                <button
                  type="button"
                  onClick={() => deleteCategory(c.id)}
                  className="text-zinc-400 hover:text-[#EF4444] p-1 cursor-pointer"
                  aria-label={`Delete ${c.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Cloud Sync & Data Backup */}
      <section className="glass-card rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100">
              Data, sync & backup
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {syncQueue.length} pending sync item{syncQueue.length === 1 ? '' : 's'}
              {settings.lastSyncedAt ? ` · Last synced ${new Date(settings.lastSyncedAt).toLocaleString()}` : ''}
            </p>
          </div>
          {cloudUser && isOnline && (
            <button
              type="button"
              onClick={handleManualSync}
              disabled={syncingNow}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
              Sync now
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-[#111113] dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-sm font-medium text-[#111113] dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-[#EF4444] hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer ml-auto"
            >
              <Trash2 className="w-4 h-4" />
              Clear local data
            </button>
          ) : (
            <div className="flex items-center gap-2 ml-auto">
              <span className="text-xs text-[#EF4444] font-medium">Clear everything locally?</span>
              <button
                type="button"
                onClick={async () => {
                  await clearLocalWorkspace();
                  setConfirmClear(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#EF4444] text-white text-xs font-medium cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2.5 py-1.5 text-xs text-zinc-500 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>

      {/* About */}
      <section className="glass-card rounded-2xl p-6 flex items-start gap-4">
        <BrandMark className="w-12 h-12" />
        <div>
          <h2 className="font-display text-base font-bold text-[#111113] dark:text-zinc-100">
            Eastud
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
            Version 1.0.0 · Plan Smart. Work Better. Achieve More.
          </p>
          <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-2">
            Developed for the Suloro Development Team Technical Assignment. Built offline-first with Dexie.js, Zustand, React, Tailwind CSS, Recharts, Framer Motion, Firebase, Eastud server-side coaching, and Capacitor Android configuration.
          </p>
        </div>
      </section>
    </div>
  );
}
