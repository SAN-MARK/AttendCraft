import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, GoogleGenAIInteraction } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Use gemini-2.5-flash when requested, with gemini-helium fallback if a region lacks 2.5
const PRIMARY_MODEL = 'gemini-2.5-flash';
const FALLBACK_MODEL = 'gemini-helium';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function runInteractionWithModelFallback(
  ai: GoogleGenAI,
  params: Record<string, unknown>,
): Promise<GoogleGenAIInteraction> {
  try {
    return (await ai.interactions.create({
      ...params,
      model: PRIMARY_MODEL,
      stream: false,
      store: false,
    } as Parameters<GoogleGenAI['interactions']['create']>[0])) as GoogleGenAIInteraction;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('NOT_FOUND') || msg.includes('404') || msg.includes('unsupported')) {
      return (await ai.interactions.create({
        ...params,
        model: FALLBACK_MODEL,
        stream: false,
        store: false,
      } as Parameters<GoogleGenAI['interactions']['create']>[0])) as GoogleGenAIInteraction;
    }
    throw err;
  }
}

function extractInteractionText(interaction: GoogleGenAIInteraction): string {
  const direct = (interaction as unknown as { output_text?: string }).output_text;
  if (typeof direct === 'string' && direct.trim()) {
    return direct.trim();
  }
  const outputs = (interaction as unknown as { outputs?: Array<{ type?: string; text?: string }> }).outputs;
  if (Array.isArray(outputs)) {
    const texts = outputs
      .filter((o) => o && typeof o.text === 'string')
      .map((o) => o.text as string);
    if (texts.length > 0) return texts.join('\n').trim();
  }
  return '';
}

function getApiErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Please verify your GEMINI_API_KEY in the Settings > Secrets panel.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini quota reached. Using local calculation fallback or retry shortly.',
    };
  }
  return {
    status: 500,
    message: 'Unable to reach Gemini right now. Please try again shortly.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getGeminiClient()),
    });
  });

  app.post('/api/ai/advisor', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        missingKey: true,
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      question?: string;
      language?: 'tanglish' | 'english';
      context?: Record<string, unknown>;
    };

    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    if (!question || question.length > 600) {
      res.status(400).json({ error: 'Please enter a concise question under 600 characters.' });
      return;
    }

    const language =
      body?.language === 'english'
        ? 'clear, friendly college advisor English'
        : 'Tanglish (natural conversational mix of Tamil written in English script + English, like a helpful Chennai college senior)';

    const systemInstruction = [
      'You are AttendStack AI, a practical college attendance advisor for Tamil Nadu Arts & Science colleges.',
      `Reply strictly in ${language} in 2 to 3 crisp sentences with exact recovery or safe-skip counts based on the student metrics provided.`,
      'Do not use markdown headers or code blocks. Keep numbers accurate.',
    ].join(' ');

    try {
      const interaction = await runInteractionWithModelFallback(ai, {
        system_instruction: systemInstruction,
        input: `Student attendance context:\n${JSON.stringify(body?.context ?? {})}\n\nQuestion: ${question}`,
      });

      const reply = extractInteractionText(interaction);
      if (!reply) {
        res.status(502).json({ error: 'Gemini returned an empty response.' });
        return;
      }

      res.json({ reply });
    } catch (err) {
      const { status, message } = getApiErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/timetable-ocr', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        missingKey: true,
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as { imageBase64?: string; mimeType?: string };
    const imageBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.trim() : '';

    const allowedMimes = ['image/png', 'image/jpeg', 'image/webp', 'image/heic'];
    if (!imageBase64 || !allowedMimes.includes(mimeType)) {
      res.status(400).json({ error: 'Please upload a valid PNG, JPEG, or WebP timetable image.' });
      return;
    }

    const cleanedBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    if (!cleanedBase64 || cleanedBase64.length > 10_000_000) {
      res.status(400).json({ error: 'Image is too large. Please keep it under 7 MB.' });
      return;
    }

    try {
      const interaction = await runInteractionWithModelFallback(ai, {
        system_instruction:
          'Extract college timetable subjects and weekly period slots from the uploaded image into strict JSON. Use day_of_week integers 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat. Use 24-hour HH:MM strings for start_time and end_time (e.g. 09:00, 09:50). Assign distinct hex colors to subjects.',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: cleanedBase64,
          },
          {
            type: 'text',
            text: 'Extract all unique subjects and every weekly class slot into strict JSON matching the schema.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              subjects: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    code: { type: 'string' },
                    weekly_hours: { type: 'integer' },
                    color: { type: 'string' },
                  },
                  required: ['name', 'code', 'weekly_hours', 'color'],
                },
              },
              slots: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    day_of_week: { type: 'integer' },
                    period_no: { type: 'integer' },
                    subject_name: { type: 'string' },
                    start_time: { type: 'string' },
                    end_time: { type: 'string' },
                    room: { type: 'string' },
                  },
                  required: ['day_of_week', 'period_no', 'subject_name', 'start_time', 'end_time'],
                },
              },
            },
            required: ['subjects', 'slots'],
          },
        },
      });

      const rawJson = extractInteractionText(interaction) || '{}';
      const parsed = JSON.parse(rawJson) as { subjects?: unknown[]; slots?: unknown[] };
      res.json({
        subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
        slots: Array.isArray(parsed.slots) ? parsed.slots : [],
      });
    } catch (err) {
      const { status, message } = getApiErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/letter', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        missingKey: true,
        error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      type?: 'od' | 'leave';
      language?: 'english' | 'tamil';
      studentName?: string;
      registerNo?: string;
      college?: string;
      degree?: string;
      semester?: string;
      subjectName?: string;
      recipient?: string;
      startDate?: string;
      endDate?: string;
      reason?: string;
    };

    const letterType = body?.type === 'leave' ? 'Leave Letter' : 'On-Duty (OD) Permission Letter';
    const langLabel = body?.language === 'tamil' ? 'formal Tamil' : 'formal academic English';

    try {
      const interaction = await runInteractionWithModelFallback(ai, {
        system_instruction:
          'Write a clean, ready-to-print Tamil Nadu college permission letter addressed to the HOD. Output plain text only without markdown formatting.',
        input: `Write a ${letterType} in ${langLabel}:
Student: ${body?.studentName || 'Student'} (${body?.registerNo || '24BCA1024'})
College: ${body?.college || 'PERI College of Arts & Science'}
Course: ${body?.degree || 'BCA'} - Sem ${body?.semester || '4'}
Subject Affected: ${body?.subjectName || 'All scheduled classes'}
Recipient: ${body?.recipient || 'The Head of the Department'}
Dates: ${body?.startDate || 'Today'} to ${body?.endDate || body?.startDate || 'Today'}
Reason: ${body?.reason || 'Participating in inter-collegiate technical symposium'}`,
      });

      const letter = extractInteractionText(interaction);
      if (!letter) {
        res.status(502).json({ error: 'Gemini returned an empty letter.' });
        return;
      }

      res.json({ letter });
    } catch (err) {
      const { status, message } = getApiErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/timetable/from-url', async (req, res) => {
    const body = req.body as { url?: string };
    const rawUrl = typeof body?.url === 'string' ? body.url.trim() : '';
    if (!rawUrl || rawUrl.length > 500) {
      res.status(400).json({ error: 'Please enter a valid timetable URL under 500 characters.' });
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'Invalid URL format. Include https:// or http://.' });
      return;
    }

    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      res.status(400).json({ error: 'Only http:// and https:// timetable URLs are supported.' });
      return;
    }

    const host = parsedUrl.hostname.toLowerCase();
    const isPrivateOrLocal =
      host === 'localhost' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host);

    if (isPrivateOrLocal) {
      res.status(400).json({ error: 'Private or local network URLs cannot be fetched.' });
      return;
    }

    try {
      const upstream = await fetch(parsedUrl.toString(), {
        headers: { Accept: 'application/json, text/calendar, text/html, text/plain;q=0.9' },
        signal: AbortSignal.timeout(10000),
      });

      if (!upstream.ok) {
        res.status(502).json({ error: `Could not load that URL (HTTP ${upstream.status}).` });
        return;
      }

      const rawText = (await upstream.text()).slice(0, 400_000);
      const trimmed = rawText.trim();

      // 1. Direct JSON timetable payload
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          const json = JSON.parse(trimmed) as { subjects?: unknown[]; slots?: unknown[] };
          if (Array.isArray(json.slots)) {
            res.json({
              subjects: Array.isArray(json.subjects) ? json.subjects : [],
              slots: json.slots,
              sourceType: 'json',
            });
            return;
          }
        } catch {
          // continue to other parsers
        }
      }

      // 2. iCalendar (.ics) timetable feed
      if (trimmed.includes('BEGIN:VCALENDAR') || trimmed.includes('BEGIN:VEVENT')) {
        const dayMap: Record<string, number> = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 7 };
        const palette = ['#00E5FF', '#10B981', '#F59E0B', '#A855F7', '#38BDF8', '#FB7185'];
        const events = trimmed.split('BEGIN:VEVENT').slice(1);
        const slotList: Array<{
          day_of_week: number;
          period_no: number;
          subject_name: string;
          start_time: string;
          end_time: string;
          room: string;
        }> = [];
        const subjectMap = new Map<string, { name: string; code: string; weekly_hours: number; color: string }>();
        const perDayCounter = new Map<number, number>();

        for (const ev of events) {
          const summaryMatch = ev.match(/SUMMARY[^:]*:([^\r\n]+)/i);
          const dtStartMatch = ev.match(/DTSTART[^:]*:(\d{8}T(\d{2})(\d{2}))/i);
          const dtEndMatch = ev.match(/DTEND[^:]*:(\d{8}T(\d{2})(\d{2}))/i);
          const locMatch = ev.match(/LOCATION[^:]*:([^\r\n]+)/i);
          const byDayMatch = ev.match(/BYDAY=([A-Z,]+)/i);

          const subjectName = (summaryMatch?.[1] ?? 'Class').trim().slice(0, 80);
          const startTime = dtStartMatch ? `${dtStartMatch[2]}:${dtStartMatch[3]}` : '09:00';
          const endTime = dtEndMatch ? `${dtEndMatch[2]}:${dtEndMatch[3]}` : '09:50';
          const room = (locMatch?.[1] ?? '').trim().slice(0, 60);

          let dows: number[] = [];
          if (byDayMatch) {
            dows = byDayMatch[1]
              .split(',')
              .map((d) => dayMap[d.slice(-2)])
              .filter((n): n is number => Boolean(n));
          } else if (dtStartMatch) {
            const rawDate = dtStartMatch[1].slice(0, 8);
            const dt = new Date(`${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}T00:00:00`);
            const jsDay = dt.getDay();
            dows = [jsDay === 0 ? 7 : jsDay];
          }
          if (dows.length === 0) dows = [1];

          if (!subjectMap.has(subjectName)) {
            subjectMap.set(subjectName, {
              name: subjectName,
              code: `TT${subjectMap.size + 1}`,
              weekly_hours: 1,
              color: palette[subjectMap.size % palette.length],
            });
          } else {
            const existing = subjectMap.get(subjectName)!;
            existing.weekly_hours += dows.length;
          }

          for (const dow of dows) {
            const pNo = (perDayCounter.get(dow) ?? 0) + 1;
            perDayCounter.set(dow, pNo);
            slotList.push({
              day_of_week: dow,
              period_no: Math.min(12, pNo),
              subject_name: subjectName,
              start_time: startTime,
              end_time: endTime,
              room,
            });
          }
        }

        if (slotList.length > 0) {
          res.json({
            subjects: Array.from(subjectMap.values()),
            slots: slotList.slice(0, 84),
            sourceType: 'ics',
          });
          return;
        }
      }

      // 3. HTML / Text Webpage via Gemini extraction
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          missingKey: true,
          error: 'Webpage URL parsing needs GEMINI_API_KEY, or paste an AttendStack / JSON / .ics timetable URL.',
        });
        return;
      }

      const plainText = rawText
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 24000);

      const interaction = await runInteractionWithModelFallback(ai, {
        system_instruction:
          'Extract college timetable subjects and weekly period slots from the provided webpage text into strict JSON. Use day_of_week integers 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat. Use 24-hour HH:MM strings for start_time and end_time.',
        input: `Extract the weekly college timetable from this URL (${parsedUrl.toString()}):\n\n${plainText}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              subjects: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    code: { type: 'string' },
                    weekly_hours: { type: 'integer' },
                    color: { type: 'string' },
                  },
                  required: ['name', 'code', 'weekly_hours', 'color'],
                },
              },
              slots: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    day_of_week: { type: 'integer' },
                    period_no: { type: 'integer' },
                    subject_name: { type: 'string' },
                    start_time: { type: 'string' },
                    end_time: { type: 'string' },
                    room: { type: 'string' },
                  },
                  required: ['day_of_week', 'period_no', 'subject_name', 'start_time', 'end_time'],
                },
              },
            },
            required: ['subjects', 'slots'],
          },
        },
      });

      const rawJson = extractInteractionText(interaction) || '{}';
      const parsed = JSON.parse(rawJson) as { subjects?: unknown[]; slots?: unknown[] };
      res.json({
        subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
        slots: Array.isArray(parsed.slots) ? parsed.slots : [],
        sourceType: 'webpage',
      });
    } catch (err) {
      const { status, message } = getApiErrorMessage(err);
      res.status(status).json({ error: message });
    }
  });

  const httpServer = http.createServer(app);

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : undefined,
      },
      plugins: hmrDisabled
        ? [
            {
              name: 'disable-vite-client-ws',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs')) {
                  return {
                    code: code
                      .replace(
                        'transport.connect(createHMRHandler(handleMessage));',
                        '/* HMR disabled */',
                      )
                      .replace(
                        'else throw new SendBeforeConnectError("send was called before connect");',
                        'else return;',
                      )
                      .replace(
                        'else throw new SendBeforeConnectError("invoke was called before connect");',
                        'else return;',
                      ),
                    map: null,
                  };
                }
                return null;
              },
            },
          ]
        : [],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`AttendStack server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
