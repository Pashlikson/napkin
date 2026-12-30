# FIX-01: чернетки, які власник дописує, поки їх читає інше вікно; недоторкане вікно; кнопка «Назад» після очищення
from lib import *
folder = pathlib.Path(tempfile.mkdtemp()); (folder / 'index.html').write_bytes(APP.read_bytes()); (folder / 'blank.html').write_text('<p>blank'); base = serve(folder); U = base + '/index.html'
MUTE = "for(const n of ['storage','focus'])window.addEventListener(n,e=>{if(window.__mute)e.stopImmediatePropagation()},true)"
HOLD = "()=>{navigator.locks.request('napkin_v1_write',()=>new Promise(r=>{window.__free=r}))}"
blob = lambda a: a.js("Object.values(localStorage).join('')")
status = lambda a: a.p.locator('#status').text_content()
drafts = lambda a: a.js("Object.keys(localStorage).filter(k=>k.includes('draft_')).length")
def add(a, t): a.key('ArrowRight'); a.key('Tab'); a.type(t); a.key('Ctrl+Enter')
def tab(a, t): a.key('Alt+n'); a.type(t); a.key('Ctrl+Enter')
def zoom(a): a.p.locator('#zoom button').first.click(); a.saved()
def leave(a): a.p.goto(base + '/blank.html'); a.p.close()
def everything(a): return sorted(n['label'] for t in a.state()['tabs'] for n in t['nodes'])
with sync_playwright() as pw:
    def pair(): a = App(pw, url=U); a.type('One'); a.key('Ctrl+Enter'); a.saved(); return a, a.peer(init=MUTE)
    @case('FIX-01 offered draft grows')
    def _():
        a, b = pair(); zoom(b); add(b, 'B1'); b.saved(); a.p.wait_for_timeout(200); add(a, 'Beta'); a.p.wait_for_timeout(500); c = a.peer(init=MUTE); c.settle(); check('FIX-01 draft of a conflicted window is offered', 'Unsaved changes' in c.notice(), c.notice()[:60]); c.js('()=>{window.__mute=1}')
        add(a, 'Gamma'); tab(a, 'Delta'); leave(a); c.act('as copies'); c.settle(); check('FIX-01 a draft that has grown is not taken by an old button', 'Gamma' in blob(c) and 'Delta' in blob(c) and '2 sketches' in c.notice(), c.notice()[:200])
        c.act('as copies'); c.saved(); check('FIX-01 then all of it is added', {'Beta', 'Gamma', 'Delta', 'B1'} <= set(c.stored_labels()) and drafts(c) == 0, c.stored_labels()); c.close()
    @case('FIX-01 discard of a grown draft')
    def _():
        a, b = pair(); zoom(b); add(b, 'B1'); b.saved(); a.p.wait_for_timeout(200); add(a, 'Beta'); a.p.wait_for_timeout(500); c = a.peer(init=MUTE); c.settle(); c.act('Discard draft'); c.js('()=>{window.__mute=1}'); add(a, 'Gamma'); leave(a); c.p.get_by_role('button', name='Discard', exact=True).click(); c.settle(); check('FIX-01 confirming an old discard keeps newer work', 'Gamma' in blob(c) and 'Unsaved changes' in c.notice()); c.close()
    @case('FIX-08 recovery draft grows')
    def _():
        a = App(pw, url=U); a.p.wait_for_timeout(450); a.js("localStorage.setItem('napkin_v1_state','{broken')"); a.p.reload(); a.settle(); a.type('X1'); a.key('Ctrl+Enter'); a.p.wait_for_timeout(500); b = a.peer(init=MUTE); b.settle(); b.js('()=>{window.__mute=1}'); tab(a, 'Y2'); leave(a)
        b.act('Open unsaved work'); b.settle(); check('FIX-08 newer unsaved work is not dropped', 'Y2' in blob(b)); b.act('Open unsaved work'); b.settle(); check('FIX-08 and it opens on the next click', {'X1', 'Y2'} <= set(everything(b)), everything(b)); b.close()
    for kind in ('save', 'equal'):
        @case(f'FIX-01 resumed draft grows ({kind})')
        def _():
            a, h = pair(); h.js(HOLD); a.p.wait_for_timeout(100); add(a, 'W1'); a.p.wait_for_timeout(4600); c = a.peer(); c.settle(); d = c.state(); add(a, 'W2'); leave(a)
            if kind == 'equal': h.js("d=>localStorage.setItem('napkin_v1_state',d)", json.dumps(d))
            h.js('()=>{window.__free()}'); c.p.wait_for_timeout(700); check(f'FIX-01 resumed draft that has grown survives ({kind})', 'W1' in ''.join(c.stored_labels()) and 'W2' in blob(c), c.stored_labels()); check(f'FIX-01 and is offered ({kind})', 'Unsaved changes' in c.notice(), c.notice()[:60]); c.close()
    @case('FIX-01 offer disappears')
    def _():
        a, b = pair(); b.js(HOLD); a.p.wait_for_timeout(100); add(a, 'W1'); a.p.wait_for_timeout(4600); add(a, 'W3'); a.p.wait_for_timeout(500); b.js('()=>{window.__free()}'); a.saved(); b.settle(); check('FIX-01 offer goes away once the owner has saved', b.notice() == '' and everything(b) == ['One', 'W1', 'W3'], (b.notice()[:60], everything(b))); a.close()
    @case('FIX-01 untouched but busy window')
    def _():
        a, b = pair(); b.p.locator('.tab').first.dblclick(); b.p.keyboard.type('MyName'); add(a, 'New'); a.saved(); b.p.wait_for_timeout(500); check('FIX-01 a tab name being typed is not interrupted', b.p.locator('.tab input').count() == 1 and b.notice() == ''); b.p.keyboard.press('Enter'); b.p.wait_for_timeout(600); check('FIX-01 the typed name is kept', b.titles()[0] == 'MyName' and 'MyName' in blob(b), b.titles()); a.close()
        a, b = pair(); b.key('?'); add(a, 'New'); a.saved(); b.p.wait_for_timeout(400); check('FIX-01 Help open: no conflict', b.notice() == ''); b.key('Escape'); b.p.wait_for_timeout(500); check('FIX-01 follows after Help is closed', everything(b) == ['New', 'One'] and b.notice() == '', everything(b)); a.close()
        a, b = pair(); b.key('ArrowRight'); b.key('F2'); add(a, 'New'); a.saved(); b.p.wait_for_timeout(400); b.key('Escape'); b.p.wait_for_timeout(600); check('FIX-01 cancelled edit without changes: follows, no conflict', everything(b) == ['New', 'One'] and b.notice() == '' and status(b) == 'Saved locally', (everything(b), status(b))); a.close()
        a, b = pair(); b.key('ArrowRight'); b.key('c'); a.key('ArrowRight'); a.key('Delete'); a.saved(); b.p.mouse.move(300, 300); b.p.mouse.move(500, 400); b.settle(); check('FIX-01 connecting stops when the block is gone', b.errors == [] and everything(b) == [], b.errors); a.close()
    @case('FIX-01 missed intermediate saves')
    def _():
        a, b = pair(); zoom(b); a.p.wait_for_timeout(200); b.js('()=>{window.__mute=1}'); add(a, 'P'); a.saved(); add(a, 'Q'); a.saved(); b.js("()=>{window.__mute=0;window.dispatchEvent(new Event('focus'))}"); b.settle(); check('FIX-01 a window without own work does not claim any', status(b) == 'Changed elsewhere' and 'not saved' not in b.notice() and drafts(b) == 0, (status(b), b.notice())); a.close()
    @case('FIX-01 back button after clearing')
    def _():
        def attempt():
            br = pw.chromium.launch(channel=os.environ.get('NAPKIN_CHANNEL', 'chrome'), headless=True, ignore_default_args=['--disable-back-forward-cache']); ctx = br.new_context(viewport=dict(width=1280, height=720))
            def page(): q = App.__new__(App); q.b, q.ctx, q.p = br, ctx, ctx.new_page(); q.wire(U, "window.addEventListener('pageshow',e=>{if(e.persisted)localStorage.setItem('test_persisted','1')})"); return q
            a = page(); a.type('SECRET'); a.key('Ctrl+Enter'); a.saved(); b = page(); zoom(b); b.p.goto(base + '/blank.html'); a.p.wait_for_timeout(200); a.p.locator('#fileBtn').click(); a.menu('Clear local data'); a.p.get_by_role('button', name='Clear data').click(); a.settle(); a.type('Fresh'); a.key('Ctrl+Enter'); a.saved()
            try: b.p.go_back(timeout=1500)
            except Exception: pass  # повернення з кешу не дає події load
            a.p.wait_for_timeout(700); r = a.js("localStorage.getItem('test_persisted')") == '1', 'SECRET' not in blob(a) and a.stored_labels() == ['Fresh']; br.close(); return r
        # Браузер інколи сам викидає сторінку з кешу (IgnoreEventAndEvict): повторюємо, доки вона справді повернеться з нього
        clean = True
        for _ in range(8):
            cached, ok = attempt(); clean = clean and ok
            if cached: break
        check('FIX-01 page came back from the back/forward cache', cached); check('FIX-01 Back does not return cleared sketches to storage', clean)
    @case('FIX-01 clearing missed without locks')
    def _():
        off = "Object.defineProperty(navigator,'locks',{value:undefined});"; a = App(pw, url=U, init=off); a.type('SECRET'); a.key('Ctrl+Enter'); a.saved(); a.p.wait_for_timeout(300); b = a.peer(init=off + MUTE); zoom(b); b.js('()=>{window.__mute=1}'); a.p.wait_for_timeout(300); a.p.locator('#fileBtn').click(); a.menu('Clear local data'); a.p.get_by_role('button', name='Clear data').click(); a.settle(); b.p.locator('#zoom button').first.click(); b.p.wait_for_timeout(700); check('FIX-01 no locks: zoom does not bring cleared data back', 'SECRET' not in blob(a)); a.close()
done()
