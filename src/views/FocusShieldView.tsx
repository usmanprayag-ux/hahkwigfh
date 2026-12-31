import { useMemo, useState } from 'react';
import {
  Ban,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  Info,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { DEFAULT_FOCUS_SHIELD } from '../db/localDb';
import { BlockedAppItem, FocusShieldConfig } from '../types';

function buildStudyYouTubeUrl(query: string, excludedKeywords: string[]): string {
  const exclusions = excludedKeywords
    .map((k) => k.trim().replace(/\s+/g, ''))
    .filter(Boolean)
    .slice(0, 8)
    .map((k) => `-${k}`)
    .join(' ');
  const fullQuery = `${query.trim()} tutorial OR lecture OR course ${exclusions}`.trim();
  // sp=EgIQAQ== filters results to Videos only (excludes Shorts shelf where supported)
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(fullQuery)}&sp=EgIQAQ%253D%253D`;
}

const DISTRACTION_ALIASES = [
  'instagram',
  'insta',
  'tiktok',
  'facebook',
  'twitter',
  'reddit',
  'snapchat',
  'netflix',
  'twitch',
  'discord',
  'pinterest',
  'whatsapp',
  'reels',
  'shorts',
  'meme',
  'memes',
  'prank',
  'pranks',
  'gaming',
  'pubg',
  'bgmi',
  'free fire',
  'fortnite',
  'valorant',
  'minecraft',
  'gta',
  'movie',
  'movies',
  'comedy',
  'funny',
  'roast',
  'gossip',
  'celebrity',
  'vlog',
  'trailer',
  'songs',
  'music video',
  'anime',
  'cartoon',
  'ipl',
  'fifa',
];

function findBlockedMatch(
  rawQuery: string,
  shield: FocusShieldConfig
): { label: string; reason: string } | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;

  // Check enabled blocked apps and domains
  for (const app of shield.blockedApps) {
    if (!app.enabled) continue;
    const nameLower = app.name.toLowerCase();
    const baseDomain = app.domain.toLowerCase().replace(/^www\./, '').split('.')[0];
    if (
      q.includes(nameLower) ||
      q.includes(app.domain.toLowerCase()) ||
      (baseDomain.length >= 3 && q.includes(baseDomain))
    ) {
      return {
        label: app.name,
        reason: `${app.name} is blocked by your Focus Shield list.`,
      };
    }
  }

  // Short social aliases
  if (/\b(ig|fb|snap|yt shorts)\b/.test(q)) {
    return {
      label: q,
      reason: 'Social media and short-form video searches are blocked in Focus Shield.',
    };
  }

  // Check custom excluded keywords
  for (const kw of shield.excludedKeywords) {
    const cleanKw = kw.trim().toLowerCase();
    if (!cleanKw) continue;
    if (q.includes(cleanKw)) {
      return {
        label: cleanKw,
        reason: `"${cleanKw}" is in your excluded distraction keywords.`,
      };
    }
  }

  // Check built-in distraction/entertainment list when Study-Only YouTube is ON
  if (shield.studyOnlyYouTube) {
    for (const term of DISTRACTION_ALIASES) {
      if (term.includes(' ') ? q.includes(term) : new RegExp(`\\b${term}\\b`).test(q)) {
        return {
          label: term,
          reason: `"${term}" looks non-study related and is blocked while Study-Only mode is active.`,
        };
      }
    }
  }

  return null;
}

export function FocusShieldView() {
  const tasks = useTaskFlowStore((s) => s.tasks);
  const settings = useTaskFlowStore((s) => s.settings);
  const timerRunning = useTaskFlowStore((s) => s.timerRunning);
  const updateSettings = useTaskFlowStore((s) => s.updateSettings);
  const pushToast = useTaskFlowStore((s) => s.pushToast);
  const setRoute = useTaskFlowStore((s) => s.setRoute);

  const shield: FocusShieldConfig = settings.focusShield || DEFAULT_FOCUS_SHIELD;

  const [newAppName, setNewAppName] = useState('');
  const [newAppDomain, setNewAppDomain] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newKeyword, setNewKeyword] = useState('');
  const [studyQuery, setStudyQuery] = useState('');
  const [interceptedApp, setInterceptedApp] = useState<BlockedAppItem | null>(null);
  const [copiedHosts, setCopiedHosts] = useState(false);

  const isEnforcingNow =
    shield.enabled && (!shield.strictDuringFocusOnly || timerRunning);

  const saveShield = async (next: FocusShieldConfig) => {
    await updateSettings({ focusShield: next });
  };

  // Derive real study topics automatically from the user's active incomplete tasks
  const activeTaskTopics = useMemo(() => {
    const active = tasks.filter((t) => !t.archived && t.status !== 'completed');
    const items: Array<{ id: string; label: string; category: string }> = [];
    const seen = new Set<string>();
    for (const t of active) {
      const clean = t.title.trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        items.push({ id: t.id, label: clean, category: t.category });
      }
      if (items.length >= 6) break;
    }
    return items;
  }, [tasks]);

  const handleToggleApp = (id: string) => {
    saveShield({
      ...shield,
      blockedApps: shield.blockedApps.map((a) =>
        a.id === id ? { ...a, enabled: !a.enabled } : a
      ),
    });
  };

  const handleAddApp = () => {
    const name = newAppName.trim();
    const domain = newAppDomain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0];
    if (!name || !domain) {
      pushToast({ type: 'warning', message: 'Enter both app name and website domain.' });
      return;
    }
    if (shield.blockedApps.some((a) => a.domain === domain)) {
      pushToast({ type: 'info', message: `${domain} is already in your block list.` });
      return;
    }
    const created: BlockedAppItem = {
      id: `app_${crypto.randomUUID().slice(0, 8)}`,
      name: name.slice(0, 32),
      domain,
      androidPackage: `custom.${domain.replace(/[^a-z0-9]/g, '')}`,
      enabled: true,
    };
    saveShield({ ...shield, blockedApps: [created, ...shield.blockedApps] });
    setNewAppName('');
    setNewAppDomain('');
    pushToast({ type: 'success', message: `${name} added to Focus Shield` });
  };

  const handleDeleteApp = (id: string) => {
    saveShield({
      ...shield,
      blockedApps: shield.blockedApps.filter((a) => a.id !== id),
    });
  };

  const handleAddTopic = () => {
    const clean = newTopic.trim().slice(0, 60);
    if (!clean) return;
    if (shield.studyTopics.some((t) => t.toLowerCase() === clean.toLowerCase())) return;
    saveShield({ ...shield, studyTopics: [...shield.studyTopics, clean] });
    setNewTopic('');
  };

  const handleAddKeyword = () => {
    const clean = newKeyword.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!clean) return;
    if (shield.excludedKeywords.includes(clean)) return;
    saveShield({ ...shield, excludedKeywords: [...shield.excludedKeywords, clean] });
    setNewKeyword('');
  };

  const handleCopyHosts = async () => {
    const active = shield.blockedApps.filter((a) => a.enabled);
    const lines = [
      '# Eastud Focus Shield blocklist',
      ...active.flatMap((a) => [`0.0.0.0 ${a.domain}`, `0.0.0.0 www.${a.domain}`]),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(lines);
      setCopiedHosts(true);
      pushToast({ type: 'success', message: 'Hosts blocklist copied to clipboard' });
      window.setTimeout(() => setCopiedHosts(false), 2000);
    } catch {
      pushToast({ type: 'error', message: 'Unable to copy automatically — please use JSON export.' });
    }
  };

  const handleExportPolicy = () => {
    const activeApps = shield.blockedApps.filter((a) => a.enabled);
    const policy = {
      app: 'Eastud Focus Shield',
      version: '1.0.0',
      generatedAt: new Date().toISOString(),
      strictDuringFocusOnly: shield.strictDuringFocusOnly,
      androidEnforcement: {
        requiredPermissions: ['PACKAGE_USAGE_STATS', 'BIND_ACCESSIBILITY_SERVICE'],
        blockedPackages: activeApps.map((a) => a.androidPackage),
      },
      browserEnforcement: {
        blockedDomains: activeApps.map((a) => a.domain),
        youtubeStudyFilter: {
          enabled: shield.studyOnlyYouTube,
          allowedTopics: [
            ...activeTaskTopics.map((t) => t.label),
            ...shield.studyTopics,
          ],
          excludedKeywords: shield.excludedKeywords,
        },
      },
    };
    const blob = new Blob([JSON.stringify(policy, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'eastud-focus-shield-policy.json';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    pushToast({ type: 'success', message: 'Focus Shield policy exported' });
  };

  const handleDownloadChromeExtension = () => {
    const activeApps = shield.blockedApps.filter((a) => a.enabled);
    const rules = activeApps.map((app, index) => ({
      id: index + 1,
      priority: 1,
      action: { type: 'block' },
      condition: {
        urlFilter: `||${app.domain}`,
        resourceTypes: ['main_frame'],
      },
    }));

    if (shield.studyOnlyYouTube) {
      rules.push({
        id: rules.length + 1,
        priority: 1,
        action: { type: 'block' },
        condition: {
          urlFilter: '||youtube.com/shorts',
          resourceTypes: ['main_frame'],
        },
      });
    }

    const manifest = {
      manifest_version: 3,
      name: 'Eastud Focus Shield',
      version: '1.0.0',
      description: 'Blocks distracting websites and YouTube Shorts exported from Eastud.',
      permissions: ['declarativeNetRequest'],
      declarative_net_request: {
        rule_resources: [
          {
            id: 'eastud_rules',
            enabled: true,
            path: 'rules.json',
          },
        ],
      },
    };

    const downloadFile = (filename: string, data: unknown) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    downloadFile('manifest.json', manifest);
    window.setTimeout(() => downloadFile('rules.json', rules), 250);
    pushToast({
      type: 'success',
      message: 'Chrome blocker files downloaded',
      detail: 'Put manifest.json & rules.json in one folder, then load unpacked in chrome://extensions',
    });
  };

  const liveBlockedMatch = useMemo(() => {
    if (!isEnforcingNow && !shield.studyOnlyYouTube) return null;
    return findBlockedMatch(studyQuery, shield);
  }, [isEnforcingNow, shield, studyQuery]);

  const handleOpenStudySearch = (query: string) => {
    const clean = query.trim();
    if (!clean) return;

    if (isEnforcingNow || shield.studyOnlyYouTube) {
      const blocked = findBlockedMatch(clean, shield);
      if (blocked) {
        setInterceptedApp({
          id: 'blocked_query',
          name: blocked.label,
          domain: blocked.reason,
          androidPackage: '',
          enabled: true,
        });
        setStudyQuery('');
        pushToast({
          type: 'warning',
          message: `Blocked: "${blocked.label}"`,
          detail: 'Only study and task-related searches are allowed.',
        });
        return;
      }
    }

    const url = shield.studyOnlyYouTube
      ? buildStudyYouTubeUrl(clean, shield.excludedKeywords)
      : `https://www.youtube.com/results?search_query=${encodeURIComponent(clean)}`;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  };

  const enabledCount = shield.blockedApps.filter((a) => a.enabled).length;

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#111113] dark:text-zinc-100 tracking-tight">
            Focus Shield
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
            Block distracting apps and keep YouTube searches locked to your active tasks and study topics.
          </p>
        </div>

        <label className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl glass-card cursor-pointer select-none shrink-0">
          {isEnforcingNow ? (
            <ShieldCheck className="w-4 h-4 text-[#15803D]" />
          ) : (
            <Shield className="w-4 h-4 text-zinc-400" />
          )}
          <span className="text-sm font-medium text-[#111113] dark:text-zinc-100">
            {shield.enabled ? 'Shield On' : 'Shield Off'}
          </span>
          <input
            type="checkbox"
            checked={shield.enabled}
            onChange={(e) => saveShield({ ...shield, enabled: e.target.checked })}
            className="w-4 h-4 accent-[#111113] dark:accent-white"
          />
        </label>
      </div>

      {/* Honest Platform Capability Banner */}
      <div className="glass-card rounded-xl px-4 py-3.5 flex items-start gap-3">
        <Info className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
        <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
          Inside a web browser, Eastud enforces focus checks, filters YouTube study searches directly from your tasks, and exports ready-to-use rules. To physically block native apps like Instagram on your phone or rewrite the official YouTube app feed, apply the exported policy below in your Android Studio Capacitor build (using Android UsageStats / Accessibility) or a desktop hosts/browser blocker.
        </p>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: App & Website Blocker */}
        <section className="lg:col-span-6 glass-card rounded-2xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#111113] dark:text-zinc-100">
                Blocked Apps & Sites
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                {enabledCount} of {shield.blockedApps.length} blocked
                {shield.strictDuringFocusOnly ? ' · active during Focus Timer' : ' · always active'}
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={shield.strictDuringFocusOnly}
                onChange={(e) =>
                  saveShield({ ...shield, strictDuringFocusOnly: e.target.checked })
                }
                className="w-3.5 h-3.5 accent-[#111113] dark:accent-white"
              />
              Timer only
            </label>
          </div>

          {/* Add Custom App/Domain */}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newAppName}
              onChange={(e) => setNewAppName(e.target.value)}
              placeholder="App name (e.g., Threads)"
              className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100"
            />
            <input
              type="text"
              value={newAppDomain}
              onChange={(e) => setNewAppDomain(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddApp()}
              placeholder="threads.net"
              className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={handleAddApp}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium hover:opacity-90 cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </div>

          {/* App List */}
          <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800 border-y border-zinc-200/80 dark:border-zinc-800">
            {shield.blockedApps.map((app) => (
              <div
                key={app.id}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleApp(app.id)}
                    aria-label={`Toggle block for ${app.name}`}
                    className={`w-9 h-5 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                      app.enabled
                        ? 'bg-[#111113] dark:bg-white'
                        : 'bg-zinc-200 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-4 h-4 rounded-full transition-transform ${
                        app.enabled
                          ? 'translate-x-4 bg-white dark:bg-[#111113]'
                          : 'translate-x-0.5 bg-white dark:bg-zinc-300'
                      }`}
                    />
                  </button>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111113] dark:text-zinc-100 truncate">
                      {app.name}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      {app.domain}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {app.enabled && isEnforcingNow && (
                    <button
                      type="button"
                      onClick={() => setInterceptedApp(app)}
                      className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
                    >
                      Test block
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteApp(app.id)}
                    aria-label={`Remove ${app.name}`}
                    className="p-1.5 rounded-md text-zinc-400 hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Export Real Enforcement Files */}
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadChromeExtension}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-xs font-medium hover:opacity-90 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Chrome blocker
              </button>
              <button
                type="button"
                onClick={handleCopyHosts}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-[#111113] dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {copiedHosts ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedHosts ? 'Copied hosts list' : 'Copy hosts blocklist'}
              </button>
              <button
                type="button"
                onClick={handleExportPolicy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-[#111113] dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Policy JSON
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              To actually block Instagram on Chrome/Edge: place <span className="font-mono">manifest.json</span> and <span className="font-mono">rules.json</span> in a folder, open <span className="font-mono">chrome://extensions</span>, enable Developer mode, and click <strong>Load unpacked</strong>.
            </p>
          </div>
        </section>

        {/* Right: Study-Only YouTube Feed Filter */}
        <section className="lg:col-span-6 glass-card rounded-2xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#111113] dark:text-zinc-100">
                Study-Only YouTube Filter
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Launches YouTube filtered strictly to your tasks and study topics without Shorts or entertainment keywords.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={shield.studyOnlyYouTube}
                onChange={(e) =>
                  saveShield({ ...shield, studyOnlyYouTube: e.target.checked })
                }
                className="w-3.5 h-3.5 accent-[#111113] dark:accent-white"
              />
              Filter ON
            </label>
          </div>

          {/* Instant Filtered Study Search */}
          <div className="space-y-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleOpenStudySearch(studyQuery);
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={studyQuery}
                  onChange={(e) => setStudyQuery(e.target.value)}
                  placeholder="Search study topic on YouTube (e.g., Linear Algebra)..."
                  className={`w-full pl-9 pr-3 py-2 text-sm rounded-lg border bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100 ${
                    liveBlockedMatch
                      ? 'border-[#DC2626] focus:outline-none focus:ring-2 focus:ring-[#DC2626]/30'
                      : 'border-zinc-200 dark:border-zinc-700'
                  }`}
                />
              </div>
              <button
                type="submit"
                disabled={!studyQuery.trim()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer shrink-0 disabled:opacity-45 ${
                  liveBlockedMatch
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-[#111113] dark:bg-white text-white dark:text-[#111113] hover:opacity-90'
                }`}
              >
                {liveBlockedMatch ? (
                  <>
                    <Ban className="w-3.5 h-3.5" />
                    Blocked
                  </>
                ) : (
                  <>
                    Open
                    <ExternalLink className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>
            {liveBlockedMatch && (
              <p className="text-xs text-[#DC2626] font-medium">
                {liveBlockedMatch.reason}
              </p>
            )}
          </div>

          {/* Task-Matched Study Feed */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              From Your Active Tasks
            </p>
            {activeTaskTopics.length === 0 ? (
              <div className="rounded-xl bg-zinc-50 dark:bg-[#0E0E10] border border-zinc-200/80 dark:border-zinc-800 px-4 py-4 flex items-center justify-between gap-3">
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Add tasks to generate task-specific study links automatically.
                </p>
                <button
                  type="button"
                  onClick={() => setRoute('tasks')}
                  className="text-xs font-semibold text-[#111113] dark:text-white underline cursor-pointer shrink-0"
                >
                  Go to tasks
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2">
                {activeTaskTopics.map((topic) => (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => handleOpenStudySearch(topic.label)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0E0E10] hover:border-zinc-400 dark:hover:border-zinc-600 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <BookOpen className="w-4 h-4 text-zinc-600 dark:text-zinc-400 shrink-0" />
                      <span className="text-sm font-medium text-[#111113] dark:text-zinc-100 truncate">
                        {topic.label}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 shrink-0">
                      Study feed
                      <ExternalLink className="w-3 h-3" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Custom Allowed Study Topics */}
          <div className="space-y-2.5 pt-2 border-t border-zinc-200/80 dark:border-zinc-800">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Custom Study Topics
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddTopic()}
                placeholder="e.g., Data Structures, Organic Chemistry..."
                className="flex-1 min-w-0 px-3 py-1.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={handleAddTopic}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-[#111113] dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Add
              </button>
            </div>
            {shield.studyTopics.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {shield.studyTopics.map((topic) => (
                  <span
                    key={topic}
                    className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-xs font-medium text-[#111113] dark:text-zinc-100"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenStudySearch(topic)}
                      className="hover:underline cursor-pointer"
                    >
                      {topic}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${topic}`}
                      onClick={() =>
                        saveShield({
                          ...shield,
                          studyTopics: shield.studyTopics.filter((t) => t !== topic),
                        })
                      }
                      className="p-0.5 text-zinc-400 hover:text-[#DC2626] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Excluded Distraction Keywords */}
          <div className="space-y-2.5 pt-2 border-t border-zinc-200/80 dark:border-zinc-800">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Auto-Excluded Distractions
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddKeyword()}
                placeholder="Block keyword (e.g., comedy, cricket)"
                className="flex-1 min-w-0 px-3 py-1.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E0E10] text-[#111113] dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={handleAddKeyword}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-[#111113] dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Exclude
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {shield.excludedKeywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-300"
                >
                  -{kw}
                  <button
                    type="button"
                    aria-label={`Remove excluded keyword ${kw}`}
                    onClick={() =>
                      saveShield({
                        ...shield,
                        excludedKeywords: shield.excludedKeywords.filter((k) => k !== kw),
                      })
                    }
                    className="p-0.5 text-zinc-400 hover:text-[#DC2626] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Intercept Modal when testing a blocked app */}
      {interceptedApp && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/50"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#141416] border border-zinc-200 dark:border-zinc-800 p-6 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-2xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] flex items-center justify-center mx-auto">
              {shield.strictDuringFocusOnly && !timerRunning ? (
                <ShieldAlert className="w-6 h-6" />
              ) : (
                <Ban className="w-6 h-6" />
              )}
            </div>
            <h3 className="font-display text-lg font-bold text-[#111113] dark:text-zinc-100 mt-4">
              {interceptedApp.name} is blocked
            </h3>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1.5">
              {interceptedApp.id === 'blocked_query'
                ? interceptedApp.domain
                : 'Focus Shield is protecting your attention. Return to your current task or open a study-filtered YouTube topic.'}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setInterceptedApp(null);
                  setRoute('focus');
                }}
                className="w-full py-2.5 rounded-xl bg-[#111113] dark:bg-white text-white dark:text-[#111113] text-sm font-medium cursor-pointer"
              >
                Back to Focus Timer
              </button>
              <button
                type="button"
                onClick={() => setInterceptedApp(null)}
                className="w-full py-2 rounded-xl text-xs font-medium text-zinc-500 hover:text-[#111113] dark:hover:text-white cursor-pointer"
              >
                Close preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
