// Ask's one outside call. When the `askUsai` flag is on and a proxy is configured, a question the phone's own list cannot
// answer is sent, and only the question, to a thin server of ours (usai-proxy/) that asks USAi, GSA's AI platform
// (https://www.usai.gov/api-documentation). The app holds no key: USAi's own guidance is to keep keys in a backend service
// and never in a distributed app. With no proxy, with the flag off, or when anything goes wrong, Ask is exactly the
// on-phone list. It has never been run against USAi.
import type { Answer } from './answers';

/** The proxy's address, a public build-time value. Only https, or plain http to this machine for a harness. */
export function proxyUrl(value: string | undefined = process.env.EXPO_PUBLIC_USAI_PROXY_URL): string | null {
  const url = (value ?? '').trim().replace(/\/+$/, '');
  if (/^https:\/\/[^\s/]+/i.test(url) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(url)) return url;
  return null;
}

export const QUESTION_MAX = 200;
export const TIMEOUT = 9000;

type Deps = { url?: string | null; fetcher?: typeof fetch; timeout?: number };

/** USAi's reply to a question, in a few plain sentences, or null for any failure at all: the caller falls back. */
export async function askUsai(question: string, { url = proxyUrl(), fetcher = fetch, timeout = TIMEOUT }: Deps = {}): Promise<{ text: string } | null> {
  const asked = question.replace(/\s+/g, ' ').trim().slice(0, QUESTION_MAX);
  if (!url || !asked) return null;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeout);
  try {
    // The question is the whole body: no wallet fact, name or identifier goes with it.
    const res = await fetcher(`${url}/v1/ask`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: asked }), signal: stop.signal });
    if (!res.ok) return null;
    const json: unknown = await res.json();
    const text = json && typeof json === 'object' ? (json as { text?: unknown }).text : null;
    if (typeof text !== 'string') return null;
    const clean = text.replace(/\s+/g, ' ').trim().slice(0, 1200);
    return clean ? { text: clean } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** What an answer from USAi says it is, under its words. */
export const USAI_LABEL = 'Answered with USAi, GSA’s AI platform. It can be wrong. Check with the agency.';

/** The line under the box. It says where a question goes, so the person knows before sending one. */
export const NOTE_LOCAL = 'A concept. Answers come from a short list on this phone. Nothing you type leaves it.';
export const NOTE_USAI = 'A concept. Answers come from a short list on this phone. If none fits, only your question is sent to USAi, GSA’s AI platform.';

/**
 * The on-phone answer, or, when it found no topic and USAi is wanted, USAi's words with the same steps under them.
 * `ask` is `askUsai` or a stand-in; with `wanted` false it is never called.
 */
export async function withUsai(question: string, local: Answer, wanted: boolean, ask: (question: string) => Promise<{ text: string } | null> = askUsai): Promise<Answer> {
  if (!wanted || local.topic !== null) return local;
  const said = await ask(question);
  return said ? { topic: null, text: said.text, steps: local.steps, via: 'usai' } : local;
}
