# G07 (100 змін), G12
from lib import *
import random
N, E = 200, 300
random.seed(4); K = ['process', 'terminal', 'decision', 'database', 'note']
nodes = [dict(id=f'n{i}', kind=K[i % 5], label=f'Block {i}', x=(i % 20) * 240, y=(i // 20) * 140, status=i % 6) for i in range(N)]
seen, edges = set(), []
while len(edges) < E:
    i = random.randrange(N); j = min(N - 1, max(0, i + random.choice([1, 20, 21, -19, 2])))
    if i != j and (i, j) not in seen: seen.add((i, j)); edges.append(dict(id=f'e{len(edges)}', **{'from': f'n{i}'}, to=f'n{j}', kind='arrow', label=''))
big = dict(format='napkin', version=1, activeTabId='t1', nextSketch=3, settings=dict(grid=True, snap=True), tabs=[dict(id='t1', title='Big', view=dict(x=20, y=60, zoom=.38), nodes=nodes, edges=edges, groups=[]), dict(id='t2', title='Two', view=dict(x=0, y=0, zoom=1), nodes=[], edges=[], groups=[])])
REC = "()=>{window.__f=[];let l=performance.now();window.__on=true;const s=n=>{__f.push(n-l);l=n;if(__on)requestAnimationFrame(s)};requestAnimationFrame(s)}"
p95 = lambda v: sorted(v)[int(len(v) * .95)]
with sync_playwright() as pw:
    a = App(pw, size=(1920, 1080), headless='--headed' not in sys.argv); a.load(big); m = a.p.mouse
    for name, btn, start in (('drag', 'left', a.mid('Block 88')), ('pan', 'middle', (1000, 700))):
        m.move(*start); m.down(button=btn); a.js(REC); t0 = time.time(); i = 0
        while time.time() - t0 < 10: m.move(start[0] + (i * 2) % 300, start[1] + (i % 40) * 3); i += 1
        f = a.js('()=>{__on=false;return __f}')[2:]; m.up(button=btn); check(f'G12 {name} 10 s: p95<=33ms, no pause over 200ms', p95(f) <= 33 and max(f) <= 200, f'p50={sorted(f)[len(f) // 2]:.1f} p95={p95(f):.1f} p99={sorted(f)[int(len(f) * .99)]:.1f} max={max(f):.1f} n={len(f)}')
    a.key('Ctrl+a'); st = a.mid('Block 88'); m.move(*st); m.down(); a.js(REC)
    for i in range(90): m.move(st[0] + i * 2, st[1] + (i % 40) * 3)
    f = a.js('()=>{__on=false;return __f}')[2:]; m.up(); a.key('Ctrl+z'); print(f'INFO drag of all 200 blocks: p95={p95(f):.1f} max={max(f):.1f} n={len(f)}')
    a.key('Alt+]'); t = a.js("async()=>{const r=[];for(let i=0;i<20;i++){const s=performance.now();document.querySelectorAll('.tab')[i%2].click();await new Promise(f=>requestAnimationFrame(()=>setTimeout(f,0)));r.push(performance.now()-s)}return r}"); check('G12 at least 19 of 20 tab switches <=150ms', sum(x <= 150 for x in t) >= 19, f'max={max(t):.0f} median={sorted(t)[10]:.0f}')
    a.load(doc_b()); s0 = snap = a.tab(); keep = lambda: {k: a.tab()[k] for k in ('nodes', 'edges', 'groups')}; first = keep(); states = [first]; L = [n['label'] for n in first['nodes']]
    for i in range(100):
        if i % 5 == 0: a.key('Ctrl+a'); a.key('Shift+ArrowRight')
        elif i % 5 == 1: a.key('s'); a.key(str(1 + i // 5 % 5) if (i // 5) % 2 else '0'); 
        elif i % 5 == 2: a.key(str(1 + (i // 5) % 5))
        elif i % 5 == 3: a.key('d')
        else: a.key('Delete')
        states.append(keep())
    check('G07 100 changes', a.js('__napkin.history().undo') == 100 and all(x != y for x, y in zip(states, states[1:])), a.js('__napkin.history()')); ok = True
    for i in range(100): a.key('Ctrl+z'); ok = ok and keep() == states[99 - i]
    check('G07 100 undo', ok and keep() == first); ok = True
    for i in range(100): a.key('Ctrl+y'); ok = ok and keep() == states[i + 1]
    check('G07 100 redo', ok)
    a.load(doc_b()); r = {q['id']: q['pts'] for q in a.js('__napkin.routes()')}; e = a.tab()['edges']; check('G07 parallel edges apart', r['e4'] != r['e5'][::-1] and abs(r['e4'][0]['y'] - r['e5'][-1]['y']) >= 12 and abs(r['e7'][0]['y'] - r['e8'][-1]['y']) >= 12, (r['e4'], r['e5']))
    check('no console errors', a.errors == [], a.errors); a.close()
done()
