# G08, G09, G10. Потрібен локальний mermaid.min.js: змінна NAPKIN_MERMAID
from lib import *
import xml.etree.ElementTree as ET, html
def grab(a, name):
    a.p.locator('#exportBtn').click()
    with a.p.expect_download() as dl: a.menu(name)
    f = OUT / dl.value.suggested_filename; dl.value.save_as(f); return f
with sync_playwright() as pw:
    a = App(pw); a.load(doc_b()); a.p.on('dialog', lambda d: check('no alert()', False))
    svgs = []
    for z in (.25, 3):
        d = doc_b(); d['tabs'][0]['view'] = dict(x=10, y=-300, zoom=z); a.load(d); a.key('Ctrl+a'); f = grab(a, 'SVG'); svgs.append(f.read_text('utf-8'))
    check('G09 same at 25% and 300%', svgs[0] == svgs[1]); check('filename', f.name == 'Схема B- AS IS - TO BE-.svg', f.name)
    x = svgs[0]; root = ET.fromstring(x); check('G09 standalone', not any(q in x for q in ('foreignObject', 'href', 'url(', '<image', '<script', '<img')) and 'OTHER_TAB_SECRET' not in x)
    f = grab(a, 'PNG'); data = f.read_bytes(); w, h = int.from_bytes(data[16:20], 'big'), int.from_bytes(data[20:24], 'big'); vb = [float(v) for v in root.get('viewBox').split()]; check('G09 PNG 2x', (w, h) == (vb[2] * 2, vb[3] * 2), (w, h, vb))
    # усе в межах viewBox і текст усередині фігур
    (OUT / 'b.svg').write_text(x, 'utf-8'); q = a.ctx.new_page(); q.set_viewport_size(dict(width=int(vb[2]) + 20, height=int(vb[3]) + 20)); q.goto((OUT / 'b.svg').as_uri()); q.screenshot(path=str(OUT / 'b-svg.png'))
    bb = q.evaluate("[...document.querySelectorAll('path,rect,text,circle')].slice(1).map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})"); check('G09 nothing clipped', min(r[0] for r in bb) >= 20 and min(r[1] for r in bb) >= 20 and max(r[2] for r in bb) <= vb[2] - 20 and max(r[3] for r in bb) <= vb[3] - 20); q.close()
    fit = a.js("""()=>[...document.querySelectorAll('.node')].flatMap(g=>{const s=g.querySelector('.shape');return [...g.querySelectorAll('.label tspan')].filter(t=>t.textContent).flatMap(t=>{const n=t.getNumberOfChars(),a=t.getStartPositionOfChar(0),b=t.getEndPositionOfChar(n-1);return [[a.x,a.y],[b.x,b.y],[a.x,a.y-10],[b.x,b.y-10]].filter(([x,y])=>!s.isPointInFill(new DOMPoint(x,y))).map(()=>t.textContent)})})"""); check('text inside shapes', fit == [], fit)
    lb = [r['label'] for r in a.js('__napkin.routes()') if r['label']]; ov = lambda p, q: p['x'] < q['x'] + q['w'] and q['x'] < p['x'] + p['w'] and p['y'] < q['y'] + q['h'] and q['y'] < p['y'] + p['h']
    check('edge labels do not cover each other', len(lb) == 6 and not any(ov(p, q) for i, p in enumerate(lb) for q in lb[i + 1:]))
    # ізоляція під час асинхронного PNG
    a.p.locator('#exportBtn').click()
    with a.p.expect_download() as dl: a.js("()=>{[...document.querySelectorAll('.menu button')].find(b=>b.textContent.startsWith('PNG')).click();document.querySelectorAll('.tab')[1].click()}")
    f2 = OUT / 'switched.png'; dl.value.save_as(f2); check('G10 PNG while switching tab', f2.read_bytes() == data and a.labels() == ['OTHER_TAB_SECRET']); a.key('Alt+[')
    check('G10 no HTML injected', a.js("document.querySelectorAll('img').length") == 0)
    fb = grab(a, 'Mermaid'); mb = fb.read_text('utf-8'); check('G10 mermaid isolated', 'OTHER_TAB_SECRET' not in mb and fb.suffix == '.mmd'); print(mb)
    # буфер: API → execCommand → діалог
    md = '```mermaid\n' + mb.rstrip() + '\n```\n'; toast = lambda: a.p.locator('#toast').text_content()
    copy = lambda n: (a.p.locator('#exportBtn').click(), a.menu(n), a.settle())
    a.js("()=>{window.__clip=[];navigator.clipboard.writeText=t=>{__clip.push(t);return Promise.resolve()}}")
    copy('Copy Mermaid (Markdown)'); check('copy Markdown', a.js('__clip.at(-1)') == md and toast() == 'Mermaid (Markdown) copied', toast())
    copy('Copy raw Mermaid'); check('copy raw', a.js('__clip.at(-1)') == mb and '`' not in mb and toast() == 'Raw Mermaid copied', toast())
    a.key('e'); check('E opens Export', a.p.locator('.menu').is_visible()); a.key('c'); a.settle(); check('E, C copies Markdown', a.js('__clip.length') == 3 and a.js('__clip.at(-1)') == md and a.p.locator('.menu').count() == 0)
    a.key('у'); a.key('с'); a.settle(); check('E, C in Ukrainian layout', a.js('__clip.length') == 4 and a.js('__clip.at(-1)') == md)
    a.js("()=>{navigator.clipboard.writeText=()=>Promise.reject(1);window.__copied='';document.addEventListener('copy',()=>{window.__copied=document.activeElement.value})}")
    copy('Copy Mermaid (Markdown)'); check('G08 execCommand fallback', a.js('__copied') == md)
    a.js("()=>{document.execCommand=()=>false}")
    for name, want in (('Copy raw Mermaid', mb), ('Copy Mermaid (Markdown)', md)):
        copy(name); t = a.js("(()=>{const t=document.querySelector('#dlg textarea');return [t.value.slice(t.selectionStart,t.selectionEnd),t.readOnly]})()"); check(f'G08 manual fallback: {name}', t == [want, True])
        with a.p.expect_download() as dl: a.p.get_by_role('button', name='Download .mmd').click()
        g = OUT / 'fallback.mmd'; dl.value.save_as(g); check('fallback file stays raw', g.read_text('utf-8') == mb and dl.value.suggested_filename.endswith('.mmd')); a.key('Escape'); a.settle()
    a.key('Alt+n'); a.key('Alt+n'); build_a(a)
    for s, d in (('Pay', 'Notify'), ('Stock', 'Log'), ('Stock', 'Notify'), ('Tasks', 'Notify')): a.click(s); a.key('c'); a.click(d)
    ma = grab(a, 'Mermaid').read_text('utf-8'); check('G10 A has no secret', 'OTHER_TAB_SECRET' not in ma)
    check('no console errors', a.errors == [], a.errors); a.close()
    mm = os.environ.get('NAPKIN_MERMAID')
    if not mm: check('G08 mermaid render (NAPKIN_MERMAID not set)', False)
    else:
        b = pw.chromium.launch(channel=os.environ.get('NAPKIN_CHANNEL', 'chrome')); q = b.new_page(viewport=dict(width=1500, height=900)); (OUT / 'mm.html').write_text('<!DOCTYPE html><meta charset=utf-8><body><div id=o></div>', 'utf-8'); q.goto((OUT / 'mm.html').as_uri()); q.add_script_tag(path=mm)
        for name, src, n, e in (('A', ma, 10, 12), ('B', mb, 10, 8)):
            r = q.evaluate("async s=>{mermaid.initialize({startOnLoad:false});await mermaid.parse(s);const r=await mermaid.render('m'+Date.now(),s);o.innerHTML=r.svg;return {n:[...o.querySelectorAll('.node')].map(x=>x.textContent.trim()),e:o.querySelectorAll('.edgePaths path').length,l:[...o.querySelectorAll('.edgeLabel')].map(x=>x.textContent.trim()).filter(Boolean),ids:[...o.querySelectorAll('.edgePaths path')].map(x=>x.id),st:[...o.querySelectorAll('.node')].map(x=>[x.textContent.trim(),(/\\bst(\\w+)/.exec(x.getAttribute('class'))||[])[1]||'Current']),g:[...o.querySelectorAll('.cluster')].map(x=>x.textContent.trim()),img:o.querySelectorAll('img').length}}", src)
            q.screenshot(path=str(OUT / f'mermaid-{name}.png')); check(f'G08 mermaid {name} counts', (len(r['n']), r['e'], r['img']) == (n, e, 0), r)
            import re
            if name == 'A':
                lab = dict(re.findall(r'(n\d+)\["(.+?)"\]', src)); got = sorted((lab[x], lab[y]) for x, y in (re.search(r'(n\d+)_(n\d+)_\d+$', i).groups() for i in r['ids'])); check('G08 A: rendered directions match exactly', got == A_LINKS, got)
            if name == 'B':
                ST = ['Current', 'Problem', 'Proposed', 'Unknown', 'External', 'Automation']; nm = lambda s: ''.join(s.split()); check('G08 statuses survive', {nm(k): v for k, v in r['st']} == {nm(('Note: ' if z['kind'] == 'note' else '') + z['label']): ST[z['status']] for z in doc_b()['tabs'][0]['nodes']}, r['st'])
                lb = [n['id'] for n in doc_b()['tabs'][0]['nodes']]; got = sorted(re.search(r'(n\d+)_(n\d+)_\d+$', i).groups() for i in r['ids']); check('G08 B: rendered directions match', got == sorted((f"n{lb.index(z['from']) + 1}", f"n{lb.index(z['to']) + 1}") for z in doc_b()['tabs'][0]['edges']), got)
                norm = lambda s: ''.join(s.split()); want = {norm(('Note: ' if z['kind'] == 'note' else '') + z['label']) for z in doc_b()['tabs'][0]['nodes']}; got = {norm(z) for z in r['n']}
                check('G08 labels survive', want == got, (want - got, got - want)); check('G08 edge labels', {norm(z['label']) for z in doc_b()['tabs'][0]['edges'] if z['label']} == {norm(z) for z in r['l']}, r['l']); check('G08 subgraph title', r['g'] == ['Оплата "end" [1]'], r['g'])
        b.close()
done()
