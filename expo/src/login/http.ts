import { bodyOf, ServerError, type Request, type Response, type Transport } from './wire';

const PATIENCE_MS = 20000;

export const fetchTransport: Transport = async (request: Request): Promise<Response> => {
  const sends = request.form || request.json !== undefined;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), PATIENCE_MS);
  let response: Awaited<ReturnType<typeof fetch>>;
  try {
    response = await fetch(request.url, {
      method: request.method,
      credentials: 'include',
      cache: 'no-store',
      signal: stop.signal,
      headers: { ...request.headers, ...(sends ? { 'Content-Type': request.form ? 'application/x-www-form-urlencoded' : 'application/json' } : {}) },
      body: sends ? bodyOf(request) : undefined,
    });
  } catch {
    throw new ServerError('network', 'No connection to the website. Check your signal and try again.');
  } finally {
    clearTimeout(timer);
  }
  return { url: response.url || request.url, status: response.status, body: await response.text(), type: response.headers.get('content-type'), attestation: response.headers.get('x-login-app-attestation-result') };
};
