import { GoogleGenAI } from '@google/genai';
import { config } from '../config.js';
import { HttpError } from './documents.js';

export const ai = new GoogleGenAI({ apiKey: config.geminiKey || 'missing' });

/** Retry transient provider errors (429/500/503) with backoff; surface a friendly error if it persists. */
async function retry<T>(fn: () => Promise<T>): Promise<T> {
  let last: any;
  for (let i = 0; i < 5; i++) {
    try { return await fn(); } catch (e: any) {
      last = e;
      const status = Number(e?.status ?? e?.code);
      if (![429, 500, 502, 503, 504].includes(status)) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i + Math.random() * 500));
    }
  }
  console.error('LLM unavailable after retries', last?.message);
  throw new HttpError(503, 'The AI service is busy right now. Please try again in a moment.');
}

export async function generateText(model: string, prompt: string, maxOutputTokens = 300): Promise<string> {
  const r = await retry(() => ai.models.generateContent({ model, contents: prompt, config: { maxOutputTokens, temperature: 0 } }));
  return (r.text ?? '').trim();
}

/** Ask for JSON that conforms to `schema` (Gemini structured output). */
export async function generateJson<T>(opts: {
  model: string; system: string; contents: any; schema: object; maxOutputTokens?: number;
}): Promise<T | null> {
  const r = await retry(() => ai.models.generateContent({
    model: opts.model,
    contents: opts.contents,
    config: {
      systemInstruction: opts.system,
      responseMimeType: 'application/json',
      responseSchema: opts.schema as any,
      maxOutputTokens: opts.maxOutputTokens ?? 4000,
      temperature: 0,
    },
  }));
  try { return JSON.parse(r.text ?? '') as T; } catch { return null; }
}

export async function transcribePdfPart(bytes: Uint8Array, prompt: string): Promise<string> {
  const r = await retry(() => ai.models.generateContent({
    model: config.model,
    contents: [{ role: 'user', parts: [
      { inlineData: { mimeType: 'application/pdf', data: Buffer.from(bytes).toString('base64') } },
      { text: prompt },
    ] }],
    config: { maxOutputTokens: 32000, temperature: 0 },
  }));
  return r.text ?? '';
}
