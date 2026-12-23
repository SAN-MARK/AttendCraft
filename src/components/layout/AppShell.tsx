import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CalendarCheck2,
  PieChart,
  Sparkles,
  Clock,
  LayoutGrid,
  BarChart3,
  Trophy,
  Settings,
  Layers,
  SlidersHorizontal,
  Sun,
  Moon,
  HardDrive,
  Cloud,
  LogIn,
  LogOut,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { AppView, Profile } from '../../types/attendstack';
import { useTheme } from '../../context/ThemeContext';
import { OfflineIndicator, PWAInstallButton } from '../ui/Primitives';

interface AppShellProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  profile: Profile;
  percent: number;
  streakDays: number;
  unreadAlertsCount: number;
  authUser: User | null;
  cloudSyncing: boolean;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

interface NavItem {
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'main' | 'tools' | 'account';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'today', label: 'Today', icon: CalendarCheck2, group: 'main' },
  { id: 'stacker', label: 'Stacker', icon: PieChart, group: 'main' },
  { id: 'timetable', label: 'Timetable', icon: Clock, group: 'main' },
  { id: 'advisor', label: 'AI Advisor', icon: Sparkles, group: 'main' },
  { id: 'maker', label: 'Maker', icon: LayoutGrid, group: 'tools' },
  { id: 'report', label: 'Report', icon: BarChart3, group: 'tools' },
  { id: 'achievements', label: 'Streaks', icon: Trophy, group: 'tools' },
  { id: 'setup', label: 'Setup', icon: SlidersHorizontal, group: 'account' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'account' },
];

// Confirmed 5-tab mobile bottom nav: Today, Stacker, Maker, Report, Settings
const MOBILE_TABS: Array<{
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  match: AppView[];
}> = [
  { id: 'today', label: 'Today', icon: CalendarCheck2, match: ['today', 'timetable'] },
  { id: 'stacker', label: 'Stacker', icon: PieChart, match: ['stacker', 'advisor'] },
  { id: 'maker', label: 'Maker', icon: LayoutGrid, match: ['maker'] },
  { id: 'report', label: 'Report', icon: BarChart3, match: ['report', 'achievements'] },
  { id: 'settings', label: 'Settings', icon: Settings, match: ['settings', 'setup'] },
];

export function AppShell({
  activeView,
  onNavigate,
  profile,
  percent,
  streakDays,
  unreadAlertsCount,
  authUser,
  cloudSyncing,
  onGoogleSignIn,
  onSignOut,
  children,
}: AppShellProps) {
  const { resolvedTheme, toggleTheme } = useTheme();

  const standingColor =
    percent >= profile.target_percentage
      ? 'text-success'
      : percent >= profile.fine_rule.below
        ? 'text-warning'
        : 'text-danger';

  const renderGroup = (group: NavItem['group'], title: string) => (
    <div className="flex flex-col gap-1">
      <div className="px-3 pb-1 text-xs font-medium text-on-surface-variant">{title}</div>
      {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
        const Icon = item.icon;
        const active = activeView === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
              active
                ? 'bg-primary-container text-primary'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-high'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {item.id === 'timetable' && unreadAlertsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-warning-container text-on-warning-container text-[10px] font-bold tabular-nums">
                {unreadAlertsCount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-surface text-on-surface flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-surface-low border-r border-outline-variant p-5 gap-5 overflow-y-auto">
        <button
          type="button"
          onClick={() => onNavigate('today')}
          className="flex items-center gap-3 text-left"
        >
          <div className="w-9 h-9 rounded-xl bg-primary-container border border-primary flex items-center justify-center text-primary shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-on-surface whitespace-nowrap">
            AttendStack
          </span>
        </button>

        <nav aria-label="Sidebar navigation" className="flex flex-col gap-5 flex-1">
          {renderGroup('main', 'Daily Tracking')}
          {renderGroup('tools', 'Studio & Reports')}
          {renderGroup('account', 'Preferences')}
        </nav>

        <PWAInstallButton />

        {/* Sidebar Summary */}
        <div className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-on-surface-variant truncate">
              {profile.degree} · Sem {profile.current_semester}
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-1.5 rounded-lg bg-surface-high text-on-surface-variant hover:text-primary transition-colors"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
          <div className="flex items-baseline justify-between">
            <span className={`font-display text-xl font-bold tabular-nums ${standingColor}`}>
              {percent.toFixed(1)}%
            </span>
            <span className="text-xs text-on-surface-variant tabular-nums">
              {streakDays}d streak
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-outline-variant">
            {authUser ? (
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {authUser.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt={authUser.displayName || 'Google user'}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <Cloud className="w-4 h-4 text-success shrink-0" />
                )}
                <span className="text-[11px] font-medium text-on-surface truncate">
                  {cloudSyncing ? 'Syncing...' : authUser.displayName || authUser.email}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Sign out"
                  title="Sign out"
                  className="p-1 rounded-lg text-on-surface-variant hover:text-danger shrink-0 ml-auto"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onGoogleSignIn}
                className="w-full min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary-container text-primary text-xs font-semibold hover:opacity-90"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
          {!authUser && (
            <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant truncate">
              <HardDrive className="w-3 h-3 text-primary shrink-0" />
              <span>Offline Demo Mode</span>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Compact Header Bar */}
        <div className="lg:hidden sticky top-0 z-20 bg-surface/95 backdrop-blur-md border-b border-outline-variant px-4 py-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigate('today')}
            className="flex items-center gap-2 shrink-0"
          >
            <div className="w-7 h-7 rounded-lg bg-primary-container border border-primary flex items-center justify-center text-primary">
              <Layers className="w-4 h-4" />
            </div>
            <span className="font-display text-sm font-bold text-on-surface whitespace-nowrap">
              AttendStack
            </span>
          </button>

          <div className="flex items-center gap-1">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => onNavigate('timetable')}
              aria-label="Timetable & Alerts"
              className={`min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center transition-colors ${
                activeView === 'timetable' ? 'bg-primary-container text-primary' : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Clock className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('advisor')}
              aria-label="AI Advisor & Simulator"
              className={`min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center transition-colors ${
                activeView === 'advisor' ? 'bg-primary-container text-primary' : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('achievements')}
              aria-label="Streaks & Badges"
              className={`min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center transition-colors ${
                activeView === 'achievements' ? 'bg-primary-container text-primary' : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Trophy className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('setup')}
              aria-label="Setup Wizard"
              className={`min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center transition-colors ${
                activeView === 'setup' ? 'bg-primary-container text-primary' : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            {authUser ? (
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                aria-label="Google Account"
                className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center"
              >
                {authUser.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt={authUser.displayName || 'Account'}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover border border-primary"
                  />
                ) : (
                  <Cloud className="w-4 h-4 text-success" />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoogleSignIn}
                aria-label="Sign in with Google"
                className="min-h-[36px] px-2.5 rounded-xl bg-primary-container text-primary text-[11px] font-semibold whitespace-nowrap"
              >
                Google Login
              </button>
            )}
          </div>
        </div>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 lg:pt-8 pb-24 lg:pb-12">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <OfflineIndicator />

      {/* Mobile Bottom 5-Tab Navigation */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface-low/95 backdrop-blur-md border-t border-outline-variant px-1.5 py-1"
      >
        <ul className="grid grid-cols-5 items-center max-w-md mx-auto">
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = tab.match.includes(activeView);
            return (
              <li key={tab.id}>
                <button
                  type="button"
                  onClick={() => onNavigate(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors ${
                    active ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[11px] font-semibold leading-none">{tab.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
