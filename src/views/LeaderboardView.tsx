import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Flame,
  RefreshCw,
  Search,
  UserMinus,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import { isToday, parseISO, subDays } from 'date-fns';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { getLevelInfo } from '../constants';
import { computeDashboardStats } from '../utils/taskUtils';
import { FriendRequestDoc, FriendshipDoc, LeaderboardEntry } from '../types';
import { Avatar } from '../components/Avatar';
import {
  fetchFriendRequests,
  fetchFriendships,
  fetchGlobalLeaderboard,
  removeFriendship,
  respondToFriendRequest,
  searchPublicUsers,
  sendFriendRequest,
} from '../firebase/cloudService';

type BoardTab = 'global' | 'daily' | 'weekly' | 'monthly' | 'all_time' | 'friends';

export function LeaderboardView() {
  const cloudUser = useTaskFlowStore((s) => s.cloudUser);
  const isOnline = useTaskFlowStore((s) => s.isOnline);
  const tasks = useTaskFlowStore((s) => s.tasks);
  const focusSessions = useTaskFlowStore((s) => s.focusSessions);
  const xpTransactions = useTaskFlowStore((s) => s.xpTransactions);
  const settings = useTaskFlowStore((s) => s.settings);
  const pushToast = useTaskFlowStore((s) => s.pushToast);

  const [tab, setTab] = useState<BoardTab>('global');
  const [liveEntries, setLiveEntries] = useState<LeaderboardEntry[]>([]);
  const [incomingReqs, setIncomingReqs] = useState<FriendRequestDoc[]>([]);
  const [outgoingReqs, setOutgoingReqs] = useState<FriendRequestDoc[]>([]);
  const [friendships, setFriendships] = useState<FriendshipDoc[]>([]);
  const [loading, setLoading] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<LeaderboardEntry[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const stats = useMemo(
    () => computeDashboardStats(tasks, focusSessions, xpTransactions),
    [tasks, focusSessions, xpTransactions]
  );

  const periodXp = useMemo(() => {
    const now = new Date();
    const weekCut = subDays(now, 7);
    const monthCut = subDays(now, 30);
    let daily = 0;
    let weekly = 0;
    let monthly = 0;
    for (const tx of xpTransactions) {
      const d = parseISO(tx.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      if (isToday(d)) daily += tx.amount;
      if (d >= weekCut) weekly += tx.amount;
      if (d >= monthCut) monthly += tx.amount;
    }
    return { daily, weekly, monthly };
  }, [xpTransactions]);

  const currentUserEntry: LeaderboardEntry | null = useMemo(() => {
    if (!cloudUser) return null;
    const lvl = getLevelInfo(stats.totalXp);
    return {
      uid: cloudUser.uid,
      username: settings.username || cloudUser.displayName,
      photoURL: cloudUser.photoURL || settings.photoURL || '',
      xp: stats.totalXp,
      dailyXp: periodXp.daily,
      weeklyXp: periodXp.weekly,
      monthlyXp: periodXp.monthly,
      level: lvl.level,
      levelTitle: lvl.title,
      completedCount: stats.completed,
      currentStreak: stats.currentStreak,
      isPublic: settings.isPublicLeaderboard,
      isCurrentUser: true,
    };
  }, [cloudUser, periodXp, settings, stats]);

  const loadLiveBoard = useCallback(async () => {
    if (!cloudUser || !isOnline) return;
    setLoading(true);
    try {
      const [entries, reqs, frs] = await Promise.all([
        fetchGlobalLeaderboard(),
        fetchFriendRequests(cloudUser.uid),
        fetchFriendships(cloudUser.uid),
      ]);
      setLiveEntries(entries);
      setIncomingReqs(reqs.incoming.filter((r) => r.status === 'pending'));
      setOutgoingReqs(reqs.outgoing.filter((r) => r.status === 'pending'));
      setFriendships(frs);
    } catch (err) {
      pushToast({
        type: 'error',
        message: 'Could not refresh live leaderboard',
        detail: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoading(false);
    }
  }, [cloudUser, isOnline, pushToast]);

  useEffect(() => {
    if (cloudUser && isOnline) {
      loadLiveBoard();
    }
  }, [cloudUser, isOnline, loadLiveBoard]);

  const friendUids = useMemo(() => {
    const set = new Set<string>();
    if (!cloudUser) return set;
    for (const f of friendships) {
      for (const uid of f.memberIds) {
        if (uid !== cloudUser.uid) set.add(uid);
      }
    }
    return set;
  }, [friendships, cloudUser]);

  const rankedEntries = useMemo(() => {
    const map = new Map<string, LeaderboardEntry>();
    for (const entry of liveEntries) {
      map.set(entry.uid, { ...entry, isCurrentUser: entry.uid === cloudUser?.uid });
    }
    if (currentUserEntry && !map.has(currentUserEntry.uid)) {
      map.set(currentUserEntry.uid, currentUserEntry);
    }

    let base = Array.from(map.values());
    if (tab === 'friends') {
      base = base.filter((e) => e.isCurrentUser || friendUids.has(e.uid));
    }

    const metric = (e: LeaderboardEntry) => {
      if (tab === 'daily') return e.dailyXp ?? 0;
      if (tab === 'weekly') return e.weeklyXp ?? 0;
      if (tab === 'monthly') return e.monthlyXp ?? 0;
      return e.xp;
    };

    return base
      .map((e) => ({ ...e, displayXp: metric(e) }))
      .sort((a, b) => b.displayXp - a.displayXp);
  }, [cloudUser?.uid, currentUserEntry, friendUids, liveEntries, tab]);

  const handleSearch = async () => {
    if (!cloudUser || !isOnline || !searchTerm.trim()) return;
    setSearching(true);
    setHasSearched(false);
    try {
      const res = await searchPublicUsers(searchTerm);
      setSearchResults(res.filter((u) => u.uid !== cloudUser.uid));
      setHasSearched(true);
    } catch {
      pushToast({ type: 'error', message: 'User search failed' });
    } finally {
      setSearching(false);
    }
  };

  const handleSendFriendRequest = async (target: LeaderboardEntry) => {
    if (!cloudUser) return;
    try {
      await sendFriendRequest({
        fromUid: cloudUser.uid,
        fromName: settings.username || cloudUser.displayName,
        fromPhoto: cloudUser.photoURL || '',
        toUser: target,
      });
      pushToast({ type: 'success', message: `Friend request sent to ${target.username}` });
      await loadLiveBoard();
    } catch {
      pushToast({ type: 'error', message: 'Could not send friend request' });
    }
  };

  const handleRespond = async (req: FriendRequestDoc, accept: boolean) => {
    try {
      await respondToFriendRequest(req, accept);
      pushToast({
        type: 'success',
        message: accept ? `Connected with ${req.fromName}` : 'Request declined',
      });
      await loadLiveBoard();
    } catch {
      pushToast({ type: 'error', message: 'Action failed' });
    }
  };

  const handleRemoveFriend = async (friendshipId: string) => {
    try {
      await removeFriendship(friendshipId);
      pushToast({ type: 'info', message: 'Friend removed' });
      await loadLiveBoard();
    } catch {
      pushToast({ type: 'error', message: 'Could not remove friend' });
    }
  };

  const top3 = rankedEntries.slice(0, 3);
  const podiumOrder = [top3[1], top3[0], top3[2]];

  const TABS: Array<{ id: BoardTab; label: string }> = [
    { id: 'global', label: 'Global' },
    { id: 'daily', label: 'Daily' },
    { id: 'weekly', label: 'Weekly' },
    { id: 'monthly', label: 'Monthly' },
    { id: 'all_time', label: 'All Time' },
    { id: 'friends', label: 'Friends' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111113] dark:text-zinc-100 tracking-tight">
            Leaderboard
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Live verified rankings powered by Cloud Firestore (opted-in accounts only).
          </p>
        </div>

        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={loadLiveBoard}
          disabled={loading || !isOnline}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl glass-card glass-card-hover text-sm font-medium text-[#111113] dark:text-zinc-100 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </motion.button>
      </div>

      {!isOnline && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-xl glass-card border-amber-300/60 dark:border-amber-700/40 text-xs text-amber-800 dark:text-amber-200">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>You are offline. Live rankings and friend updates will resume when reconnected.</span>
        </div>
      )}

      {/* Segmented Tabs with layoutId pill */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl glass-subtle overflow-x-auto max-w-full">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`relative px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active ? 'text-white dark:text-[#111113]' : 'text-zinc-600 dark:text-zinc-300 hover:text-[#111113] dark:hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="leaderboardTabBg"
                  transition={{ type: 'spring', stiffness: 560, damping: 42 }}
                  className="absolute inset-0 rounded-lg bg-[#111113] dark:bg-white shadow-sm"
                />
              )}
              <span className="relative z-10">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Top 3 Animated Podium */}
      {top3.length > 0 && (
        <div className="grid grid-cols-3 gap-3 sm:gap-4 items-end max-w-3xl mx-auto pt-3">
          {podiumOrder.map((entry, idx) => {
            if (!entry) return <div key={idx} />;
            const rank = idx === 1 ? 1 : idx === 0 ? 2 : 3;
            const ringColor =
              rank === 1
                ? 'ring-2 ring-amber-400'
                : rank === 2
                ? 'ring-2 ring-zinc-300 dark:ring-zinc-500'
                : 'ring-2 ring-amber-700/70';
            const heightClass = rank === 1 ? 'py-7' : rank === 2 ? 'py-5' : 'py-4';
            const rankLabelColor =
              rank === 1
                ? 'text-amber-500'
                : rank === 2
                ? 'text-zinc-400'
                : 'text-amber-700 dark:text-amber-500';

            return (
              <motion.div
                key={entry.uid}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, delay: rank * 0.06, ease: [0.16, 1, 0.3, 1] }}
                className={`glass-card rounded-2xl px-3 sm:px-5 ${heightClass} flex flex-col items-center text-center`}
              >
                <span className={`font-mono text-xs font-semibold mb-2 ${rankLabelColor}`}>
                  #{rank}
                </span>
                <Avatar
                  src={entry.photoURL}
                  name={entry.username}
                  size={rank === 1 ? 'lg' : 'md'}
                  className={ringColor}
                />
                <p className="text-xs sm:text-sm font-semibold text-[#111113] dark:text-zinc-100 mt-2.5 truncate max-w-full">
                  {entry.username}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate max-w-full">
                  Lvl {entry.level}
                </p>
                <p className="font-mono text-sm sm:text-base font-semibold text-[#111113] dark:text-zinc-100 mt-1.5 tabular-nums">
                  {entry.displayXp.toLocaleString()} XP
                </p>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Rankings Table */}
      <div className="glass-card rounded-2xl overflow-hidden">
        {rankedEntries.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            {tab === 'friends'
              ? 'No connected friends yet. Search users below to build your friends leaderboard.'
              : 'No public leaderboard profiles found yet. Complete a task to claim the top spot.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200/60 dark:border-zinc-700/40 text-xs text-zinc-500 dark:text-zinc-400">
                <tr>
                  <th className="py-3 pl-5 pr-3 font-medium w-14">Rank</th>
                  <th className="py-3 px-3 font-medium">Member</th>
                  <th className="py-3 px-3 font-medium hidden sm:table-cell">Level</th>
                  <th className="py-3 px-3 font-medium text-right hidden sm:table-cell">Tasks</th>
                  <th className="py-3 px-3 font-medium text-right hidden md:table-cell">Streak</th>
                  <th className="py-3 pl-3 pr-5 font-medium text-right">XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/40 dark:divide-zinc-700/30">
                {rankedEntries.map((entry, idx) => (
                  <tr
                    key={entry.uid}
                    className={
                      entry.isCurrentUser
                        ? 'bg-zinc-900/[0.05] dark:bg-white/[0.08]'
                        : 'hover:bg-white/50 dark:hover:bg-white/5 transition-colors'
                    }
                  >
                    <td className="py-3 pl-5 pr-3 font-mono text-xs text-zinc-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-3">
                        <Avatar src={entry.photoURL} name={entry.username} size="sm" />
                        <p className="font-medium text-[#111113] dark:text-zinc-100 truncate">
                          {entry.username}
                          {entry.isCurrentUser && (
                            <span className="ml-1.5 text-xs font-normal text-[#111113] dark:text-zinc-100">
                              (You)
                            </span>
                          )}
                        </p>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs text-zinc-500 dark:text-zinc-400 hidden sm:table-cell">
                      Lvl {entry.level} · {entry.levelTitle}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-zinc-600 dark:text-zinc-300 text-right tabular-nums hidden sm:table-cell">
                      {entry.completedCount}
                    </td>
                    <td className="py-3 px-3 text-right hidden md:table-cell">
                      <span className="inline-flex items-center gap-1 font-mono text-xs text-zinc-600 dark:text-zinc-300 tabular-nums">
                        <Flame className="w-3.5 h-3.5 text-[#F59E0B]" />
                        {entry.currentStreak}d
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-5 font-mono text-sm font-semibold text-[#111113] dark:text-zinc-100 text-right tabular-nums">
                      {entry.displayXp.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Friend Search & Management */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100">
            Find & add friends
          </h2>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setHasSearched(false);
                }}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                placeholder="Search by username..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-zinc-200/80 dark:border-zinc-700/60 bg-white/70 dark:bg-black/25 text-[#111113] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400 dark:focus:ring-zinc-500/30"
              />
            </div>
            <button
              type="button"
              onClick={handleSearch}
              disabled={searching || !isOnline || !searchTerm.trim()}
              className="px-4 py-2 rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
            >
              {searching ? 'Searching...' : 'Search'}
            </button>
          </div>

          {hasSearched && searchResults.length === 0 && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 py-2">
              No users found matching &ldquo;{searchTerm.trim()}&rdquo;.
            </p>
          )}

          {searchResults.length > 0 && (
            <div className="space-y-2">
              {searchResults.map((u) => {
                const isFriend = friendUids.has(u.uid);
                const pending = outgoingReqs.some((r) => r.toUid === u.uid);
                return (
                  <div key={u.uid} className="flex items-center justify-between gap-3 py-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar src={u.photoURL} name={u.username} size="sm" />
                      <span className="text-sm text-[#111113] dark:text-zinc-100 truncate">
                        {u.username}
                      </span>
                    </div>
                    {isFriend ? (
                      <span className="text-xs text-[#16A34A]">Friends</span>
                    ) : pending ? (
                      <span className="text-xs text-zinc-400">Pending</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSendFriendRequest(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 hover:border-[#111113] dark:hover:border-zinc-400 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100">
            Requests & friends ({friendships.length})
          </h2>

          {incomingReqs.length > 0 && (
            <div className="space-y-2 pb-3 border-b border-zinc-200/60 dark:border-zinc-700/40">
              <p className="text-xs text-zinc-400">Incoming requests</p>
              {incomingReqs.map((req) => (
                <div key={req.id} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={req.fromPhoto} name={req.fromName} size="sm" />
                    <span className="text-sm truncate">{req.fromName}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRespond(req, true)}
                      aria-label="Accept request"
                      className="p-1.5 rounded-lg bg-[#16A34A] text-white cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRespond(req, false)}
                      aria-label="Reject request"
                      className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {friendships.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center">
              No friends connected yet. Search users to connect.
            </p>
          ) : (
            <div className="space-y-2">
              {friendships.map((f) => {
                const otherUid = f.memberIds.find((id) => id !== cloudUser?.uid) || '';
                const info = f.membersInfo?.[otherUid] || { username: 'Friend', photoURL: '' };
                return (
                  <div key={f.id} className="flex items-center justify-between gap-3 py-1">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar src={info.photoURL} name={info.username} size="sm" />
                      <span className="text-sm text-[#111113] dark:text-zinc-100 truncate">
                        {info.username}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFriend(f.id)}
                      aria-label="Remove friend"
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-[#EF4444] cursor-pointer"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
