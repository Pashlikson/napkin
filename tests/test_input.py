# FIX-06, FIX-07, G02, G03: друк, експорт і повний шлях без миші
from lib import *
import re
def over(a): r = a.js('__napkin.sizes()'); return any(p['x'] < q['x'] + q['w'] and q['x'] < p['x'] + p['w'] and p['y'] < q['y'] + q['h'] and q['y'] < p['y'] + p['h'] for i, p in enumerate(r) for q in r[i + 1:])
UK = dict(e='у', s='і', p='з', m='ь', c='с')
with sync_playwright() as pw:
    @case('FIX-07 typing')
    def _():
        a = App(pw); a.type('One'); a.key('Ctrl+Enter')
        for word in ('Export', 'Fit', 'Status', 'Connect', '42 штуки', 'Їжак', 'Ґанок', '-1', '+5', '#tag'):
            pos = {n['label']: (n['x'], n['y']) for n in a.tab()['nodes']}; a.key('Escape'); u = a.js('__napkin.history().undo'); a.type(word); a.key('Ctrl+Enter'); now = {n['label']: (n['x'], n['y']) for n in a.tab()['nodes']}
            check(f'FIX-07 "{word}" starts a block, others stay', now.get(word) is not None and all(now[k] == v for k, v in pos.items()) and a.js('__napkin.history().undo') == u + 1 and a.links() == [], a.labels())
        check('FIX-07 no overlaps', not over(a)); w = a.js("[innerWidth,innerHeight]"); b = a.box('Export'); check('FIX-07 near the visible centre', abs(b[0] + b[2] / 2 - w[0] / 2) < 400 and 44 < b[1] < w[1])
        a.key('Escape'); u = a.js('__napkin.history()'); a.type('q'); a.key('Backspace'); a.key('Escape'); check('FIX-07 empty Esc leaves no undo step', a.js('__napkin.history()') == u); n = len(a.labels()); a.type('zz'); a.key('Escape'); check('FIX-07 Esc drops the draft', len(a.labels()) == n and a.js('__napkin.history()') == u)
        a.cdp.send('Input.imeSetComposition', dict(text='に', selectionStart=1, selectionEnd=1)); a.cdp.send('Input.insertText', dict(text='日本')); a.key('Ctrl+Enter'); check('FIX-07 IME on a non-empty canvas', a.labels()[-1] == '日本', a.labels())
        a.key('Escape'); a.type('дуже довгий текст, який розширює блок і не має накрити сусідів ' * 2); a.key('Ctrl+Enter'); check('FIX-07 growing block avoids neighbours', not over(a))
        a.key('Escape'); a.type('Head'); a.key('Tab'); a.type('Next'); a.key('Enter'); a.type('Sib'); a.key('Ctrl+Enter'); check('FIX-07 Tab and Enter chain as before', a.links() == [('Head', 'Next'), ('Head', 'Sib')], a.links()); check('no errors 1', a.errors == [], a.errors); a.close()
    @case('FIX-07 selection')
    def _():
        a = App(pw); a.type('A'); a.key('Tab'); a.type('B'); a.key('Ctrl+Enter'); n = 2; a.key('d'); check('FIX-07 with a selection D duplicates', len(a.labels()) == 3); a.key('Delete'); a.click('B'); a.key('s'); a.key('2'); check('FIX-07 with a selection S sets status', a.tab()['nodes'][1]['status'] == 2)
        a.key('c'); a.key('Escape'); check('FIX-07 C is a command', len(a.labels()) == 2); a.key('f'); a.settle(); check('FIX-07 F is a command', len(a.labels()) == 2 and not a.js('__napkin.editing()')); a.key('Ctrl+a'); a.key('x'); check('FIX-07 unassigned letter with a selection does nothing', len(a.labels()) == 2)
        a.key('Escape'); a.key('Delete'); a.key('Backspace'); a.key('Enter'); a.key('ArrowRight'); check('FIX-07 Delete, Enter, arrows do not type', len(a.labels()) == 2 and len(a.sel()['nodes']) == 1); a.key('Escape'); a.key('Insert'); a.type('Ins'); a.key('Ctrl+Enter'); check('FIX-07 Insert still works', 'Ins' in a.labels() and not over(a))
        a.key('Escape'); a.key('?'); check('FIX-07 ? still opens Help', a.js("document.getElementById('dlg').open") and 'Napkin ' + (ROOT / 'VERSION').read_text().strip() in a.p.locator('#dlg').text_content()); a.key('Escape'); a.settle()
        a.key('Escape'); a.p.mouse.move(5, 300); v = a.tab()['view']; a.p.mouse.wheel(0, -480); a.settle(); a.ctxmenu('f'); a.settle(); check('FIX-07 Fit without a selection: Shift+F10, F', a.tab()['view'] != v and all(0 < a.box(l)[0] < 1280 for l in a.labels())); a.ctxmenu('e'); check('FIX-07 Export without a selection: Shift+F10, E', 'Copy raw Mermaid' in a.p.locator('.menu').text_content()); a.key('Escape')
        tab = a.p.locator('.tab').first; tab.dblclick(); a.p.locator('.tab input').press('e'); check('FIX-07 text fields unaffected', len(a.labels()) == 3 and a.p.locator('.tab input').input_value() == 'e'); a.p.locator('.tab input').press('Escape'); a.close()
    @case('FIX-06 export keys')
    def _():
        a = App(pw); a.type('Експорт'); a.key('Tab'); a.type('B'); a.key('Ctrl+Enter'); a.js("()=>{window.__clip=[];navigator.clipboard.writeText=t=>{__clip.push(t);return Promise.resolve()}}")
        for lay in ('en', 'ua'):
            k = lambda c: a.key(c if lay == 'en' else UK[c], code='Key' + c.upper())
            for key, ext, head in (('m', '.mmd', b'flowchart LR'), ('s', '.svg', b'<?xml'), ('p', '.png', b'\x89PNG')):
                k('e'); a.p.wait_for_timeout(700 if key == 'm' else 0)
                with a.p.expect_download() as dl: k(key)
                check(f'FIX-06 {lay} E, {key.upper()} saves {ext}', dl.value.suggested_filename == 'Sketch 1' + ext and pathlib.Path(dl.value.path()).read_bytes().startswith(head) and a.p.locator('.menu').count() == 0)
            k('e'); k('c'); a.settle(); check(f'FIX-06 {lay} E, C copies Markdown', a.js('__clip.at(-1)').startswith('```mermaid\n'))
        got = []; a.p.on('download', lambda d: got.append(d)); a.key('e'); t = a.p.locator('.menu').text_content(); check('FIX-06 hints in the menu', all(re.search(x, t) for x in (r'SVG \(\.svg\)S', r'\(\.png\)P', r'\(\.mmd\)M', r'\(Markdown\)C')), t); a.key('Escape'); a.key('x'); a.p.wait_for_timeout(300); check('FIX-06 nothing is downloaded after Esc', got == [])
        a.key('?'); t = a.p.locator('#dlg').text_content(); a.key('Escape'); check('FIX-06 Help and README agree', 'E then S, P, M' in t and '`E`, then `S`, `P`, `M`' in (ROOT / 'README.md').read_text('utf-8'))
        a.key('Alt+n'); a.ctxmenu('e'); check('FIX-06 empty sketch: items disabled', a.p.locator('.menu .mi:disabled').count() == 5); a.key('m'); a.key('s'); a.p.wait_for_timeout(200); check('FIX-06 empty sketch is not exported', got == [] and a.p.locator('.menu').count() == 1); a.close()
    @case('G02 cold starts')
    def _():
        t = []
        for i in range(5):
            b = App(pw, init="window.__t=0;document.addEventListener('focusin',e=>{if(e.target.id==='ed'&&!__t)__t=performance.now()},true)"); t.append(b.js('__t')); b.type('Telegram'); b.key('Tab'); b.type('Webhook'); b.key('Tab'); b.type('CRM'); b.key('Ctrl+Enter'); ok = b.links() == [('Telegram', 'Webhook'), ('Webhook', 'CRM')] and len(b.labels()) == 3; b.close()
            if not ok: t[-1] = 9999
        check('G02 five cold starts: at least 4 ready within 1 s, chain correct', all(t) and sum(x <= 1000 for x in t) >= 4, [round(x) for x in t])
    @case('G03 no mouse')
    def _():
        a = App(pw); K = a.key; T = a.type
        T('Web'); K('Tab'); T('CRM'); K('Tab'); T('Pay'); K('Enter'); T('Stock'); K('Enter'); T('Tasks'); K('Ctrl+Enter'); pick = lambda want: walk(a, want)
        def walk(a, want):
            seen = set()
            for _ in range(60):
                s = a.sel()['nodes']; t = a.tab(); by = {n['id']: n for n in t['nodes']}; z = {q['id']: q for q in a.js('__napkin.sizes()')}
                if len(s) == 1 and by[s[0]]['label'] == want: return
                w = next(z[n['id']] for n in t['nodes'] if n['label'] == want)
                if not s: K('ArrowRight'); continue
                c = z[s[0]]; dx = w['x'] + w['w'] / 2 - c['x'] - c['w'] / 2; dy = w['y'] + w['h'] / 2 - c['y'] - c['h'] / 2; flat = (abs(dx) > abs(dy)) != (s[0] in seen); seen.add(s[0]); K(('ArrowRight' if dx > 0 else 'ArrowLeft') if flat and dx else ('ArrowDown' if dy > 0 else 'ArrowUp'))
            raise AssertionError(f'cannot reach {want}: at {by[s[0]]["label"] if s else None} ' + str([(n['label'], n['x'], n['y']) for n in t['nodes']]))
        def join(x, y):  # C, стрілками до цілі, Enter
            pick(x); K('c'); t = a.tab(); ids = {n['label']: n['id'] for n in t['nodes']}
            for _ in range(20):
                aim = a.js("(()=>{const e=document.querySelector('.node.aim');return e&&e.dataset.n})()")
                if aim == ids[y]: return K('Enter')
                z = {q['id']: q for q in a.js('__napkin.sizes()')}; c, w = z[aim or ids[x]], z[ids[y]]; dx = w['x'] + w['w'] / 2 - c['x'] - c['w'] / 2; dy = w['y'] + w['h'] / 2 - c['y'] - c['h'] / 2
                K(('ArrowRight' if dx > 0 else 'ArrowLeft') if abs(dx) > abs(dy) else ('ArrowDown' if dy > 0 else 'ArrowUp'))
            raise AssertionError(f'cannot aim {x}->{y}')
        pick('Web'); K('Enter'); T('Chat'); K('Ctrl+Enter'); join('Chat', 'CRM') if ('Chat', 'CRM') not in a.links() else None; pick('Chat'); K('Enter'); T('Shop'); K('Ctrl+Enter'); join('Shop', 'CRM') if ('Shop', 'CRM') not in a.links() else None
        pick('Pay'); K('Tab'); T('Log'); K('Enter'); T('Notify'); K('Tab'); T('Owner'); K('Ctrl+Enter')
        for x, y in A_LINKS:
            if (x, y) not in a.links(): join(x, y)
        check('G03 scheme A without a mouse: exact set of links', a.links() == A_LINKS, a.links()); check('G03 scheme A has no overlapping blocks', not over(a))
        pick('CRM'); K('3'); K('s'); K('5'); n = next(n for n in a.tab()['nodes'] if n['label'] == 'CRM'); check('G03 shape and status', (n['kind'], n['status']) == ('decision', 5)); pick('Notify'); [K('a') for _ in range(9) if not (len(a.sel()['edges']) == 1 and next(e for e in a.tab()['edges'] if e['id'] == a.sel()['edges'][0])['to'] == next(n['id'] for n in a.tab()['nodes'] if n['label'] == 'Owner'))]
        K('F2'); T('лист'); K('Enter'); K('r'); K('l'); e = next(e for e in a.tab()['edges'] if e['label'] == 'лист'); check('G03 arrow: label, direction and type', ('Owner', 'Notify') in a.links() and e['kind'] == 'both')
        K('Shift+F10'); a.menu('To side: Top side') if False else None; K('Escape'); K('ArrowRight'); check('G03 arrow key goes from an arrow to a block', len(a.sel()['nodes']) == 1)
        K('Ctrl+a'); K('g'); K('F2'); T('Процес'); K('Enter'); check('G03 group and its name', a.tab()['groups'][0]['label'] == 'Процес'); K('Escape'); T('Окремо'); K('Alt+n'); T('Друга'); K('Alt+['); check('G03 independent block, tab switch in the middle of typing', 'Окремо' in a.labels() and len(a.titles()) == 2); a.p.wait_for_timeout(50)
        K('Alt+m'); K('Home'); a.p.keyboard.press('Enter'); a.p.locator('.tab input').press_sequentially('AS IS') if False else a.p.keyboard.insert_text('AS IS'); a.p.keyboard.press('Enter'); check('G03 rename from the keyboard', a.titles()[0] == 'AS IS', a.titles())
        for key, ext in (('m', '.mmd'), ('s', '.svg'), ('p', '.png')):
            with a.p.expect_download() as dl: a.ctxmenu('e', key)
            check(f'G03 download {ext} received', dl.value.suggested_filename == 'AS IS' + ext and pathlib.Path(dl.value.path()).stat().st_size > 200)
        check('no errors 2', a.errors == [], a.errors); a.close()
done()
