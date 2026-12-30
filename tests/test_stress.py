"""Stress gate: test_stress.py http|file locks|nolocks turns|together. Два вікна одного профілю, 30 повторень."""
from lib import *
scheme, mode, order = sys.argv[1:4]; REPS = 30
folder = pathlib.Path(tempfile.mkdtemp()); (folder / 'index.html').write_bytes(APP.read_bytes())
url = serve(folder) + '/index.html' if scheme == 'http' else (folder / 'index.html').as_uri()
# Бар'єр: обидва вікна стоять безпосередньо перед записом і рушають у ту саму мить
BAR = {'locks': "if(window.LockManager){const o=LockManager.prototype.request;LockManager.prototype.request=async function(...a){while(window.__at&&Date.now()<__at)await new Promise(r=>setTimeout(r,0));return o.apply(this,a)}}",
       'nolocks': "Object.defineProperty(Navigator.prototype,'locks',{get:()=>undefined});const o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='napkin_v1_state')while(window.__at&&Date.now()<__at);return o.call(this,k,v)}"}[mode]
def fresh(a, b):
    b.p.goto('about:blank'); a.p.goto(url); a.js('()=>localStorage.clear()'); a.p.goto(url); b.p.goto(url)
def outcome(a, b, x, y):
    """Обидві роботи мають бути досяжні: одна у сховищі, друга у вікні з явним конфліктом та в чернетці; після додавання копій обидві в сховищі"""
    if a.stored_labels() == sorted([x, y]): b.p.reload(); b.p.wait_for_timeout(60); return b.stored_labels() == sorted([x, y]) and b.notice() == ''  # друге вікно ще не чіпали: воно продовжило збережене
    win, lose, mine = (a, b, y) if a.stored_labels() == [x] else (b, a, x)
    ok = a.stored_labels() in ([x], [y]) and lose.notice() != '' and lose.labels() == [mine] and any(mine in v for v in a.js("Object.keys(localStorage).filter(k=>k.startsWith('napkin_v1_draft_')).map(k=>localStorage.getItem(k))"))
    if not ok: return False
    lose.act('Add my sketches as copies'); lose.saved(); lose.p.wait_for_timeout(300 if mode == 'nolocks' else 0); lose.p.reload(); lose.p.wait_for_timeout(60); return lose.stored_labels() == sorted([x, y]) and lose.notice() == ''
with sync_playwright() as pw:
    a = App(pw, url=url, init=BAR); b = a.peer(init=BAR); print('browser', a.b.version, scheme, mode)
    if order == 'turns':
        good = conflicts = 0
        for i in range(REPS):
            fresh(a, b); x, y = f'A{i}', f'B{i}'; first, second = (a, b) if i % 2 else (b, a); p, q = (x, y) if i % 2 else (y, x)
            if i % 3: second.p.locator('#zoom button').nth(2).click(); second.saved()  # вже використане вікно: очікуємо явний конфлікт
            first.type(p); first.key('Ctrl+Enter'); first.saved(); second.type(q); second.key('Ctrl+Enter'); second.p.wait_for_timeout(520); had = second.notice() != ''; ok = outcome(a, b, x, y); good += ok
            conflicts += had
            if not ok: print('  bad alternate rep', i, a.stored_labels(), a.notice()[:40], b.notice()[:40])
        check(f'STRESS {scheme} {mode}: alternating writes keep both versions', good == REPS and conflicts == 20, f'{good}/{REPS}, explicit conflicts {conflicts}')
    else:
        good = 0; wins = [0, 0]
        for i in range(REPS):
            fresh(a, b); x, y = f'A{i}', f'B{i}'; at = a.js('Date.now()') + 750
            for w in (a, b): w.js('t=>{window.__at=t}', at)
            a.type(x); b.type(y); a.key('Ctrl+Enter'); b.key('Ctrl+Enter'); a.p.wait_for_timeout(max(0, at - a.js('Date.now()')) + 330)
            for w in (a, b): w.js('()=>{window.__at=0}')
            wins[a.stored_labels() == [y]] += 1; ok = outcome(a, b, x, y); good += ok
            if not ok: print('  bad simultaneous rep', i, a.stored_labels(), a.notice()[:40], b.notice()[:40])
        check(f'STRESS {scheme} {mode}: simultaneous first writes keep both versions', good == REPS, f'{good}/{REPS}, stored first: A {wins[0]}, B {wins[1]}')
    check(f'STRESS {scheme} {mode} {order}: no script errors', a.errors + b.errors == [], a.errors + b.errors); a.close()
done()
