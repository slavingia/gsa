"""Walks in-person verification by an agency's authorized employees in the browser harness, as two phones against
idp-mock, and takes each new screen by day and in dark mode.

  uv run --with playwright python expo/scripts/verifier_shots.py [out]

Needs a fresh export made with
  EXPO_PUBLIC_LOGIN_SERVER=http://127.0.0.1:4384 EXPO_PUBLIC_LOGIN_ALLOW_LOCAL=1 EXPO_PUBLIC_LOGIN_VERIFIER_AGENT=1 npm run export:login
The agent is the mock's invented Jordan account (on the sample roster); the person is its invented Casey account.
Everything a phone does here (the chip, the passkey, the camera that scans the code) is acted, and says so.
"""
import os, signal, subprocess, sys, threading, time, urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
DIST = os.path.join(REPO, 'expo', 'dist', 'login')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, 'expo', 'dist', 'verifier')
os.makedirs(OUT, exist_ok=True)
APP, MOCK = 'http://127.0.0.1:8398/', 'http://127.0.0.1:4384'
NODE = os.environ.get('NODE', 'node')
problems, seen = [], []


class Spa(SimpleHTTPRequestHandler):
    def send_head(self):
        if not os.path.exists(self.translate_path(self.path.split('?')[0])):
            self.path = '/index.html'
        return super().send_head()

    def log_message(self, *a):
        pass


def check(ok, what):
    if not ok:
        problems.append(what)


def heading(p, title):
    try:
        p.get_by_role('heading', name=title, exact=True).wait_for(timeout=12000)
    except Exception:
        problems.append(f'wanted “{title}”, saw: {p.locator("body").inner_text()[:160]!r}')


def shot(p, name):
    p.wait_for_timeout(600)
    p.screenshot(path=f'{OUT}/{name}.png')
    seen.append(name)


def press(p, name, role='button'):
    p.get_by_role(role, name=name, exact=True).last.click()


def phone(browser, scheme, who):
    context = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, color_scheme=scheme)
    # The agent's passkey is acted: the harness signs with the last passkey this browser made, so give it one.
    context.add_init_script("try { localStorage.setItem('login-harness-passkey', 'aGFybmVzcy1hZ2VudA') } catch {}")
    p = context.new_page()
    p.on('pageerror', lambda e: problems.append(f'{who}: page error: {e}'))
    if os.environ.get('DEBUG'):
        p.on('response', lambda r: print(who, r.status, r.url, r.text()[:150]) if 'verifier_agent' in r.url and r.request.method != 'OPTIONS' else None)
    p.goto(f'{MOCK}/mock/session' + ('?as=casey' if who == 'person' else ''))
    return context, p


def walk(browser, scheme):
    tag = '' if scheme == 'light' else '-dark'
    a_ctx, agent = phone(browser, scheme, 'agent')
    s_ctx, person = phone(browser, scheme, 'person')

    agent.goto(APP + 'agent')
    heading(agent, 'Verify someone in person')
    check(agent.get_by_text('Bureau of Lakes and Ferries · LOC-0042').count() > 0, 'the start does not name the agency and location')
    shot(agent, f'agent-start{tag}')
    press(agent, 'Start')
    heading(agent, 'Ask them to scan this')
    code = agent.locator('[aria-label^="Code "]').first.inner_text().replace(' ', '')
    check(len(code) == 8, f'no code of eight on the consent screen: {code!r}')
    shot(agent, f'agent-consent{tag}')

    # The person's camera reads the QR code; the harness types its code instead.
    person.goto(APP + 'in-person')
    heading(person, 'Enter their code')
    person.get_by_role('textbox', name='Code', exact=True).fill(code)
    shot(person, f'person-code{tag}')
    press(person, 'Continue')
    heading(person, 'Bureau of Lakes and Ferries asks to verify you')
    shot(person, f'person-ask{tag}')
    press(person, 'I agree')
    heading(person, 'Hand them your passport')
    shot(person, f'person-hand{tag}')

    heading(agent, 'Read their passport')
    check(agent.get_by_text('Browser harness').count() > 0, 'the emulated chip is not marked')
    shot(agent, f'agent-read{tag}')
    press(agent, 'Read the test chip')
    heading(agent, 'Is this them?')
    check(agent.get_by_text('Browser harness').count() > 0, 'the stand-in face is not marked')
    shot(agent, f'agent-compare{tag}')
    press(agent, 'Confirm with your passkey')
    check(agent.get_by_text('Tick the box first, or stop if it is not them.').count() > 0, 'an unticked box did not say so')
    agent.get_by_role('checkbox').click()
    shot(agent, f'agent-compare-ticked{tag}')
    press(agent, 'Something’s wrong')
    heading(agent, 'Stop and report')
    agent.get_by_role('radio', name='The face does not match the photo').click()
    shot(agent, f'agent-flag{tag}')
    press(agent, 'Go back')
    heading(agent, 'Is this them?')
    if agent.get_by_role('checkbox').get_attribute('aria-checked') != 'true':
        agent.get_by_role('checkbox').click()
    press(agent, 'Confirm with your passkey')
    heading(agent, 'They finish on their phone')
    shot(agent, f'agent-waiting{tag}')

    heading(person, 'Now, on your phone')
    shot(person, f'person-details{tag}')
    person.get_by_role('textbox', name='Social Security number', exact=True).fill('900123456')
    person.get_by_role('textbox', name='Phone number', exact=True).fill('202 555 0123')
    person.get_by_role('textbox', name='Home address', exact=True).fill('1 Sample St')
    person.get_by_role('textbox', name='City', exact=True).fill('Sample City')
    person.get_by_role('textbox', name='State', exact=True).fill('DC')
    person.get_by_role('textbox', name='ZIP code', exact=True).fill('20001')
    check(person.get_by_role('textbox', name='Social Security number', exact=True).get_attribute('type') == 'password', 'the number is not masked')
    shot(person, f'person-details-filled{tag}')
    press(person, 'Send')
    heading(person, 'Checking your records')
    shot(person, f'person-checking{tag}')

    heading(agent, 'Identity verified')
    check('LIMA' not in agent.locator('body').inner_text() and '900' not in agent.locator('body').inner_text(), 'the agent saw a name or the number')
    shot(agent, f'agent-verified{tag}')
    heading(person, 'Verified. Finish on this phone')
    shot(person, f'person-verified{tag}')

    a_ctx.close()
    s_ctx.close()


def flagged(browser, scheme):
    tag = '' if scheme == 'light' else '-dark'
    a_ctx, agent = phone(browser, scheme, 'agent')
    s_ctx, _ = phone(browser, scheme, 'person')
    agent.goto(APP + 'agent')
    heading(agent, 'Verify someone in person')
    # A second check, flagged: the person sees only a cancellation.
    press(agent, 'Start')
    heading(agent, 'Ask them to scan this')
    code = agent.locator('[aria-label^="Code "]').first.inner_text().replace(' ', '')
    a2 = s_ctx.new_page()
    p2 = a2
    p2.goto(APP + 'in-person')
    p2.get_by_role('textbox', name='Code', exact=True).fill(code)
    press(p2, 'Continue')
    press(p2, 'I agree')
    heading(agent, 'Read their passport')
    press(agent, 'Something’s wrong')
    agent.get_by_role('radio', name='Someone may be pressuring them').click()
    press(agent, 'Stop and report')
    heading(agent, 'Stopped and reported')
    shot(agent, f'agent-reported{tag}')
    heading(p2, 'This check was cancelled')
    body = p2.locator('body').inner_text()
    check('report' not in body.lower() and 'pressur' not in body.lower(), 'the person was told the check was flagged')
    shot(p2, f'person-cancelled{tag}')
    a_ctx.close()
    s_ctx.close()


CORS = {'Access-Control-Allow-Origin': APP.rstrip('/'), 'Access-Control-Allow-Credentials': 'true'}
ANSWER = {'signed_in': True, 'next': '/account'}


def lapsed(browser, scheme, name, row, title):
    # On the roster, but not allowed to verify anyone right now: the row and the screen say why, and nothing starts.
    context, agent = phone(browser, scheme, 'agent')
    # The browser is signed in already (/mock/session), and the mock doesn't know its acted passkey, so that one answer is written here.
    agent.route('**/api/app/passkey_sign_in', lambda r: r.fulfill(json=ANSWER, headers=CORS) if r.request.method == 'POST' else r.continue_())
    agent.goto(APP)
    agent.get_by_role('button', name='Sign in with a passkey', exact=True).click()
    try:
        agent.get_by_text(row, exact=True).wait_for(timeout=12000)
    except Exception:
        problems.append(f'the account page does not say “{row}”: {agent.locator("body").inner_text()[:200]!r}')
    shot(agent, f'{name}-row{"" if scheme == "light" else "-dark"}')
    agent.goto(APP + 'agent')
    heading(agent, title)
    check(agent.get_by_role('button', name='Start', exact=True).count() == 0, 'a lapsed agent can start a check')
    shot(agent, f'{name}{"" if scheme == "light" else "-dark"}')
    context.close()


threading.Thread(target=ThreadingHTTPServer(('127.0.0.1', 8398), partial(Spa, directory=DIST)).serve_forever, daemon=True).start()
mock = None


def start(**mode):
    global mock
    if mock:
        mock.send_signal(signal.SIGTERM)
        mock.wait()
    mock = subprocess.Popen([NODE, 'idp-mock/server.mjs'], cwd=REPO, env=dict(os.environ, IDP_PORT='4384', AGENCY_PORT='4394', IDP_ORIGINS=APP.rstrip('/'), LOGIN_APP_URL=APP, MOCK_FIXTURES='1', **mode), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(80):
        try:
            urllib.request.urlopen(MOCK + '/api/health')
            return
        except Exception:
            time.sleep(0.1)


try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for scheme in ('light', 'dark'):
            # A fresh mock each time: the invented person is verified at the end of a walk.
            start()
            flagged(browser, scheme)
            walk(browser, scheme)
            start(MOCK_VERIFIER_TRAINED_ON='2020-01-01')
            lapsed(browser, scheme, 'agent-training', 'Your yearly training is out of date', 'Your training is out of date')
            start(MOCK_VERIFIER_DEVICE_TOKEN='sample')
            lapsed(browser, scheme, 'agent-device', 'Only on a phone your agency manages', 'Use your agency’s phone')
        browser.close()
finally:
    mock.send_signal(signal.SIGTERM)
    mock.wait()

print('screens:', len(seen))
print('errors:', problems if problems else 'none')
sys.exit(1 if problems else 0)
