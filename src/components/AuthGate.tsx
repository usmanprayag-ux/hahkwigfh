import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Layers,
  Loader2,
  Lock,
  ShieldCheck,
  Timer,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import {
  signInWithGooglePopup,
  signInWithGoogleRedirect,
} from '../firebase/cloudService';
import { useTaskFlowStore } from '../store/useTaskFlowStore';
import { EASE_OUT, revealInView } from '../utils/motion';
import firebaseConfig from '../../firebase-applet-config.json';

const MAIN_APP_URL =
  'https://ais-pre-x52j6gqtr247kkuqr6vk5l-187499933882.asia-east1.run.app';
const FIREBASE_AUTH_SETTINGS_URL = firebaseConfig?.projectId
  ? `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`
  : '';

const ORB_VIDEO_URL =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/340d6a13-c9be-4be4-927a-387cb0cf106d.mp4';

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'Features', href: '#features' },
  { label: 'Company', href: '#company' },
  { label: 'Pricing', href: '#pricing' },
] as const;

const FEATURE_CARDS = [
  {
    icon: Layers,
    title: 'Tasks, Calendar & Kanban',
    desc: 'Organize priorities across smart lists, drag-and-drop boards, and a unified weekly schedule synced to your account.',
  },
  {
    icon: ShieldCheck,
    title: 'Focus Shield & Study Mode',
    desc: 'Block distracting apps like Instagram and keep YouTube searches filtered to your active tasks and study topics.',
  },
  {
    icon: Timer,
    title: 'Focus Timer & Alarms',
    desc: 'Stay on track with drift-resistant sessions, ringing task reminder alarms with snooze, and clear daily analytics.',
  },
  {
    icon: CalendarClock,
    title: 'Smart Daily Planner',
    desc: 'Turn plain notes into structured subtasks and balanced daily time blocks processed securely on the server.',
  },
];

const COMPANY_PILLARS = [
  {
    label: 'Privacy by default',
    detail: 'Your tasks, notes, and email stay strictly private to your authenticated workspace.',
  },
  {
    label: 'Offline-first speed',
    detail: 'Instant local interactions backed by IndexedDB with automatic cloud sync whenever connected.',
  },
  {
    label: 'Built for desktop & Android',
    detail: 'Clean monochrome interface designed for rapid capture on mobile and deep planning on desktop.',
  },
];

const PRICING_TIERS = [
  {
    name: 'Personal',
    price: '$0',
    period: 'forever',
    desc: 'Everything you need to plan your day, block distractions, and finish important work.',
    features: [
      'Unlimited tasks, subtasks & Kanban boards',
      'Focus Shield & study-only YouTube filter',
      'Ringing task reminder alarms with snooze',
      'Focus timer, analytics & activity heatmap',
      'Real-time cloud sync & offline access',
    ],
    cta: 'Start Free with Google',
    highlighted: true,
  },
  {
    name: 'Teams',
    price: 'Custom',
    period: 'for studios & orgs',
    desc: 'Dedicated onboarding and policy support for teams deploying Eastud across desktop and Android.',
    features: [
      'Everything in Personal workspace',
      'Shared team leaderboard cohorts',
      'Custom Android Focus Shield policy templates',
      'Priority support from the Eastud team',
    ],
    cta: 'Sign In to Workspace',
    highlighted: false,
  },
];

export function AuthGate() {
  const setCloudUser = useTaskFlowStore((s) => s.setCloudUser);
  const pushToast = useTaskFlowStore((s) => s.pushToast);

  const [loading, setLoading] = useState(false);
  const [slowPopup, setSlowPopup] = useState(false);
  const [showRedirectOption, setShowRedirectOption] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');
  const [noticeType, setNoticeType] = useState<'error' | 'info'>('error');
  const [unauthorizedHost, setUnauthorizedHost] = useState('');
  const [copiedHost, setCopiedHost] = useState(false);
  const [isEmbedded, setIsEmbedded] = useState(false);
  const [currentUrl, setCurrentUrl] = useState(MAIN_APP_URL);
  const attemptRef = useRef(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setCurrentUrl(window.location.href);
    try {
      setIsEmbedded(window.self !== window.top);
    } catch {
      setIsEmbedded(true);
    }
  }, []);

  useEffect(() => {
    if (!loading) {
      setSlowPopup(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setSlowPopup(true);
      setShowRedirectOption(true);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [loading]);

  const formatAuthError = (
    err: unknown
  ): { code: string; message: string; suggestRedirect: boolean; isCancelled: boolean } => {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const msg = err instanceof Error ? err.message : String(err || '');
    const combined = `${code} ${msg}`;

    if (
      combined.includes('popup-closed-by-user') ||
      combined.includes('cancelled-popup-request')
    ) {
      setUnauthorizedHost('');
      return {
        code,
        message: isEmbedded
          ? 'The sign-in popup closed before finishing inside this preview. Open Eastud in a new tab to sign in reliably, or try again.'
          : 'Sign-in window closed before finishing. Try again, allow popups for this site, or open Eastud in a regular browser tab.',
        suggestRedirect: true,
        isCancelled: true,
      };
    }
    if (
      combined.includes('popup-blocked') ||
      combined.includes('operation-not-supported-in-this-environment') ||
      combined.includes('web-storage-unsupported')
    ) {
      setUnauthorizedHost('');
      return {
        code,
        message: combined.includes('web-storage-unsupported')
          ? 'Browser storage is blocked in this window. Enable cookies/storage or open Eastud in a regular browser tab.'
          : 'Your browser blocked the sign-in popup. Allow popups, open Eastud in a new tab, or use Redirect Sign-In below.',
        suggestRedirect: true,
        isCancelled: false,
      };
    }
    if (combined.includes('unauthorized-domain')) {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      setUnauthorizedHost(host);
      return {
        code,
        message: `Google sign-in is blocked on ${host} until this domain is added to Firebase Auth.`,
        suggestRedirect: false,
        isCancelled: false,
      };
    }
    setUnauthorizedHost('');
    if (combined.includes('network-request-failed')) {
      return {
        code,
        message: 'Network error while connecting to Google. Check your connection and try again.',
        suggestRedirect: false,
        isCancelled: false,
      };
    }
    if (combined.includes('operation-not-allowed')) {
      return {
        code,
        message: 'Google Sign-In is disabled in this Firebase project. Enable Google under Firebase Authentication.',
        suggestRedirect: false,
        isCancelled: false,
      };
    }
    return {
      code,
      message: code
        ? `Unable to sign in right now (${code}). Please try again or open Eastud in a new tab.`
        : 'Unable to sign in right now. Please try again or open Eastud in a new tab.',
      suggestRedirect: true,
      isCancelled: false,
    };
  };

  const reportAuthFailure = (logLabel: string, err: unknown, toastErrorTitle = 'Sign-in failed') => {
    const parsed = formatAuthError(err);
    setError(parsed.message);
    setErrorCode(parsed.code);
    setNoticeType(parsed.isCancelled ? 'info' : 'error');
    setShowRedirectOption(parsed.suggestRedirect);
    if (parsed.isCancelled) {
      pushToast({
        type: 'info',
        message: 'Sign-in cancelled',
        detail: isEmbedded
          ? 'Open Eastud in a new tab if the popup keeps closing.'
          : 'Click Get Started Now to try again.',
      });
    } else {
      console.error(logLabel, err);
      pushToast({ type: 'error', message: toastErrorTitle, detail: parsed.message });
    }
  };

  const handleContinueWithGoogle = async () => {
    const attemptId = ++attemptRef.current;
    // Start popup synchronously inside the click stack frame so browsers preserve user activation
    let popupPromise: ReturnType<typeof signInWithGooglePopup>;
    try {
      popupPromise = signInWithGooglePopup();
    } catch (err) {
      reportAuthFailure('Google sign-in launch error:', err);
      return;
    }

    setError('');
    setErrorCode('');
    setNoticeType('error');
    setUnauthorizedHost('');
    setCopiedHost(false);
    setShowRedirectOption(false);
    setSlowPopup(false);
    setLoading(true);

    try {
      const result = await popupPromise;
      if (attemptId !== attemptRef.current) return;
      const user = result.user;
      if (user) {
        setCloudUser(
          {
            uid: user.uid,
            displayName: user.displayName || 'Eastud User',
            email: user.email || '',
            photoURL: user.photoURL || '',
          },
          true
        );
      }
    } catch (err) {
      if (attemptId !== attemptRef.current) return;
      reportAuthFailure('Google sign-in error:', err);
    } finally {
      if (attemptId === attemptRef.current) {
        setLoading(false);
      }
    }
  };

  const handleRedirectSignIn = async () => {
    setError('');
    setErrorCode('');
    setNoticeType('error');
    setUnauthorizedHost('');
    setCopiedHost(false);
    setLoading(true);
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      reportAuthFailure('Google redirect launch error:', err, 'Redirect sign-in failed');
      setLoading(false);
    }
  };

  const handleCancelLoading = () => {
    attemptRef.current += 1;
    setLoading(false);
    setSlowPopup(false);
  };

  const handleNavClick = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    const id = href.replace('#', '');
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      id="home"
      className="min-h-screen w-full bg-white text-[#111113] font-inter antialiased overflow-x-clip relative selection:bg-zinc-900 selection:text-white"
    >
      {/* Fixed monochrome studio lighting behind glass — zero blue or purple tint */}
      <div aria-hidden="true" className="eastud-light-backdrop" />

      {/* Sticky Centered Liquid Glass Navbar */}
      <div className="sticky top-[24px] z-40 px-4 flex justify-center pointer-events-none">
        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto liquid-glass-nav w-fit max-w-full rounded-[16px] px-3 sm:px-4 py-2 flex items-center gap-3 sm:gap-7"
        >
          <a
            href="#home"
            onClick={(e) => handleNavClick(e, '#home')}
            className="flex items-center gap-2.5 shrink-0 whitespace-nowrap"
          >
            <BrandMark className="w-7 h-7" />
            <span className="font-fustat font-bold text-[19px] tracking-[-0.03em] text-[#111113]">
              Eastud
            </span>
          </a>

          <div className="hidden md:flex items-center gap-6">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className="text-[14px] font-medium text-zinc-600 hover:text-[#111113] transition-colors whitespace-nowrap shrink-0"
              >
                {link.label}
              </a>
            ))}
          </div>

          <button
            type="button"
            onClick={handleContinueWithGoogle}
            disabled={loading}
            className="group bg-[#111113] hover:bg-zinc-800 active:scale-[0.98] disabled:opacity-65 rounded-[12px] px-4 py-2 flex items-center gap-2 text-[14px] font-medium text-white whitespace-nowrap shrink-0 cursor-pointer transition-all"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <>
                <span>SignUp</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </>
            )}
          </button>
        </nav>
      </div>

      {/* Main Content Wrapper (1600px max-width) */}
      <main className="relative z-10 max-w-[1600px] mx-auto px-6 sm:px-10 lg:px-16">
        {/* Hero Section */}
        <section className="pt-12 sm:pt-16 lg:pt-12 pb-14 sm:pb-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center min-h-[calc(100vh-130px)]">
          {/* Hero Left */}
          <div className="lg:col-span-6 relative z-10">
            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: EASE_OUT }}
              className="font-fustat font-bold text-[44px] sm:text-[60px] lg:text-[75px] leading-[1.05] tracking-[-2px] text-[#111113] text-balance"
            >
              Work smarter,
              <br />
              achieve faster
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.08, ease: EASE_OUT }}
              className="mt-6 font-inter font-normal text-[17px] sm:text-[18px] leading-[1.55] tracking-[-0.4px] lg:tracking-[-0.8px] text-zinc-600 max-w-[520px]"
            >
              Effortlessly manage your projects, block distracting apps, keep YouTube focused on your study tasks, and hit every deadline with precision alarms.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.16, ease: EASE_OUT }}
              className="mt-9 flex flex-col sm:flex-row sm:items-center gap-4"
            >
              <button
                type="button"
                onClick={handleContinueWithGoogle}
                disabled={loading}
                className="group liquid-glass-cta rounded-[16px] pl-6 pr-2.5 py-2.5 inline-flex items-center justify-center gap-4 text-white font-inter font-medium text-[16px] tracking-[-0.01em] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-70 w-fit"
              >
                <span>{loading ? 'Connecting account…' : 'Get Started Now'}</span>
                <span className="w-10 h-10 rounded-full bg-white text-[#111113] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  )}
                </span>
              </button>

              <span className="inline-flex items-center gap-1.5 text-[13px] text-zinc-500">
                <Lock className="w-3.5 h-3.5 text-zinc-700" />
                Google account required
              </span>
            </motion.div>

            {(error || slowPopup || showRedirectOption) && (
              <div
                role={error && noticeType === 'error' ? 'alert' : 'status'}
                className={`mt-5 max-w-md px-4 py-3 rounded-[12px] border text-[13px] space-y-2.5 ${
                  error && noticeType === 'error'
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-zinc-50 border-zinc-200 text-zinc-700'
                }`}
              >
                {error ? (
                  <p>{error}</p>
                ) : (
                  <p>
                    Sign-in popup didn&apos;t open? Some browsers or embedded previews block popups.
                  </p>
                )}
                {errorCode && (
                  <p className="font-mono text-[11px] opacity-75">
                    Code: {errorCode}
                  </p>
                )}
                {unauthorizedHost && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(unauthorizedHost);
                          setCopiedHost(true);
                          window.setTimeout(() => setCopiedHost(false), 1800);
                        } catch {
                          pushToast({ type: 'warning', message: 'Copy failed', detail: unauthorizedHost });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111113] text-white text-[12px] font-medium hover:bg-zinc-800 cursor-pointer transition-colors"
                    >
                      {copiedHost ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedHost ? 'Copied' : 'Copy domain'}
                    </button>
                    {FIREBASE_AUTH_SETTINGS_URL && (
                      <a
                        href={FIREBASE_AUTH_SETTINGS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-[#111113] text-[12px] font-medium hover:bg-zinc-100 transition-colors"
                      >
                        Firebase Auth Settings
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <a
                      href={MAIN_APP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-[#111113] text-[12px] font-medium hover:bg-zinc-100 transition-colors"
                    >
                      Open Main App
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
                {(showRedirectOption || slowPopup || loading || isEmbedded) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {!unauthorizedHost && (showRedirectOption || slowPopup) && (
                      <button
                        type="button"
                        onClick={handleContinueWithGoogle}
                        disabled={loading}
                        className="px-3 py-1.5 rounded-lg bg-[#111113] text-white text-[12px] font-medium hover:bg-zinc-800 cursor-pointer transition-colors disabled:opacity-60"
                      >
                        Try Again
                      </button>
                    )}
                    {(isEmbedded || showRedirectOption || slowPopup) && !unauthorizedHost && (
                      <a
                        href={currentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-[#111113] text-[12px] font-medium hover:bg-zinc-100 transition-colors"
                      >
                        Open in New Tab
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {(showRedirectOption || slowPopup) && (
                      <button
                        type="button"
                        onClick={handleRedirectSignIn}
                        className="px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-[#111113] text-[12px] font-medium hover:bg-zinc-100 cursor-pointer transition-colors"
                      >
                        Continue with Redirect
                      </button>
                    )}
                    {loading && (
                      <button
                        type="button"
                        onClick={handleCancelLoading}
                        className="px-3 py-1.5 rounded-lg border border-zinc-300 bg-white text-[#111113] text-[12px] font-medium hover:bg-zinc-100 cursor-pointer transition-colors"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-[13px] text-zinc-600">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#111113]" />
                Focus Shield & app rules
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#111113]" />
                Study-only YouTube filter
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#111113]" />
                Ringing task alarms
              </span>
            </div>
          </div>

          {/* Hero Right — Crisp Monochrome Glass Orb */}
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.08, ease: EASE_OUT }}
            className="lg:col-span-6 relative flex items-center justify-center lg:justify-end"
          >
            <div className="relative w-full max-w-[500px] lg:max-w-[600px] aspect-square flex items-center justify-center lg:translate-x-6 orb-float">
              <div
                className="relative w-[84%] sm:w-[82%] aspect-square rounded-full overflow-hidden flex items-center justify-center"
                style={{
                  background:
                    'radial-gradient(circle at 38% 32%, #27272A 0%, #18181B 48%, #09090B 82%, #000000 100%)',
                  boxShadow:
                    '0 28px 60px -24px rgba(0, 0, 0, 0.35), inset 0 0 40px rgba(255, 255, 255, 0.08)',
                  isolation: 'isolate',
                }}
              >
                <video
                  src={ORB_VIDEO_URL}
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="metadata"
                  aria-hidden="true"
                  className="liquid-orb-video w-full h-full object-cover pointer-events-none relative z-10"
                />

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full z-20"
                  style={{
                    boxShadow:
                      'inset 0 2px 14px rgba(255,255,255,0.26), inset 0 -16px 32px rgba(0,0,0,0.45)',
                  }}
                />
              </div>
            </div>
          </motion.div>
        </section>

        {/* Footer Logos Section */}
        <section className="py-12 sm:py-16 border-t border-zinc-200 text-center">
          <p className="text-[14px] font-medium text-zinc-500 tracking-[-0.01em] mb-10">
            Trusted by Top-tier product companies
          </p>

          <div className="flex flex-wrap items-center justify-center gap-10 sm:gap-14 lg:gap-[100px] text-zinc-400">
            <svg width="124" height="28" viewBox="0 0 124 28" fill="none" aria-label="Northstar">
              <path d="M14 2L17.2 10.8L26 14L17.2 17.2L14 26L10.8 17.2L2 14L10.8 10.8L14 2Z" fill="currentColor" />
              <text x="34" y="20" fill="currentColor" fontFamily="Fustat, sans-serif" fontWeight="700" fontSize="18" letterSpacing="-0.5">Northstar</text>
            </svg>
            <svg width="108" height="28" viewBox="0 0 108 28" fill="none" aria-label="Kinetic">
              <rect x="2" y="5" width="7" height="18" rx="3.5" fill="currentColor" />
              <rect x="13" y="9" width="7" height="14" rx="3.5" fill="currentColor" fillOpacity="0.65" />
              <text x="28" y="20" fill="currentColor" fontFamily="Fustat, sans-serif" fontWeight="700" fontSize="18" letterSpacing="-0.5">Kinetic</text>
            </svg>
            <svg width="116" height="28" viewBox="0 0 116 28" fill="none" aria-label="Vertexia">
              <circle cx="12" cy="14" r="9" stroke="currentColor" strokeWidth="3.2" />
              <circle cx="12" cy="14" r="3" fill="currentColor" />
              <text x="30" y="20" fill="currentColor" fontFamily="Fustat, sans-serif" fontWeight="700" fontSize="18" letterSpacing="-0.5">Vertexia</text>
            </svg>
            <svg width="122" height="28" viewBox="0 0 122 28" fill="none" aria-label="Monolith">
              <path d="M4 22V8L13 4L22 8V22H4Z" fill="currentColor" fillOpacity="0.85" />
              <path d="M10 22V13H16V22H10Z" fill="#FFFFFF" />
              <text x="31" y="20" fill="currentColor" fontFamily="Fustat, sans-serif" fontWeight="700" fontSize="18" letterSpacing="-0.5">Monolith</text>
            </svg>
            <svg width="120" height="28" viewBox="0 0 120 28" fill="none" aria-label="PrismLab">
              <path d="M13 4L24 22H2L13 4Z" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />
              <text x="32" y="20" fill="currentColor" fontFamily="Fustat, sans-serif" fontWeight="700" fontSize="18" letterSpacing="-0.5">PrismLab</text>
            </svg>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="scroll-mt-24 py-20 sm:py-24">
          <div className="max-w-2xl">
            <p className="text-[12px] font-semibold text-zinc-500 tracking-[0.06em] uppercase">
              Features
            </p>
            <h2 className="mt-3 font-fustat font-bold text-[34px] sm:text-[44px] leading-[1.08] tracking-[-1.2px] text-[#111113]">
              Built for focused work, without noise
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {FEATURE_CARDS.map((card, idx) => {
              const Icon = card.icon;
              return (
                <motion.div
                  key={card.title}
                  {...revealInView(idx * 0.05)}
                  whileHover={{ y: -3, transition: { duration: 0.16, ease: EASE_OUT } }}
                  className="glass-card-light glass-card-hover rounded-[18px] p-6"
                >
                  <div className="w-10 h-10 rounded-[10px] bg-zinc-100 text-[#111113] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="mt-5 font-fustat font-bold text-[19px] tracking-[-0.02em] text-[#111113]">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-[1.6] text-zinc-600">
                    {card.desc}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* Company Section */}
        <section id="company" className="scroll-mt-24 py-20 sm:py-24 border-t border-zinc-200">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5">
              <p className="text-[12px] font-semibold text-zinc-500 tracking-[0.06em] uppercase">
                Company
              </p>
              <h2 className="mt-3 font-fustat font-bold text-[34px] sm:text-[42px] leading-[1.08] tracking-[-1.2px] text-[#111113]">
                Fast, minimal, and dependable
              </h2>
              <p className="mt-4 text-[16px] leading-[1.65] text-zinc-600">
                Eastud is engineered by the Suloro Development Team to stay fast, distraction-free, and grounded in real data.
              </p>
            </div>

            <div className="lg:col-span-7 divide-y divide-zinc-200 border-y border-zinc-200">
              {COMPANY_PILLARS.map((item) => (
                <div
                  key={item.label}
                  className="py-6 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 sm:gap-8"
                >
                  <h3 className="font-fustat font-bold text-[19px] tracking-[-0.02em] text-[#111113] shrink-0">
                    {item.label}
                  </h3>
                  <p className="text-[14px] leading-[1.6] text-zinc-600 sm:max-w-md sm:text-right">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section id="pricing" className="scroll-mt-24 py-20 sm:py-24 border-t border-zinc-200">
          <div className="text-center max-w-xl mx-auto">
            <p className="text-[12px] font-semibold text-zinc-500 tracking-[0.06em] uppercase">
              Pricing
            </p>
            <h2 className="mt-3 font-fustat font-bold text-[34px] sm:text-[44px] leading-[1.08] tracking-[-1.2px] text-[#111113]">
              Start free, stay focused
            </h2>
            <p className="mt-3 text-[16px] text-zinc-600">
              Sign in with Google to create your workspace and start organizing right away.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {PRICING_TIERS.map((tier, idx) => (
              <motion.div
                key={tier.name}
                {...revealInView(idx * 0.08)}
                className={`glass-card-light rounded-[20px] p-8 flex flex-col justify-between ${
                  tier.highlighted
                    ? '!border-2 !border-[#111113]'
                    : ''
                }`}
              >
                <div>
                  <h3 className="font-fustat font-bold text-[22px] text-[#111113]">
                    {tier.name}
                  </h3>
                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="font-fustat font-bold text-[44px] leading-none tracking-[-1.5px] text-[#111113]">
                      {tier.price}
                    </span>
                    <span className="text-[14px] text-zinc-500">{tier.period}</span>
                  </div>
                  <p className="mt-3 text-[14px] leading-[1.6] text-zinc-600">
                    {tier.desc}
                  </p>
                  <ul className="mt-6 space-y-3">
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-[14px] text-zinc-800">
                        <Check className="w-4 h-4 text-[#111113] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={handleContinueWithGoogle}
                  disabled={loading}
                  className={`group mt-8 w-full rounded-[12px] py-3.5 px-5 flex items-center justify-center gap-2 text-[15px] font-medium cursor-pointer transition-all active:scale-[0.98] disabled:opacity-70 ${
                    tier.highlighted
                      ? 'bg-[#111113] hover:bg-zinc-800 text-white'
                      : 'bg-zinc-100 hover:bg-zinc-200 text-[#111113]'
                  }`}
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>{tier.cta}</span>
                      <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </>
                  )}
                </button>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Minimal Footer */}
        <footer className="py-10 border-t border-zinc-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-[13px] text-zinc-500">
          <div className="flex items-center gap-2">
            <BrandMark className="w-5 h-5" />
            <span className="font-fustat font-bold text-[#111113]">Eastud</span>
            <span>· Plan Smart. Work Better. Achieve More.</span>
          </div>
          <p>© {new Date().getFullYear()} Suloro Development Team</p>
        </footer>
      </main>
    </div>
  );
}
