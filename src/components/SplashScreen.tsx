import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export const SPLASH_SESSION_KEY = 'attendcraft_splash_seen';

interface SplashScreenProps {
  onComplete: () => void;
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const prefersReducedMotion = useReducedMotion();
  const [exiting, setExiting] = useState(false);

  const handleDismiss = () => {
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setExiting(true);
    window.setTimeout(onComplete, prefersReducedMotion ? 150 : 380);
  };

  useEffect(() => {
    const startExitAt = prefersReducedMotion ? 1400 : 2350;
    const finishAt = prefersReducedMotion ? 1650 : 3000;

    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, startExitAt);

    const doneTimer = window.setTimeout(() => {
      try {
        sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
      } catch {
        // ignore storage errors
      }
      onComplete();
    }, finishAt);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete, prefersReducedMotion]);

  const circumference = 2 * Math.PI * 92;

  return (
    <motion.div
      role="dialog"
      aria-label="AttendCraft welcome screen"
      initial={{ opacity: 1 }}
      animate={
        exiting
          ? { opacity: 0, scale: prefersReducedMotion ? 1 : 1.06 }
          : { opacity: 1, scale: 1 }
      }
      transition={{ duration: prefersReducedMotion ? 0.2 : 0.65, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-50 bg-[#0A0E17] text-white flex flex-col items-center justify-center px-6 overflow-hidden select-none"
    >
      {/* Subtle Ambient Radial Glow */}
      <motion.div
        aria-hidden="true"
        initial={prefersReducedMotion ? { opacity: 0.45, scale: 1 } : { opacity: 0, scale: 0.45 }}
        animate={{ opacity: [0, 0.55, 0.75, 0.45], scale: [0.45, 1, 1.12, 1.05] }}
        transition={{ duration: prefersReducedMotion ? 0.2 : 2.2, ease: 'easeOut' }}
        className="pointer-events-none absolute w-[340px] h-[340px] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(0,229,255,0.28) 0%, rgba(16,185,129,0.16) 45%, rgba(10,14,23,0) 75%)',
        }}
      />

      {/* Optional Top-Right Skip Button */}
      <button
        type="button"
        onClick={handleDismiss}
        className="fixed top-5 right-5 z-20 px-3.5 py-1.5 rounded-full bg-[#131A26]/85 border border-[#1F2A3C] text-xs font-semibold text-[#9CA3AF] hover:text-[#00E5FF] hover:border-[#00E5FF] transition-colors"
      >
        Skip →
      </button>

      {/* Safe Centered Composition (9:16 & 1:1 Friendly) */}
      <motion.div
        animate={exiting && !prefersReducedMotion ? { scale: 1.08 } : { scale: 1 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 flex flex-col items-center justify-center gap-7"
      >
        {/* Circular Logo Stage (168px medallion inside 196px orbital halo) */}
        <div className="relative w-[196px] h-[196px] flex items-center justify-center">
          {/* 0.0–0.8s: Outer Drawing Cyan SVG Ring */}
          <svg
            viewBox="0 0 200 200"
            className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="splashRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#00E5FF" />
                <stop offset="100%" stopColor="#10B981" />
              </linearGradient>
            </defs>
            <motion.circle
              cx="100"
              cy="100"
              r="92"
              fill="none"
              stroke="url(#splashRingGrad)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              initial={{ strokeDashoffset: prefersReducedMotion ? 0 : circumference, opacity: 0.4 }}
              animate={{ strokeDashoffset: 0, opacity: [0.4, 1, 0.85] }}
              transition={{ duration: prefersReducedMotion ? 0.1 : 0.78, ease: [0.22, 1, 0.36, 1] }}
            />
          </svg>

          {/* 0.0–0.8s: Crisp Rim Light Accent */}
          {!prefersReducedMotion && (
            <motion.div
              aria-hidden="true"
              initial={{ rotate: 0, opacity: 0 }}
              animate={{ rotate: 360, opacity: [0, 0.9, 0.85, 0] }}
              transition={{
                rotate: { duration: 2.2, ease: 'linear', repeat: Infinity },
                opacity: { duration: 2.1, times: [0, 0.15, 0.78, 1] },
              }}
              className="absolute inset-0 pointer-events-none"
            >
              <span className="absolute top-[5px] left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#00E5FF] shadow-[0_0_8px_#00E5FF]" />
              <span className="absolute bottom-[8px] left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#10B981] shadow-[0_0_8px_#10B981]" />
            </motion.div>
          )}

          {/* Centered Circular Medallion (168px) with Cyan Neon Border */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.9 }}
            animate={{
              opacity: 1,
              scale: 1,
              boxShadow: [
                '0 0 18px rgba(0,229,255,0.45)',
                '0 0 32px rgba(0,229,255,0.75)',
                '0 0 26px rgba(16,185,129,0.5)',
              ],
            }}
            transition={{
              opacity: { delay: prefersReducedMotion ? 0 : 0.2, duration: 0.4 },
              scale: { delay: prefersReducedMotion ? 0 : 0.2, duration: 0.5, ease: [0.16, 1, 0.3, 1] },
              boxShadow: { delay: 0.8, duration: 1.3, ease: 'easeInOut' },
            }}
            className="relative w-[168px] h-[168px] rounded-full border-2 border-[#00E5FF] bg-[#0A0E17] overflow-hidden flex items-center justify-center shadow-[0_0_30px_rgba(0,229,255,0.65)]"
          >
            {/* 0.8–1.6s: Exact Attached AttendCraft Logo ("A" cyan -> "C" + checkmark emerald reveal) */}
            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 1, scale: 1, clipPath: 'inset(0 0% 0 0)' }
                  : {
                      opacity: 0,
                      scale: 0.92,
                      clipPath: 'inset(0 100% 0 0)',
                    }
              }
              animate={{
                opacity: 1,
                scale: 1,
                clipPath: ['inset(0 100% 0 0)', 'inset(0 48% 0 0)', 'inset(0 0% 0 0)'],
              }}
              transition={{
                delay: prefersReducedMotion ? 0 : 0.72,
                duration: prefersReducedMotion ? 0.1 : 0.82,
                times: [0, 0.45, 1],
                ease: [0.16, 1, 0.3, 1],
              }}
              className="w-full h-full flex items-center justify-center bg-[#0A0E17]"
            >
              <img
                src="/assets/aistudio/AttendCraft_1a19fc3f.png"
                alt="AttendCraft monogram logo"
                className="w-full h-full object-cover scale-[1.18] pointer-events-none"
                draggable={false}
              />
            </motion.div>

            {/* Inner dark rim mask to prevent any white outer edge from source image */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-inset ring-[#0A0E17]"
            />

            {/* Metallic Neon Shine Sweep across the Monogram & Exit Wipe */}
            {!prefersReducedMotion && (
              <motion.div
                aria-hidden="true"
                initial={{ x: '-140%', opacity: 0 }}
                animate={{ x: ['-140%', '150%'], opacity: [0, 0.7, 0] }}
                transition={{ delay: 1.25, duration: 0.65, ease: 'easeInOut' }}
                className="pointer-events-none absolute inset-y-0 w-16 -skew-x-12 bg-gradient-to-r from-transparent via-[#00E5FF]/35 to-transparent"
              />
            )}
          </motion.div>
        </div>

        {/* 1.6–2.2s: Brand Title & Tagline */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            delay: prefersReducedMotion ? 0 : 1.58,
            duration: prefersReducedMotion ? 0.1 : 0.52,
            ease: [0.16, 1, 0.3, 1],
          }}
          className="flex flex-col items-center text-center gap-1.5"
        >
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Attend<span className="text-[#00E5FF]">Craft</span>
          </h1>
          <p className="text-xs sm:text-sm font-medium tracking-[0.22em] uppercase text-[#67E8F9]/85">
            Stack. Track. Report.
          </p>
        </motion.div>
      </motion.div>

      {/* 2.2–3.0s: Final Glow Sweep */}
      {!prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          initial={{ x: '-120%', opacity: 0 }}
          animate={exiting ? { x: '120%', opacity: [0, 0.45, 0] } : { x: '-120%', opacity: 0 }}
          transition={{ duration: 0.65, ease: 'easeInOut' }}
          className="pointer-events-none fixed inset-0 bg-gradient-to-r from-transparent via-[#00E5FF]/15 to-transparent"
        />
      )}
    </motion.div>
  );
}
