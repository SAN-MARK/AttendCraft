import React, { useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  TrendingDown,
  TrendingUp,
  Bot,
  Send,
  CalendarPlus,
  Loader2,
  MessageSquarePlus,
} from 'lucide-react';
import { AttendanceLog, ChatMessage, Profile, Subject } from '../../types/attendstack';
import { calculateAttendanceMetrics, calculateSubjectBreakdown } from '../../lib/attendance';
import { requestAdvisorAdvice } from '../../lib/gemini';
import { buildRecoveryCalendarIcs, triggerFileDownload } from '../../lib/exports';
import { ProgressRing, StandingTag } from '../ui/Primitives';

interface AIAdvisorViewProps {
  profile: Profile;
  subjects: Subject[];
  attendanceLogs: AttendanceLog[];
  chatHistory: ChatMessage[];
  onAddChatMessages: (messages: ChatMessage[]) => void;
  onNotify: (text: string, tone?: 'success' | 'warning' | 'info') => void;
}

export function AIAdvisorView({
  profile,
  subjects,
  attendanceLogs,
  chatHistory,
  onAddChatMessages,
  onNotify,
}: AIAdvisorViewProps) {
  const overall = useMemo(
    () =>
      calculateAttendanceMetrics(attendanceLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
      }),
    [attendanceLogs, profile],
  );

  const breakdown = useMemo(
    () =>
      calculateSubjectBreakdown(subjects, attendanceLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
      }),
    [subjects, attendanceLogs, profile],
  );

  const [skipCount, setSkipCount] = useState(3);
  const [attendCount, setAttendCount] = useState(() =>
    Math.min(25, Math.max(5, overall.classesNeeded || 12)),
  );
  const [language, setLanguage] = useState<'tanglish' | 'english'>('tanglish');
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const skipSim = useMemo(
    () =>
      calculateAttendanceMetrics(attendanceLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
        simulateSkipExtra: skipCount,
      }),
    [attendanceLogs, profile, skipCount],
  );

  const attendSim = useMemo(
    () =>
      calculateAttendanceMetrics(attendanceLogs, {
        targetPercentage: profile.target_percentage,
        odCountsAsPresent: profile.od_counts_as_present,
        fineRule: profile.fine_rule,
        simulateAttendExtra: attendCount,
      }),
    [attendanceLogs, profile, attendCount],
  );

  const ringColor =
    overall.status === 'Safe'
      ? 'text-success'
      : overall.status === 'Warning'
        ? 'text-warning'
        : 'text-danger';

  const sendQuestion = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setFallbackNotice(null);
    setLoading(true);
    setQuestion('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    };

    const result = await requestAdvisorAdvice({
      question: trimmed,
      language,
      overall,
      breakdown,
      targetPct: profile.target_percentage,
      fineRule: profile.fine_rule,
      college: profile.college,
      degree: profile.degree,
      semester: profile.current_semester,
    });

    if (result.usedFallback && result.notice) {
      setFallbackNotice(result.notice);
    }

    const aiMsg: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      role: 'assistant',
      text: result.reply,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    };

    onAddChatMessages([userMsg, aiMsg]);
    setLoading(false);
  };

  const handleAddToCalendar = () => {
    const days = Math.max(1, Math.ceil(attendCount / Math.max(1, profile.daily_hours)));
    const ics = buildRecoveryCalendarIcs(
      `AttendStack Recovery — Reach ${profile.target_percentage}%`,
      `Attend next ${attendCount} classes continuously (${profile.daily_hours} hrs/day) to reach ${attendSim.percent.toFixed(1)}% attendance.`,
      days,
    );
    triggerFileDownload('AttendStack_Recovery_Plan.ics', ics, 'text/calendar;charset=utf-8');
    onNotify(`Recovery plan exported (${days} day${days === 1 ? '' : 's'} calendar invite).`, 'success');
  };

  const quickPrompts =
    language === 'tanglish'
      ? [
          'DS-la safe-ah irukena?',
          'Naalaiku 1 day leave edukalama?',
          'Fastest recovery plan sollu',
        ]
      : [
          'Am I safe in Data Structures?',
          'Can I take tomorrow off?',
          'Give me a recovery plan',
        ];

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-on-surface-variant">What-If Simulator</span>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            AI Advisor
          </h1>
        </div>
        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-surface-card border border-outline-variant">
          <button
            type="button"
            onClick={() => setLanguage('tanglish')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
              language === 'tanglish'
                ? 'bg-primary-container text-on-primary-container'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Tanglish AI</span>
          </button>
          <button
            type="button"
            onClick={() => setLanguage('english')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
              language === 'english'
                ? 'bg-primary-container text-on-primary-container'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            English
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Simulators */}
        <div className="lg:col-span-6 flex flex-col gap-4">
          <section className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <ProgressRing
                percent={overall.percent}
                size={72}
                strokeWidth={6}
                colorClass={ringColor}
                label={`${overall.percent.toFixed(1)}%`}
              />
              <div className="flex flex-col gap-1 min-w-0">
                <span className="font-display text-base font-semibold text-on-surface">
                  Current Standing
                </span>
                <span className="text-xs text-on-surface-variant tabular-nums">
                  {overall.effectivePresent} / {overall.conducted} hours attended
                </span>
              </div>
            </div>
            <StandingTag standing={overall.status} />
          </section>

          {/* Bunk Simulator (0–10 classes) */}
          <section className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-danger">Bunk simulator</span>
              <span className="font-display text-sm font-semibold text-on-surface tabular-nums">
                Skip {skipCount} {skipCount === 1 ? 'class' : 'classes'}
              </span>
            </div>

            <label className="flex flex-col gap-2">
              <span className="text-xs text-on-surface-variant">If I skip X classes (0–10)...</span>
              <input
                type="range"
                min={0}
                max={10}
                value={skipCount}
                onChange={(e) => setSkipCount(Number(e.target.value))}
                style={{ '--slider-color': 'var(--color-danger)' } as React.CSSProperties}
                className="w-full attend-slider cursor-pointer"
              />
            </label>

            <div
              className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                skipSim.status === 'Safe'
                  ? 'bg-success-container border-success text-on-success-container'
                  : skipSim.status === 'Warning'
                    ? 'bg-warning-container border-warning text-on-warning-container'
                    : 'bg-danger-container border-danger text-on-danger-container'
              }`}
            >
              <span className="font-display text-sm font-semibold tabular-nums">
                {overall.percent.toFixed(1)}% → {skipSim.percent.toFixed(1)}% — {skipSim.status}
              </span>
              <TrendingDown className="w-4 h-4 shrink-0" aria-hidden="true" />
            </div>
          </section>

          {/* Recovery Mode */}
          <section className="bg-surface-card border border-outline-variant rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-success">Recovery mode</span>
              <span className="font-display text-sm font-semibold text-on-surface tabular-nums">
                Attend {attendCount} {attendCount === 1 ? 'class' : 'classes'}
              </span>
            </div>

            <label className="flex flex-col gap-2">
              <span className="text-xs text-on-surface-variant">
                If I attend next X classes continuously...
              </span>
              <input
                type="range"
                min={0}
                max={30}
                value={attendCount}
                onChange={(e) => setAttendCount(Number(e.target.value))}
                style={{ '--slider-color': 'var(--color-success)' } as React.CSSProperties}
                className="w-full attend-slider cursor-pointer"
              />
            </label>

            <div
              className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                attendSim.status === 'Safe'
                  ? 'bg-success-container border-success text-on-success-container'
                  : 'bg-warning-container border-warning text-on-warning-container'
              }`}
            >
              <span className="font-display text-sm font-semibold tabular-nums">
                Attend {attendCount} classes → {attendSim.percent.toFixed(1)}% {attendSim.status}
              </span>
              <TrendingUp className="w-4 h-4 shrink-0" aria-hidden="true" />
            </div>
          </section>
        </div>

        {/* Right: Tanglish AI Chat */}
        <section className="lg:col-span-6 bg-primary-container border border-primary rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-sm font-semibold text-on-primary-container">
                  AttendStack AI
                </h2>
                <p className="text-xs text-on-primary-container/80 tabular-nums">
                  {overall.conducted} conducted hours analyzed
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.focus()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:opacity-90 whitespace-nowrap"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>Ask AI more</span>
              </button>
              <button
                type="button"
                onClick={handleAddToCalendar}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-card border border-outline-variant text-on-surface text-xs font-semibold hover:border-primary transition-colors whitespace-nowrap"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-primary" />
                <span className="hidden sm:inline">Add recovery plan</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 max-h-[320px] overflow-y-auto pr-1">
            {chatHistory.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'assistant'
                    ? 'bg-surface-card/90 text-on-surface border border-outline-variant/60'
                    : 'bg-primary text-on-primary self-end max-w-[88%] font-medium'
                }`}
              >
                <p>{msg.text}</p>
                <span
                  className={`block mt-1 text-[11px] tabular-nums ${
                    msg.role === 'assistant' ? 'text-on-surface-variant' : 'text-on-primary/75'
                  }`}
                >
                  {msg.timestamp}
                </span>
              </div>
            ))}
            {loading && (
              <div className="bg-surface-card/90 border border-outline-variant/60 rounded-xl px-4 py-3 text-sm text-on-surface-variant inline-flex items-center gap-2 self-start">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                <span>Calculating your best move...</span>
              </div>
            )}
          </div>

          {fallbackNotice && (
            <div className="rounded-xl bg-surface-card/80 border border-outline-variant px-3.5 py-2 text-xs text-on-surface-variant">
              {fallbackNotice}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={loading}
                onClick={() => sendQuestion(prompt)}
                className="px-3 py-1.5 rounded-full bg-surface-card/85 border border-outline-variant text-xs font-medium text-on-surface hover:border-primary transition-colors disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(question);
            }}
            className="flex items-center gap-2 pt-1"
          >
            <input
              ref={inputRef}
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                language === 'tanglish'
                  ? 'Ask in Tanglish... e.g. Naalaiku bunk adikalama?'
                  : 'Ask anything about your attendance...'
              }
              className="flex-1 min-w-0 min-h-[44px] px-4 rounded-xl bg-surface-card border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !question.trim()}
              aria-label="Send question"
              className="min-h-[44px] px-4 rounded-xl bg-primary text-on-primary font-semibold text-sm inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
