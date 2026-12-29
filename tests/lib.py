"""Спільний каркас автотестів. Потрібні: Python playwright і встановлені Chrome / Edge."""
import json, pathlib, sys, tempfile, time, os
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
APP = ROOT / 'index.html'
OUT = pathlib.Path(os.environ.get('NAPKIN_OUT') or tempfile.mkdtemp(prefix='napkin-')); OUT.mkdir(parents=True, exist_ok=True)
UA = dict(zip("йцукенгшщзхїфівапролджєячсмитьбю", "KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period".split()))
NAMED = {'Tab': 9, 'Enter': 13, 'Escape': 27, 'F2': 113, 'Insert': 45, 'Delete': 46, 'Backspace': 8, 'ArrowLeft': 37, 'ArrowUp': 38, 'ArrowRight': 39, 'ArrowDown': 40, 'Space': 32}
MOD = {'Alt': 1, 'Ctrl': 2, 'Shift': 8}
fails = []
def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + (f'  [{info}]' if info != '' and (not ok or len(str(info)) < 120) else ''))
    if not ok: fails.append(name)
def done(): print(f'--- {len(fails)} failed'); sys.exit(bool(fails))
def code_of(ch):
    l = ch.lower()
    if l in UA: return UA[l]
    if l == 'ґ': return 'KeyU'
    if 'a' <= l <= 'z': return 'Key' + l.upper()
    if l.isdigit(): return 'Digit' + l
    return {' ': 'Space', '-': 'Minus', '=': 'Equal', '[': 'BracketLeft', ']': 'BracketRight', '?': 'Slash'}.get(l, '')
class App:
    def __init__(s, pw, channel=os.environ.get('NAPKIN_CHANNEL', 'chrome'), size=(1280, 720), url=None, init=None, profile=None, headless=True, scale=1):
        kw = dict(viewport={'width': size[0], 'height': size[1]}, accept_downloads=True, device_scale_factor=scale)
        if profile: s.ctx = pw.chromium.launch_persistent_context(str(profile), channel=channel, headless=headless, **kw); s.b = s.ctx
        else: s.b = pw.chromium.launch(channel=channel, headless=headless); s.ctx = s.b.new_context(**kw)
        s.p = s.ctx.pages[0] if s.ctx.pages else s.ctx.new_page()
        s.p.set_default_timeout(5000)
        s.errors, s.requests = [], []
        s.p.on('console', lambda m: s.errors.append(m.text) if m.type in ('error', 'warning') else None)
        s.p.on('pageerror', lambda e: s.errors.append(str(e)))
        s.p.on('request', lambda r: s.requests.append(r.url))
        if init: s.p.add_init_script(init)
        s.url = url or APP.as_uri(); s.p.goto(s.url); s.cdp = s.ctx.new_cdp_session(s.p)
    def key(s, combo, code=None, repeat=False):
        """'Ctrl+z', 'Tab', 'Alt+[' ; для літер code визначає фізичну клавішу"""
        parts = combo.split('+') if combo not in ('+',) else ['+']; k = parts[-1]; m = sum(MOD[x] for x in parts[:-1])
        if k in NAMED: c, key, vk, text = k, ' ' if k == 'Space' else k, NAMED[k], ' ' if k == 'Space' else '\r' if k == 'Enter' else ''
        else: c, key, text = code or code_of(k), k, k; vk = ord(c[-1]) if c.startswith(('Key', 'Digit')) else 0
        if m & 3: text = ''
        cmds = {'a': ['selectAll'], 'c': ['copy'], 'x': ['cut'], 'v': ['paste']}.get({'KeyA': 'a', 'KeyC': 'c', 'KeyX': 'x', 'KeyV': 'v'}.get(c), []) if m == 2 else []
        a = dict(key=key, code=c, windowsVirtualKeyCode=vk, modifiers=m)
        s.cdp.send('Input.dispatchKeyEvent', dict(type='keyDown' if text else 'rawKeyDown', autoRepeat=repeat, commands=cmds, **a, **({'text': text} if text else {})))
        s.cdp.send('Input.dispatchKeyEvent', dict(type='keyUp', **a))
    def altgr(s, ch):
        """Ґ на Windows: AltGr = Ctrl+Alt, але з текстом"""
        a = dict(key=ch, code='KeyU', windowsVirtualKeyCode=85, modifiers=3)
        s.cdp.send('Input.dispatchKeyEvent', dict(type='keyDown', text=ch, **a)); s.cdp.send('Input.dispatchKeyEvent', dict(type='keyUp', **a))
    def type(s, text):
        for ch in text:
            if ch in 'ґҐ': s.altgr(ch)
            elif ch == '\n': s.key('Shift+Enter')
            elif ch == ' ': s.key('Space')
            else: s.key(ch)
    def js(s, e, arg=None): return s.p.evaluate(e, arg)
    def state(s): return s.js('__napkin.state()')
    def tab(s): d = s.state(); return next(t for t in d['tabs'] if t['id'] == d['activeTabId'])
    def labels(s): return [n['label'] for n in s.tab()['nodes']]
    def links(s): t = s.tab(); n = {q['id']: q['label'] for q in t['nodes']}; return sorted((n[e['from']], n[e['to']]) for e in t['edges'])
    def sel(s): return s.js('__napkin.selection()')
    def settle(s): s.p.wait_for_timeout(200)
    def box(s, label):
        s.settle(); t = s.tab(); i = next(n['id'] for n in t['nodes'] if n['label'] == label)
        r = s.js("i=>{const r=document.querySelector(`[data-n=\"${i}\"] .shape`).getBoundingClientRect();return [r.x,r.y,r.width,r.height]}", i); return r
    def mid(s, label): r = s.box(label); return r[0] + r[2] / 2, r[1] + r[3] / 2
    def click(s, label, **k): s.p.mouse.click(*s.mid(label), **k)
    def drag(s, a, b, up=True, steps=6):
        s.p.mouse.move(*a); s.p.mouse.down(); s.p.mouse.move(*b, steps=steps); s.p.wait_for_timeout(40)
        if up: s.p.mouse.up(); s.p.wait_for_timeout(30)
    def menu(s, name): s.p.locator('.menu').get_by_role('menuitem', name=name, exact=False).first.click()
    def load(s, doc):
        s.p.wait_for_timeout(450)  # дати завершитися autosave, інакше pagehide перезапише підкладений стан
        s.p.evaluate("d=>localStorage.setItem('napkin_v1_state',d)", json.dumps(doc))
        s.p.reload(); s.settle()
    def shot(s, name): s.p.screenshot(path=str(OUT / name))
    def close(s): s.b.close()

def build_a(a):
    """Контрольна схема A самою клавіатурою"""
    a.type('Web'); a.key('Tab'); a.type('CRM'); a.key('Ctrl+Enter')
    a.key('ArrowLeft'); a.key('Enter'); a.type('Chat'); a.key('Enter'); a.type('Shop'); a.key('Ctrl+Enter')
    a.key('ArrowRight'); a.key('Tab'); a.type('Pay'); a.key('Enter'); a.type('Stock'); a.key('Enter'); a.type('Tasks'); a.key('Ctrl+Enter')
    a.key('ArrowUp'); a.key('ArrowUp'); a.key('Tab'); a.type('Log'); a.key('Enter'); a.type('Notify'); a.key('Tab'); a.type('Owner'); a.key('Ctrl+Enter')
A_LINKS = sorted([(x, 'CRM') for x in ('Web', 'Chat', 'Shop')] + [('CRM', x) for x in ('Pay', 'Stock', 'Tasks')] + [('Pay', 'Log'), ('Pay', 'Notify'), ('Stock', 'Log'), ('Stock', 'Notify'), ('Tasks', 'Notify'), ('Notify', 'Owner')])
XSS = '<img src=x onerror=alert(1)>'
def doc_b():
    N = lambda i, k, l, x, y, st=0: dict(id=f'n{i}', kind=k, label=l, x=x, y=y, status=st)
    E = lambda i, a, b, k='arrow', l='': dict(id=f'e{i}', **{'from': f'n{a}'}, to=f'n{b}', kind=k, label=l)
    nodes = [N(1, 'terminal', 'Кава & чай', -400, -200, 0), N(2, 'decision', 'Ціна < 500?', -160, -216, 3), N(3, 'database', 'Склад "№1"', 160, -210, 2),
             N(4, 'note', 'A | B [тест]', 160, -80, 1), N(5, 'process', 'end', 440, -200, 4), N(6, 'process', 'emoji 🚀👩‍💻\nдругий рядок', 440, -80, 5),
             N(7, 'process', XSS, -400, 160), N(8, 'process', '1. `list` *a* _b_ #x \\ {z}', -80, 160), N(9, 'note', 'Ізольований вузол', 440, 160), N(10, 'decision', 'Дуже довгий підпис рішення, який має переноситися всередині ромба без виходу за межі', 700, 100, 2)]
    edges = [E(1, 1, 2), E(2, 2, 3, 'arrow', 'Так'), E(3, 2, 4, 'dashed', 'Ні "може" | [x]'), E(4, 3, 5, 'both', 'sync'), E(5, 5, 3, 'arrow', 'back'), E(6, 5, 1, 'dashed', 'дуже довгий підпис зворотного зв’язку end'), E(7, 7, 8), E(8, 8, 7, 'arrow', '<b>x</b>')]
    t1 = dict(id='t1', title='Схема B: AS IS / TO BE?', view=dict(x=560, y=360, zoom=1), nodes=nodes, edges=edges, groups=[dict(id='g1', label='Оплата "end" [1]', members=['n3', 'n4'])])
    t2 = dict(id='t2', title='Other', view=dict(x=0, y=0, zoom=1), nodes=[N(1, 'process', 'OTHER_TAB_SECRET', 80, 80)], edges=[], groups=[])
    return dict(format='napkin', version=1, activeTabId='t1', nextSketch=3, tabs=[t1, t2], settings=dict(grid=True, snap=True))
