"""Fills in an agency's form in the browser harness against idp-mock, from its link to the agency's decision, and takes
each screen by day and in dark mode.

  uv run --with playwright python expo/scripts/forms_shots.py [out]

Needs a fresh export made with
  EXPO_PUBLIC_LOGIN_SERVER=http://127.0.0.1:4385 EXPO_PUBLIC_LOGIN_ALLOW_LOCAL=1 EXPO_PUBLIC_LOGIN_HOSTED_FORMS=1 npm run export:login
The people, the agency and its forms are the mock's invented ones, and the mock plays the agency with keys of its own.
What a phone does here (Face ID, the passkey) is acted, and says so.
"""
import os, re, signal, subprocess, sys, threading, time, urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
DIST = os.path.join(REPO, 'expo', 'dist', 'login')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, 'expo', 'dist', 'forms')
os.makedirs(OUT, exist_ok=True)
APP, MOCK = 'http://127.0.0.1:8397/', 'http://127.0.0.1:4385'
VOLUNTEER, FEEDBACK = (f'https://secure.login.gov/forms/{id}' for id in ('5f0c1b9e-7a52-4c1d-9a55-0d6f3b0c7e21', 'c0a8f6d4-2b1e-4f7a-8c93-6e5d4b3a2f10'))
CORS = {'Access-Control-Allow-Origin': APP.rstrip('/'), 'Access-Control-Allow-Credentials': 'true'}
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
        p.get_by_role('heading', name=title, exact=True).first.wait_for(timeout=12000)
    except Exception:
        problems.append(f'wanted “{title}”, saw: {p.locator("body").inner_text()[:200]!r}')


def says(p, text):
    try:
        p.get_by_text(text).first.wait_for(timeout=12000)
    except Exception:
        problems.append(f'wanted the words “{text}”, saw: {p.locator("body").inner_text()[:300]!r}')


def down(p, points):
    p.mouse.move(195, 400)
    p.mouse.wheel(0, points)


def press(p, name, role='button'):
    p.get_by_role(role, name=name, exact=True).last.click()


def phone(browser, scheme, who):
    """One phone. `who` is the invented person signed in on it, or None."""
    context = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, color_scheme=scheme)
    context.add_init_script("try { localStorage.setItem('login-harness-passkey', 'aGFybmVzcy1hZ2VudA') } catch {}")
    p = context.new_page()
    p.on('pageerror', lambda e: problems.append(f'page error: {e}'))
    if os.environ.get('DEBUG'):
        p.on('response', lambda r: print(r.status, r.request.method, r.url, r.text()[:150]) if '/api/form' in r.url and r.request.method != 'OPTIONS' else None)
    if who:
        sign_in(context, who)
    tag = '' if scheme == 'light' else '-dark'

    def shot(name):
        p.wait_for_timeout(600)
        p.screenshot(path=f'{OUT}/{name}{tag}.png')
        seen.append(name)

    return context, p, shot


def sign_in(context, who):
    other = context.new_page()
    other.goto(f'{MOCK}/mock/session?as={who}')
    other.close()


def with_passkey(p):
    # The mock doesn't know the harness's acted passkey, so that one answer is written here.
    p.route('**/api/app/passkey_sign_in', lambda r: r.fulfill(json={'signed_in': True, 'next': '/account'}, headers=CORS) if r.request.method == 'POST' else r.continue_())
    press(p, 'Sign in with a passkey')


def follow(p, link):
    p.goto(APP + 'forms')
    p.get_by_role('textbox', name='A form’s link', exact=True).fill(link)
    press(p, 'Open the form')


def whole(browser, scheme):
    context, p, shot = phone(browser, scheme, 'jordan')
    p.goto(APP + 'forms')
    heading(p, 'No forms yet')
    press(p, 'Open the form')
    says(p, 'That isn’t a link to a form.')
    p.get_by_role('textbox', name='A form’s link', exact=True).fill(VOLUNTEER)
    check(p.get_by_text('That isn’t a link to a form.').count() == 0, 'the message about the link stayed')
    shot('forms-none')
    press(p, 'Open the form')
    heading(p, 'Volunteer application')
    says(p, 'Login.gov gives Bureau of Lakes and Ferries')
    shot('form-start')
    press(p, 'Agree and start')
    says(p, 'From your Login.gov account')
    shot('form-ask')
    press(p, 'Review')
    says(p, '4 questions still need an answer.')
    press(p, 'Look after trails', 'radio')
    hours = p.get_by_role('textbox', name='How many hours a week can you give?', exact=True)
    hours.fill('40')
    hours.blur()
    says(p, 'Enter a number from 1 to 20.')
    down(p, 260)
    shot('form-wrong')
    hours.fill('4')
    p.get_by_role('textbox', name='When can you start?', exact=True).fill('02/01/2027')
    press(p, 'Yes', 'radio')
    p.get_by_role('textbox', name='Where?', exact=True).fill('The visitor center')
    shot('form-answered')
    press(p, 'Review')
    heading(p, 'Look it over')
    says(p, 'Browser harness: a phone asks for Face ID here.')
    shot('form-review')
    down(p, 2000)
    shot('form-sign')
    press(p, 'Sign and send')
    heading(p, 'Sent to Bureau of Lakes and Ferries')
    says(p, 'the receipt matches what this phone sent')
    shot('form-sent')
    press(p, 'See your forms')
    heading(p, 'Forms')
    says(p, '1 new message')
    shot('forms-list')
    p.get_by_role('button', name=re.compile('^Volunteer application, ')).click()
    heading(p, 'Unlock to read it') if p.get_by_role('heading', name='Unlock to read it').count() else says(p, 'is sealed to this phone')
    check(p.get_by_text('Which day suits you').count() == 0, 'a message shows before it is unlocked')
    shot('form-locked')
    press(p, 'Unlock')
    says(p, 'Which day suits you for a first visit?')
    shot('form-question')
    press(p, 'Sunday')
    says(p, 'The answer is yes')
    says(p, 'See you on Sunday.')
    shot('form-decision')
    context.close()


def signed_out(browser, scheme):
    """Someone whose sign-in ran out is told when they start, signs in, and is back at the same form."""
    context, p, shot = phone(browser, scheme, 'casey')
    follow(p, FEEDBACK)
    heading(p, 'Visit feedback')
    shot('form-plain')
    context.clear_cookies()
    press(p, 'Start')
    heading(p, 'Sign in first')
    shot('form-signed-out')
    press(p, 'Sign in')
    sign_in(context, 'casey')
    with_passkey(p)
    heading(p, 'Visit feedback')
    press(p, 'Start')
    press(p, 'No', 'radio')
    press(p, 'Review')
    heading(p, 'Look it over')
    press(p, 'Send')
    heading(p, 'Sent to Bureau of Lakes and Ferries')

    # An account that isn't verified can't start a form that needs it, and is told so before typing anything.
    follow(p, VOLUNTEER)
    press(p, 'Agree and start')
    heading(p, 'Verify your identity')
    shot('form-verify')
    p.goto(APP)
    with_passkey(p)
    says(p, 'What you sent, and what came back')
    row = p.get_by_role('button', name=re.compile('^Forms, '))
    row.scroll_into_view_if_needed()
    shot('account-forms')
    row.click()
    heading(p, 'Forms')
    context.close()


def refused(browser, scheme):
    """Details that Login.gov keeps locked behind a password, in a build that has no password page."""
    context, p, shot = phone(browser, scheme, 'jordan')
    follow(p, VOLUNTEER)
    press(p, 'Agree and start')
    heading(p, 'This form needs your password')
    shot('form-password')
    context.close()


threading.Thread(target=ThreadingHTTPServer(('127.0.0.1', 8397), partial(Spa, directory=DIST)).serve_forever, daemon=True).start()
mock = None


def start(**mode):
    global mock
    if mock:
        mock.send_signal(signal.SIGTERM)
        mock.wait()
    mock = subprocess.Popen([NODE, 'idp-mock/server.mjs'], cwd=REPO, env=dict(os.environ, IDP_PORT='4385', AGENCY_PORT='4395', IDP_ORIGINS=APP.rstrip('/'), LOGIN_APP_URL=APP, MOCK_FIXTURES='1', **mode), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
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
            start()
            for walk in (whole, signed_out):
                try:
                    walk(browser, scheme)
                except Exception as e:
                    problems.append(f'{walk.__name__} ({scheme}) stopped: {str(e)[:400]}')
            start(MOCK_FORMS_REFUSE='password_needed')
            try:
                refused(browser, scheme)
            except Exception as e:
                problems.append(f'refused ({scheme}) stopped: {str(e)[:400]}')
        browser.close()
finally:
    mock.send_signal(signal.SIGTERM)
    mock.wait()

print('screens:', len(seen))
print('errors:', problems if problems else 'none')
sys.exit(1 if problems else 0)
