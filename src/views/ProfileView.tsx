import { useMemo, useState } from 'react';
import { Award, CheckCircle2, Flame, LogOut, Save } from 'lucide-react';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { ACHIEVEMENTS, getLevelInfo } from '../constants';
import { computeDashboardStats } from '../utils/taskUtils';
import { Avatar } from '../components/Avatar';
import { signOutFromGoogle } from '../firebase/cloudService';

export function ProfileView() {
  const cloudUser = useTaskFlowStore((s) => s.cloudUser);
  const settings = useTaskFlowStore((s) => s.settings);
  const updateSettings = useTaskFlowStore((s) => s.updateSettings);
  const clearLocalWorkspace = useTaskFlowStore((s) => s.clearLocalWorkspace);
  const tasks = useTaskFlowStore((s) => s.tasks);
  const focusSessions = useTaskFlowStore((s) => s.focusSessions);
  const xpTransactions = useTaskFlowStore((s) => s.xpTransactions);
  const achievements = useTaskFlowStore((s) => s.achievements);
  const pushToast = useTaskFlowStore((s) => s.pushToast);

  const [username, setUsername] = useState(settings.username || cloudUser?.displayName || '');
  const [bio, setBio] = useState(settings.bio);

  const stats = useMemo(
    () => computeDashboardStats(tasks, focusSessions, xpTransactions),
    [tasks, focusSessions, xpTransactions]
  );
  const levelInfo = useMemo(() => getLevelInfo(stats.totalXp), [stats.totalXp]);

  const handleSave = async () => {
    const clean = username.trim().slice(0, 60);
    if (!clean) {
      pushToast({ type: 'warning', message: 'Username cannot be empty' });
      return;
    }
    await updateSettings({ username: clean, bio: bio.trim().slice(0, 200) });
    pushToast({ type: 'success', message: 'Profile saved' });
  };

  const handleSignOut = async () => {
    try {
      await signOutFromGoogle();
      await clearLocalWorkspace();
      pushToast({ type: 'info', message: 'Signed out' });
    } catch (err) {
      pushToast({
        type: 'error',
        message: 'Could not sign out',
        detail: err instanceof Error ? err.message : undefined,
      });
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#111113] dark:text-zinc-100 tracking-tight">
          Profile
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          Manage your public display profile, privacy settings, and account session.
        </p>
      </div>

      {/* Header Profile Card */}
      <div className="glass-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <Avatar
            src={cloudUser?.photoURL || settings.photoURL}
            name={settings.username || cloudUser?.displayName || 'User'}
            size="xl"
          />
          <div>
            <h2 className="font-display text-xl font-bold text-[#111113] dark:text-zinc-100">
              {settings.username || cloudUser?.displayName}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Verified Google account · Level {levelInfo.level} {levelInfo.title}
            </p>
            {settings.bio && (
              <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1.5 max-w-md">
                {settings.bio}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-zinc-200/80 dark:border-zinc-700/60 bg-white/50 dark:bg-white/5 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-red-50 hover:text-[#EF4444] hover:border-red-200 dark:hover:bg-red-950/30 transition-colors cursor-pointer shrink-0"
        >
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="glass-card rounded-xl p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Total XP</p>
          <p className="font-mono text-xl font-semibold text-[#111113] dark:text-zinc-100 tabular-nums mt-1">
            {stats.totalXp.toLocaleString()}
          </p>
        </div>
        <div className="glass-card rounded-xl p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" /> Completed
          </p>
          <p className="font-mono text-xl font-semibold text-[#111113] dark:text-zinc-100 tabular-nums mt-1">
            {stats.completed}
          </p>
        </div>
        <div className="glass-card rounded-xl p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-[#F59E0B]" /> Streak
          </p>
          <p className="font-mono text-xl font-semibold text-[#111113] dark:text-zinc-100 tabular-nums mt-1">
            {stats.currentStreak}d
          </p>
        </div>
        <div className="glass-card rounded-xl p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
            <Award className="w-3.5 h-3.5 text-[#52525B]" /> Badges
          </p>
          <p className="font-mono text-xl font-semibold text-[#111113] dark:text-zinc-100 tabular-nums mt-1">
            {achievements.length}/{ACHIEVEMENTS.length}
          </p>
        </div>
      </div>

      {/* Edit Profile Form */}
      <div className="glass-card rounded-2xl p-6 space-y-4">
        <h3 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100">
          Edit profile & privacy
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
              Display username
            </label>
            <input
              type="text"
              maxLength={60}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-zinc-200/80 dark:border-zinc-700/60 bg-white/70 dark:bg-black/25 text-[#111113] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:focus:ring-zinc-500/30"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1.5">
              Bio
            </label>
            <input
              type="text"
              maxLength={200}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Write a short bio..."
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-zinc-200/80 dark:border-zinc-700/60 bg-white/70 dark:bg-black/25 text-[#111113] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:focus:ring-zinc-500/30"
            />
          </div>
        </div>

        <label className="flex items-start gap-3 pt-2 cursor-pointer">
          <input
            type="checkbox"
            checked={settings.isPublicLeaderboard}
            onChange={(e) => updateSettings({ isPublicLeaderboard: e.target.checked })}
            className="mt-0.5 w-4 h-4 accent-[#111113] dark:accent-white"
          />
          <div>
            <p className="text-sm font-medium text-[#111113] dark:text-zinc-100">
              Show my profile on the public leaderboard
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Only your display username, avatar, level, XP, and streak are shared. Your email address is strictly private.
            </p>
          </div>
        </label>

        <div className="pt-2">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save profile
          </button>
        </div>
      </div>
    </div>
  );
}
