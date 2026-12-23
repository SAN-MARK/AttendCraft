import React, { useState } from 'react';
import { Cloud, Link2, Loader2, ShieldCheck, ArrowRight } from 'lucide-react';

interface AuthGateScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onContinueOffline: () => void;
  authError: string | null;
}

export function AuthGateScreen({
  onGoogleSignIn,
  onContinueOffline,
  authError,
}: AuthGateScreenProps) {
  const [loading, setLoading] = useState(false);

  const handleSignIn = async () => {
    setLoading(true);
    try {
      await onGoogleSignIn();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-surface-card border border-outline-variant rounded-3xl p-7 sm:p-8 flex flex-col gap-6 shadow-2xl">
        {/* Brand Lockup */}
        <div className="flex flex-col items-center text-center gap-3">
          <div className="w-16 h-16 rounded-full border-2 border-[#00E5FF] bg-[#0A0E17] overflow-hidden flex items-center justify-center shadow-[0_0_24px_rgba(0,229,255,0.4)]">
            <img
              src="/assets/aistudio/AttendCraft_1a19fc3f.png"
              alt="AttendStack logo"
              className="w-full h-full object-cover scale-[1.18]"
              draggable={false}
            />
          </div>
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-2xl font-bold tracking-tight text-on-surface">
              Welcome to AttendStack
            </h1>
            <p className="text-sm text-on-surface-variant">
              Sign in with Google to store your attendance, timetable URLs, and semester dates in Firebase.
            </p>
          </div>
        </div>

        {/* Highlights */}
        <div className="flex flex-col gap-2.5 bg-surface-low border border-outline-variant rounded-2xl p-4">
          <div className="flex items-center gap-3 text-xs text-on-surface">
            <Cloud className="w-4 h-4 text-primary shrink-0" />
            <span>Automatic Firebase cloud sync across mobile &amp; desktop</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-on-surface">
            <Link2 className="w-4 h-4 text-success shrink-0" />
            <span>Import &amp; share weekly class timetables via live URL</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-on-surface">
            <ShieldCheck className="w-4 h-4 text-warning shrink-0" />
            <span>Private account isolation — only you can access your logs</span>
          </div>
        </div>

        {authError && (
          <div
            role="alert"
            className="rounded-xl border border-danger bg-danger-container text-on-danger-container px-4 py-3 text-xs font-medium"
          >
            {authError}
          </div>
        )}

        {/* Primary Google Sign-In CTA */}
        <div className="flex flex-col gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={handleSignIn}
            className="w-full min-h-[50px] inline-flex items-center justify-center gap-3 px-5 rounded-2xl bg-white text-slate-900 border border-slate-200 font-display text-sm sm:text-base font-semibold hover:bg-slate-50 active:scale-[0.99] transition-all disabled:opacity-60 shadow-sm"
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin text-slate-700" />
            ) : (
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
            )}
            <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={onContinueOffline}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 rounded-2xl bg-surface-low border border-outline-variant text-sm font-semibold text-on-surface-variant hover:text-on-surface hover:border-primary transition-colors"
          >
            <span>Continue in Offline Demo Mode</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
