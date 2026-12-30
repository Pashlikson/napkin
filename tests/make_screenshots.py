"""Скриншоти для README: python tests/make_screenshots.py [папка] (типово docs/screenshots)"""
from lib import *
N = lambda i, k, l, x, y, st=0: dict(id=f'n{i}', kind=k, label=l, x=x, y=y, status=st)
E = lambda i, a, b, l='', k='arrow': dict(id=f'e{i}', **{'from': f'n{a}'}, to=f'n{b}', kind=k, label=l)
nodes = [N(1, 'terminal', 'Web shop', 0, 0), N(2, 'terminal', 'Telegram bot', 0, 160, 4), N(3, 'process', 'Order webhook', 240, 80, 5), N(4, 'decision', 'Order valid?', 480, 66, 0),
         N(5, 'process', 'Take payment', 740, 80, 4), N(6, 'database', 'CRM', 980, 72, 0), N(7, 'database', 'Stock', 980, 212, 1), N(8, 'terminal', 'Notify customer', 980, -88, 2),
         N(9, 'process', 'Ask manager', 240, 260, 3), N(10, 'note', 'Stock syncs nightly:\nrisk of overselling', 740, 330, 1)]
edges = [E(1, 1, 3), E(2, 2, 3), E(3, 3, 4), E(4, 4, 5, 'yes'), E(5, 5, 6, 'paid'), E(6, 6, 7, 'reserve', 'both'), E(7, 6, 8, 'status'), E(8, 4, 9, 'no'), E(9, 9, 3, 'fixed', 'dashed'), E(10, 7, 10, '', 'dashed')]
tab = lambda i, title, ns=(), es=(), gs=(): dict(id=i, title=title, view=dict(x=0, y=0, zoom=1), nodes=list(ns), edges=list(es), groups=list(gs))
DOC = dict(format='napkin', version=1, activeTabId='t1', nextSketch=4, settings=dict(grid=True, snap=True),
           tabs=[tab('t1', 'Orders AS IS', nodes, edges, [dict(id='g1', label='Fulfilment', members=['n5', 'n6', 'n7'])]), tab('t2', 'Orders TO BE'), tab('t3', 'Questions')])
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'docs' / 'screenshots'; out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    a = App(pw, scale=2); a.load(DOC); a.ctxmenu('f'); a.p.mouse.move(640, 60)
    snap = lambda name: (a.p.wait_for_timeout(600), a.p.screenshot(path=str(out / name)))
    snap('hero.png'); a.click('Stock', button='right'); snap('context-menu.png'); a.key('Escape')
    a.key('e'); a.key('ArrowDown'); a.key('ArrowDown'); a.key('ArrowDown'); a.key('ArrowDown'); snap('export-menu.png'); a.key('Escape'); a.key('Escape')
    a.click('Telegram bot'); a.key('Enter'); a.type('Marketplace'); snap('typing.png'); a.key('Escape')
    for t in ('Returns', 'Warehouse', 'Support', 'Billing'): a.key('Alt+n'); a.key('Alt+m'); a.key('Home'); a.p.keyboard.press('Enter'); a.p.keyboard.insert_text(t); a.p.keyboard.press('Enter')
    a.key('Alt+['); a.key('Alt+['); a.key('Alt+['); a.key('Alt+['); a.key('Alt+m'); snap('tabs.png'); a.key('Escape'); check('no errors', a.errors == [], a.errors); a.close()
done()
