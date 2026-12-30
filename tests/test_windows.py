# FIX-01: кілька вікон, ревізії, чернетки, старі версії
from lib import *
import re
folder = pathlib.Path(tempfile.mkdtemp()); (folder / 'index.html').write_bytes(APP.read_bytes()); (folder / 'old.html').write_bytes(old_build()); base = serve(folder)
NOEV = "window.addEventListener('storage',e=>e.stopImmediatePropagation(),true);window.addEventListener('focus',e=>e.stopImmediatePropagation(),true)"
with sync_playwright() as pw:
    for scheme, url in (('http', base + '/index.html'), ('file', (folder / 'index.html').as_uri())):
        @case(f'FIX-01 {scheme} two windows')
        def _():
            a = App(pw, url=url); b = a.peer(init=NOEV.replace('focus', 'x'))
            a.type('Alpha'); a.key('Ctrl+Enter'); a.saved(); b.type('Beta'); b.key('Ctrl+Enter'); b.p.wait_for_timeout(600)
            check(f'FIX-01 {scheme}: Alpha survives in storage', a.stored_labels() == ['Alpha'], a.stored_labels())
            check(f'FIX-01 {scheme}: conflict is shown, Beta kept on screen', 'another window' in b.notice() and b.labels() == ['Beta'] and b.p.locator('#status').text_content() == 'Not saved', b.notice())
            check(f'FIX-01 {scheme}: independent draft holds Beta', a.js("Object.keys(localStorage).filter(k=>k.startsWith('napkin_v1_draft_')&&localStorage.getItem(k).includes('Beta')).length") == 1)
            with b.p.expect_download() as dl: b.act('Backup my version')
            t = pathlib.Path(dl.value.path()).read_text('utf-8'); check(f'FIX-01 {scheme}: backup has my version and no service fields', 'Beta' in t and not re.search(r'"(sync|writer|token|rev)"', t))
            b.act('Reload saved'); check(f'FIX-01 {scheme}: reload asks first', b.js('document.activeElement.textContent') == 'Cancel'); b.p.get_by_role('button', name='Cancel').click(); check(f'FIX-01 {scheme}: cancel keeps Beta', b.labels() == ['Beta'] and b.notice() != '')
            b.act('Add my sketches as copies'); b.saved(); check(f'FIX-01 {scheme}: both versions saved as separate tabs', b.stored_labels() == ['Alpha', 'Beta'] and len(b.stored()['tabs']) == 2, b.stored_labels())
            b.p.reload(); b.settle(); check(f'FIX-01 {scheme}: both after reload, no leftovers', b.stored_labels() == ['Alpha', 'Beta'] and b.notice() == '' and a.js("Object.keys(localStorage)") == [KEY], a.js("Object.keys(localStorage)"))
            a.p.wait_for_timeout(100); check(f'FIX-01 {scheme}: first window learns about it', 'another window' in a.notice() and a.p.locator('#status').text_content() == 'Changed elsewhere')
            a.act('Reload saved'); a.p.wait_for_timeout(400); check(f'FIX-01 {scheme}: clean window reloads without a question', len(a.titles()) == 2 and a.notice() == '')
            check(f'FIX-01 {scheme}: no script errors', a.errors + b.errors == [], a.errors + b.errors); a.close()
    U = base + '/index.html'
    @case('FIX-01 delayed message')
    def _():
        a = App(pw, url=U); b = a.peer(init=NOEV); a.type('One'); a.key('Ctrl+Enter'); a.saved(); b.type('Two'); b.key('Ctrl+Enter'); b.p.wait_for_timeout(600)
        check('FIX-01 lost storage event: check before write still blocks', b.stored_labels() == ['One'] and b.notice() != ''); a.close()
    @case('FIX-01 clear elsewhere')
    def _():
        a = App(pw, url=U); a.type('Old'); a.key('Ctrl+Enter'); a.saved(); b = a.peer(init=NOEV + ";const o=LockManager.prototype.request;LockManager.prototype.request=async function(...a){while(window.__hold)await new Promise(r=>setTimeout(r,10));return o.apply(this,a)}"); c = a.peer(); b.js('()=>{window.__hold=1}')
        b.key('ArrowRight'); b.key('Tab'); b.type('Late'); b.key('Ctrl+Enter')  # відкладений запис чекає на блокування
        a.p.locator('#fileBtn').click(); a.menu('Clear local data'); a.p.get_by_role('button', name='Clear data').click(); b.js('()=>{window.__hold=0}'); b.p.wait_for_timeout(700)
        check('FIX-01 pending save does not resurrect cleared data', a.stored() is None and 'cleared' in b.notice(), (a.stored_labels(), b.notice()))
        check('FIX-01 idle window is told about the clearing', 'cleared' in c.notice())
        c.p.close(run_before_unload=True); a.p.wait_for_timeout(200); check('FIX-01 closing an idle stale window writes nothing', a.stored() is None)
        b.act('Add my sketches as copies'); b.saved(); check('FIX-01 explicit restore after clearing works', b.stored_labels() == ['Late', 'Old'], b.stored_labels()); a.close()
    @case('FIX-01 clear stays cleared')
    def _():
        a = App(pw, url=U); a.type('SECRET'); a.key('Ctrl+Enter'); a.saved(); b = a.peer(); b.p.locator('#fileBtn').click(); b.menu('Clear local data'); b.p.get_by_role('button', name='Clear data').click(); b.p.wait_for_timeout(200); b.type('New'); b.key('Ctrl+Enter'); b.saved()
        a.p.locator('#zoom button').first.click(); a.p.wait_for_timeout(500); ALL = "Object.values(localStorage).join('')"; check('FIX-01 cleared sketches do not return through a draft', 'SECRET' not in b.js(ALL)); a.key('ArrowRight'); a.key('Tab'); a.type('Extra'); a.key('Ctrl+Enter'); a.p.wait_for_timeout(500); b.key('Shift+ArrowRight'); b.saved(); check('FIX-01 a tab changed after the clearing is kept as a draft', 'Extra' in b.js(ALL)); a.close()
    @case('FIX-01 dialog over a new conflict')
    def _():
        a = App(pw, url=U); a.type('One'); a.key('Ctrl+Enter'); a.saved(); d = a.stored(); d['tabs'][0]['nodes'][0]['label'] = 'Drafted'; d['sync'] = dict(writer='x', base='other', n=1, at=1); a.js("d=>localStorage.setItem('napkin_v1_draft_x',d)", json.dumps(d)); a.p.reload(); a.settle(); check('FIX-01 foreign draft is offered', 'Unsaved changes' in a.notice()); a.p.locator('#zoom button').first.click(); a.saved(); a.act('Discard draft')
        b = a.peer(); b.key('ArrowRight'); b.key('Tab'); b.type('Two'); b.key('Ctrl+Enter'); b.saved(); a.p.get_by_role('button', name='Discard', exact=True).click(); a.p.wait_for_timeout(150); check('FIX-01 conflict message survives discarding a draft', 'changed in another window' in a.notice(), a.notice()); a.close()
    @case('FIX-01 same content')
    def _():
        a = App(pw, url=U); a.type('S1'); a.key('Ctrl+Enter'); a.saved(); a.key('Tab'); a.type('Quick'); a.p.goto('about:blank'); b = a.peer(U); a.p.goto(U); a.p.wait_for_timeout(700); check('FIX-01 two windows resuming one draft do not conflict', a.notice() + b.notice() == '' and a.stored_labels() == ['Quick', 'S1'] and a.p.locator('#status').text_content() == 'Saved locally', (a.notice(), b.notice())); a.close()
    @case('FIX-01 copies only changed')
    def _():
        a = App(pw, url=U); a.type('A'); a.key('Tab'); a.type('B'); a.key('Ctrl+Enter'); a.key('a')
        for side in ('To side: Bottom side', 'From side: Top side'): a.key('Shift+F10'); a.p.locator('.menu').get_by_role('menuitem', name=side).click()
        a.key('Alt+n'); a.type('T2'); a.key('Ctrl+Enter'); a.saved(); b = a.peer(); b.key('ArrowRight'); b.key('Tab'); b.type('T3'); b.key('Ctrl+Enter'); b.saved(); a.key('Alt+n'); a.type('Mine'); a.key('Ctrl+Enter'); a.p.wait_for_timeout(500); a.act('Add my sketches'); a.saved(); check('FIX-01 only my changed sketch is copied', len(a.titles()) == 3 and a.titles()[-1].endswith('(my copy)') and a.labels() == ['Mine'], a.titles()); a.close()
    @case('FIX-01 stuck lock')
    def _():
        a = App(pw, url=U); b = a.peer(); b.js("()=>{navigator.locks.request('napkin_v1_write',()=>new Promise(()=>{}))}"); a.type('Waiting'); a.key('Ctrl+Enter'); a.p.wait_for_timeout(4700); check('FIX-01 stuck lock: honest status and a draft', a.p.locator('#status').text_content() == 'Kept as draft' and 'Waiting' in a.js("Object.values(localStorage).join('')")); b.p.close(); a.saved(); check('FIX-01 saves once the lock is free', a.stored_labels() == ['Waiting'] and a.js('Object.keys(localStorage)') == [KEY]); a.close()
    @case('FIX-01 closing early')
    def _():
        a = App(pw, url=U); a.type('Typed'); a.p.reload(); a.settle(); check('FIX-01 close before debounce keeps text', a.labels() == ['Typed'], a.labels()); a.saved(); check('FIX-01 draft removed once saved', a.js('Object.keys(localStorage)') == [KEY])
        a.click('Typed'); a.key('Tab'); a.type('Mid'); a.key('Alt+n'); a.type('Tab two'); a.p.reload(); a.settle(); check('FIX-01 switch, type, close at once', a.stored_labels() == ['Mid', 'Tab two', 'Typed'] or sorted(n['label'] for t in a.state()['tabs'] for n in t['nodes']) == ['Mid', 'Tab two', 'Typed'])
        a.saved(); b = a.peer(); a.key('Alt+n'); a.type('A1'); b.key('Alt+n'); b.type('B1'); a.p.goto('about:blank'); b.p.goto('about:blank'); a.p.goto(U); a.settle()
        have = {n['label'] for t in a.state()['tabs'] for n in t['nodes']}; other = 'B1' if 'A1' in have else 'A1'
        check('FIX-01 two windows closed at once: one resumed, other offered', len(have & {'A1', 'B1'}) == 1 and 'Unsaved changes' in a.notice(), (have, a.notice())); a.act('as copies'); a.saved(); check('FIX-01 offered draft added as a copy', other in a.stored_labels() and a.js('Object.keys(localStorage)') == [KEY], a.stored_labels()); a.close()
    @case('FIX-01 untouched window')
    def _():
        a = App(pw, url=U); b = a.peer(); a.type('Live'); a.key('Ctrl+Enter'); a.saved(); check('FIX-01 untouched window follows saved data', b.labels() == ['Live'] and b.notice() == ''); b.key('ArrowRight'); b.key('Tab'); b.type('Next'); b.key('Ctrl+Enter'); b.saved(); check('FIX-01 and can continue from it', b.stored_labels() == ['Live', 'Next'] and b.errors == []); a.close()
    @case('FIX-01 view only')
    def _():
        a = App(pw, url=U); a.type('V'); a.key('Ctrl+Enter'); a.saved(); b = a.peer(); a.p.locator('#zoom button').nth(2).click(); a.saved(); b.key('ArrowRight'); b.key('Tab'); b.type('W'); b.key('Ctrl+Enter'); b.saved()
        check('FIX-01 zoom in another window is not a conflict', b.notice() == '' and b.stored_labels() == ['V', 'W'], b.notice()); a.p.wait_for_timeout(100); a.act('Reload saved'); a.p.wait_for_timeout(400); a.key('ArrowRight'); a.key('Shift+ArrowRight'); a.saved(); b.act('Reload saved') if b.notice() else None; b.p.wait_for_timeout(400); b.key('ArrowRight'); b.key('Shift+ArrowUp'); b.saved(); a.act('Reload saved') if a.notice() else None; a.p.wait_for_timeout(400); a.key('ArrowRight'); a.key('Shift+ArrowUp'); a.saved(); b.act('Reload saved') if b.notice() else None; b.p.wait_for_timeout(400)
        b.p.locator('#zoom button').nth(2).click(); b.saved(); a.key('Shift+ArrowDown'); a.saved(); check('FIX-01 the same when both windows were already used', a.notice() == '', a.notice()); a.close()
    @case('FIX-01 quota')
    def _():
        a = App(pw, url=U); a.type('Small'); a.key('Ctrl+Enter'); a.saved(); a.js("()=>{let n=1<<20;const s='x'.repeat(n);let i=0;for(;n>0;){try{localStorage.setItem('filler'+i++,s.slice(0,n))}catch(e){n>>=1}}}"); before = a.js(f"localStorage.getItem('{KEY}')")
        a.key('Tab'); a.type('Big ' * 60); a.key('Ctrl+Enter'); a.p.wait_for_timeout(600); check('FIX-01 full storage: honest status, old save intact, work on screen', a.p.locator('#status').text_content() == 'Save failed' and a.js(f"localStorage.getItem('{KEY}')") == before and len(a.labels()) == 2 and a.p.locator('#backupBtn').is_visible())
        a.js("()=>{for(const k of Object.keys(localStorage))if(k.startsWith('filler'))localStorage.removeItem(k)}"); a.key('Shift+ArrowRight'); a.saved(); check('FIX-01 saving recovers when space returns', len(a.stored_labels()) == 2); a.close()
    @case('G06 old release data')
    def _():
        o = App(pw, url=base + '/old.html'); o.load(doc_b()); o.key('ArrowRight'); o.key('Shift+ArrowRight'); o.saved(); want = o.state(); check('G06 old release wrote plain data', 'sync' not in o.stored())
        n = o.peer(U); check('G06 old workspace opens unchanged', n.state() == want and n.notice() == ''); n.key('ArrowRight'); n.key('Shift+ArrowRight'); n.saved(); now = n.state(); check('G06 schema version stays 1', n.stored()['version'] == 1 and 'sync' in n.stored() and 'sync' not in n.state())
        o.p.reload(); o.settle(); check('G06 rollback: old release opens new data', o.state()['tabs'] == now['tabs'] and o.stored_labels() == n.stored_labels()); o.key('ArrowRight'); o.key('Shift+ArrowRight'); o.saved(); n.p.wait_for_timeout(150)
        check('FIX-01 old release window: new window detects the overwrite', 'another window' in n.notice() and n.p.locator('#status').text_content() == 'Not saved'); o.close()
    @case('FIX-01 lock refused')
    def _():
        a = App(pw, url=U, init="LockManager.prototype.request=()=>Promise.reject(new DOMException('no','SecurityError'))"); a.type('L'); a.key('Ctrl+Enter'); a.saved(); a.p.wait_for_timeout(350); check('FIX-01 rejected lock falls back and saves', a.stored_labels() == ['L'] and a.js('Object.keys(localStorage)') == [KEY] and a.errors == [], a.errors); a.close()
done()
