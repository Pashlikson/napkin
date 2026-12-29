# G04, G05, G07 (жести)
from lib import *
with sync_playwright() as pw:
    a = App(pw); m = a.p.mouse
    m.dblclick(300, 300); a.type('One'); m.click(700, 600); check('dblclick node', a.labels() == ['One'])
    x, y, w, h = a.box('One'); m.move(x + w / 2, y + h / 2); a.settle(); m.click(x + w, y + h / 2); a.type('Two'); m.click(700, 600); check('right port click', a.links() == [('One', 'Two')], a.links())
    x, y, w, h = a.box('One'); m.move(x + w / 2, y + h / 2); a.settle(); a.drag((x + w / 2, y + h), (x + 60, y + 220)); a.type('Three'); m.click(900, 600)
    check('port drag to empty', a.links() == [('One', 'Three'), ('One', 'Two')], a.links()); check('node+edge one step', a.js('__napkin.history().undo') == 3)
    x, y, w, h = a.box('Two'); m.move(x + w / 2, y + h / 2); a.settle(); a.drag((x + w / 2, y + h), a.mid('Three')); check('port drag to node', ('Two', 'Three') in a.links(), a.links())
    a.click('Three', button='right'); a.menu('Decision'); a.click('Three', button='right'); a.menu('Problem'); n = a.tab()['nodes'][2]; check('ctx shape/status', (n['kind'], n['status']) == ('decision', 1), n)
    a.click('Three', button='right'); a.menu('Edit label'); a.type('Три'); m.click(900, 600); check('ctx edit', 'Три' in a.labels())
    a.drag((60, 200), (900, 640)); check('marquee', len(a.sel()['nodes']) == 3, a.sel())
    a.p.get_by_role('button', name='Group · G').click(); check('toolbar group', len(a.tab()['groups']) == 1)
    r = a.js("(()=>{const r=document.querySelector('.frame').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()"); before = a.tab()['nodes']; u = a.js('__napkin.history().undo')
    a.drag((r[0] + r[2] - 40, r[1] + 5), (r[0] + r[2] + 60, r[1] + 45)); after = a.tab()['nodes']; ds = {(q['x'] - p['x'], q['y'] - p['y']) for p, q in zip(before, after)}
    check('group drag rigid, 1 step', len(ds) == 1 and ds != {(0, 0)} and a.js('__napkin.history().undo') == u + 1, ds)
    a.p.get_by_role('button', name='Undo').click(); check('toolbar undo', a.tab()['nodes'] == before)
    b = a.tab(); mx = a.mid('One'); a.drag(mx, (mx[0] + 90, mx[1] + 90), up=False); moved = a.js("document.querySelector('.guide')!==undefined"); a.key('Escape'); m.up(); a.settle(); check('cancelled drag', a.tab() == b and a.js('__napkin.history().undo') == u)
    # стрілка: меню, підпис, тип, перепідключення
    rt = [q for q in a.js('__napkin.routes()')]; e = next(q for q in a.tab()['edges'] if q['to'] == a.tab()['nodes'][1]['id']); v = a.tab()['view']; p = next(q for q in rt if q['id'] == e['id'])['pts']
    ex, ey = a.js("([p,v,id])=>{for(let f=.16;f<.86;f+=.02){const x=p[0].x+(p[1].x-p[0].x)*f+v.x,y=p[0].y+(p[1].y-p[0].y)*f+v.y+44;const e=document.elementFromPoint(x,y).closest('[data-e]');if(e&&e.dataset.e===id)return [x,y]}}", [p, v, e['id']])
    m.click(ex, ey, button='right'); a.menu('Dashed'); m.click(ex, ey, button='right'); a.menu('Reverse'); q = next(z for z in a.tab()['edges'] if z['id'] == e['id']); check('edge dashed+reverse', q['kind'] == 'dashed' and q['from'] == e['to'], q)
    m.dblclick(ex, ey); a.type('sync'); m.click(900, 600); check('edge label', any(z['label'] == 'sync' for z in a.tab()['edges']))
    m.click(ex, ey); a.settle(); end = a.js("(()=>{const r=document.querySelector('.eh[data-end=to]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()"); a.drag(end, a.mid('Три')); check('reconnect end', any(z['label'] == 'sync' and z['to'] == n['id'] for z in a.tab()['edges']), a.links())
    # ПКМ у чотирьох кутах
    for size in ((1280, 720), (1920, 1080)):
        a.p.set_viewport_size(dict(width=size[0], height=size[1])); ok = True
        for cx, cy in ((3, 48), (size[0] - 3, 48), (3, size[1] - 3), (size[0] - 3, size[1] - 3)):
            m.click(cx, cy, button='right'); r = a.js("(()=>{const r=document.querySelector('.menu').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]})()"); ok = ok and r[0] >= 0 and r[1] >= 0 and r[2] <= size[0] and r[3] <= size[1]; a.key('Escape')
        check(f'menus in corners {size}', ok)
    m.click(900, 600, button='right'); a.menu('Database'); a.type('DB'); m.click(1200, 900); check('ctx add database', a.tab()['nodes'][-1]['kind'] == 'database')
    # панорама і зум
    v = a.tab()['view']; m.move(1200, 800); m.down(button='middle'); m.move(1100, 700, steps=4); a.settle(); m.up(button='middle'); w = a.tab()['view']; check('middle pan', (w['x'] - v['x'], w['y'] - v['y']) == (-100, -100), w)
    wx = (500 - w['x']) / w['zoom']; m.move(500, 500); m.wheel(0, -120); a.settle(); z = a.tab()['view']; check('wheel zoom at cursor', z['zoom'] > 1 and abs((500 - z['x']) / z['zoom'] - wx) < .1, z)
    # G05 вкладки
    a.click('DB'); s0 = (a.tab(), a.sel(), a.js('__napkin.history()')); a.p.locator('#newTab').click(); check('G05 new tab 100%', a.tab()['view'] == dict(x=0, y=0, zoom=1) and a.tab()['title'] == 'Sketch 2')
    a.type('draft'); a.p.locator('.tab').nth(0).click(); check('G05 exact return', (a.tab(), a.sel(), a.js('__napkin.history()')) == s0)
    a.p.locator('.tab').nth(1).click(); check('G05 typed text committed', a.labels() == ['draft'] and a.js('__napkin.history().undo') == 1)
    a.key('Tab'); a.p.locator('.tab').nth(0).click(); a.p.locator('.tab').nth(1).click(); check('G05 empty draft dropped', a.labels() == ['draft'] and a.links() == [])
    a.p.locator('.tab').nth(1).dblclick(); a.p.locator('.tab input').fill('  AS IS  '); a.p.keyboard.press('Enter'); check('G05 rename trim', a.tab()['title'] == 'AS IS')
    a.p.locator('.tab').nth(1).dblclick(); a.p.locator('.tab input').fill('   '); a.p.keyboard.press('Enter'); check('G05 empty rename ignored', a.tab()['title'] == 'AS IS')
    a.p.locator('.tab').nth(1).dblclick(); a.p.locator('.tab input').fill('zzz'); a.p.keyboard.press('Escape'); check('G05 rename esc', a.tab()['title'] == 'AS IS')
    a.p.locator('.tab').nth(0).click(button='right'); a.menu('Duplicate'); d = a.state(); ids = [q['id'] for t in d['tabs'] for q in t['nodes'] + t['edges'] + t['groups']]
    check('G05 duplicate', d['tabs'][1]['title'] == 'Sketch 1 copy' and d['activeTabId'] == d['tabs'][1]['id'] and len(ids) == len(set(ids)) and a.js('__napkin.history().undo') == 0 and len(d['tabs'][1]['edges']) == len(d['tabs'][0]['edges']))
    a.p.locator('.tab').nth(1).locator('.x').click(); check('G05 confirm focus Cancel', a.js('document.activeElement.textContent') == 'Cancel'); a.p.get_by_role('button', name='Cancel').click(); check('G05 cancel keeps', len(a.state()['tabs']) == 3)
    for i in range(3): a.p.locator('.tab').nth(0).click(button='middle'); a.p.get_by_role('button', name='Close tab').last.click(); a.settle()
    d = a.state(); check('G05 last close gives clean', len(d['tabs']) == 1 and d['tabs'][0]['nodes'] == [] and d['tabs'][0]['title'] == 'Sketch 3', d['tabs'])
    check('no console errors', a.errors == [], a.errors); a.close()
done()
