import React, { useMemo, useState } from 'react';
import {
  Layers,
  Landmark,
  GraduationCap,
  Plus,
  Trash2,
  ArrowRight,
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  CalendarDays,
} from 'lucide-react';
import { Profile, Semester, Subject } from '../../types/attendstack';
import { DEGREES, SUBJECT_COLORS, UNIVERSITIES } from '../../data/seedData';
import { ToggleSwitch } from '../ui/Primitives';

interface SetupWizardViewProps {
  profile: Profile;
  semester: Semester;
  subjects: Subject[];
  onCompleteSetup: (nextProfile: Profile, nextSemester: Semester, nextSubjects: Subject[]) => void;
}

export function SetupWizardView({
  profile,
  semester,
  subjects,
  onCompleteSetup,
}: SetupWizardViewProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [draftProfile, setDraftProfile] = useState<Profile>({
    ...profile,
    fine_rule: { ...profile.fine_rule },
  });
  const [draftStartDate, setDraftStartDate] = useState<string>(semester.start_date);
  const [draftEndDate, setDraftEndDate] = useState<string>(semester.end_date);
  const [draftSubjects, setDraftSubjects] = useState<Subject[]>(() =>
    subjects.map((s) => ({ ...s })),
  );

  const [newSubName, setNewSubName] = useState('');
  const [newSubCode, setNewSubCode] = useState('');
  const [newSubHours, setNewSubHours] = useState(5);
  const [newSubColor, setNewSubColor] = useState(SUBJECT_COLORS[0]);

  const weeklyTarget = draftProfile.daily_hours * draftProfile.working_days;
  const totalWeeklyHours = useMemo(
    () => draftSubjects.reduce((sum, s) => sum + (Number(s.weekly_hours) || 0), 0),
    [draftSubjects],
  );

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubName.trim()) return;
    const weekly = Math.max(1, Number(newSubHours) || 4);
    setDraftSubjects((prev) => [
      ...prev,
      {
        id: `sub-${Date.now()}`,
        semester_id: semester.id,
        name: newSubName.trim(),
        code: newSubCode.trim().toUpperCase() || `SUB${prev.length + 1}`,
        weekly_hours: weekly,
        color: newSubColor,
        total_planned_hours: weekly * 15,
        faculty: 'Assigned Faculty',
        room: 'Room 201',
      },
    ]);
    setNewSubName('');
    setNewSubCode('');
    setNewSubColor(SUBJECT_COLORS[(draftSubjects.length + 1) % SUBJECT_COLORS.length]);
  };

  const handleRemoveSubject = (id: string) => {
    if (draftSubjects.length <= 1) return;
    setDraftSubjects((prev) => prev.filter((s) => s.id !== id));
  };

  const handleUpdateSubject = (id: string, patch: Partial<Subject>) => {
    setDraftSubjects((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const merged = { ...s, ...patch };
        if (patch.weekly_hours !== undefined) {
          merged.total_planned_hours = Math.max(1, patch.weekly_hours) * 15;
        }
        return merged;
      }),
    );
  };

  const handleFinish = () => {
    const safeStart = draftStartDate || semester.start_date;
    const safeEnd =
      draftEndDate && draftEndDate >= safeStart ? draftEndDate : safeStart;
    const nextSemester: Semester = {
      ...semester,
      number: draftProfile.current_semester,
      name: `Sem ${draftProfile.current_semester}`,
      start_date: safeStart,
      end_date: safeEnd,
    };
    onCompleteSetup(draftProfile, nextSemester, draftSubjects);
  };

  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-6">
      {/* Header */}
      <header className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-container border border-primary flex items-center justify-center text-primary">
              <Layers className="w-5 h-5" />
            </div>
            <span className="font-display text-xl font-bold text-on-surface tracking-tight">
              AttendStack
            </span>
          </div>
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-card border border-outline-variant text-xs font-semibold text-primary tabular-nums">
            Step {step} of 2
          </span>
        </div>

        <div className="flex flex-col gap-1">
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            {step === 1 ? 'Setup your semester' : 'Configure your subjects'}
          </h1>
          <p className="text-sm text-on-surface-variant">
            {step === 1
              ? `Configure your ${draftProfile.university} rules, daily hours, and fine threshold.`
              : `Balance weekly hours against ${weeklyTarget} hrs/week (${draftProfile.daily_hours} hrs × ${draftProfile.working_days} days).`}
          </p>
        </div>
      </header>

      {/* Step 1: Academic Rules */}
      {step === 1 && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col gap-1.5">
              <span className="text-xs font-medium text-on-surface-variant">Student Name</span>
              <input
                type="text"
                value={draftProfile.full_name}
                onChange={(e) => setDraftProfile({ ...draftProfile, full_name: e.target.value })}
                className="bg-transparent font-display text-base font-semibold text-on-surface focus:outline-none"
              />
            </label>
            <label className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col gap-1.5">
              <span className="text-xs font-medium text-on-surface-variant">Register No</span>
              <input
                type="text"
                value={draftProfile.register_no}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, register_no: e.target.value.toUpperCase() })
                }
                className="bg-transparent font-mono text-base font-semibold text-on-surface focus:outline-none"
              />
            </label>
          </div>

          <label className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col gap-1.5">
            <span className="text-xs font-medium text-on-surface-variant">University</span>
            <div className="flex items-center gap-2.5">
              <Landmark className="w-4 h-4 text-primary shrink-0" />
              <select
                value={draftProfile.university}
                onChange={(e) => setDraftProfile({ ...draftProfile, university: e.target.value })}
                className="w-full bg-surface-card font-display text-sm sm:text-base font-semibold text-on-surface focus:outline-none"
              >
                {UNIVERSITIES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </label>

          <label className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col gap-1.5">
            <span className="text-xs font-medium text-on-surface-variant">College Name</span>
            <div className="flex items-center gap-2.5">
              <GraduationCap className="w-4 h-4 text-primary shrink-0" />
              <input
                type="text"
                value={draftProfile.college}
                onChange={(e) => setDraftProfile({ ...draftProfile, college: e.target.value })}
                className="w-full bg-transparent font-display text-sm sm:text-base font-semibold text-on-surface focus:outline-none"
              />
            </div>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col gap-1.5">
              <span className="text-xs font-medium text-on-surface-variant">Degree</span>
              <select
                value={draftProfile.degree}
                onChange={(e) => setDraftProfile({ ...draftProfile, degree: e.target.value })}
                className="bg-surface-card font-display text-base font-semibold text-on-surface focus:outline-none"
              >
                {DEGREES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col gap-1.5">
              <span className="text-xs font-medium text-on-surface-variant">Semester</span>
              <select
                value={draftProfile.current_semester}
                onChange={(e) =>
                  setDraftProfile({ ...draftProfile, current_semester: Number(e.target.value) })
                }
                className="bg-surface-card font-display text-base font-semibold text-on-surface focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6].map((num) => (
                  <option key={num} value={num}>
                    Sem {num}
                  </option>
                ))}
              </select>
            </label>
            <label className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col gap-1.5">
              <span className="text-xs font-medium text-on-surface-variant">Academic Year</span>
              <input
                type="text"
                value={draftProfile.academic_year}
                onChange={(e) => setDraftProfile({ ...draftProfile, academic_year: e.target.value })}
                className="bg-transparent font-display text-base font-semibold text-on-surface focus:outline-none"
              />
            </label>
          </div>

          <div className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-primary shrink-0" />
                <span className="text-xs font-semibold text-on-surface">
                  Semester Dates (Start → End)
                </span>
              </div>
              <span className="text-[11px] text-on-surface-variant tabular-nums">
                Tracks Present, Absent, OD &amp; Holiday across this span
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-variant">
                  Date of Sem Start
                </span>
                <input
                  type="date"
                  value={draftStartDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    setDraftStartDate(val);
                    if (draftEndDate && draftEndDate < val) {
                      setDraftEndDate(val);
                    }
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm font-semibold text-on-surface tabular-nums focus:outline-none focus:border-primary"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-on-surface-variant">
                  Date of Sem End
                </span>
                <input
                  type="date"
                  min={draftStartDate}
                  value={draftEndDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    setDraftEndDate(val < draftStartDate ? draftStartDate : val);
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm font-semibold text-on-surface tabular-nums focus:outline-none focus:border-primary"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col gap-2">
              <span className="text-xs font-medium text-on-surface-variant">Daily class hours</span>
              <div className="flex items-center justify-between">
                <span className="font-display text-base font-semibold text-primary tabular-nums">
                  {draftProfile.daily_hours} hrs/day
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftProfile({
                        ...draftProfile,
                        daily_hours: Math.max(1, draftProfile.daily_hours - 1),
                      })
                    }
                    className="w-8 h-8 rounded-lg bg-surface-high text-on-surface font-semibold"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftProfile({
                        ...draftProfile,
                        daily_hours: Math.min(8, draftProfile.daily_hours + 1),
                      })
                    }
                    className="w-8 h-8 rounded-lg bg-surface-high text-on-surface font-semibold"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col gap-2">
              <span className="text-xs font-medium text-on-surface-variant">Working days / week</span>
              <div className="flex items-center justify-between">
                <span className="font-display text-base font-semibold text-primary tabular-nums">
                  {draftProfile.working_days} days
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftProfile({
                        ...draftProfile,
                        working_days: Math.max(5, draftProfile.working_days - 1),
                      })
                    }
                    className="w-8 h-8 rounded-lg bg-surface-high text-on-surface font-semibold"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftProfile({
                        ...draftProfile,
                        working_days: Math.min(6, draftProfile.working_days + 1),
                      })
                    }
                    className="w-8 h-8 rounded-lg bg-surface-high text-on-surface font-semibold"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-on-surface-variant">Target Attendance %</span>
              <span className="font-display text-base font-bold text-success tabular-nums">
                {draftProfile.target_percentage}%
              </span>
            </div>
            <input
              type="range"
              min={65}
              max={90}
              value={draftProfile.target_percentage}
              onChange={(e) =>
                setDraftProfile({ ...draftProfile, target_percentage: Number(e.target.value) })
              }
              className="w-full attend-slider cursor-pointer"
            />
          </div>

          <div className="bg-surface-card border border-outline-variant rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-on-surface-variant">Fine Amount (₹)</span>
              <input
                type="number"
                min={0}
                step={500}
                value={draftProfile.fine_rule.fine}
                onChange={(e) =>
                  setDraftProfile({
                    ...draftProfile,
                    fine_rule: { ...draftProfile.fine_rule, fine: Math.max(0, Number(e.target.value)) },
                  })
                }
                className="min-h-[40px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm font-semibold text-warning tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-on-surface-variant">Fine Below (%)</span>
              <input
                type="number"
                min={50}
                max={80}
                value={draftProfile.fine_rule.below}
                onChange={(e) =>
                  setDraftProfile({
                    ...draftProfile,
                    fine_rule: {
                      ...draftProfile.fine_rule,
                      below: Math.min(80, Math.max(50, Number(e.target.value))),
                    },
                  })
                }
                className="min-h-[40px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm font-semibold text-on-surface tabular-nums"
              />
            </label>
          </div>

          <div className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold text-on-surface">OD counts as Present</span>
              <span className="text-xs text-on-surface-variant">
                On-Duty hours count toward {draftProfile.target_percentage}% eligibility.
              </span>
            </div>
            <ToggleSwitch
              checked={draftProfile.od_counts_as_present}
              onChange={(next) => setDraftProfile({ ...draftProfile, od_counts_as_present: next })}
              ariaLabel="OD counts as Present"
            />
          </div>

          <button
            type="button"
            onClick={() => setStep(2)}
            className="w-full min-h-[50px] mt-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-primary text-on-primary font-display text-sm sm:text-base font-semibold hover:opacity-90 transition-opacity"
          >
            <span>Add Subjects →</span>
          </button>
        </div>
      )}

      {/* Step 2: Subjects & Weekly Hours Validation */}
      {step === 2 && (
        <div className="flex flex-col gap-4">
          {/* Weekly Hours Validation Banner */}
          <div
            className={`rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 ${
              totalWeeklyHours === weeklyTarget
                ? 'bg-success-container border-success text-on-success-container'
                : 'bg-warning-container border-warning text-on-warning-container'
            }`}
          >
            <div className="flex items-center gap-2.5 text-xs font-semibold">
              {totalWeeklyHours === weeklyTarget ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span className="tabular-nums">
                Weekly Hours: {totalWeeklyHours} / {weeklyTarget} hrs scheduled (
                {draftProfile.daily_hours} hrs × {draftProfile.working_days} days)
              </span>
            </div>
            <span className="text-[11px] font-semibold">
              {totalWeeklyHours > weeklyTarget
                ? `${totalWeeklyHours - weeklyTarget}h over`
                : totalWeeklyHours < weeklyTarget
                  ? `${weeklyTarget - totalWeeklyHours}h free`
                  : 'Balanced'}
            </span>
          </div>

          <form
            onSubmit={handleAddSubject}
            className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-wrap items-center gap-3"
          >
            <input
              type="text"
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              placeholder="Subject name (e.g. Web Programming)"
              className="flex-[2] min-w-[180px] min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
            />
            <input
              type="text"
              value={newSubCode}
              onChange={(e) => setNewSubCode(e.target.value)}
              placeholder="Code"
              className="w-24 min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface"
            />
            <input
              type="number"
              min={1}
              max={15}
              value={newSubHours}
              onChange={(e) => setNewSubHours(Number(e.target.value))}
              aria-label="Weekly hours"
              className="w-20 min-h-[42px] px-3 rounded-xl bg-surface-low border border-outline-variant text-sm text-on-surface tabular-nums"
            />
            <input
              type="color"
              value={newSubColor}
              onChange={(e) => setNewSubColor(e.target.value)}
              aria-label="Subject color"
              className="w-10 h-10 rounded-xl bg-transparent border border-outline-variant cursor-pointer"
            />
            <button
              type="submit"
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-primary-container text-primary text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </form>

          <div className="flex flex-col gap-3">
            {draftSubjects.map((sub) => (
              <div
                key={sub.id}
                className="bg-surface-card border border-outline-variant rounded-2xl p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: sub.color }}
                    />
                    <div className="min-w-0">
                      <div className="font-display text-sm font-semibold text-on-surface truncate">
                        {sub.name}
                      </div>
                      <div className="text-xs text-on-surface-variant tabular-nums">
                        {sub.code} · Auto-planned: {sub.total_planned_hours} hrs/sem
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={draftSubjects.length <= 1}
                    onClick={() => handleRemoveSubject(sub.id)}
                    aria-label={`Remove ${sub.name}`}
                    className="p-2 rounded-lg text-on-surface-variant hover:text-danger disabled:opacity-30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-on-surface-variant">Code</span>
                    <input
                      type="text"
                      value={sub.code}
                      onChange={(e) => handleUpdateSubject(sub.id, { code: e.target.value.toUpperCase() })}
                      className="min-h-[38px] px-3 rounded-lg bg-surface-low border border-outline-variant text-xs font-mono text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-on-surface-variant">Weekly Hrs</span>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={sub.weekly_hours}
                      onChange={(e) =>
                        handleUpdateSubject(sub.id, { weekly_hours: Math.max(1, Number(e.target.value)) })
                      }
                      className="min-h-[38px] px-3 rounded-lg bg-surface-low border border-outline-variant text-sm tabular-nums text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-on-surface-variant">Color</span>
                    <input
                      type="color"
                      value={sub.color}
                      onChange={(e) => handleUpdateSubject(sub.id, { color: e.target.value })}
                      className="w-full h-[38px] rounded-lg bg-surface-low border border-outline-variant cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[50px] inline-flex items-center justify-center gap-2 rounded-2xl bg-surface-card border border-outline-variant font-display text-sm font-semibold text-on-surface"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={handleFinish}
              className="min-h-[50px] inline-flex items-center justify-center gap-2 rounded-2xl bg-primary text-on-primary font-display text-sm font-semibold hover:opacity-90"
            >
              <span>Finish Setup</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
