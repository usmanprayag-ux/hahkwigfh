import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { computeAnalyticsSeries, computeDashboardStats } from '../utils/taskUtils';

export function AnalyticsView() {
  const tasks = useTaskFlowStore((s) => s.tasks);
  const focusSessions = useTaskFlowStore((s) => s.focusSessions);
  const xpTransactions = useTaskFlowStore((s) => s.xpTransactions);
  const isDark = useTaskFlowStore((s) => s.settings.theme === 'dark');

  const stats = useMemo(
    () => computeDashboardStats(tasks, focusSessions, xpTransactions),
    [tasks, focusSessions, xpTransactions]
  );

  const series = useMemo(
    () => computeAnalyticsSeries(tasks, focusSessions),
    [tasks, focusSessions]
  );

  const gridStroke = isDark ? '#27272A' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#141416' : '#FFFFFF',
    border: `1px solid ${isDark ? '#27272A' : '#E2E8F0'}`,
    borderRadius: 10,
    fontSize: 12,
    color: isDark ? '#F1F5F9' : '#111113',
  };

  const heatColor = (lvl: number) => {
    if (isDark) {
      return ['bg-zinc-800/80', 'bg-zinc-950', 'bg-zinc-800', 'bg-[#18181B] dark:bg-zinc-200', 'bg-[#52525B]'][lvl];
    }
    return ['bg-zinc-100', 'bg-zinc-100', 'bg-zinc-300', 'bg-[#18181B] dark:bg-zinc-200', 'bg-[#09090B]'][lvl];
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#111113] dark:text-zinc-100 tracking-tight">
          Productivity Analytics
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          Computed dynamically from your saved tasks and focus session logs.
        </p>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-xl p-5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Completion rate</p>
          <p className="font-mono text-2xl font-semibold text-[#111113] dark:text-zinc-100 tabular-nums mt-1">
            {stats.completionRate}%
          </p>
        </div>
        <div className="glass-card rounded-xl p-5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Focus hours</p>
          <p className="font-mono text-2xl font-semibold text-[#111113] dark:text-zinc-100 tabular-nums mt-1">
            {stats.focusHours}h
          </p>
        </div>
        <div className="glass-card rounded-xl p-5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Current streak</p>
          <p className="font-mono text-2xl font-semibold text-[#111113] dark:text-zinc-100 tabular-nums mt-1">
            {stats.currentStreak}d
          </p>
        </div>
        <div className="glass-card rounded-xl p-5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Longest streak</p>
          <p className="font-mono text-2xl font-semibold text-[#111113] dark:text-zinc-100 tabular-nums mt-1">
            {stats.longestStreak}d
          </p>
        </div>
      </div>

      {/* Daily Completion & Monthly Trend */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-5">
          <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100 mb-4">
            Daily task completion (last 14 days)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series.dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="completed" name="Completed" fill={isDark ? "#E4E4E7" : "#18181B"} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100 mb-4">
            Monthly productivity & focus hours
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="completed"
                  name="Tasks completed"
                  stroke={isDark ? "#E4E4E7" : "#18181B"}
                  fill={isDark ? "#E4E4E7" : "#18181B"}
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="focusHours"
                  name="Focus hours"
                  stroke={isDark ? "#A1A1AA" : "#71717A"}
                  fill={isDark ? "#71717A" : "#52525B"}
                  fillOpacity={0.1}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Priority & Category distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-5">
          <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100 mb-4">
            Priority distribution
          </h2>
          <div className="h-60 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={series.prioritySeries}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={88}
                  paddingAngle={4}
                >
                  {series.prioritySeries.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center justify-center gap-6 text-xs text-zinc-600 dark:text-zinc-300 mt-2">
            {series.prioritySeries.map((p) => (
              <span key={p.name} className="inline-flex items-center gap-1.5 tabular-nums">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: p.color }} />
                {p.name}: {p.value}
              </span>
            ))}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100 mb-4">
            Category breakdown
          </h2>
          {series.categorySeries.length === 0 ? (
            <p className="text-xs text-zinc-400 py-20 text-center">No task categories yet.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series.categorySeries} layout="vertical" margin={{ left: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={76} tick={{ fontSize: 11, fill: tickColor }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="total" name="Total" fill={isDark ? "#71717A" : "#52525B"} radius={[0, 4, 4, 0]} />
                  <Bar dataKey="completed" name="Completed" fill="#16A34A" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Activity Heatmap (10 weeks) */}
      <div className="glass-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="font-display text-sm font-semibold text-[#111113] dark:text-zinc-100">
            Activity heatmap (past 70 days)
          </h2>
          <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
            <span>Less</span>
            {[0, 1, 2, 3, 4].map((lvl) => (
              <span key={lvl} className={`w-3 h-3 rounded-sm ${heatColor(lvl)}`} />
            ))}
            <span>More</span>
          </div>
        </div>
        <div className="grid grid-cols-10 sm:grid-cols-14 gap-1.5">
          {series.heatmapDays.map((d) => (
            <div
              key={d.date}
              title={`${d.label}: ${d.count} activities`}
              className={`aspect-square rounded-[4px] ${heatColor(d.level)} transition-transform hover:scale-110`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
