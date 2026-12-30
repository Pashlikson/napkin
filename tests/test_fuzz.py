"""G07: 5 фіксованих seed по 300 випадкових дій. python tests/test_fuzz.py [seed ...]"""
from lib import *
import random
SEEDS = [int(x) for x in sys.argv[1:]] or [11, 22, 33, 44, 55]
def invariants(d):
    e = []; ids = [t['id'] for t in d['tabs']]
    if len(ids) != len(set(ids)): e.append('tab ids')
    if d['activeTabId'] not in ids: e.append('active tab')
    for t in d['tabs']:
        al = [q['id'] for q in t['nodes'] + t['edges'] + t['groups']]; ns = {n['id'] for n in t['nodes']}; mem = [m for g in t['groups'] for m in g['members']]
        if len(al) != len(set(al)): e.append('ids')
        if any(x['from'] not in ns or x['to'] not in ns or x['from'] == x['to'] for x in t['edges']): e.append('edge ends')
        if any(m not in ns for m in mem) or len(mem) != len(set(mem)) or any(len(g['members']) < 2 for g in t['groups']): e.append('groups')
        if any(not isinstance(n[k], (int, float)) or abs(n[k]) > 1e7 for n in t['nodes'] for k in 'xy') or not .2 <= t['view']['zoom'] <= 4: e.append('geometry')
        if any(not n['label'].strip() for n in t['nodes']): e.append('empty label')
        k = [(x['from'], x['to'], x['kind'], x['label']) for x in t['edges']]; k += [(x['to'], x['from'], 'both', x['label']) for x in t['edges'] if x['kind'] == 'both']
        if len(k) != len(set(k)): e.append('duplicate arrows')
    return e
def run(pw, seed):
    R = random.Random(seed); a = App(pw); m = a.p.mouse; log = []; word = lambda: R.choice(['CRM', 'Їжак', 'end', 'x\ny', 'A|B', '42', 'Fit']) + str(R.randrange(99)); K = a.key
    def node():
        q = a.js("()=>[...document.querySelectorAll('.node .shape')].map(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}).filter(p=>p[0]>20&&p[0]<1260&&p[1]>70&&p[1]<620)"); return R.choice(q) if q else (640, 380)
    def pick(): m.click(*node())
    def drag(): p = node(); a.drag(p, (R.randrange(80, 1200), R.randrange(80, 600)), steps=2)
    def link():
        p = node(); m.move(*p); a.p.wait_for_timeout(25); q = a.js("()=>[...document.querySelectorAll('.ph')].map(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})")
        if q: a.drag(R.choice(q), node() if R.random() < .7 else (R.randrange(80, 1200), R.randrange(80, 600)), steps=2); K('Ctrl+Enter') if a.js('__napkin.editing()') and R.random() < .3 else (a.type('L'), K('Ctrl+Enter')) if a.js('__napkin.editing()') else None
    ACT = dict(type=lambda: (K('Escape'), a.type(word()), K('Ctrl+Enter')), next=lambda: (pick(), K('Tab'), a.type(word()), K('Ctrl+Enter')), sib=lambda: (pick(), K('Enter'), a.type(word()), K(R.choice(['Ctrl+Enter', 'Escape', 'Alt+n']))), midtab=lambda: (K('Escape'), a.type('mid'), K(R.choice(['Alt+[', 'Alt+]']))),
               pick=pick, all=lambda: K('Ctrl+a'), drag=drag, link=link, dup=lambda: (pick(), K('d')), dele=lambda: (pick(), K('Delete')) if R.random() < .5 else (K('Ctrl+a'), K('Delete')) if R.random() < .1 else None, group=lambda: (K('Ctrl+a'), K('g')), ungroup=lambda: K('Shift+g'), kind=lambda: (pick(), K(str(R.randrange(1, 6)))), status=lambda: (pick(), K('s'), K(str(R.randrange(6)))),
               edge=lambda: (pick(), K('a'), K(R.choice('rlrl')), K('Escape')), side=lambda: (pick(), K('a'), K('Shift+F10'), a.js("i=>{const b=[...document.querySelectorAll('.menu button')].filter(q=>/side:/.test(q.title));if(b.length)b[i%b.length].click()}", R.randrange(10)), K('Escape')), undo=lambda: [K('Ctrl+z') for _ in range(R.randrange(1, 5))], redo=lambda: [K('Ctrl+y') for _ in range(R.randrange(1, 4))],
               copy=lambda: (pick(), K('Ctrl+c'), K('Ctrl+v')), nudge=lambda: (pick(), K('Shift+ArrowDown')), tab=lambda: K('Alt+n') if len(a.titles()) < 6 else K('Alt+]'), swap=lambda: K('Alt+['), close=lambda: (a.p.locator('.tab').first.locator('.x').click(), a.p.wait_for_timeout(20), a.js("()=>{const b=document.querySelector('#dlg .danger');if(b)b.click()}")), reopen=lambda: (K('Alt+m'), a.js("()=>{const b=[...document.querySelectorAll('.menu button')].find(q=>q.textContent.startsWith('Reopen'));b.disabled||b.click()}"), K('Escape')), fit=lambda: a.ctxmenu('f'))
    names = list(ACT) + ['type', 'next', 'link'] * 3 + ['sib', 'edge', 'side', 'drag']; bad = None; top = [0, 0]
    for i in range(300):
        n = R.choice(names); log.append(n)
        try: ACT[n](); e = invariants(a.state()) + a.errors
        except Exception as x: e = [f'{type(x).__name__}: {str(x)[:120]}']
        if e: bad = (i, n, e); break
        t = a.tab(); top = [max(top[0], len(t['nodes'])), max(top[1], len(t['edges']))]
    if bad: (OUT / f'fuzz-{seed}.json').write_text(json.dumps(dict(seed=seed, failed_at=bad[0], problem=bad[2], tail=log[-12:], state=a.state()), ensure_ascii=False, indent=1), 'utf-8')
    check(f'G07 fuzz seed {seed}: 300 actions keep every invariant', bad is None, bad or f"{len(a.titles())} tabs, up to {top[0]} blocks and {top[1]} arrows")
    if not bad: K('Escape'); a.p.wait_for_timeout(500); s = a.state(); a.p.reload(); a.settle(); check(f'G07 fuzz seed {seed}: state survives reload', a.state() == s)
    a.close()
with sync_playwright() as pw:
    for sd in SEEDS: run(pw, sd)
done()
