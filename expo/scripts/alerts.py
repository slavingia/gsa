import json, os, signal, subprocess, sys, threading, time, urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
DIST = os.path.join(REPO, 'expo', 'dist', 'login')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, 'expo', 'dist', 'alerts')
os.makedirs(OUT, exist_ok=True)
APP, MOCK = 'http://127.0.0.1:8397/', 'http://127.0.0.1:4383'
NODE = os.environ.get('NODE', 'node')
EMAIL, PASSWORD = 'jordan.rivera@example.com', 'correct horse battery staple'
problems, seen = [], []
HOLD = [450]

GROW = """(scale) => {
  for (const node of document.querySelectorAll('[dir="auto"], input')) {
    const style = getComputedStyle(node);
    const size = parseFloat(style.fontSize);
    if (!size || node.dataset.grown) continue;
    const cap = node.dataset.cap === undefined ? 1.3 : Number(node.dataset.cap) || scale;
    const by = Math.min(scale, cap);
    node.dataset.grown = '1';
    node.style.fontSize = size * by + 'px';
    node.style.overflowWrap = 'anywhere';
    if (style.lineHeight.endsWith('px')) node.style.lineHeight = parseFloat(style.lineHeight) * by + 'px';
  }
}"""

CLIPPED = """() => {
  const out = [];
  for (const node of document.querySelectorAll('[dir="auto"]')) {
    if (!node.offsetParent) continue;
    const box = node.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    if (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1) out.push(node.textContent.slice(0, 40));
    if (box.left < -1 || box.right > innerWidth + 1) out.push(node.textContent.slice(0, 40));
  }
  return out;
}"""

class Spa(SimpleHTTPRequestHandler):
    def send_head(self):
        if not os.path.exists(self.translate_path(self.path)):
            self.path = '/index.html'
        return super().send_head()
    def log_message(self, *a):
        pass

def told(path):
    return json.load(urllib.request.urlopen(MOCK + path))

def check(ok, what):
    if not ok:
        problems.append(what)

def shot(p, name):
    p.wait_for_timeout(HOLD[0])
    p.screenshot(path=f'{OUT}/{name}.png')
    seen.append(name)

def large(p, name):
    p.evaluate(GROW, 3.1)
    p.wait_for_timeout(300)
    clipped = p.evaluate(CLIPPED)
    check(not clipped, f'{name}: clipped at the largest text size: {clipped}')
    shot(p, name)

def heading(p, title):
    try:
        p.get_by_role('heading', name=title, exact=True).wait_for(timeout=8000)
    except Exception:
        problems.append(f'wanted the screen “{title}”, saw: {p.locator("body").inner_text()[:120]!r}')

def press(p, name, role='button'):
    p.get_by_role(role, name=name, exact=True).click()

def sign_in(p):
    p.goto(APP)
    press(p, 'Sign in')
    for _ in range(8):
        p.wait_for_timeout(900)
        if p.get_by_role('heading', name='Identity verified').count():
            return
        labels = p.evaluate("() => [...document.querySelectorAll('input')].map((i) => i.getAttribute('aria-label'))")
        if 'Email address' in labels:
            p.get_by_label('Email address').fill(EMAIL)
        if 'Password' in labels:
            p.get_by_label('Password').fill(PASSWORD)
        code = [label for label in labels if label and 'code' in label.lower()]
        if code:
            p.get_by_label(code[0]).fill([c for c in told('/mock/inbox')['authenticator_codes'] if c['email'] == EMAIL][0]['code'])
        p.get_by_role('button').last.click()
    problems.append('did not reach the account page')

def send(p, name, detail):
    p.evaluate('([name, detail]) => window.dispatchEvent(new CustomEvent(name, { detail }))', [name, detail])

def walk(browser, height, record):
    tag = '' if height == 844 else f'-{height}'
    context = browser.new_context(viewport={'width': 390, 'height': height}, device_scale_factor=2, **({'record_video_dir': OUT, 'record_video_size': {'width': 390, 'height': height}} if record else {}))
    p = context.new_page()
    HOLD[0] = 2000 if record else 450
    p.on('pageerror', lambda e: problems.append(f'page error: {e}'))
    sign_in(p)
    check(told('/mock/push')['devices'] == [], 'a phone was registered before anyone asked')
    check(p.evaluate("() => localStorage.getItem('login-push-harness')") is None, 'the app asked about notifications on its own')
    shot(p, f'account{tag}')

    press(p, 'Alerts, Off')
    heading(p, 'Get sign-in alerts')
    shot(p, f'ask{tag}')
    press(p, 'Turn on alerts')
    heading(p, 'Allow notifications?')
    check(p.get_by_text('Browser harness').last.is_visible(), 'the stand-in for the phone’s question is not marked')
    shot(p, f'phone{tag}')
    press(p, 'Don’t allow')
    heading(p, 'Alerts are off')
    check(told('/mock/push')['devices'] == [], 'a phone was registered after the person said no')
    shot(p, f'blocked{tag}')
    press(p, 'Open Settings')
    heading(p, 'Alerts')
    check(len(told('/mock/push')['devices']) == 1, 'allowing did not register the phone')
    switches = p.get_by_role('switch')
    check(switches.count() == 3, f'wanted three switches, found {switches.count()}')
    check([s.get_attribute('aria-checked') for s in switches.all()] == ['true', 'true', 'false'], 'both kinds should start on and details off')
    shot(p, f'on{tag}')
    switches.nth(1).click()
    p.wait_for_timeout(500)
    check(told('/mock/push')['devices'][0]['kinds'] == ['sign_in'], 'switching a kind off did not reach the server')
    switches.nth(1).click()
    p.wait_for_timeout(500)
    check(told('/mock/push')['devices'][0]['kinds'] == ['sign_in', 'account_change'], 'switching a kind on did not reach the server')
    p.keyboard.press('Tab')
    order = []
    for _ in range(6):
        order.append(p.evaluate("() => document.activeElement?.getAttribute('aria-label') ?? ''")[:18])
        p.keyboard.press('Tab')
    check([name for name in order if name] == ['Show details. Aler', 'Turn off alerts', 'Done', 'Back', 'Sign-ins. Someone '], f'keyboard order on Alerts: {order}')
    press(p, 'Done')
    heading(p, 'Identity verified')
    check(p.get_by_role('button', name='Alerts, On', exact=True).last.is_visible(), 'the account page does not show that alerts are on')

    if height == 844:
        urllib.request.urlopen(MOCK + '/mock/session')
        outbox = told('/mock/push')['outbox']
        check(len(outbox) == 1, f'wanted one alert for the other sign-in, found {len(outbox)}')
        sent = json.dumps(outbox)
        check(EMAIL not in sent and 'Jordan' not in sent and 'Benefits Desk' not in sent, 'the alert names the person or a website')
        send(p, 'login-push', outbox[0]['body'])
        p.get_by_test_id('push-banner').wait_for()
        check('New sign-in to your account.' in p.get_by_test_id('push-banner').inner_text(), 'the banner does not say the generic line')
        shot(p, 'banner')
        p.get_by_test_id('push-banner').click()
    else:
        send(p, 'login-push-tap', {'login': {'v': 1, 'kind': 'sign_in', 'id': 'n1n2n3n4n5n6n7n8'}})
    heading(p, 'Unlock to see it')
    check('Signed in' not in p.locator('body').inner_text(), 'activity is on screen before unlocking')
    shot(p, f'locked{tag}')
    press(p, 'Unlock')
    heading(p, 'Account activity')
    p.get_by_text('Signed in to Login.gov').first.wait_for()
    shot(p, f'activity{tag}')
    if height != 844:
        large(p, 'large-activity')
    press(p, 'Done')

    if height != 844:
        heading(p, 'Identity verified')
        press(p, 'Alerts, On')
        heading(p, 'Alerts')
        large(p, 'large-on')
        press(p, 'Turn off alerts')
        heading(p, 'Identity verified')
        check(told('/mock/push')['devices'] == [], 'turning alerts off left the phone registered')
        press(p, 'Alerts, Off')
        heading(p, 'Get sign-in alerts')
        large(p, 'large-ask')
        p.go_back()
    else:
        heading(p, 'Identity verified')
        send(p, 'login-push-token', 'rotated-' + 'r' * 48)
        p.wait_for_timeout(700)
        check(len(told('/mock/push')['devices']) == 1, 'a rotated token left two phones registered')
        press(p, 'Account activity, Sign-ins and changes')
        heading(p, 'Account activity')
        press(p, 'Review sign-in methods', 'link' if p.get_by_role('link', name='Review sign-in methods').count() else 'button')
        heading(p, 'Sign-in methods')
        press(p, 'Your account', 'link')
        heading(p, 'Identity verified')

    press(p, 'Sign out')
    p.get_by_role('button', name='Sign in', exact=True).wait_for()
    check(told('/mock/push')['devices'] == [], 'signing out left the phone registered')
    send(p, 'login-push-tap', {'login': {'v': 1, 'kind': 'sign_in', 'id': 'n1n2n3n4n5n6n7n8'}})
    heading(p, 'Unlock to see it')
    press(p, 'Unlock')
    heading(p, 'Sign in to see it')
    shot(p, f'signed-out{tag}')
    press(p, 'Sign in')
    p.get_by_label('Email address').last.wait_for()
    video = p.video
    context.close()
    if record and video:
        os.replace(video.path(), os.path.join(OUT, 'alerts.webm'))

threading.Thread(target=ThreadingHTTPServer(('127.0.0.1', 8397), partial(Spa, directory=DIST)).serve_forever, daemon=True).start()
mock = None

def start():
    global mock
    stop()
    mock = subprocess.Popen([NODE, 'idp-mock/server.mjs'], cwd=REPO, env=dict(os.environ, IDP_PORT='4383', AGENCY_PORT='4393', IDP_ORIGINS=APP.rstrip('/'), LOGIN_APP_URL=APP, MOCK_FIXTURES='1'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(80):
        try:
            urllib.request.urlopen(MOCK + '/api/health')
            return
        except Exception:
            time.sleep(0.1)

def stop():
    if mock:
        mock.send_signal(signal.SIGTERM)
        mock.wait()

try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for height, record in ((844, True), (664, False)):
            start()
            walk(browser, height, record)
        browser.close()
finally:
    stop()

print('screens:', len(seen))
print('errors:', problems if problems else 'none')
sys.exit(1 if problems else 0)
