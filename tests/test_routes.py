# FIX-10, G09: читабельність зв'язків, фіксовані сторони, підсвічування, експорт геометрії
from lib import *
import xml.etree.ElementTree as ET
METRIC = """()=>{const st=__napkin.state(),t=st.tabs.find(q=>q.id===st.activeTabId),R=__napkin.routes(),Z=__napkin.sizes(),E=new Map(t.edges.map(e=>[e.id,e])),S=R.map(r=>r.pts.slice(1).map((b,i)=>({a:r.pts[i],b})));
let merged=0,px=0,cross=0,thru=0;for(let i=0;i<R.length;i++){for(let j=i+1;j<R.length;j++){let hit=0;for(const p of S[i])for(const q of S[j]){const ph=Math.abs(p.a.y-p.b.y)<.5,qh=Math.abs(q.a.y-q.b.y)<.5,k=ph?'x':'y',c=ph?'y':'x';
if(ph===qh){if(Math.abs(p.a[c]-q.a[c])<6){const l=Math.min(Math.max(p.a[k],p.b[k]),Math.max(q.a[k],q.b[k]))-Math.max(Math.min(p.a[k],p.b[k]),Math.min(q.a[k],q.b[k]));if(l>1){px+=l;hit=1}}}
else{const h=ph?p:q,v=ph?q:p;if(v.a.x>Math.min(h.a.x,h.b.x)+1&&v.a.x<Math.max(h.a.x,h.b.x)-1&&h.a.y>Math.min(v.a.y,v.b.y)+1&&h.a.y<Math.max(v.a.y,v.b.y)-1)cross++}}merged+=hit}
const e=E.get(R[i].id);for(const z of Z)if(z.id!==e.from&&z.id!==e.to)for(const p of S[i])if(Math.min(p.a.x,p.b.x)<z.x+z.w-2&&Math.max(p.a.x,p.b.x)>z.x+2&&Math.min(p.a.y,p.b.y)<z.y+z.h-2&&Math.max(p.a.y,p.b.y)>z.y+2)thru++}return {merged,px:Math.round(px),cross,thru}}"""
def one(a, x, y): t = a.tab(); n = {q['label']: q['id'] for q in t['nodes']}; return next(e for e in t['edges'] if e['from'] == n[x] and e['to'] == n[y])
def route(a, e): return next(r['pts'] for r in a.js('__napkin.routes()') if r['id'] == e['id'])
def scr(a, p): v = a.tab()['view']; return p['x'] * v['zoom'] + v['x'], p['y'] * v['zoom'] + v['y'] + 44
def on_edge(a, e): p = route(a, e); return scr(a, dict(x=(p[0]['x'] + p[1]['x']) / 2, y=(p[0]['y'] + p[1]['y']) / 2))
def side_of(a, label, p): i = next(n['id'] for n in a.tab()['nodes'] if n['label'] == label); z = next(q for q in a.js('__napkin.sizes()') if q['id'] == i); return 'l' if abs(p['x'] - z['x']) < 1 else 'r' if abs(p['x'] - z['x'] - z['w']) < 1 else 't' if abs(p['y'] - z['y']) < 1 else 'b' if abs(p['y'] - z['y'] - z['h']) < 1 else '?'
with sync_playwright() as pw:
    @case('FIX-10 schemes A and B')
    def _():
        a = App(pw); build_a(a)
        for s, d in (('Pay', 'Notify'), ('Stock', 'Log'), ('Stock', 'Notify'), ('Tasks', 'Notify')): a.click(s); a.key('c'); a.click(d)
        check('A links', a.links() == A_LINKS); m = a.js(METRIC); check('FIX-10 A: no merged arrows, none through blocks', m['merged'] == 0 and m['thru'] == 0, m); check('FIX-10 A: few crossings', m['cross'] <= 2, m)
        r = a.js('__napkin.routes()'); ends = [(round(q['pts'][-1]['x']), round(q['pts'][-1]['y'])) for q in r] + [(round(q['pts'][0]['x']), round(q['pts'][0]['y'])) for q in r]; check('FIX-10 A: every arrow has its own port place', len(ends) == len(set(ends)))
        pos = a.tab()['nodes']; a.key('Escape'); a.p.mouse.move(5, 300); a.ctxmenu('f'); a.settle(); a.shot('a-routes.png'); check('FIX-10 blocks are not moved', a.tab()['nodes'] == pos)
        a.load(doc_b()); m = a.js(METRIC); check('FIX-10 B: no merged arrows, none through blocks', m['merged'] == 0 and m['thru'] == 0, m); check('no errors 1', a.errors == [], a.errors); a.close()
    @case('FIX-10 highlight')
    def _():
        a = App(pw); a.type('A'); a.key('Tab'); a.type('B'); a.key('Tab'); a.type('C'); a.key('Ctrl+Enter'); a.key('Escape'); e = one(a, 'A', 'B'); before = a.js('__napkin.svg()'); a.p.mouse.move(*on_edge(a, e)); a.settle()
        ends = a.js("[...document.querySelectorAll('.node.end')].map(n=>n.dataset.n)"); check('FIX-10 hover shows the whole path, both ends and direction', a.p.locator(f'.hot[data-hot="{e["id"]}"] .hl').count() == 1 and a.p.locator('.hot .hh').count() == 2 and sorted(ends) == sorted([e['from'], e['to']])); a.shot('route-hover.png')
        check('FIX-10 highlight is not exported', a.js('__napkin.svg()') == before and '#FFDA79' not in before); a.p.mouse.move(5, 300); a.settle(); check('FIX-10 highlight disappears', a.p.locator('.hot').count() == 0); a.click('B'); a.key('a'); a.settle(); check('FIX-10 keyboard focus highlights too', a.p.locator('.hot').count() == 1 and len(a.sel()['edges']) == 1); a.close()
    @case('FIX-10 fixed sides')
    def _():
        a = App(pw); a.type('A'); a.key('Tab'); a.type('B'); a.key('Ctrl+Enter'); a.key('Escape'); e = one(a, 'A', 'B'); auto = route(a, e); base = a.tab()
        def side(end, tip): a.p.mouse.click(*on_edge(a, e), button='right'); a.p.locator('.menu').get_by_role('menuitem', name=f'{end}: {tip}').click(); a.settle()
        side('From side', 'Top side'); side('To side', 'Bottom side'); e = one(a, 'A', 'B'); p = route(a, e); check('FIX-10 chosen sides are used', (e['fromSide'], e['toSide']) == ('t', 'b') and side_of(a, 'A', p[0]) == 't' and side_of(a, 'B', p[-1]) == 'b', (e, p)); check('FIX-10 route keeps out of both blocks', a.js(METRIC)['thru'] == 0 and len(p) >= 4); a.shot('route-fixed.png')
        svg = a.js('__napkin.svg()'); g = ET.fromstring(svg); c = [(float(q.get('cx')), float(q.get('cy'))) for q in g.iter('{http://www.w3.org/2000/svg}circle')]; check('G09 SVG uses the fixed port', (round(p[0]['x'], 2), round(p[0]['y'], 2)) in c, c)
        u = a.js('__napkin.history().undo'); a.key('Ctrl+z'); check('FIX-10 undo restores the previous side', 'toSide' not in one(a, 'A', 'B')); a.key('Ctrl+y'); check('FIX-10 redo', one(a, 'A', 'B')['toSide'] == 'b' and a.js('__napkin.history().undo') == u)
        a.key('Ctrl+a'); a.key('d'); es = a.tab()['edges']; check('FIX-10 copy keeps sides', [(q.get('fromSide'), q.get('toSide')) for q in es] == [('t', 'b')] * 2); a.key('Ctrl+z'); a.p.locator('#fileBtn').click()
        with a.p.expect_download() as dl: a.menu('Save all tabs')
        f = OUT / 'sides.json'; dl.value.save_as(f); a.p.locator('#file').set_input_files(str(f)); a.settle(); e = one(a, 'A', 'B'); check('FIX-10 backup and import keep sides', len(a.titles()) == 2 and (e['fromSide'], e['toSide']) == ('t', 'b')); a.saved(); a.p.reload(); a.settle(); check('FIX-10 reload keeps sides', one(a, 'A', 'B').get('toSide') == 'b')
        e = one(a, 'A', 'B'); a.p.mouse.click(*on_edge(a, e)); a.key('r'); e = one(a, 'B', 'A'); check('FIX-10 Reverse swaps sides', (e['fromSide'], e['toSide']) == ('b', 't')); a.key('r'); e = one(a, 'A', 'B')
        side('From side', 'Automatic side'); side('To side', 'Automatic side'); e = one(a, 'A', 'B'); check('FIX-10 back to Auto', 'fromSide' not in e and 'toSide' not in e and route(a, e) == auto and a.tab()['nodes'][0]['x'] == base['nodes'][0]['x'])
        d = doc_b(); d['tabs'][0]['edges'][0].update(fromSide='b', toSide='q'); p = OUT / 'badside.json'; p.write_text(json.dumps(d), 'utf-8'); n = len(a.titles()); a.p.locator('#file').set_input_files(str(p)); a.settle(); check('FIX-10 invalid side is rejected', len(a.titles()) == n and 'Bad arrow side' in a.p.locator('#toast').text_content()); check('no errors 2', a.errors == [], a.errors); a.close()
    @case('FIX-10 ports by mouse')
    def _():
        a = App(pw); m = a.p.mouse; m.dblclick(300, 200); a.type('A'); m.click(900, 600); m.dblclick(700, 400); a.type('B'); m.click(900, 600); x, y, w, h = a.box('A'); X, Y, W, H = a.box('B'); m.move(x + w / 2, y + h / 2); a.settle()
        a.drag((x + w, y + h / 2), (X + W / 2, Y + H / 2)); check('FIX-10 drop on a block: Auto', 'toSide' not in one(a, 'A', 'B')); a.key('Ctrl+z'); a.settle(); m.move(x + w / 2, y + h / 2); a.settle(); a.drag((x + w, y + h / 2), (X + W / 2, Y + H + 5), up=False); check('FIX-10 target port lights up', a.p.locator('.port.on').count() == 1); m.up(); a.settle()
        e = one(a, 'A', 'B'); check('FIX-10 drop on a port fixes both sides', (e.get('fromSide'), e.get('toSide')) == ('r', 'b'), e); m.click(*on_edge(a, e)); a.settle(); p = route(a, e); a.drag(scr(a, p[-1]), (X + W / 2, Y - 5)); check('FIX-10 dragging the end to another port', one(a, 'A', 'B').get('toSide') == 't', one(a, 'A', 'B')); e = one(a, 'A', 'B'); a.settle(); p = route(a, e); a.drag(scr(a, p[-1]), (X + W / 2, Y + H / 2)); check('FIX-10 dropping the end on the block frees it', 'toSide' not in one(a, 'A', 'B'), one(a, 'A', 'B')); check('no errors 3', a.errors == [], a.errors); a.close()
    @case('FIX-10 all side pairs')
    def _():
        a = App(pw); N = lambda i, x, y, k: dict(id=f'n{i}', kind=k, label=f'n{i}', x=x, y=y, status=0); tabs = []; k = 0; KN = ['process', 'terminal', 'decision', 'database', 'note']
        for dx, dy in ((320, 0), (-320, 0), (0, 200), (0, -200), (240, 160), (-240, 160), (60, 100), (180, 20)):
            ns, es = [], []
            for i, sa in enumerate('rlbt'):
                for j, sb in enumerate('rlbt'): q = i * 4 + j; ns += [N(2 * q, j * 1200, i * 900, KN[q % 5]), N(2 * q + 1, j * 1200 + dx, i * 900 + dy, KN[(q + 1) % 5])]; es.append(dict(id=f'e{q}', **{'from': f'n{2 * q}'}, to=f'n{2 * q + 1}', kind='arrow', label='', fromSide=sa, toSide=sb))
            tabs.append(dict(id=f't{k}', title=f't{k}', view=dict(x=0, y=0, zoom=1), nodes=ns, edges=es, groups=[])); k += 1
        a.load(dict(format='napkin', version=1, activeTabId='t0', nextSketch=9, tabs=tabs, settings=dict(grid=True, snap=True))); bad = []
        for i in range(k):
            t = a.tab(); z = {q['id']: q for q in a.js('__napkin.sizes()')}
            for r in a.js('__napkin.routes()'):
                e = next(q for q in t['edges'] if q['id'] == r['id']); p = r['pts']; D = dict(r=(1, 0), l=(-1, 0), b=(0, 1), t=(0, -1)); A, B = z[e['from']], z[e['to']]
                out = (p[1]['x'] - p[0]['x']) * D[e['fromSide']][0] + (p[1]['y'] - p[0]['y']) * D[e['fromSide']][1]; inn = (p[-2]['x'] - p[-1]['x']) * D[e['toSide']][0] + (p[-2]['y'] - p[-1]['y']) * D[e['toSide']][1]
                orth = all(abs(u['x'] - v['x']) < .5 or abs(u['y'] - v['y']) < .5 for u, v in zip(p, p[1:])); hit = any(min(u['x'], v['x']) < R['x'] + R['w'] - 2 and max(u['x'], v['x']) > R['x'] + 2 and min(u['y'], v['y']) < R['y'] + R['h'] - 2 and max(u['y'], v['y']) > R['y'] + 2 for u, v in zip(p, p[1:]) for R in (A, B))
                if out <= 0 or inn <= 0 or not orth or hit: bad.append((i, e['fromSide'], e['toSide'], out > 0, inn > 0, orth, hit))
            a.key('Alt+]')
        check('FIX-10 all 16 side pairs in 8 layouts leave and enter correctly', bad == [], bad[:6]); check('no errors 4', a.errors == [], a.errors); a.close()
done()
