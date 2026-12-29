const IDP = new URLSearchParams(location.search).get('idp') ?? sessionStorage.getItem('agency:idp') ?? 'http://127.0.0.1:4180';
const CLIENT_ID = 'urn:example:agency:trail-permits';
const REDIRECT = new URL('callback.html', location.href).toString().split('?')[0];

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const random = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));

async function start(verified) {
  const verifier = random(48);
  const state = random(16);
  const nonce = random(16);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  sessionStorage.setItem('agency:pending', JSON.stringify({ verifier, state, nonce }));
  sessionStorage.setItem('agency:idp', IDP);
  const url = new URL('/openid_connect/authorize', IDP);
  url.search = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT,
    response_type: 'code',
    scope: verified ? 'openid email profile' : 'openid email',
    acr_values: verified ? 'verified' : 'auth-only',
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();
  location.assign(url);
}

async function tryPassword() {
  const box = document.getElementById('try-result');
  box.hidden = false;
  try {
    const response = await fetch(`${IDP}/api/v1/flows`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'sign_in' }) });
    box.textContent = response.ok ? 'The API answered. That should not happen from an agency page.' : `Refused: the API answered ${response.status}.`;
  } catch {
    box.textContent = 'Refused. The API turned the request away because it came from this page’s address, and the browser would not hand over the answer. Sign-in happens only on Login with America.';
  }
}

async function finish() {
  const query = new URLSearchParams(location.search);
  const pending = JSON.parse(sessionStorage.getItem('agency:pending') ?? 'null');
  sessionStorage.removeItem('agency:pending');
  const headline = document.getElementById('headline');
  const summary = document.getElementById('summary');
  const stop = (title, text) => {
    headline.textContent = title;
    summary.textContent = text;
  };
  if (query.get('error') === 'access_denied') return stop('No permit reserved', 'You chose not to share your details, so nothing was sent to this office. You can start again whenever you like.');
  if (query.get('error')) return stop('Sign-in did not finish', `Login with America answered: ${query.get('error')}.`);
  if (!pending || query.get('state') !== pending.state) return stop('Sign-in did not finish', 'This return does not match a sign-in started in this browser, so it was ignored.');

  const tokenResponse = await fetch(`${IDP}/api/openid_connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: query.get('code'), code_verifier: pending.verifier, client_id: CLIENT_ID, redirect_uri: REDIRECT }),
  });
  const tokens = await tokenResponse.json();
  if (!tokenResponse.ok) return stop('Sign-in did not finish', `Login with America would not trade the code: ${tokens.error_description ?? tokens.error}`);

  const [header, payload, signature] = tokens.id_token.split('.');
  const { keys } = await (await fetch(`${IDP}/api/openid_connect/certs`)).json();
  const jwk = keys.find((k) => k.kid === JSON.parse(new TextDecoder().decode(unb64url(header))).kid);
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const signed = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64url(signature), new TextEncoder().encode(`${header}.${payload}`));
  const claims = JSON.parse(new TextDecoder().decode(unb64url(payload)));
  const good = signed && claims.aud === CLIENT_ID && claims.nonce === pending.nonce && claims.exp * 1000 > Date.now();
  if (!good) return stop('Sign-in did not finish', 'The answer from Login with America did not pass this office’s checks, so it was thrown away.');

  history.replaceState(null, '', 'callback.html');
  const name = claims.given_name ? `${claims.given_name} ${claims.family_name}` : null;
  stop(name ? `Permit reserved for ${name}` : 'Permit reserved', 'Sample permit: Cedar Mesa loop, two nights. This is everything Login with America told this office:');
  const list = document.getElementById('claims');
  list.hidden = false;
  const rows = [['Email address', claims.email], ['Name', name], ['Date of birth', claims.birthdate], ['Identity', claims.acr === 'verified' ? 'Verified by Login with America' : 'Signed in, not verified'], ['Your ID at this office', claims.sub]];
  for (const [label, value] of rows.filter(([, v]) => v)) {
    const item = document.createElement('li');
    item.textContent = value;
    const small = document.createElement('small');
    small.textContent = label;
    item.append(small);
    list.append(item);
  }
  const checks = document.getElementById('checks');
  checks.hidden = false;
  checks.textContent = 'Checked here: the signature against Login with America’s published key, that the answer was meant for this office, and that it belongs to the sign-in this browser started.';
}

if (document.getElementById('continue')) {
  document.getElementById('continue').addEventListener('click', () => start(false));
  document.getElementById('continue-verified').addEventListener('click', () => {
    document.getElementById('ask-name').hidden = false;
    start(true);
  });
  document.getElementById('try').addEventListener('click', tryPassword);
} else {
  finish();
}
