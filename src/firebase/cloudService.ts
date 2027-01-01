import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  browserPopupRedirectResolver,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { auth, db, googleProvider } from './config';
import { handleFirestoreError, OperationType } from './errors';
import {
  Category,
  FocusSession,
  FriendRequestDoc,
  FriendshipDoc,
  LeaderboardEntry,
  Task,
  XPTransaction,
} from '../types';
import { localDb } from '../db/localDb';
import { getLevelInfo } from '../constants';

export function signInWithGooglePopup() {
  return signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
}

export async function signInWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
  return result.user;
}

export function signInWithGoogleRedirect() {
  return signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
}

export async function resolveGoogleRedirectResult() {
  const result = await getRedirectResult(auth, browserPopupRedirectResolver);
  return result?.user ?? null;
}

export async function signOutFromGoogle() {
  await signOut(auth);
}

function sanitizeTaskForCloud(task: Task, uid: string) {
  return {
    id: task.id,
    ownerId: uid,
    title: task.title.slice(0, 160),
    description: (task.description || '').slice(0, 1500),
    priority: task.priority,
    status: task.status,
    category: (task.category || 'Personal').slice(0, 40),
    tags: (task.tags || []).slice(0, 8),
    deadline: task.deadline ?? null,
    reminderAt: task.reminderAt ?? null,
    reminderFired: Boolean(task.reminderFired),
    estimatedMinutes: Math.max(5, Math.min(480, task.estimatedMinutes || 30)),
    subtasks: (task.subtasks || []).slice(0, 25),
    recurrence: task.recurrence || 'none',
    customIntervalDays: task.customIntervalDays ?? null,
    recurrenceSeriesId: task.recurrenceSeriesId ?? null,
    recurringSpawnedFor: task.recurringSpawnedFor ?? null,
    scheduledStart: task.scheduledStart ?? null,
    archived: Boolean(task.archived),
    completedAt: task.completedAt ?? null,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    updatedAtMs: task.updatedAtMs || Date.now(),
    syncStatus: 'synced' as const,
  };
}

export async function syncLocalQueueToCloud(uid: string): Promise<{ synced: number; failed: number }> {
  const queue = await localDb.syncQueue.toArray();
  let synced = 0;
  let failed = 0;

  for (const item of queue) {
    try {
      if (item.entityType === 'task') {
        const path = `users/${uid}/tasks/${item.entityId}`;
        if (item.action === 'delete') {
          await deleteDoc(doc(db, 'users', uid, 'tasks', item.entityId));
        } else {
          const localTask = await localDb.tasks.get(item.entityId);
          if (localTask) {
            await setDoc(
              doc(db, 'users', uid, 'tasks', item.entityId),
              sanitizeTaskForCloud(localTask, uid)
            );
            await localDb.tasks.update(item.entityId, { syncStatus: 'synced', ownerId: uid });
          }
        }
        await localDb.syncQueue.delete(item.id);
        synced += 1;
        void path;
      } else if (item.entityType === 'category') {
        if (item.action === 'delete') {
          await deleteDoc(doc(db, 'users', uid, 'categories', item.entityId));
        } else {
          const cat = await localDb.categories.get(item.entityId);
          if (cat) {
            await setDoc(doc(db, 'users', uid, 'categories', item.entityId), {
              id: cat.id,
              ownerId: uid,
              name: cat.name.slice(0, 32),
              color: cat.color,
              isDefault: Boolean(cat.isDefault),
              createdAt: cat.createdAt,
            });
          }
        }
        await localDb.syncQueue.delete(item.id);
        synced += 1;
      } else if (item.entityType === 'focusSession') {
        if (item.action === 'upsert') {
          const sess = await localDb.focusSessions.get(item.entityId);
          if (sess) {
            await setDoc(doc(db, 'users', uid, 'focusSessions', item.entityId), {
              id: sess.id,
              ownerId: uid,
              taskId: sess.taskId ?? null,
              taskTitle: sess.taskTitle ? sess.taskTitle.slice(0, 160) : null,
              mode: sess.mode,
              durationMinutes: sess.durationMinutes,
              completedAt: sess.completedAt,
              xpAwarded: sess.xpAwarded,
            });
          }
        }
        await localDb.syncQueue.delete(item.id);
        synced += 1;
      } else if (item.entityType === 'xpTransaction') {
        if (item.action === 'upsert') {
          const tx = await localDb.xpTransactions.get(item.entityId);
          if (tx) {
            const ref = doc(db, 'users', uid, 'xpLedger', item.entityId);
            const snap = await getDoc(ref);
            if (!snap.exists()) {
              await setDoc(ref, {
                id: tx.id,
                ownerId: uid,
                amount: Math.max(1, Math.min(100, tx.amount)),
                reason: tx.reason,
                label: tx.label.slice(0, 200),
                referenceId: tx.referenceId.slice(0, 128),
                createdAt: tx.createdAt,
              });
            }
          }
        }
        await localDb.syncQueue.delete(item.id);
        synced += 1;
      }
    } catch (error) {
      failed += 1;
      await localDb.syncQueue.update(item.id, {
        attempts: item.attempts + 1,
        lastError: error instanceof Error ? error.message : 'Sync failed',
      });
      console.error('Sync item failed (kept safely offline):', item.id, error);
    }
  }

  return { synced, failed };
}

export async function pullUserCloudWorkspace(uid: string): Promise<{
  tasks: Task[];
  categories: Category[];
  focusSessions: FocusSession[];
  xpTransactions: XPTransaction[];
}> {
  const tasksPath = `users/${uid}/tasks`;
  try {
    const [taskSnap, catSnap, focusSnap, xpSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'tasks'), where('ownerId', '==', uid), limit(200))),
      getDocs(query(collection(db, 'users', uid, 'categories'), where('ownerId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'users', uid, 'focusSessions'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'xpLedger'), where('ownerId', '==', uid), limit(200))),
    ]);

    return {
      tasks: taskSnap.docs.map((d) => ({ ...(d.data() as Task), syncStatus: 'synced' as const })),
      categories: catSnap.docs.map((d) => d.data() as Category),
      focusSessions: focusSnap.docs.map((d) => d.data() as FocusSession),
      xpTransactions: xpSnap.docs.map((d) => d.data() as XPTransaction),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, tasksPath);
  }
}

export async function syncPrivateProfile(
  uid: string,
  payload: {
    email: string;
    defaultPriority: 'low' | 'medium' | 'high';
    defaultCategory: string;
    notificationsEnabled: boolean;
    theme: 'light' | 'dark';
  }
) {
  const path = `users/${uid}/private/info`;
  try {
    await setDoc(doc(db, 'users', uid, 'private', 'info'), {
      uid,
      email: payload.email.slice(0, 200),
      defaultPriority: payload.defaultPriority,
      defaultCategory: payload.defaultCategory.slice(0, 40),
      notificationsEnabled: payload.notificationsEnabled,
      theme: payload.theme,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function publishLeaderboardSummary(params: {
  uid: string;
  username: string;
  photoURL: string;
  xp: number;
  dailyXp: number;
  weeklyXp: number;
  monthlyXp: number;
  completedCount: number;
  currentStreak: number;
  isPublic: boolean;
}) {
  const path = `leaderboard/${params.uid}`;
  const ref = doc(db, 'leaderboard', params.uid);
  const lvl = getLevelInfo(params.xp);
  try {
    const existingSnap = await getDoc(ref);
    // Respect server-rule step cap when updating an existing leaderboard doc
    let safeXp = params.xp;
    let safeCompleted = params.completedCount;
    if (existingSnap.exists()) {
      const prev = existingSnap.data();
      const prevXp = typeof prev.xp === 'number' ? prev.xp : 0;
      const prevCount = typeof prev.completedCount === 'number' ? prev.completedCount : 0;
      safeXp = Math.max(prevXp, Math.min(params.xp, prevXp + 240));
      safeCompleted = Math.max(prevCount, Math.min(params.completedCount, prevCount + 20));
    } else {
      safeXp = Math.min(params.xp, 500);
    }

    await setDoc(ref, {
      uid: params.uid,
      username: params.username.trim().slice(0, 60) || 'Eastud User',
      usernameLower: (params.username.trim().slice(0, 60) || 'eastud user').toLowerCase(),
      photoURL: (params.photoURL || '').slice(0, 500),
      xp: safeXp,
      dailyXp: Math.max(0, Math.min(10000, params.dailyXp)),
      weeklyXp: Math.max(0, Math.min(50000, params.weeklyXp)),
      monthlyXp: Math.max(0, Math.min(200000, params.monthlyXp)),
      level: lvl.level,
      levelTitle: lvl.title,
      completedCount: safeCompleted,
      currentStreak: Math.max(0, Math.min(3650, params.currentStreak)),
      isPublic: params.isPublic,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchGlobalLeaderboard(): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      orderBy('xp', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function searchPublicUsers(searchPrefix: string): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  const clean = searchPrefix.trim().toLowerCase();
  if (!clean) return [];
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      where('usernameLower', '>=', clean),
      where('usernameLower', '<=', `${clean}\uf8ff`),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendFriendRequest(params: {
  fromUid: string;
  fromName: string;
  fromPhoto: string;
  toUser: LeaderboardEntry;
}) {
  const id = `fr_${params.fromUid.slice(0, 12)}_${params.toUser.uid.slice(0, 12)}`;
  const path = `friendRequests/${id}`;
  const now = new Date().toISOString();
  try {
    await setDoc(doc(db, 'friendRequests', id), {
      id,
      fromUid: params.fromUid,
      fromName: params.fromName.slice(0, 60),
      fromPhoto: params.fromPhoto.slice(0, 500),
      toUid: params.toUser.uid,
      toName: params.toUser.username.slice(0, 60),
      toPhoto: params.toUser.photoURL.slice(0, 500),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchFriendRequests(uid: string): Promise<{
  incoming: FriendRequestDoc[];
  outgoing: FriendRequestDoc[];
}> {
  const path = 'friendRequests';
  try {
    const [inSnap, outSnap] = await Promise.all([
      getDocs(query(collection(db, path), where('toUid', '==', uid), limit(30))),
      getDocs(query(collection(db, path), where('fromUid', '==', uid), limit(30))),
    ]);
    return {
      incoming: inSnap.docs.map((d) => d.data() as FriendRequestDoc),
      outgoing: outSnap.docs.map((d) => d.data() as FriendRequestDoc),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function respondToFriendRequest(
  request: FriendRequestDoc,
  accept: boolean
) {
  const path = `friendRequests/${request.id}`;
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'friendRequests', request.id), {
      status: accept ? 'accepted' : 'rejected',
      updatedAt: now,
    });

    if (accept) {
      const sorted = [request.fromUid, request.toUid].sort();
      const friendshipId = `${sorted[0]}_${sorted[1]}`;
      await setDoc(doc(db, 'friendships', friendshipId), {
        id: friendshipId,
        memberIds: sorted,
        membersInfo: {
          [request.fromUid]: { username: request.fromName, photoURL: request.fromPhoto },
          [request.toUid]: { username: request.toName, photoURL: request.toPhoto },
        },
        createdAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchFriendships(uid: string): Promise<FriendshipDoc[]> {
  const path = 'friendships';
  try {
    const q = query(
      collection(db, path),
      where('memberIds', 'array-contains', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as FriendshipDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function removeFriendship(friendshipId: string) {
  const path = `friendships/${friendshipId}`;
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
