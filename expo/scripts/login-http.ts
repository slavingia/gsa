import { bodyOf, type Request, type Response, type Transport } from '../src/login/server';

export function nodeTransport({ agent = 'login-app-concept-test/0.1', log }: { agent?: string; log?: (line: string) => void } = {}): Transport & { cookies: Map<string, string> } {
  const cookies = new Map<string, string>();
  const send = async (request: Request): Promise<Response> => {
    let url = request.url;
    let method: string = request.method;
    let body: string | undefined = request.form || request.json !== undefined ? bodyOf(request) : undefined;
    for (let hop = 0; hop < 8; hop++) {
      const headers: Record<string, string> = { 'User-Agent': agent, ...request.headers };
      if (cookies.size) headers.Cookie = [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
      if (body !== undefined) headers['Content-Type'] = request.form ? 'application/x-www-form-urlencoded' : 'application/json';
      const response = await fetch(url, { method, headers, body, redirect: 'manual' });
      for (const cookie of response.headers.getSetCookie()) {
        const [pair] = cookie.split(';');
        const at = pair.indexOf('=');
        cookies.set(pair.slice(0, at).trim(), pair.slice(at + 1));
      }
      log?.(`${method} ${new URL(url).pathname} -> ${response.status}`);
      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) {
        url = new URL(location, url).toString();
        method = 'GET';
        body = undefined;
        continue;
      }
      return { url, status: response.status, body: await response.text(), type: response.headers.get('content-type'), attestation: response.headers.get('x-login-app-attestation-result'), csrf: response.headers.get('x-csrf-token') };
    }
    throw new Error('Too many redirects');
  };
  return Object.assign(send, { cookies });
}
