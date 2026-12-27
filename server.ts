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
  console.error('[Eastud AI Error]', msg);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    res.status(403).json({
      error: 'Gemini API key appears invalid or lacks permission. Please verify it in Settings > Secrets.',
    });
    return;
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    res.status(429).json({
      error: 'Gemini rate limit or quota reached. Please wait a moment and try again.',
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

// 1. Extract structured tasks from natural language
app.post('/api/ai/extract-tasks', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini AI is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to enable Eastud AI.',
    });
    return;
  }

  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 2000) : '';
  const categories = Array.isArray(req.body?.categories)
    ? req.body.categories.filter((c: unknown): c is string => typeof c === 'string').slice(0, 20)
    : ['Work', 'Personal', 'Study', 'Shopping', 'Health', 'Other'];
  const todayIso = typeof req.body?.todayIso === 'string' ? req.body.todayIso : new Date().toISOString();

  if (!prompt) {
    res.status(400).json({ error: 'Please describe the tasks you want Eastud AI to organize.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `You are Eastud AI, an executive productivity planner.
Current date/time: ${todayIso}.
Available categories: ${categories.join(', ')}.
Extract individual actionable tasks from the user's message.
Rules:
- Keep titles concise and action-oriented (under 80 chars).
- Write helpful 1-sentence descriptions.
- Choose priority strictly from low, medium, high.
- Choose category from the available list (default "Other").
- Only provide suggestedDeadline (ISO 8601 string) when the prompt gives enough clue (e.g., "tomorrow", "Friday", "today"), otherwise return an empty string "".
- Estimate realistic duration in minutes (15 to 240).
- Provide 0 to 4 concrete subtasks per task.
- Provide 0 to 3 short lowercase tags per task.`,
      input: prompt,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: 'Short friendly summary of extracted tasks.' },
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
      res.status(502).json({ error: 'Empty response received from Gemini AI.' });
      return;
    }
    const parsed = JSON.parse(rawText);
    res.json(parsed);
  } catch (error) {
    handleAiError(res, error, 'Could not extract tasks with Gemini AI.');
  }
});

// 2. Smart Daily Planner time-blocking
app.post('/api/ai/smart-plan', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini AI is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to enable the Smart Daily Planner.',
    });
    return;
  }

  const tasks = Array.isArray(req.body?.tasks) ? req.body.tasks.slice(0, 25) : [];
  const startTime = typeof req.body?.startTime === 'string' ? req.body.startTime : '09:00';
  const availableHours = Math.max(1, Math.min(14, Number(req.body?.availableHours) || 6));

  if (tasks.length === 0) {
    res.status(400).json({ error: 'Add at least one pending task before generating a daily plan.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `You are Eastud AI's Smart Daily Planner.
Build a realistic, non-overlapping daily schedule starting at ${startTime} within ${availableHours} available hours.
Prioritize high-priority and overdue/soon-due tasks early when focus is highest, leave short 10-minute buffers between heavy blocks, and never invent task IDs — strictly use the provided task id values.`,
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
            note: { type: 'string', description: 'Brief explanation of the scheduling strategy.' },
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
      res.status(502).json({ error: 'Empty plan returned from Gemini AI.' });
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
      error: 'Gemini AI is not configured yet. Add GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const tasks = Array.isArray(req.body?.tasks) ? req.body.tasks.slice(0, 40) : [];
  const stats = req.body?.stats && typeof req.body.stats === 'object' ? req.body.stats : {};

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `You are Eastud AI, providing calm, concise, data-grounded productivity coaching.
Do not invent numbers — strictly cite the provided stats and task list.`,
      input: JSON.stringify({ stats, tasks }),
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            pendingSummary: { type: 'string' },
            recommendedNextTask: { type: 'string' },
            recommendedReason: { type: 'string' },
            weeklyReflection: { type: 'string' },
            actionTips: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'pendingSummary',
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
      res.status(502).json({ error: 'Empty insights returned from Gemini AI.' });
      return;
    }
    res.json(JSON.parse(rawText));
  } catch (error) {
    handleAiError(res, error, 'Could not generate productivity insights.');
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
