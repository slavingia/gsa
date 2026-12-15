import { bodyOf, type Request, type Response, type Transport } from './server';

export const fetchTransport: Transport = async (request: Request): Promise<Response> => {
  const sends = request.form || request.json !== undefined;
  const response = await fetch(request.url, {
    method: request.method,
    credentials: 'include',
    headers: { ...request.headers, ...(sends ? { 'Content-Type': request.form ? 'application/x-www-form-urlencoded' : 'application/json' } : {}) },
    body: sends ? bodyOf(request) : undefined,
  });
  return { url: response.url || request.url, status: response.status, body: await response.text(), type: response.headers.get('content-type'), attestation: response.headers.get('x-login-app-attestation-result') };
};
