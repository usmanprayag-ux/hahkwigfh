import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function handleAiError(res: express.Response, error: unknown, fallbackMsg: string) {
  const msg = error instanceof Error ? error.message : String(error);
  console.error('[Eastud Error]', msg);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    res.status(403).json({
      error: 'The API key appears invalid or lacks permission. Please verify it in Settings > Secrets.',
    });
    return;
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    res.status(429).json({
      error: 'Eastud is receiving too many requests right now. Wait a moment and try again.',
    });
    return;
  }
  res.status(502).json({ error: msg || fallbackMsg });
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'Eastud Server',
    aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  });
});

// 0. Interactive Eastud Coach & Study/Work Chat
app.post('/api/ai/chat', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Eastud Assistant is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-14) : [];
  const messages: Array<{ role: 'user' | 'assistant'; content: string }> = rawMessages
    .filter(
      (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
        Boolean(m) &&
        typeof m === 'object' &&
        ((m as { role?: unknown }).role === 'user' || (m as { role?: unknown }).role === 'assistant') &&
        typeof (m as { content?: unknown }).content === 'string' &&
        (m as { content: string }).content.trim().length > 0
    )
    .map((m: { role: 'user' | 'assistant'; content: string }) => ({
      role: m.role,
      content: m.content.trim().slice(0, 2000),
    }));

  if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    res.status(400).json({ error: 'Send a message to start chatting with Eastud.' });
    return;
  }

  const tasks = Array.isArray(req.body?.tasks) ? req.body.tasks.slice(0, 25) : [];
  const stats = req.body?.stats && typeof req.body.stats === 'object' ? req.body.stats : {};
  const todayIso = typeof req.body?.todayIso === 'string' ? req.body.todayIso : new Date().toISOString();

  const workspaceContext = JSON.stringify({
    now: todayIso,
    stats,
    openTasks: tasks,
  });

  try {
    const inputBlocks = messages.map((m: { role: 'user' | 'assistant'; content: string }) =>
      m.role === 'user'
        ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.content }] }
        : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.content }] }
    );

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `You are Eastud — a sharp, energizing, practical study and execution coach built right inside the user's productivity workspace.

Personality & Style:
- Direct, human, smart, motivating without fake hype or corporate fluff.
- Short punchy paragraphs and clean bullet lists (never giant walls of text).
- Use **bold** sparingly for the single most important takeaway or task title.
- Always give concrete next moves (exact time blocks, 2-minute starting steps, study techniques like active recall or Feynman, or specific task sequencing).
- Never invent task names, stats, or deadlines — only reference what is in the live workspace snapshot below. If the user has no open tasks, help them design a clear starting plan right away.
- Never call yourself "Eastud AI", "Gemini", or an "AI language model". Simply speak as Eastud.
- Keep replies under ~170 words unless the user explicitly asks for a detailed breakdown or full study guide.

Live Workspace Snapshot:
${workspaceContext}`,
      input: inputBlocks,
      generation_config: { thinking_level: 'low' },
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      res.status(502).json({ error: 'Eastud returned an empty reply. Try asking again.' });
      return;
    }

    res.json({ reply });
  } catch (error) {
    handleAiError(res, error, 'Could not get a reply from Eastud.');
  }
});

// 1. Extract structured tasks from natural language
app.post('/api/ai/extract-tasks', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Eastud Assistant is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 2000) : '';
  const categories = Array.isArray(req.body?.categories)
    ? req.body.categories.filter((c: unknown): c is string => typeof c === 'string').slice(0, 20)
    : ['Work', 'Personal', 'Study', 'Shopping', 'Health', 'Other'];
  const todayIso = typeof req.body?.todayIso === 'string' ? req.body.todayIso : new Date().toISOString();

  if (!prompt) {
    res.status(400).json({ error: 'Describe the tasks you want Eastud to organize.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `You are Eastud, a sharp execution and study planner.
Current date/time: ${todayIso}.
Available categories: ${categories.join(', ')}.
Turn messy brain dumps into crisp, ready-to-execute tasks.
Rules:
- Keep titles punchy, verb-first, and under 70 chars.
- Write a crisp, practical 1-sentence description explaining the concrete deliverable or outcome.
- Choose priority strictly from low, medium, high based on urgency and impact.
- Choose category from the available list (default "Other").
- Only provide suggestedDeadline (ISO 8601 string) when the prompt gives a time clue (e.g., "tomorrow", "Friday", "tonight", "today"), otherwise return "".
- Estimate realistic duration in minutes (15 to 240).
- Provide 2 to 4 concrete, actionable subtasks that remove starting friction.
- Provide 1 to 3 short lowercase tags.`,
      input: prompt,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: 'Crisp 1-sentence summary of the plan.' },
            tasks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  priority: { type: 'string', enum: ['low', 'medium', 'high'] },
                  category: { type: 'string' },
                  suggestedDeadline: { type: 'string' },
                  estimatedMinutes: { type: 'integer' },
                  subtasks: { type: 'array', items: { type: 'string' } },
                  tags: { type: 'array', items: { type: 'string' } },
                },
                required: [
                  'title',
                  'description',
                  'priority',
                  'category',
                  'suggestedDeadline',
                  'estimatedMinutes',
                  'subtasks',
                  'tags',
                ],
              },
            },
          },
          required: ['summary', 'tasks'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty response received from Eastud.' });
      return;
    }
    const parsed = JSON.parse(rawText);
    res.json(parsed);
  } catch (error) {
    handleAiError(res, error, 'Could not extract tasks with Eastud.');
  }
});

// 2. Smart Daily Planner time-blocking
app.post('/api/ai/smart-plan', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Eastud Assistant is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const tasks = Array.isArray(req.body?.tasks) ? req.body.tasks.slice(0, 25) : [];
  const startTime = typeof req.body?.startTime === 'string' ? req.body.startTime : '09:00';
  const availableHours = Math.max(1, Math.min(14, Number(req.body?.availableHours) || 6));

  if (tasks.length === 0) {
    res.status(400).json({ error: 'Add at least one pending task before building a daily plan.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `You are Eastud's daily schedule architect.
Build a tight, realistic, non-overlapping schedule starting at ${startTime} within ${availableHours} available hours.
Front-load high-priority and urgent tasks when mental energy peaks, put 10-minute recovery buffers between demanding blocks, write crisp 1-line reasons explaining why each block sits there, and strictly use the provided task id values (never invent IDs).`,
      input: JSON.stringify({
        availableHours,
        startTime,
        pendingTasks: tasks.map((t: Record<string, unknown>) => ({
          id: String(t.id || ''),
          title: String(t.title || ''),
          priority: String(t.priority || 'medium'),
          deadline: t.deadline || null,
          estimatedMinutes: Number(t.estimatedMinutes) || 30,
          category: String(t.category || 'Other'),
        })),
      }),
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            note: { type: 'string', description: 'Short punchy explanation of the schedule order.' },
            blocks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  taskId: { type: 'string' },
                  taskTitle: { type: 'string' },
                  startTime: { type: 'string', description: 'HH:mm 24-hour format' },
                  endTime: { type: 'string', description: 'HH:mm 24-hour format' },
                  durationMinutes: { type: 'integer' },
                  priority: { type: 'string', enum: ['low', 'medium', 'high'] },
                  reason: { type: 'string' },
                },
                required: [
                  'taskId',
                  'taskTitle',
                  'startTime',
                  'endTime',
                  'durationMinutes',
                  'priority',
                  'reason',
                ],
              },
            },
          },
          required: ['note', 'blocks'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty plan returned from Eastud.' });
      return;
    }
    res.json(JSON.parse(rawText));
  } catch (error) {
    handleAiError(res, error, 'Could not generate a daily schedule.');
  }
});

// 3. Insights: pending summary, next recommended task, weekly summary
app.post('/api/ai/insights', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Eastud Assistant is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const tasks = Array.isArray(req.body?.tasks) ? req.body.tasks.slice(0, 40) : [];
  const stats = req.body?.stats && typeof req.body.stats === 'object' ? req.body.stats : {};

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `You are Eastud, giving razor-sharp, honest, practical productivity coaching based ONLY on the user's real tasks and stats.
Never invent numbers, fake praise, or use generic filler.
- recommendedTaskId must be the exact id string from the provided task list for the best task to start right now (or "" if no pending task exists).
- pendingSummary: 1-2 crisp sentences summing up the real workload and bottlenecks.
- recommendedReason: why starting this exact task first unlocks momentum.
- weeklyReflection: candid read on completion rate, streak, and focus hours.
- actionTips: 3 short, specific moves the user can execute today.`,
      input: JSON.stringify({ stats, tasks }),
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            pendingSummary: { type: 'string' },
            recommendedTaskId: { type: 'string' },
            recommendedNextTask: { type: 'string' },
            recommendedReason: { type: 'string' },
            weeklyReflection: { type: 'string' },
            actionTips: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'pendingSummary',
            'recommendedTaskId',
            'recommendedNextTask',
            'recommendedReason',
            'weeklyReflection',
            'actionTips',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty review returned from Eastud.' });
      return;
    }
    res.json(JSON.parse(rawText));
  } catch (error) {
    handleAiError(res, error, 'Could not generate productivity review.');
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Eastud server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Eastud server:', err);
  process.exit(1);
});
