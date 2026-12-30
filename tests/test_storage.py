# G01, G06
from lib import *
import shutil, tempfile
folder = pathlib.Path(tempfile.mkdtemp()) / 'Мої схеми 2026'; folder.mkdir(); shutil.copy(APP, folder / 'index.html'); url = (folder / 'index.html').as_uri()
with sync_playwright() as pw:
    for ch in (os.environ.get('NAPKIN_CHANNEL', 'chrome'),):
        prof = tempfile.mkdtemp(); a = App(pw, ch, url=url, profile=prof); a.ctx.set_offline(True)
        a.type('Їжак'); a.key('Tab'); a.type('CRM'); a.key('Ctrl+Enter')
        ext = [r for r in a.requests if not r.startswith(('file:', 'blob:', 'data:'))]
        check(f'G01 offline, no requests/errors', ext == [] and a.errors == [] and len(a.requests) == 1, (a.requests, a.errors)); a.p.wait_for_timeout(500)
        check(f'G06 indicator', a.p.locator('#status').text_content() == 'Saved locally'); a.key('Tab'); a.type('unfinished'); s = a.state(); a.p.goto('about:blank'); a.p.wait_for_timeout(100); a.close()  # pagehide до спливання debounce
        a = App(pw, ch, url=url, profile=prof); check(f'G06 restart incl. text being typed', a.state()['tabs'] == s['tabs'] and a.labels() == ['Їжак', 'CRM', 'unfinished'], a.labels()); a.close()
    a = App(pw, init="Object.defineProperty(window,'localStorage',{get(){throw new DOMException('no','SecurityError')}})"); a.type('mem'); a.key('Ctrl+Enter')
    check('G06 blocked storage', a.p.locator('#status').text_content() == 'Memory only' and a.p.locator('#backupBtn').is_visible() and a.labels() == ['mem'] and a.errors == [], a.errors); a.close()
    a = App(pw, init="const o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='napkin_v1_state')throw new DOMException('q','QuotaExceededError');return o.call(this,k,v)}"); a.type('q'); a.key('Ctrl+Enter'); a.p.wait_for_timeout(500)
    check('G06 quota', a.p.locator('#status').text_content() == 'Save failed' and a.p.locator('#backupBtn').is_visible()); a.close()
    a = App(pw); a.load(doc_b()); src = a.state(); check('B loaded', len(a.labels()) == 10)
    a.p.locator('#fileBtn').click()
    with a.p.expect_download() as dl: a.menu('Save all tabs')
    f = OUT / dl.value.suggested_filename; dl.value.save_as(f); import re; check('G06 backup name', re.fullmatch(r'Napkin-\d{8}-\d{6}\.napkin\.json', f.name) is not None, f.name); a.close()
    # один проєкт: зберегти активну вкладку -> імпортувати в чистий профіль поруч із наявною схемою
    a = App(pw); d1 = doc_b(); d1['tabs'][0]['view'] = dict(x=-37.5, y=81.25, zoom=1.35); d1['settings'] = dict(grid=False, snap=False); a.load(d1); one = a.tab(); a.p.locator('#fileBtn').click()
    with a.p.expect_download() as dl: a.menu('Save diagram')
    p1 = OUT / dl.value.suggested_filename; dl.value.save_as(p1); j = json.loads(p1.read_text('utf-8'))
    check('save diagram: name', p1.name == 'Схема B- AS IS - TO BE-.napkin.json', p1.name); check('save diagram: canonical, active tab only', (j['format'], j['version'], j['settings']) == ('napkin', 1, dict(grid=False, snap=False)) and j['tabs'] == [one] and j['activeTabId'] == one['id'] and 'OTHER_TAB_SECRET' not in p1.read_text('utf-8')); a.close()
    a = App(pw); a.p.locator('#fileBtn').click(); it = a.p.locator('.menu .mi', has_text='Save diagram'); check('save diagram disabled when empty, with reason', it.is_disabled() and 'canvas is empty' in it.text_content(), it.text_content()); a.key('Escape')
    a.type('mine'); a.key('Ctrl+Enter'); mine = a.tab()
    norm = lambda t: (lambda ix: dict(title=t['title'], view=t['view'], nodes=[{k: v for k, v in n.items() if k != 'id'} for n in t['nodes']], edges=[(ix[e['from']], ix[e['to']], e['kind'], e['label']) for e in t['edges']], groups=[(g['label'], [ix[q] for q in g['members']]) for g in t['groups']]))({n['id']: i for i, n in enumerate(t['nodes'])})
    for i in (1, 2):
        a.p.locator('#file').set_input_files(str(p1)); a.settle(); d = a.state(); ids = [q['id'] for t in d['tabs'] for q in [t] + t['nodes'] + t['edges'] + t['groups']]
        check(f'import single #{i}: identical, active, others intact, new ids', len(d['tabs']) == i + 1 and d['tabs'][0] == mine and d['activeTabId'] == d['tabs'][-1]['id'] and norm(a.tab()) == norm(one) and len(ids) == len(set(ids)))
    check('import restores grid/snap', d['settings'] == dict(grid=False, snap=False)); check('import shows saved zoom', a.p.locator('#zoomPct').text_content() == '135%')
    a.p.wait_for_timeout(500); a.p.reload(); a.settle(); check('imported tab survives reload', norm(a.tab()) == norm(one)); a.close()
    a = App(pw); a.type('keep'); a.key('Ctrl+Enter'); a.p.locator('#file').set_input_files(str(f)); a.settle(); d = a.state()
    strip = lambda t: (t['title'], t['view'], [(n['label'], n['x'], n['y'], n['kind'], n['status']) for n in t['nodes']], [(e['kind'], e['label']) for e in t['edges']], [(g['label'], len(g['members'])) for g in t['groups']])
    check('G06 restore adds', d['tabs'][0]['nodes'][0]['label'] == 'keep' and [strip(t) for t in d['tabs'][1:]] == [strip(t) for t in src['tabs']])
    ids = [q['id'] for t in d['tabs'] for q in [t] + t['nodes'] + t['edges'] + t['groups']]; check('G06 new ids', len(ids) == len(set(ids)))
    good = doc_b(); bads = {'syntax': '{oops', 'format': json.dumps({**good, 'format': 'x'}), 'version': json.dumps({**good, 'version': 9}), 'null': 'null'}
    for name, fn in {'dupid': lambda t: t['nodes'][1].update(id='n1'), 'nan': lambda t: t['nodes'][0].update(x='5'), 'kind': lambda t: t['nodes'][0].update(kind='hex'), 'edge': lambda t: t['edges'][0].update(to='n99'), 'group': lambda t: t['groups'][0].update(members=['n1', 'nope']), 'zoom': lambda t: t['view'].update(zoom=99), 'status': lambda t: t['nodes'][0].update(status=7)}.items():
        g = doc_b(); fn(g['tabs'][0]); bads[name] = json.dumps(g)
    bads['big'] = ' ' * (10 * 1024 * 1024 + 1)
    for name, text in bads.items():
        p = OUT / f'bad-{name}.json'; p.write_text(text, encoding='utf-8'); a.p.locator('#file').set_input_files(str(p)); a.p.wait_for_timeout(120)
        check(f'G06 rejects {name}', a.state() == d and 'Not imported' in a.p.locator('#toast').text_content(), a.p.locator('#toast').text_content()); p.unlink()
    a.js("localStorage.setItem('other_key','1')"); a.p.locator('#fileBtn').click(); a.menu('Clear local data'); a.p.get_by_role('button', name='Clear data').click(); a.p.wait_for_timeout(600)
    check('clear only own keys', a.js('Object.keys(localStorage)') == ['other_key'] and len(a.state()['tabs']) == 1, a.js('Object.keys(localStorage)'))
    a.js("localStorage.setItem('napkin_v1_state','{broken')"); a.p.reload(); a.settle(); check('damaged state left untouched', a.js("localStorage.getItem('napkin_v1_state')") == '{broken' and a.labels() == [] and a.p.locator('#notice').is_visible())
    check('no console errors', a.errors == [], a.errors); a.close()
done()
