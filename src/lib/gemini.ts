import { FineRule } from '../types/attendstack';
import { AttendanceSummary, SubjectAttendanceSummary } from './attendance';

export interface OcrExtractedSubject {
  name: string;
  code: string;
  weekly_hours: number;
  color: string;
}

export interface OcrExtractedSlot {
  day_of_week: number;
  period_no: number;
  subject_name: string;
  start_time: string;
  end_time: string;
  room?: string;
}

export interface OcrResponse {
  subjects: OcrExtractedSubject[];
  slots: OcrExtractedSlot[];
  usedFallback: boolean;
  notice?: string;
}

export interface AdvisorResponse {
  reply: string;
  usedFallback: boolean;
  notice?: string;
}

export interface LetterResponse {
  letter: string;
  usedFallback: boolean;
  notice?: string;
}

export function buildLocalTanglishFallback(
  overall: AttendanceSummary,
  breakdown: SubjectAttendanceSummary[],
  targetPct: number,
  fineRule: FineRule,
  language: 'tanglish' | 'english',
): string {
  const lowest = breakdown
    .slice()
    .sort((a, b) => a.percent - b.percent)[0];

  if (language === 'english') {
    if (overall.percent < targetPct) {
      return `Your overall attendance is ${overall.percent.toFixed(1)}%. Attend the next ${overall.classesNeeded} classes continuously to reach ${targetPct}%${lowest ? `, and prioritize ${lowest.subject.name} (${lowest.percent.toFixed(1)}%)` : ''}.`;
    }
    return `You are safe at ${overall.percent.toFixed(1)}% and can skip up to ${overall.canSkip} classes while staying above ${targetPct}%. Keep ${lowest ? lowest.subject.name : 'all subjects'} steady to avoid any ₹${fineRule.fine} fine risk.`;
  }

  if (overall.percent < targetPct) {
    return `Bro, overall ${overall.percent.toFixed(1)}% iruku${lowest ? ` — ${lowest.subject.name} ${lowest.percent.toFixed(1)}%-la tight-ah iruku` : ''}. Next ${overall.classesNeeded} classes miss pannama attend panna ${targetPct}% safe zone reach aagum!`;
  }
  return `Mass bro! ${overall.percent.toFixed(1)}% safe zone-la iruka. Safe-ah ${overall.canSkip} classes skip pannalam, aana ${lowest ? `${lowest.subject.name} (${lowest.percent.toFixed(1)}%)` : 'ellam'} drop aagama paathuko.`;
}

export function buildFormalLetterTemplate(params: {
  type: 'od' | 'leave';
  language: 'english' | 'tamil';
  studentName: string;
  registerNo: string;
  college: string;
  degree: string;
  semester: number;
  subjectName: string;
  recipient: string;
  startDate: string;
  endDate: string;
  reason: string;
}): string {
  const dateRange =
    params.startDate === params.endDate
      ? params.startDate
      : `${params.startDate} to ${params.endDate}`;

  if (params.language === 'tamil') {
    const subLine =
      params.type === 'od'
        ? 'பொருள்: பணி நிமித்த விடுப்பு (OD) அனுமதி வேண்டுதல் தொடர்பாக.'
        : 'பொருள்: விடுப்பு அனுமதி வேண்டுதல் தொடர்பாக.';
    return `அனுப்புநர்,
${params.studentName} (${params.registerNo})
${params.degree} - பருவம் ${params.semester}
${params.college}.

பெறுநர்,
${params.recipient},
${params.college}.

மதிப்பிற்குரிய ஐயா / அம்மா,

${subLine}

நான் தங்களது கல்லூரியில் ${params.degree} (பருவம் ${params.semester}) பயின்று வருகிறேன். ${dateRange} அன்று "${params.reason}" என்ற காரணத்திற்காக (${params.subjectName}) வகுப்புகளுக்கு வர இயலவில்லை என்பதைத் தாழ்மையுடன் தெரிவித்துக்கொள்கிறேன்.

ஆகவே, அந்நாளுக்கு எனக்கு ${params.type === 'od' ? 'பணி நிமித்த விடுப்பு (OD)' : 'விடுப்பு'} அனுமதி வழங்குமாறு அன்புடன் கேட்டுக்கொள்கிறேன்.

நன்றி,

இப்படிக்கு,
தங்கள் உண்மையுள்ள,
${params.studentName}`;
  }

  return `From:
${params.studentName} (Reg No: ${params.registerNo})
${params.degree} — Semester ${params.semester}
${params.college}

To:
${params.recipient}
${params.college}

Date: ${new Date().toLocaleDateString('en-IN')}

Subject: Request for ${params.type === 'od' ? 'On-Duty (OD) Permission' : 'Leave of Absence'} (${params.subjectName})

Respected Sir / Madam,

I am ${params.studentName}, studying in ${params.degree} (Semester ${params.semester}) with Register Number ${params.registerNo}. I kindly request ${params.type === 'od' ? 'On-Duty (OD) permission' : 'leave'} for ${dateRange} due to the following reason:

${params.reason}

I assure you that I will complete all missed class notes and laboratory records promptly. Kindly grant me permission for the requested date(s).

Thanking you,

Yours sincerely,
${params.studentName}
(${params.registerNo})`;
}

export async function requestAdvisorAdvice(payload: {
  question: string;
  language: 'tanglish' | 'english';
  overall: AttendanceSummary;
  breakdown: SubjectAttendanceSummary[];
  targetPct: number;
  fineRule: FineRule;
  college: string;
  degree: string;
  semester: number;
}): Promise<AdvisorResponse> {
  try {
    const res = await fetch('/api/ai/advisor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: payload.question,
        language: payload.language,
        context: {
          college: payload.college,
          degree: payload.degree,
          semester: payload.semester,
          overallPercent: payload.overall.percent,
          conducted: payload.overall.conducted,
          effectivePresent: payload.overall.effectivePresent,
          classesNeeded: payload.overall.classesNeeded,
          canSkip: payload.overall.canSkip,
          projectedFine: payload.overall.projectedFine,
          targetPct: payload.targetPct,
          fineRule: payload.fineRule,
          subjects: payload.breakdown.map((b) => ({
            name: b.subject.name,
            percent: b.percent,
            status: b.status,
            classesNeeded: b.classesNeeded,
            canSkip: b.canSkip,
          })),
        },
      }),
    });

    const data = (await res.json()) as { reply?: string; error?: string; missingKey?: boolean };
    if (res.ok && data.reply) {
      return { reply: data.reply, usedFallback: false };
    }

    return {
      reply: buildLocalTanglishFallback(
        payload.overall,
        payload.breakdown,
        payload.targetPct,
        payload.fineRule,
        payload.language,
      ),
      usedFallback: true,
      notice: data.error || 'Gemini AI unavailable — showing smart local calculation.',
    };
  } catch {
    return {
      reply: buildLocalTanglishFallback(
        payload.overall,
        payload.breakdown,
        payload.targetPct,
        payload.fineRule,
        payload.language,
      ),
      usedFallback: true,
      notice: 'Offline mode — showing calculated attendance guidance.',
    };
  }
}

export async function requestTimetableOcr(
  imageBase64: string,
  mimeType: string,
): Promise<OcrResponse> {
  const res = await fetch('/api/ai/timetable-ocr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64, mimeType }),
  });

  const data = (await res.json()) as {
    subjects?: unknown[];
    slots?: unknown[];
    error?: string;
    missingKey?: boolean;
  };

  if (!res.ok) {
    throw new Error(data.error || 'Could not analyze timetable image.');
  }

  const subjects: OcrExtractedSubject[] = Array.isArray(data.subjects)
    ? data.subjects
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s, idx) => ({
          name: String(s.name || `Subject ${idx + 1}`).trim(),
          code: String(s.code || `SUB${idx + 1}`).trim().toUpperCase(),
          weekly_hours: Math.max(1, Number(s.weekly_hours) || 4),
          color: typeof s.color === 'string' && s.color.startsWith('#') ? s.color : '#00E5FF',
        }))
    : [];

  const slots: OcrExtractedSlot[] = Array.isArray(data.slots)
    ? data.slots
        .filter((sl): sl is Record<string, unknown> => Boolean(sl && typeof sl === 'object'))
        .map((sl, idx) => ({
          day_of_week: Math.min(7, Math.max(1, Number(sl.day_of_week) || 1)),
          period_no: Math.min(12, Math.max(1, Number(sl.period_no) || (idx % 5) + 1)),
          subject_name: String(sl.subject_name || 'Class Period').trim(),
          start_time: String(sl.start_time || '09:00').trim(),
          end_time: String(sl.end_time || '09:50').trim(),
          room: typeof sl.room === 'string' ? sl.room.trim() : '',
        }))
    : [];

  return { subjects, slots, usedFallback: false };
}

export async function requestTimetableFromUrl(url: string): Promise<OcrResponse> {
  const res = await fetch('/api/timetable/from-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });

  const data = (await res.json()) as {
    subjects?: unknown[];
    slots?: unknown[];
    error?: string;
  };

  if (!res.ok) {
    throw new Error(data.error || 'Could not import timetable from that URL.');
  }

  const subjects: OcrExtractedSubject[] = Array.isArray(data.subjects)
    ? data.subjects
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s, idx) => ({
          name: String(s.name || `Subject ${idx + 1}`).trim(),
          code: String(s.code || `SUB${idx + 1}`).trim().toUpperCase(),
          weekly_hours: Math.max(1, Number(s.weekly_hours) || 4),
          color: typeof s.color === 'string' && s.color.startsWith('#') ? s.color : '#00E5FF',
        }))
    : [];

  const slots: OcrExtractedSlot[] = Array.isArray(data.slots)
    ? data.slots
        .filter((sl): sl is Record<string, unknown> => Boolean(sl && typeof sl === 'object'))
        .map((sl, idx) => ({
          day_of_week: Math.min(7, Math.max(1, Number(sl.day_of_week) || 1)),
          period_no: Math.min(12, Math.max(1, Number(sl.period_no) || (idx % 5) + 1)),
          subject_name: String(sl.subject_name || 'Class Period').trim(),
          start_time: String(sl.start_time || '09:00').trim(),
          end_time: String(sl.end_time || '09:50').trim(),
          room: typeof sl.room === 'string' ? sl.room.trim() : '',
        }))
    : [];

  return { subjects, slots, usedFallback: false };
}

export async function requestLetterGeneration(params: {
  type: 'od' | 'leave';
  language: 'english' | 'tamil';
  studentName: string;
  registerNo: string;
  college: string;
  degree: string;
  semester: number;
  subjectName: string;
  recipient: string;
  startDate: string;
  endDate: string;
  reason: string;
}): Promise<LetterResponse> {
  try {
    const res = await fetch('/api/ai/letter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    const data = (await res.json()) as { letter?: string; error?: string };
    if (res.ok && data.letter) {
      return { letter: data.letter, usedFallback: false };
    }

    return {
      letter: buildFormalLetterTemplate(params),
      usedFallback: true,
      notice: data.error || 'Using verified local formal letter template.',
    };
  } catch {
    return {
      letter: buildFormalLetterTemplate(params),
      usedFallback: true,
      notice: 'Offline mode — generated verified formal letter template.',
    };
  }
}
