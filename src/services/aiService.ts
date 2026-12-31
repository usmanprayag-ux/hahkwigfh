import { AIProposedTask, Priority, SmartPlanBlock, Task } from '../types';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface ExtractTasksResponse {
  summary: string;
  tasks: AIProposedTask[];
}

export interface SmartPlanResponse {
  note: string;
  blocks: SmartPlanBlock[];
}

export interface ProductivityInsightsResponse {
  pendingSummary: string;
  recommendedTaskId: string;
  recommendedNextTask: string;
  recommendedReason: string;
  weeklyReflection: string;
  actionTips: string[];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export async function sendChatMessage(
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  tasks: Task[],
  stats: Record<string, number>
): Promise<string> {
  const openTasks = tasks
    .filter((t) => !t.archived && t.status !== 'completed')
    .slice(0, 20)
    .map((t) => ({
      title: t.title,
      priority: t.priority,
      status: t.status,
      deadline: t.deadline,
      category: t.category,
      estimatedMinutes: t.estimatedMinutes,
    }));

  const data = await postJson<{ reply: string }>('/api/ai/chat', {
    messages: messages.slice(-14),
    tasks: openTasks,
    stats,
    todayIso: new Date().toISOString(),
  });
  return data.reply;
}

export async function extractTasksWithAI(
  prompt: string,
  categories: string[]
): Promise<ExtractTasksResponse> {
  const raw = await postJson<{
    summary: string;
    tasks: Array<{
      title: string;
      description: string;
      priority: Priority;
      category: string;
      suggestedDeadline: string;
      estimatedMinutes: number;
      subtasks: string[];
      tags: string[];
    }>;
  }>('/api/ai/extract-tasks', {
    prompt,
    categories,
    todayIso: new Date().toISOString(),
  });

  return {
    summary: raw.summary || 'Here is your structured task breakdown ready to review.',
    tasks: (raw.tasks || []).map((t, idx) => ({
      tempId: `eastud_${Date.now()}_${idx}`,
      title: t.title,
      description: t.description || '',
      priority: t.priority === 'high' || t.priority === 'low' ? t.priority : 'medium',
      category: categories.includes(t.category) ? t.category : 'Other',
      suggestedDeadline:
        t.suggestedDeadline && !Number.isNaN(Date.parse(t.suggestedDeadline))
          ? t.suggestedDeadline
          : null,
      estimatedMinutes: Math.max(10, Math.min(240, t.estimatedMinutes || 30)),
      subtasks: Array.isArray(t.subtasks) ? t.subtasks.slice(0, 6) : [],
      tags: Array.isArray(t.tags) ? t.tags.slice(0, 4) : [],
      selected: true,
    })),
  };
}

export async function generateSmartPlanWithAI(
  pendingTasks: Task[],
  startTime: string,
  availableHours: number
): Promise<SmartPlanResponse> {
  const raw = await postJson<{
    note: string;
    blocks: Array<Omit<SmartPlanBlock, 'status'>>;
  }>('/api/ai/smart-plan', {
    tasks: pendingTasks.map((t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority,
      deadline: t.deadline,
      estimatedMinutes: t.estimatedMinutes,
      category: t.category,
    })),
    startTime,
    availableHours,
  });

  return {
    note: raw.note || 'Schedule ordered by urgency, priority, and recovery buffers.',
    blocks: (raw.blocks || []).map((b) => ({
      ...b,
      status: 'pending',
    })),
  };
}

export async function fetchProductivityInsights(
  tasks: Task[],
  stats: Record<string, number>
): Promise<ProductivityInsightsResponse> {
  return postJson<ProductivityInsightsResponse>('/api/ai/insights', {
    tasks: tasks
      .filter((t) => !t.archived)
      .slice(0, 30)
      .map((t) => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        status: t.status,
        deadline: t.deadline,
        category: t.category,
        estimatedMinutes: t.estimatedMinutes,
      })),
    stats,
  });
}
