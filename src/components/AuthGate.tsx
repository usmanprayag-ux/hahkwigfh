import { useState, type MouseEvent } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Layers,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  Timer,
} from 'lucide-react';
import { APP_ICON_URL } from '../constants';
import { signInWithGoogle } from '../firebase/cloudService';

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
    icon: Sparkles,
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleContinueWithGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
        setError('Sign-in was cancelled. Please create or sign in to your account to continue.');
      } else if (msg.includes('popup-blocked')) {
        setError('Your browser blocked the sign-in popup. Please allow popups and try again.');
      } else {
        setError('Unable to sign in right now. Please check your connection and try again.');
      }
    } finally {
      setLoading(false);
    }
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
      {/* Subtle monochrome top wash — zero blue or purple tint */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[700px] z-0"
        style={{
          background:
            'radial-gradient(620px 420px at 10% -4%, rgba(0,0,0,0.045) 0%, rgba(0,0,0,0) 70%)',
        }}
      />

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
            <img
              src={APP_ICON_URL}
              alt="Eastud logo"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-[8px] object-cover"
            />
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
            className="bg-[#111113] hover:bg-zinc-800 active:scale-[0.98] disabled:opacity-65 rounded-[12px] px-4 py-2 flex items-center gap-2 text-[14px] font-medium text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <>
                <span>SignUp</span>
                <ArrowRight className="w-3.5 h-3.5" />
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
            <h1 className="font-fustat font-bold text-[44px] sm:text-[60px] lg:text-[75px] leading-[1.05] tracking-[-2px] text-[#111113] text-balance">
              Work smarter,
              <br />
              achieve faster
            </h1>

            <p className="mt-6 font-inter font-normal text-[17px] sm:text-[18px] leading-[1.55] tracking-[-0.4px] lg:tracking-[-0.8px] text-zinc-600 max-w-[520px]">
              Effortlessly manage your projects, block distracting apps, keep YouTube focused on your study tasks, and hit every deadline with precision alarms.
            </p>

            <div className="mt-9 flex flex-col sm:flex-row sm:items-center gap-4">
              <button
                type="button"
                onClick={handleContinueWithGoogle}
                disabled={loading}
                className="liquid-glass-cta rounded-[16px] pl-6 pr-2.5 py-2.5 inline-flex items-center justify-center gap-4 text-white font-inter font-medium text-[16px] tracking-[-0.01em] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-70 w-fit"
              >
                <span>{loading ? 'Connecting account…' : 'Get Started Now'}</span>
                <span className="w-10 h-10 rounded-full bg-white text-[#111113] flex items-center justify-center shrink-0">
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                </span>
              </button>

              <span className="inline-flex items-center gap-1.5 text-[13px] text-zinc-500">
                <Lock className="w-3.5 h-3.5 text-zinc-700" />
                Google account required
              </span>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-5 max-w-md px-4 py-3 rounded-[12px] bg-red-50 border border-red-200 text-[13px] text-red-700"
              >
                {error}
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
          <div className="lg:col-span-6 relative flex items-center justify-center lg:justify-end">
            <div className="relative w-full max-w-[500px] lg:max-w-[600px] aspect-square flex items-center justify-center lg:translate-x-6">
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
          </div>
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
            {FEATURE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="rounded-[18px] p-6 bg-white border border-zinc-200 hover:border-zinc-400 transition-colors"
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
                </div>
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
            {PRICING_TIERS.map((tier) => (
              <div
                key={tier.name}
                className={`rounded-[20px] p-8 flex flex-col justify-between ${
                  tier.highlighted
                    ? 'bg-zinc-50 border-2 border-[#111113]'
                    : 'bg-white border border-zinc-200'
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
                  className={`mt-8 w-full rounded-[12px] py-3.5 px-5 flex items-center justify-center gap-2 text-[15px] font-medium cursor-pointer transition-colors disabled:opacity-70 ${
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
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Minimal Footer */}
        <footer className="py-10 border-t border-zinc-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-[13px] text-zinc-500">
          <div className="flex items-center gap-2">
            <img
              src={APP_ICON_URL}
              alt="Eastud"
              referrerPolicy="no-referrer"
              className="w-5 h-5 rounded-[5px] object-cover"
            />
            <span className="font-fustat font-bold text-[#111113]">Eastud</span>
            <span>· Plan Smart. Work Better. Achieve More.</span>
          </div>
          <p>© {new Date().getFullYear()} Suloro Development Team</p>
        </footer>
      </main>
    </div>
  );
}
