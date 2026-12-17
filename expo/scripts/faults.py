import glob, json, os, signal, subprocess, sys, threading, time, urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
DIST = os.path.join(REPO, 'expo', 'dist', 'login')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, 'expo', 'dist', 'faults')
os.makedirs(OUT, exist_ok=True)
APP, MOCK = 'http://127.0.0.1:8397/', 'http://127.0.0.1:4383'
NODE = os.environ.get('NODE') or (sorted(glob.glob(os.path.expanduser('~/.nvm/versions/node/v22*/bin/node'))) or ['node'])[-1]
problems, seen = [], []

class Spa(SimpleHTTPRequestHandler):
    def send_head(self):
        if not os.path.exists(self.translate_path(self.path)):
            self.path = '/index.html'
        return super().send_head()
    def log_message(self, *a):
        pass

threading.Thread(target=ThreadingHTTPServer(('127.0.0.1', 8397), partial(Spa, directory=DIST)).serve_forever, daemon=True).start()

mock = [None]
def start(**env):
    stop()
    full = dict(os.environ, IDP_PORT='4383', AGENCY_PORT='4393', IDP_ORIGINS='http://127.0.0.1:8397', LOGIN_APP_URL=APP, **env)
    mock[0] = subprocess.Popen([NODE, 'idp-mock/server.mjs'], cwd=REPO, env=full, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try:
            urllib.request.urlopen(MOCK + '/api/health'); return
        except Exception:
            time.sleep(0.1)
    raise SystemExit('mock did not start')
def stop():
    if mock[0]:
        mock[0].send_signal(signal.SIGTERM); mock[0].wait(); mock[0] = None

def sign_in(site):
    site.goto(MOCK + '/')
    site.get_by_label('Email address').fill('jordan.rivera@example.com')
    site.get_by_label('Password').fill('correct horse battery staple')
    site.get_by_role('button', name='Submit').click()
    site.get_by_label('One-time code').wait_for()
    code = [c for c in json.load(urllib.request.urlopen(MOCK + '/mock/inbox'))['authenticator_codes'] if c['email'] == 'jordan.rivera@example.com'][0]['code']
    site.get_by_label('One-time code').fill(code)
    site.get_by_role('button', name='Submit').click()
    site.locator('#account-email').wait_for(timeout=5000)

def link(site):
    site.goto(MOCK + '/verify/hybrid_handoff')
    site.get_by_text('Waiting for the app').wait_for()
    return site.locator('#app-link').get_attribute('href')

def page(browser, tag, quiet=()):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    p = ctx.new_page()
    p.on('pageerror', lambda e: problems.append(f'{tag} pageerror: {e}'))
    p.on('console', lambda m: problems.append(f'{tag} console: {m.text}') if m.type == 'error' and not any(q in m.text for q in ('404', '409', '422', '426', '503', 'ERR_CONNECTION', 'Failed to load') + tuple(quiet)) else None)
    return p

def shot(p, name):
    p.wait_for_timeout(500)
    p.screenshot(path=f'{OUT}/{name}.png')
    seen.append(name)

def to_read(p, href, fault=None):
    p.goto(href + (f'&fault={fault}' if fault else ''))
    p.get_by_role('button', name='Scan your passport').wait_for()
    p.get_by_text('For j***@example.com').wait_for()
    p.get_by_role('button', name='Scan your passport').click()

def expect(p, tag, title, line, button):
    try:
        p.get_by_role('heading', name=title).wait_for(timeout=15000)
        p.get_by_text(line).first.wait_for(timeout=3000)
        p.get_by_role('button', name=button, exact=True).wait_for(timeout=3000)
    except Exception as e:
        problems.append(f'{tag}: wanted “{title}” / “{line}” / “{button}”: {str(e).splitlines()[0]}')
    shot(p, tag)

def read(p):
    p.get_by_role('button', name='Read the test chip').wait_for(timeout=15000)
    p.get_by_role('button', name='Read the test chip').click()

CHIP = {
    'wrong_key': ('The chip did not open', 'Check number and dates.', 'Check details'),
    'moved': ('The passport moved', 'Hold still and try again.', 'Try again'),
    'not_found': ('No passport found', 'Try the photo page next.', 'Try again'),
    'unreadable': ('This chip can’t be read', 'Verify another way online.', 'Go to the website'),
    'busy': ('The reader is busy', 'Wait, then try again.', 'Try again'),
}

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    try:
        start()
        site = browser.new_context().new_page()
        sign_in(site)

        p = page(browser, 'happy')
        href = link(site)
        to_read(p, href)
        p.get_by_role('heading', name='Scan the photo page').wait_for()
        shot(p, '01-scan-page')
        p.get_by_role('heading', name='Found it').wait_for(timeout=15000)
        shot(p, '02-found')
        p.evaluate("Object.defineProperty(document, 'visibilityState', {value: 'hidden', configurable: true}); Object.defineProperty(document, 'hidden', {value: true, configurable: true}); document.dispatchEvent(new Event('visibilitychange'))")
        try:
            p.get_by_test_id('cover').wait_for(timeout=3000)
        except Exception:
            problems.append('cover: not drawn when the page was hidden')
        shot(p, '03-cover')
        p.evaluate("Object.defineProperty(document, 'visibilityState', {value: 'visible', configurable: true}); Object.defineProperty(document, 'hidden', {value: false, configurable: true}); document.dispatchEvent(new Event('visibilitychange'))")
        p.wait_for_timeout(300)
        if p.get_by_test_id('cover').count():
            problems.append('cover: still drawn after the page came back')
        read(p)
        p.wait_for_timeout(900)
        shot(p, '04-reading')
        p.get_by_role('heading', name='Return to your browser').wait_for(timeout=20000)
        shot(p, '05-done')
        site.get_by_text('Identity proved').wait_for(timeout=10000)

        other = page(browser, 'claimed')
        href = link(site)
        to_read(p, href)
        other.goto(href)
        try:
            other.get_by_text('Link on another phone').wait_for(timeout=8000)
        except Exception:
            problems.append('claimed: a second client was not turned away')
        shot(other, '06-claimed')

        for fault, (title, line, button) in CHIP.items():
            p = page(browser, fault)
            to_read(p, link(site), fault)
            read(p)
            expect(p, f'10-{fault}', title, line, button)
            if fault == 'wrong_key':
                p.get_by_role('button', name='Check details').click()
                p.get_by_role('heading', name='Scan your passport').wait_for()
                shot(p, '11-wrong_key-check')

        p = page(browser, 'cancelled')
        to_read(p, link(site), 'cancelled')
        read(p)
        p.wait_for_timeout(1500)
        if not p.get_by_role('button', name='Read the test chip').count() or p.get_by_role('alert').count():
            problems.append('cancelled: the form did not come back quietly')
        shot(p, '12-cancelled')

        for fault, (title, line, button) in {'no_reader': ('No chip reader', 'Verify another way online.', 'Go to the website'), 'off': ('NFC is off', 'Turn on NFC in settings.', 'Open settings')}.items():
            p = page(browser, fault)
            to_read(p, link(site), fault)
            expect(p, f'13-{fault}', title, line, button)

        p = page(browser, 'once')
        to_read(p, link(site), 'once')
        read(p)
        expect(p, '14-once-failed', 'The passport moved', 'Hold still and try again.', 'Try again')
        p.get_by_role('button', name='Try again', exact=True).click()
        try:
            p.get_by_role('heading', name='Return to your browser').wait_for(timeout=20000)
        except Exception:
            problems.append('once: the second try did not finish')
        shot(p, '15-once-done')

        p = page(browser, 'stuck')
        to_read(p, link(site), 'moved')
        read(p)
        for _ in range(2):
            p.get_by_role('heading', name='The passport moved').wait_for(timeout=15000)
            p.get_by_role('button', name='Try again', exact=True).click()
        expect(p, '16-stuck', 'Three reads failed', 'Verify another way online.', 'Go to the website')
        if not p.get_by_role('button', name='Back to passport', exact=True).count():
            problems.append('stuck: no way to try again')

        p = page(browser, 'offline')
        to_read(p, link(site))
        p.get_by_role('button', name='Read the test chip').wait_for(timeout=15000)
        stop()
        p.get_by_role('button', name='Read the test chip').click()
        expect(p, '20-offline', 'Can’t reach Login.gov', 'Reconnect, then go back.', 'Back to passport')

        for tag, env, text in [('21-switched-off', {'MOCK_APP_AVAILABLE': '0'}, 'Scanning unavailable'), ('22-update', {'MOCK_APP_MINIMUM': '9.0.0'}, 'Update required')]:
            start()
            site = browser.new_context().new_page()
            sign_in(site)
            href = link(site)
            start_env = env
            stop()
            start(**env)
            site = browser.new_context().new_page()
            sign_in(site)
            href = link(site)
            p = page(browser, tag)
            p.goto(href)
            try:
                p.get_by_text(text).wait_for(timeout=10000)
            except Exception:
                problems.append(f'{tag}: the welcome did not say “{text}”')
            shot(p, tag)

        for tag, code, title, text in [('23-expired-document', 'expired_document', 'Passport expired', 'Verify another way online.'), ('24-not-us', 'unsupported_document', 'Unsupported passport', 'Verify another way online.'), ('25-no-copy-check', 'copy_check_unavailable', 'Can’t use this passport', 'No copy check. Use the site.'), ('26-unknown-code', 'something_new', 'Passport scan rejected', 'Verify another way online.')]:
            start(MOCK_CHIP_REFUSE=code)
            site = browser.new_context().new_page()
            sign_in(site)
            p = page(browser, tag)
            to_read(p, link(site))
            read(p)
            expect(p, tag, title, text, 'Go to the website')
    finally:
        stop()
        browser.close()

print('screens:', len(seen))
print('errors:', problems if problems else 'none')
sys.exit(1 if problems else 0)
