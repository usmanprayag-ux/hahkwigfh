# Eastud

**Plan Smart. Work Better. Achieve More.**

Eastud is an offline-first smart productivity management platform developed for the **Suloro Development Team Technical Assignment** (Version 1.0.0).

## Features

- **Dynamic Dashboard** — Live KPIs recalculated directly from IndexedDB (`Dexie.js`): total, completed, pending, overdue, daily completion %, weekly pace, productivity score, focus hours, current streak, and XP level progress.
- **Complete Task Management** — Full CRUD, priorities (`Low`/`Medium`/`High`), statuses (`To Do`/`In Progress`/`Completed`), custom categories, tags, subtasks with live progress calculation, reminders, archiving/restoring, and recurring schedules (`Daily`/`Weekly`/`Monthly`/`Custom`).
- **Search, Filters & Sorting** — Instant search across titles, descriptions, categories, and tags; filter chips for status, deadline, and priority; sorting by deadline, priority, created date, or recently updated.
- **Calendar (Day / Week / Month)** — Synchronized deadline indicators, overdue alerts (completed tasks are never marked overdue), date selection, and one-click task creation from any date.
- **Drag-and-Drop Kanban Board** — Built with `@dnd-kit`, synced immediately with IndexedDB, XP awards, and the cloud sync queue.
- **Drift-Resistant Focus Timer** — 25m focus / 5m short break / 15m long break timer using absolute target timestamps so backgrounding tabs never loses accuracy.
- **Productivity Analytics** — Interactive Recharts visualizations (14-day completion bar chart, monthly productivity & focus area chart, priority donut, category breakdown, and 70-day activity heatmap).
- **Gamification, XP & Achievements** — Duplicate-proof deterministic XP ledger (`Low: 10`, `Medium: 20`, `High: 30`, `Focus: 15`, `Daily Bonus: 50`, `7-Day Streak: 100`), 6 progression levels, and automatic achievement unlocks.
- **Leaderboard & Friends** — Animated Top-3 podium across Global, Daily, Weekly, Monthly, All Time, and Friends tabs. Clearly distinguishes **Local Demo Mode** (labeled sample profiles) from **Live Cloud Mode** (Firebase Authentication + Cloud Firestore real rankings, user search, friend requests, accept/reject/remove).
- **Eastud AI Assistant & Smart Daily Planner** — Powered by Gemini (`@google/genai` via server-side Express routes using `ai.interactions.create`). Extracts structured tasks, builds non-overlapping daily schedules, and generates productivity insights — always asking for user approval before saving.
- **Command Palette (`Ctrl+K` / `Cmd+K`)** — Quick search, navigation, task creation, AI launcher, and theme toggle.
- **Settings & Backup** — Light/Dark theme persistence, notification permissions with in-app fallback, custom category manager, JSON backup export, validated JSON import, and destructive action confirmations.

## Architecture & Offline-First Design

```text
src/
├── db/localDb.ts              # Dexie.js IndexedDB database & one-time starter seed
├── store/useTaskFlowStore.ts  # Zustand store, XP ledger, achievements, focus timer, sync queue
├── firebase/                  # Firebase Auth, Firestore client, structured error handling, sync service
├── services/aiService.ts      # Client wrapper for /api/ai/* server-side Gemini endpoints
├── utils/taskUtils.ts         # Filtering, sorting, recurring spawn, streak & analytics engine
├── components/                # Reusable TaskRow, TaskModal, CommandPalette, AiAssistantDrawer, Avatar
└── views/                     # Dashboard, Tasks, Calendar, Kanban, Focus, Analytics, Leaderboard, Achievements, Profile, Settings
server.ts                      # Express backend serving Gemini API proxy + Vite middleware (dev) / dist (prod)
firestore.rules                # Hardened Firestore security rules (owner-isolated PII, strict schemas)
firebase-blueprint.json        # Entity and collection schema blueprint
functions/src/index.ts         # Cloud Functions template for production server-authoritative XP
capacitor.config.ts            # Capacitor Android packaging configuration (com.suloro.eastud)
```

### Offline Sync Strategy
1. Every create, edit, delete, completion, and focus log writes immediately to **IndexedDB (`TaskFlowDB`)** via Dexie.js.
2. Changes append to the persistent `syncQueue` table (deduplicated by `entityType + entityId`).
3. When authenticated with Google and online, the queue flushes safely to Cloud Firestore under `/users/{uid}/...` with retry tracking — local data is never deleted when cloud sync fails.

## Local Development

```bash
npm install
npm run dev
```

Set `GEMINI_API_KEY` in your server environment (or AI Studio **Settings > Secrets**) to enable Eastud AI. If omitted, all core offline and cloud task features continue functioning normally.

## Production Build

```bash
npm run build
npm run start
```

## Android APK Packaging (Capacitor + Android Studio)

Note: Building an actual `.apk` requires the Android SDK / Gradle toolchain in Android Studio.

```bash
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/local-notifications @capacitor/splash-screen
npx cap add android
npx cap sync android
npx cap open android
```

1. In Android Studio, confirm package ID is **`com.suloro.eastud`** and app name is **`Eastud`**.
2. Add notification permissions in `android/app/src/main/AndroidManifest.xml` (`POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM` if using exact reminders).
3. Replace app icon and splash screen assets using the generated Eastud icon (`src/assets/images/`).
4. **Debug APK**: `Build > Build Bundle(s) / APK(s) > Build APK(s)`.
5. **Signed Release APK**: `Build > Generate Signed Bundle / APK...`, choose your keystore, select `release`, and build.

## Security Notes

- Gemini API calls execute strictly on the server (`server.ts`); no API key is bundled in frontend code.
- Firebase user PII (email, private settings) is isolated in `/users/{userId}/private/info` (strictly owner-only).
- Public `/leaderboard/{userId}` documents contain only opted-in display metadata (username, avatar, XP, level, streak).
- For production multi-user integrity beyond starter Firestore rules, deploy the callable Cloud Functions template in `functions/src/index.ts` so XP increments execute exclusively server-side.
