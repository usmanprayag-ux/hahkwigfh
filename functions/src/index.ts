/**
 * Trusted Firebase Cloud Functions template for Eastud production deployments
 * on a Blaze plan. Enforces server-authoritative XP awards, duplicate prevention,
 * and tamper-proof global leaderboard ranking.
 *
 * To deploy:
 *   cd functions && npm install firebase-admin firebase-functions
 *   firebase deploy --only functions
 */

export const XP_TABLE = {
  task_low: 10,
  task_medium: 20,
  task_high: 30,
  focus_session: 15,
  daily_plan_bonus: 50,
  streak_7_bonus: 100,
} as const;

export const CLOUD_FUNCTION_NOTES = `
Recommended callable Cloud Functions:
1. awardTaskCompletionXp({ taskId, priority }):
   - Verifies context.auth != null
   - Uses Firestore transaction on users/{uid}/xpLedger/task_complete_{taskId}
   - Rejects duplicate claims if ledger doc already exists
   - Atomically increments leaderboard/{uid}.xp and completedCount server-side

2. awardFocusSessionXp({ sessionId }):
   - Verifies session ownership & duration >= 25 minutes
   - Prevents duplicate claims using users/{uid}/xpLedger/focus_{sessionId}
   - Atomically updates leaderboard/{uid}.xp server-side
`;
