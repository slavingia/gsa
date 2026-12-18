import os, sys, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
DIST = os.path.join(REPO, 'expo', 'dist', 'login')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, 'expo', 'dist', 'finder')
os.makedirs(OUT, exist_ok=True)
APP = 'http://127.0.0.1:8398/'
problems, seen, opened = [], [], []

WORDS = {
    'en': dict(entry='Find benefits', title='Find benefits', death='Dealing with the death of a loved one', disability='Living with a disability or illness', retirement='Approaching retirement', you='About you', them='About the deceased', more='More about you', next='Next', results='Get your results', potential='Your potential benefits', likely='Likely eligible', needs='More information needed', no='Not eligible', criteria='Key eligibility criteria', visit='Visit ', clear='Clear your answers', bad='Enter a real date, like 01 19 2000.', month='Month', day='Day', year='Year', yes='Yes', spouse='Spouse', widowed='Widowed', back='Back', done='Done', close='Close', again='Tap again to clear'),
    'es': dict(entry='Buscar beneficios', title='Buscar beneficios', death='Afrontar la muerte de un ser querido', disability='Vivir con una discapacidad o enfermedad', retirement='Prepararse para la jubilación', you='Acerca de usted', them='Acerca del fallecido', more='Más acerca de usted', next='Siguiente', results='Obtenga sus resultados', potential='Sus beneficios potenciales', likely='Probablemente elegible', needs='Más información requerida', no='No elegible', criteria='Criterios de elegibilidad', visit='Visite ', clear='Borre sus respuestas', bad='Escriba una fecha real, como 01 19 2000.', month='Mes', day='Día', year='Año', yes='Sí', spouse='Cónyuge', widowed='Viuda/o', back='Volver', done='Listo', close='Cerrar', again='Toque otra vez para borrar'),
}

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
    let parent = node.parentElement;
    while (parent && parent.id !== 'root') {
      const style = getComputedStyle(parent);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll') break;
      if (style.overflow === 'hidden' || style.overflowX === 'hidden') {
        const outer = parent.getBoundingClientRect();
        if (box.left < outer.left - 1 || box.right > outer.right + 1 || box.top < outer.top - 1 || box.bottom > outer.bottom + 1) { out.push(node.textContent.slice(0, 40)); break; }
      }
      parent = parent.parentElement;
    }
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

threading.Thread(target=ThreadingHTTPServer(('127.0.0.1', 8398), partial(Spa, directory=DIST)).serve_forever, daemon=True).start()

def page(browser, tag, height, language, still=False, video=None):
    ctx = browser.new_context(viewport={'width': 390, 'height': height}, device_scale_factor=2, locale='es-US' if language == 'es' else 'en-US', reduced_motion='reduce' if still else 'no-preference', has_touch=True, **({'record_video_dir': video, 'record_video_size': {'width': 390, 'height': height}} if video else {}))
    ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith(APP) else route.abort())
    ctx.add_init_script("window.__opened = []; window.open = (url) => { window.__opened.push(String(url)); return null; };")
    p = ctx.new_page()
    p.on('pageerror', lambda e: problems.append(f'{tag} pageerror: {e}'))
    p.on('console', lambda m: problems.append(f'{tag} console: {m.text}') if m.type == 'error' and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
    return ctx, p

def shot(p, name, whole=False):
    p.wait_for_timeout(450)
    p.screenshot(path=f'{OUT}/{name}.png', full_page=False)
    if whole:
        scroller = p.locator('div[style*="overflow-y: auto"], div[class*="r-overflowY"]').last
        height = p.evaluate("() => Math.max(...[...document.querySelectorAll('*')].map((n) => n.scrollHeight))")
        size = p.viewport_size
        p.set_viewport_size({'width': 390, 'height': min(int(height) + 40, 6000)})
        p.wait_for_timeout(300)
        p.screenshot(path=f'{OUT}/{name}-whole.png')
        p.set_viewport_size(size)
        p.wait_for_timeout(200)
    seen.append(name)

def heading(p, tag, name):
    try:
        p.get_by_role('heading', name=name, exact=True, level=1).wait_for(timeout=8000)
    except Exception as e:
        problems.append(f'{tag}: no heading “{name}”: {str(e).splitlines()[0]}')

def date(p, legend, w, month, day, year):
    p.get_by_label(f'{legend}, {w["month"]}').fill(month)
    p.get_by_label(f'{legend}, {w["day"]}').fill(day)
    p.get_by_label(f'{legend}, {w["year"]}').fill(year)

def group(p, index):
    return p.get_by_role('radiogroup').nth(index)

def count(p, title):
    if not p.get_by_role('heading', level=2).filter(has_text=title).count():
        return 0
    text = p.get_by_role('heading', level=2).filter(has_text=title).first.inner_text()
    return int(text.split('·')[-1])

def walk(browser, language, height, video=None):
    w = WORDS[language]
    tag = f'{language}-{height}'
    ctx, p = page(browser, tag, height, language, video=video)
    p.goto(APP)
    p.get_by_role('link', name=w['entry']).wait_for(timeout=15000)
    p.wait_for_timeout(1600)
    shot(p, f'{tag}-01-welcome')
    p.get_by_role('link', name=w['entry']).click()
    heading(p, tag, w['title'])
    for name in ('death', 'disability', 'retirement'):
        if not p.get_by_role('button', name=w[name]).count():
            problems.append(f'{tag}: no life event “{w[name]}”')
    shot(p, f'{tag}-02-events')
    p.get_by_role('button', name=w['death']).click()
    heading(p, tag, w['you'])
    shot(p, f'{tag}-03-questions-empty', whole=True)
    born = p.get_by_role('heading', level=2).first.inner_text()
    date(p, born, w, '02', '30', '1961')
    p.get_by_role('alert').filter(has_text=w['bad']).wait_for(timeout=3000)
    p.get_by_role('button', name=w['next'], exact=True).click()
    heading(p, tag, w['you'])
    shot(p, f'{tag}-04-date-error')
    date(p, born, w, '03', '05', '1961')
    if p.get_by_role('alert').count():
        problems.append(f'{tag}: the date error stayed after a real date')
    group(p, 0).get_by_role('radio', name=w['spouse']).click()
    group(p, 1).get_by_role('radio', name=w['widowed']).click()
    group(p, 2).get_by_role('radio', name=w['yes'], exact=True).click()
    group(p, 3).get_by_role('radio', name=w['yes'], exact=True).click()
    group(p, 3).get_by_role('radio', name=w['yes'], exact=True).click()
    if group(p, 3).get_by_role('radio', checked=True).count():
        problems.append(f'{tag}: a second tap did not clear the answer')
    group(p, 4).get_by_role('radio', name=w['yes'], exact=True).click()
    shot(p, f'{tag}-05-questions', whole=True)
    p.get_by_role('button', name=w['next'], exact=True).click()
    heading(p, tag, w['them'])
    died = p.get_by_role('heading', level=2).first.inner_text()
    date(p, died, w, '06', '15', '2026')
    before = p.get_by_role('radiogroup').count()
    group(p, 1).get_by_role('radio', name=w['yes'], exact=True).click()
    group(p, 4).get_by_role('radio', name=w['yes'], exact=True).click()
    p.wait_for_timeout(200)
    after = p.get_by_role('radiogroup').count()
    if after != before + 3:
        problems.append(f'{tag}: serving in the military showed {after - before} follow-up questions, not 3')
    group(p, 5).get_by_role('radio').nth(2).click()
    group(p, 6).get_by_role('radio').nth(2).click()
    shot(p, f'{tag}-06-questions-2', whole=True)
    p.get_by_role('button', name=w['results'], exact=True).click()
    heading(p, tag, w['potential'])
    likely, needs = count(p, w['likely']), count(p, w['needs'])
    no = count(p, w['no']) if p.get_by_role('heading', level=2).filter(has_text=w['no']).count() else 0
    if likely + needs + no != 30:
        problems.append(f'{tag}: {likely} + {needs} + {no} benefits, not 30')
    if likely < 1:
        problems.append(f'{tag}: a widowed spouse who paid for the funeral of a retired service member saw no likely benefit')
    shot(p, f'{tag}-07-results', whole=True)
    first = p.get_by_role('button').filter(has_text='(').first
    name = first.inner_text().split('\n')[0]
    first.click()
    heading(p, tag, name)
    p.get_by_role('heading', name=w['criteria'], level=2).wait_for(timeout=3000)
    shot(p, f'{tag}-08-benefit', whole=True)
    p.get_by_role('button').filter(has_text=w['visit']).click()
    p.wait_for_timeout(400)
    asked = p.evaluate('() => window.__opened')
    if len(asked) != 1 or not asked[0].startswith('https://'):
        problems.append(f'{tag}: the agency button asked the browser for {asked}')
    opened.extend(asked)
    if p.get_by_role('alert').count():
        problems.append(f'{tag}: the agency page was asked for and the screen still said it did not open')
    p.get_by_role('button', name=w['back'], exact=True).click()
    heading(p, tag, w['potential'])
    p.get_by_role('button', name=w['clear']).click()
    heading(p, tag, w['you'])
    if p.get_by_role('radio', checked=True).count() or p.get_by_label(f'{born}, {w["year"]}').input_value():
        problems.append(f'{tag}: clearing left an answer on the screen')
    p.get_by_role('button', name=w['next'], exact=True).click()
    heading(p, tag, w['them'])
    p.get_by_role('button', name=w['results'], exact=True).click()
    heading(p, tag, w['potential'])
    if count(p, w['likely']) != 0 or count(p, w['needs']) != 30:
        problems.append(f'{tag}: with no answers the list was not 0 likely and 30 open')
    shot(p, f'{tag}-09-results-no-answers')
    p.get_by_role('button', name=w['done'], exact=True).click()
    p.get_by_role('link', name=w['entry']).wait_for(timeout=5000)
    ctx.close()
    return p.video.path() if video else None

def large(browser, language, height, scale):
    w = WORDS[language]
    tag = f'{language}-{height}-text{scale}'
    ctx, p = page(browser, tag, height, language, still=True)
    p.goto(APP)
    p.get_by_role('link', name=w['entry']).click()
    heading(p, tag, w['title'])
    def grown(name):
        p.evaluate(GROW, scale)
        p.wait_for_timeout(300)
        clipped = p.evaluate(CLIPPED)
        if clipped:
            problems.append(f'{tag} {name}: clipped text: {clipped[:4]}')
        shot(p, f'{tag}-{name}', whole=True)
    grown('events')
    p.get_by_role('button', name=w['retirement']).click()
    heading(p, tag, w['you'])
    born = p.get_by_role('heading', level=2).first.inner_text()
    date(p, born, w, '03', '05', '1961')
    group(p, 0).get_by_role('radio').nth(0).click()
    group(p, 1).get_by_role('radio', name=w['yes'], exact=True).click()
    grown('questions')
    p.get_by_role('button', name=w['next'], exact=True).click()
    heading(p, tag, w['more'])
    p.get_by_role('button', name=w['results'], exact=True).click()
    heading(p, tag, w['potential'])
    grown('results')
    p.get_by_role('button').filter(has_text='(').first.click()
    p.get_by_role('heading', name=w['criteria'], level=2).wait_for(timeout=5000)
    grown('benefit')
    ctx.close()

def keys(browser):
    ctx, p = page(browser, 'keys', 844, 'en', still=True)
    p.goto(APP)
    p.get_by_role('link', name='Find benefits').click()
    heading(p, 'keys', 'Find benefits')
    order = []
    p.wait_for_timeout(400)
    for _ in range(5):
        p.keyboard.press('Tab')
        order.append(p.evaluate("() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent"))
    if [o.split(',')[0] for o in order[:3]] != ['Dealing with the death of a loved one', 'Living with a disability or illness', 'Approaching retirement'] or order[4] != 'Close':
        problems.append(f'keys: focus order on the first screen was {order}')
    p.keyboard.press('Tab')
    p.keyboard.press('Enter')
    heading(p, 'keys', 'About you')
    focused = p.evaluate("() => document.activeElement.textContent")
    if focused != 'About you':
        problems.append(f'keys: a new screen put focus on “{focused}”, not its title')
    ctx.close()

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    try:
        clip = walk(browser, 'en', 844, video=os.path.join(OUT, 'video'))
        walk(browser, 'en', 664)
        walk(browser, 'es', 844)
        walk(browser, 'es', 664)
        large(browser, 'en', 664, 3.1)
        large(browser, 'es', 664, 3.1)
        keys(browser)
        if clip:
            os.replace(clip, os.path.join(OUT, 'finder.webm'))
    finally:
        browser.close()

hosts = sorted({o.split('/')[2] for o in opened if o.startswith('https://')})
print('screens:', len(seen))
print('agency pages asked for:', hosts)
print('errors:', problems if problems else 'none')
sys.exit(1 if problems else 0)
