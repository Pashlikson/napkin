# FIX-03, FIX-08: очищення та пошкоджений стан
from lib import *
import re
folder = pathlib.Path(tempfile.mkdtemp()); (folder / 'index.html').write_bytes(APP.read_bytes()); U = serve(folder) + '/index.html'
RAW = lambda a: a.js(f"localStorage.getItem('{KEY}')")
def clear(a): a.p.locator('#fileBtn').click(); a.menu('Clear local data'); a.p.get_by_role('button', name='Clear data').click(); a.p.wait_for_timeout(150)
def seed(a, raw): a.p.wait_for_timeout(450); a.js(f"v=>localStorage.setItem('{KEY}',v)", raw); a.p.reload(); a.settle()
def bg(a): a.p.mouse.click(150, 600, button='right')
with sync_playwright() as pw:
    @case('FIX-03 clear')
    def _():
        a = App(pw, url=U); a.js("()=>{localStorage.setItem('other_app','keep');navigator.clipboard.writeText=t=>new Promise(r=>{window.__late=()=>r()})}"); a.type('Sensitive'); a.key('Ctrl+Enter'); a.key('Alt+n'); a.type('Closed one'); a.key('Ctrl+Enter'); a.p.locator('.tab').nth(1).locator('.x').click(); a.p.get_by_role('button', name='Close tab').last.click()
        a.click('Sensitive', button='right'); a.menu('Copy'); a.saved(); a.p.locator('#fileBtn').click(); a.menu('Clear local data'); a.p.get_by_role('button', name='Cancel').click(); a.settle(); check('FIX-03 Cancel erases nothing', a.labels() == ['Sensitive'] and 'Sensitive' in RAW(a)); bg(a); check('FIX-03 Cancel keeps Paste', a.p.locator('.menu .mi', has_text='Paste').is_enabled()); a.key('Escape')
        clear(a); check('FIX-03 clean document, foreign key kept', a.labels() == [] and a.titles() == ['Sketch 1'] and a.js('Object.keys(localStorage)') == ['other_app'], a.js('Object.keys(localStorage)')); a.js('()=>__late()'); bg(a); check('FIX-03 Paste disabled after clearing', a.p.locator('.menu .mi', has_text='Paste').is_disabled()); a.key('Escape')
        a.key('Ctrl+z'); a.key('Ctrl+y'); a.p.locator('#tabMenu').click(); off = a.p.locator('.menu .mi', has_text='Reopen closed tab').is_disabled(); a.key('Escape'); check('FIX-03 Undo and Reopen bring nothing back', a.labels() == [] and off and len(a.titles()) == 1)
        check('FIX-03 nothing sensitive left in the page', 'Sensitive' not in a.js('document.body.innerHTML') and a.js("document.getElementById('ed').value") == ''); a.p.wait_for_timeout(500); a.p.reload(); a.settle(); check('FIX-03 reload stays clean', a.labels() == [] and RAW(a) is None)
        a.p.evaluate("t=>navigator.clipboard.writeText(t)", 'From the OS'); a.key('Ctrl+v'); a.settle(); check('FIX-03 pasting from the system clipboard by hand still works', a.labels() == ['From the OS'], a.labels()); check('no errors 1', a.errors == [], a.errors); a.close()
    @case('FIX-03 while typing')
    def _():
        a = App(pw, url=U); a.type('Half typed'); clear(a); a.p.wait_for_timeout(500); check('FIX-03 pending save and open editor are cancelled', a.labels() == [] and RAW(a) is None and not a.js('__napkin.editing()')); a.type('New'); a.key('Ctrl+Enter'); a.saved(); check('FIX-03 work goes on after clearing', a.stored_labels() == ['New']); a.close()
    @case('FIX-03 late callbacks')
    def _():
        a = App(pw, url=U, init="const o=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(cb,...r){o.call(this,b=>{window.__fire=()=>cb(b)},...r)}"); got = []; a.p.on('download', lambda d: got.append(d.suggested_filename)); a.type('PNG'); a.key('Ctrl+Enter'); a.key('e'); a.key('p'); a.p.wait_for_timeout(300); clear(a); a.js('()=>__fire()'); a.p.wait_for_timeout(300); check('FIX-03 export started before clearing is dropped', got == [], got); a.close()
    @case('FIX-03 refused')
    def _():
        a = App(pw, url=U); a.type('Kept'); a.key('Ctrl+Enter'); a.saved(); a.js("()=>{Storage.prototype.removeItem=()=>{throw new DOMException('no','SecurityError')}}"); clear(a); check('FIX-03 refusal is reported, nothing claimed', 'Could not clear' in a.p.locator('#toast').text_content() and a.labels() == ['Kept'] and 'Kept' in RAW(a), a.p.locator('#toast').text_content()); a.close()
        a = App(pw, url=U, init="Object.defineProperty(window,'localStorage',{get(){throw new DOMException('no','SecurityError')}})"); a.type('m'); a.key('Ctrl+Enter'); clear(a); check('FIX-03 memory-only mode is honest', a.labels() == [] and 'not removed' in a.p.locator('#toast').text_content()); a.close()
    def state(**kw): return json.dumps({**doc_b(), **kw}, ensure_ascii=False)
    BADS = {'broken JSON': ('{"tabs":[<img src=x onerror=alert(1)>', 'not valid JSON'), 'newer version': (state(version=2), 'another version'), 'invalid contents': (state(tabs=[]), 'do not match')}
    for name, (raw, words) in BADS.items():
        @case(f'FIX-08 {name}')
        def _():
            a = App(pw, url=U); seed(a, raw); check(f'FIX-08 {name}: explained', words in a.notice() and a.labels() == [] and a.p.locator('#status').text_content() == 'Not saved', a.notice()); a.shot(f'recovery-{name.split()[0]}.png'); check(f'FIX-08 {name}: raw data is not rendered', a.js("document.querySelectorAll('img').length") == 0 and 'onerror' not in a.notice())
            a.type('First action'); a.key('Ctrl+Enter'); a.p.wait_for_timeout(500); check(f'FIX-08 {name}: original not replaced by the first action', RAW(a) == raw)
            with a.p.expect_download() as dl: a.act('Download recovery file')
            check(f'FIX-08 {name}: recovery file is byte-identical', pathlib.Path(dl.value.path()).read_bytes() == raw.encode('utf-8')); a.act('Retry'); a.settle(); check(f'FIX-08 {name}: Retry changes nothing', RAW(a) == raw and a.labels() == ['First action'] and 'Still cannot' in a.p.locator('#toast').text_content())
            a.act('Reset'); check(f'FIX-08 {name}: Reset asks, Cancel focused', a.js('document.activeElement.textContent') == 'Cancel'); a.p.get_by_role('button', name='Cancel').click(); check(f'FIX-08 {name}: Cancel keeps the original', RAW(a) == raw and a.notice() != '')
            a.act('Reset'); a.p.get_by_role('button', name='Delete and continue').click(); a.saved(); a.p.reload(); a.settle(); check(f'FIX-08 {name}: after Reset new work is saved', a.stored_labels() == ['First action'] and a.notice() == '' and a.js('Object.keys(localStorage)') == [KEY], a.js('Object.keys(localStorage)')); check(f'FIX-08 {name}: no errors', a.errors == [], a.errors); a.close()
    @case('FIX-08 work during recovery')
    def _():
        a = App(pw, url=U); seed(a, '{broken'); a.type('WORK'); a.key('Ctrl+Enter'); a.p.wait_for_timeout(500); a.p.reload(); a.settle(); check('FIX-08 reload during recovery points to the unsaved work', 'Open unsaved work (1 sketch)' in a.notice(), a.notice()); a.act('Open unsaved work'); a.settle(); check('FIX-08 unsaved work opens, original still intact', a.labels() == ['WORK'] and RAW(a) == '{broken' and a.js("Object.keys(localStorage).length") == 2 and 'Open unsaved' not in a.notice(), a.js('Object.keys(localStorage)')); a.close()
    @case('FIX-08 tab limit')
    def _():
        a = App(pw, url=U); d = doc_b(); t = d['tabs'][1]; d['tabs'] = [dict(t, id=f't{i}', nodes=[]) for i in range(1000)]; d['activeTabId'] = 't0'; seed(a, json.dumps(d)); a.key('Alt+n'); a.key('Alt+m'); a.menu('Duplicate'); check('FIX-08 tabs beyond the readable limit are refused', len(a.titles()) == 1000 and 'up to 1000 tabs' in a.p.locator('#toast').text_content()); a.close()
    @case('FIX-08 retry')
    def _():
        a = App(pw, url=U); seed(a, '{oops'); a.type('Meanwhile'); a.key('Ctrl+Enter'); a.js(f"v=>localStorage.setItem('{KEY}',v)", json.dumps(doc_b())); a.act('Retry'); a.p.wait_for_timeout(500); check('FIX-08 Retry opens repaired data', len(a.labels()) == 10); check('FIX-08 work done meanwhile is offered', 'Unsaved changes' in a.notice(), a.notice()); a.act('as copies'); a.saved(); check('FIX-08 and can be added', 'Meanwhile' in a.stored_labels()); a.close()
    @case('FIX-08 storage modes')
    def _():
        FULL = "const o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){throw new DOMException('q','QuotaExceededError')}"; txt = {}
        for name, init in (('full', FULL), ('read-only', FULL.replace('QuotaExceededError', 'SecurityError')), ('unreadable', "Storage.prototype.getItem=()=>{throw new DOMException('r','SecurityError')}")):
            a = App(pw, url=U, init=init); a.settle(); txt[name] = (a.p.locator('#status').text_content(), a.p.locator('#toast').text_content()); a.type('x'); a.key('Ctrl+Enter'); a.p.wait_for_timeout(450); check(f'FIX-08 {name}: keeps working, Backup offered', a.labels() == ['x'] and a.p.locator('#backupBtn').is_visible() and a.p.locator('#status').text_content() != 'Saved locally' and a.errors == [], a.errors); a.close()
        check('FIX-08 full, read-only and unreadable are told apart', len({v[1] for v in txt.values()}) == 3 and all(v[1] for v in txt.values()), txt)
        a = App(pw, url=U); seed(a, '{broken'); a.js("()=>{Storage.prototype.setItem=()=>{throw new DOMException('q','QuotaExceededError')}}"); a.type('y'); a.key('Ctrl+Enter'); a.p.wait_for_timeout(450); check('FIX-08 damaged and full: no claim of a saved copy, original intact', RAW(a) == '{broken' and 'untouched' in a.notice() and 'kept' not in a.p.locator('#toast').text_content()); a.close()
    @case('FIX-08 import')
    def _():
        a = App(pw, url=U); a.type('Mine'); a.key('Ctrl+Enter'); a.saved(); s, r = a.state(), RAW(a); d = doc_b(); d['tabs'][0]['edges'][0]['fromSide'] = 'x'
        for i, t in enumerate(('{', json.dumps(d), state(version=7))): p = OUT / f'badimp{i}.json'; p.write_text(t, 'utf-8'); a.p.locator('#file').set_input_files(str(p)); a.p.wait_for_timeout(120); check(f'FIX-08 failed import {i} changes nothing', a.state() == s and RAW(a) == r and 'Not imported' in a.p.locator('#toast').text_content(), a.p.locator('#toast').text_content())
        a.close()
done()
