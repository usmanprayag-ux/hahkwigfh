// Notification & Web Audio API alarm chime utility.
// Plays a crisp, repeating two-tone alarm bell when task reminders are due,
// with zero external audio files and safe browser autoplay unlocking.

let sharedAudioCtx: AudioContext | null = null;
let alarmIntervalId: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

export function unlockAlarmAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

export function playAlarmChimeOnce(volume = 0.22): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime;
  const notes = [
    { freq: 880, start: 0, dur: 0.16 },
    { freq: 1174.66, start: 0.18, dur: 0.22 },
    { freq: 880, start: 0.52, dur: 0.16 },
    { freq: 1174.66, start: 0.7, dur: 0.28 },
  ];

  for (const n of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(n.freq, now + n.start);

    gain.gain.setValueAtTime(0.0001, now + n.start);
    gain.gain.exponentialRampToValueAtTime(volume, now + n.start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + n.start);
    osc.stop(now + n.start + n.dur + 0.02);
  }
}

export function startAlarmLoop(): void {
  stopAlarmLoop();
  playAlarmChimeOnce(0.24);
  if (typeof window !== 'undefined') {
    // Repeat crisp double-chime every 2.4 seconds until dismissed or snoozed
    alarmIntervalId = window.setInterval(() => {
      playAlarmChimeOnce(0.24);
    }, 2400);
  }
}

export function stopAlarmLoop(): void {
  if (alarmIntervalId !== null && typeof window !== 'undefined') {
    window.clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function sendLocalNotification(
  title: string,
  body: string,
  tag?: string,
  requireInteraction = false
): boolean {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }
  try {
    new Notification(title, {
      body,
      tag: tag || 'eastud-reminder',
      requireInteraction,
      icon: '/src/assets/images/taskflow_mono_icon_1798377712717.jpg',
    });
    return true;
  } catch {
    return false;
  }
}
