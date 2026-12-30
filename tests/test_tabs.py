# FIX-02, FIX-04, FIX-05, G05: вкладки
from lib import *
def tabs(a): return a.p.locator('.tab')
def centre(l): r = l.bounding_box(); return r['x'] + r['width'] / 2, r['y'] + r['height'] / 2
def hist(a): return a.js('__napkin.history()')
def rename(a, i, v): tabs(a).nth(i).dblclick(); a.p.locator('.tab input').fill(v); a.p.locator('.tab input').press('Enter')
def close(a, i, confirm=True):
    tabs(a).nth(i).locator('.x').click()
    if confirm: a.p.get_by_role('button', name='Close tab').last.click(); a.p.wait_for_timeout(30)
def ime(a, text): a.cdp.send('Input.imeSetComposition', dict(text=text, selectionStart=len(text), selectionEnd=len(text)))
with sync_playwright() as pw:
    @case('FIX-02 while typing')
    def _():
        a = App(pw); a.type('CRM'); a.key('Alt+n'); check('FIX-02 Alt+N while typing a block', len(a.state()['tabs']) == 2 and a.labels() == [] and a.state()['tabs'][0]['nodes'][0]['label'] == 'CRM')
        a.type('Two'); a.key('Alt+['); check('FIX-02 Alt+[ while typing: committed exactly once', a.labels() == ['CRM'] and hist(a)['undo'] == 1 and [len(t['nodes']) for t in a.state()['tabs']] == [1, 1])
        a.key('Tab'); a.key('Alt+]'); check('FIX-02 empty draft and its arrow removed', a.labels() == ['Two'] and a.state()['tabs'][0]['edges'] == [] and len(a.state()['tabs'][0]['nodes']) == 1)
        a.key('Alt+['); check('FIX-02 dropped draft adds no undo step', hist(a)['undo'] == 1); a.click('CRM'); a.key('F2'); a.key('Ctrl+a'); a.key('Backspace'); a.key('Alt+]'); a.key('Alt+['); check('FIX-02 emptied existing label is restored', a.labels() == ['CRM'] and hist(a)['undo'] == 1)
        a.click('CRM'); a.key('Tab'); a.type('B'); a.key('Ctrl+Enter'); a.key('a'); check('A selects an arrow of the block', len(a.sel()['edges']) == 1); a.key('F2'); a.type('sync'); a.key('Alt+n'); a.key('Alt+['); check('FIX-02 arrow label committed', a.tab()['edges'][0]['label'] == 'sync' and len(a.sel()['edges']) == 1)
        a.key('F2'); a.key('Ctrl+a'); a.key('Backspace'); a.key('Alt+n'); a.key('Alt+['); check('FIX-02 arrow label can be cleared', a.tab()['edges'][0]['label'] == '')
        a.key('Ctrl+a'); a.key('g'); a.key('F2'); a.type('Pay'); a.key('Alt+n'); a.key('Alt+['); check('FIX-02 group name committed', a.tab()['groups'][0]['label'] == 'Pay')
        n = len(a.state()['tabs']); tabs(a).nth(0).dblclick(); a.p.locator('.tab input').fill('AS IS'); a.key('Alt+n'); check('FIX-02 tab name committed on Alt+N', a.titles()[0] == 'AS IS' and len(a.titles()) == n + 1)
        tabs(a).nth(0).dblclick(); a.p.locator('.tab input').fill('AS IS 2'); a.key('Alt+]'); check('FIX-02 tab name committed on Alt+]', a.titles()[0] == 'AS IS 2' and a.p.locator('.tab input').count() == 0)
        a.key('х', code='KeyX') if False else None
        n = len(a.titles()); a.key('Alt+n', repeat=True); check('FIX-02 held Alt+N does not multiply tabs', len(a.titles()) == n); a.key('Alt+т', code='KeyN'); check('FIX-02 Ukrainian layout', len(a.titles()) == n + 1); check('no errors 1', a.errors == [], a.errors); a.close()
    @case('FIX-02 state on return')
    def _():
        a = App(pw); a.type('Один'); a.key('Tab'); a.type('Два'); a.key('Ctrl+Enter'); a.key('+', code='Equal'); a.p.mouse.move(300, 600); a.p.mouse.down(button='middle'); a.p.mouse.move(340, 560, steps=3); a.p.mouse.up(button='middle'); a.settle(); s0 = (a.tab(), a.sel(), hist(a))
        a.key('Alt+n'); a.type('x'); a.key('Alt+['); check('FIX-02 zoom, pan, selection and undo depth return', (a.tab(), a.sel(), hist(a)) == s0); a.key('Ctrl+z'); check('FIX-02 undo is local to the tab', a.labels() == ['Один'] and len(a.state()['tabs'][1]['nodes']) == 1); a.key('Ctrl+y')
        a.key('F2'); a.type('abc'); a.key('Ctrl+z'); check('FIX-02 Ctrl+Z while typing edits text', a.js('__napkin.editing()') and len(a.labels()) == 2); a.key('Escape')
        a.key('F2'); a.type('Ґ'); a.key('Ctrl+Enter'); check('FIX-02 AltGr types a letter', 'Ґ' in a.labels(), a.labels()); n = len(a.titles())
        m = a.mid('Один'); a.drag(m, (m[0] + 70, m[1] + 70), up=False); a.key('Escape'); a.p.mouse.up(); a.key('Alt+n'); a.key('Alt+['); check('FIX-02 after a cancelled drag', len(a.titles()) == n + 1 and a.state()['tabs'][0]['nodes'][0] == s0[0]['nodes'][0])
        a.close()
    @case('FIX-02 IME')
    def _():
        a = App(pw); ime(a, 'に'); ime(a, 'にほ'); a.p.locator('#newTab').click(); a.settle(); d = a.state(); check('FIX-02 composition is finished in its own tab', [n['label'] for n in d['tabs'][0]['nodes']] == ['にほ'] and d['tabs'][1]['nodes'] == [], [[n['label'] for n in t['nodes']] for t in d['tabs']])
        a.type('Після'); a.key('Ctrl+Enter'); check('FIX-02 typing works after composition', a.labels() == ['Після'])
        ime(a, 'か'); a.cdp.send('Input.dispatchKeyEvent', dict(type='rawKeyDown', key='Process', code='KeyN', windowsVirtualKeyCode=229, modifiers=1)); check('FIX-02 keys inside a composition are not commands', len(a.titles()) == 2); a.close()
    @case('FIX-04 reopen')
    def _():
        a = App(pw); a.load(doc_b()); a.click('end'); a.key('d'); a.key('Delete'); a.click('end'); a.key('4'); s0 = (a.tab(), a.sel(), hist(a)); tabs(a).nth(0).locator('.x').click(); check('FIX-04 closing asks, Cancel focused', a.js('document.activeElement.textContent') == 'Cancel'); a.p.get_by_role('button', name='Close tab').last.click(); a.settle()
        check('FIX-04 closed tab is not saved', 'Кава' not in json.dumps(a.state(), ensure_ascii=False)); a.p.wait_for_timeout(450); check('FIX-04 closed tab is not in storage', 'Кава' not in a.js("localStorage.getItem('napkin_v1_state')"))
        a.p.locator('#fileBtn').click()
        with a.p.expect_download() as dl: a.menu('Save all tabs')
        check('FIX-04 closed tab is not in a backup', 'Кава' not in pathlib.Path(dl.value.path()).read_text('utf-8'))
        a.p.locator('#tabMenu').click(); a.menu('Reopen closed tab'); check('FIX-04 reopen: place, graph, group, view, selection, undo', (a.tab(), a.sel(), hist(a)) == s0 and a.state()['tabs'][0]['id'] == s0[0]['id']); a.key('Ctrl+z'); check('FIX-04 undo works after reopening', a.tab() != s0[0] and hist(a)['undo'] == s0[2]['undo'] - 1); a.key('Ctrl+y'); check('FIX-04 redo too', a.tab()['nodes'] == s0[0]['nodes'])
        a.p.locator('#tabMenu').click(); check('FIX-04 nothing left to reopen', a.p.locator('.menu .mi', has_text='Reopen closed tab').is_disabled()); a.key('Escape')
        close(a, 1); close(a, 0); check('FIX-04 last close leaves a clean sketch', len(a.titles()) == 1 and a.labels() == []); a.key('Alt+m'); a.menu('Reopen'); check('FIX-04 reopened next to the clean one', len(a.titles()) == 2 and len(a.labels()) == 10); check('no errors 2', a.errors == [], a.errors); a.close()
        a = App(pw); a.type('Real'); a.key('Ctrl+Enter'); a.key('Alt+n'); close(a, 0)
        for _ in range(10): a.key('Alt+n'); close(a, 0, False)
        a.key('Alt+m'); a.menu('Reopen'); check('FIX-04 empty tabs do not push out a real one', a.labels() == ['Real'], a.labels()); a.close()
    @case('G05 thirty tabs')
    def _():
        a = App(pw); t0 = doc_b()['tabs'][0]; d = doc_b(); d['tabs'] = [dict(json.loads(json.dumps(t0)), id=f't{i}', title='Однакова назва' if i % 3 else f'Дуже довга назва вкладки номер {i} — інтеграція з CRM 🚀 ' + 'я' * 20) for i in range(30)]
        for i, t in enumerate(d['tabs']): t['nodes'][0]['label'] = f'mark{i}'
        d['activeTabId'] = 't0'; d['nextSketch'] = 31; a.load(d); ok = all(a.p.locator(q).bounding_box()['x'] + a.p.locator(q).bounding_box()['width'] <= 1280 for q in ('#newTab', '#tabMenu', '#exportBtn')); check('G05 with 30 tabs +, tab menu and Export stay reachable', ok and tabs(a).count() == 30); a.shot('tabs-30.png')
        a.click('end'); a.key('d'); a.key('Alt+]'); a.click('end'); before = a.state(); times = a.js("""async()=>{const r=[],T=[...document.querySelectorAll('.tab')];for(let i=0;i<200;i++){const s=performance.now();T[(i*7)%30].click();await new Promise(f=>requestAnimationFrame(()=>setTimeout(f,0)));r.push(performance.now()-s)}T[1].click();return r}"""); times.sort()
        check('G05 200 switches change nothing', a.state() == before and len(a.sel()['nodes']) == 1, f'p95 {times[189]:.0f} ms'); a.key('Alt+['); check('G05 history belongs to its tab', hist(a) == dict(undo=1, redo=0)); a.key('Ctrl+z'); check('G05 undo stays inside the tab', a.state()['tabs'][1:] == before['tabs'][1:])
        tabs(a).nth(0).click(button='right'); a.menu('Duplicate'); s = a.state(); ids = [q['id'] for t in s['tabs'][:2] for q in t['nodes'] + t['edges'] + t['groups']]; check('G05 duplicate keeps the group, new ids', len(s['tabs'][1]['groups']) == 1 and len(ids) == len(set(ids)))
        order = [t['id'] for t in s['tabs']]; tabs(a).nth(1).click(button='right'); a.menu('Move right'); order[1], order[2] = order[2], order[1]; check('G05 move right', [t['id'] for t in a.state()['tabs']] == order)
        a.saved(); a.p.reload(); a.settle(); check('G05 order and active tab survive reload', [t['id'] for t in a.state()['tabs']] == order and a.state()['activeTabId'] == s['activeTabId'])
        gone = []
        for _ in range(12): gone.append(a.state()['tabs'][3]['nodes'][0]['label']); close(a, 3)
        back = []
        for _ in range(10): a.p.locator('#tabMenu').click(); a.menu('Reopen closed tab'); back.append(a.labels()[0])
        a.p.locator('#tabMenu').click(); off = a.p.locator('.menu .mi', has_text='Reopen closed tab').is_disabled(); a.key('Escape'); check('G05 close 12, last 10 come back in LIFO order', back == gone[::-1][:10] and off and len(a.titles()) == 29, back); check('no errors 3', a.errors == [], a.errors); a.close()
    @case('FIX-05 drag')
    def _():
        a = App(pw); [a.key('Alt+n') for _ in range(3)]; [rename(a, i, n) for i, n in enumerate('ABCD')]; m = a.p.mouse; T = lambda: a.titles(); tabs(a).nth(1).click(); act = a.state()['activeTabId']
        x, y = centre(tabs(a).nth(0)); m.move(x, y); m.down(); m.move(x + 3, y); check('FIX-05 3 px is still a click', a.p.locator('.tab.drag').count() == 0); m.up(); check('FIX-05 click switches', a.state()['activeTabId'] != act); tabs(a).nth(1).click()
        ex = centre(tabs(a).nth(2))[0] + 30; m.move(x, y); m.down(); m.move(ex, y, steps=8); a.settle(); check('FIX-05 insertion mark', a.p.locator('#dropMark').is_visible() and a.p.locator('.tab.drag').count() == 1); a.shot('tabs-drag.png'); m.up(); a.settle(); check('FIX-05 dropped in place, active tab unchanged', T() == list('BCAD') and a.state()['activeTabId'] == act and a.p.locator('#dropMark').count() == 0, T())
        x, y = centre(tabs(a).nth(3)); m.move(x, y); m.down(); m.move(200, y, steps=8); a.key('Escape'); a.p.wait_for_timeout(200); m.up(); a.settle(); check('FIX-05 Esc cancels', T() == list('BCAD') and a.state()['activeTabId'] == act); m.move(x, y); m.down(); m.move(200, y, steps=8); a.js("window.dispatchEvent(new PointerEvent('pointercancel'))"); m.up(); a.settle(); check('FIX-05 pointercancel cancels', T() == list('BCAD'))
        tabs(a).nth(0).dblclick(); check('FIX-05 double-click still renames', a.p.locator('.tab input').count() == 1); a.key('Escape'); a.p.locator('.tab input').press('Escape') if a.p.locator('.tab input').count() else None
        tabs(a).nth(3).click(button='middle'); check('FIX-05 middle click still closes', T() == list('BCA')); tabs(a).nth(2).locator('.x').click(); check('FIX-05 cross still closes', T() == list('BC'))
        [a.key('Alt+n') for _ in range(18)]; tabs(a).nth(19).click(); x, y = centre(tabs(a).nth(19)); L = a.p.locator('#tabs').bounding_box(); m.move(x, y); m.down(); m.move(L['x'] + 8, y, steps=6)
        for _ in range(100):  # прокручування йде покадрово: чекаємо на край, а не фіксований час
            if a.p.locator('#tabs').evaluate('e=>e.scrollLeft') == 0: break
            a.p.wait_for_timeout(100)
        m.up(); a.settle(); check('FIX-05 edge scrolling reaches the first place', a.state()['activeTabId'] == a.state()['tabs'][0]['id'], a.p.locator('#tabs').evaluate('e=>e.scrollLeft')); a.saved(); o = T(); a.p.reload(); a.settle(); check('FIX-05 order after reload', T() == o); check('no errors 4', a.errors == [], a.errors); a.close()
    @case('FIX-05 keyboard')
    def _():
        a = App(pw); a.key('Alt+n'); a.key('Alt+n'); [rename(a, i, n) for i, n in enumerate(('Перша', 'Друга', 'Друга'))]; cur = lambda: a.state()['tabs'].index(a.tab()); A = lambda: a.js('document.activeElement.textContent')
        a.key('Alt+m'); check('FIX-05 Alt+M lists every tab', a.p.locator('.menu .mi').count() >= 10 and a.p.locator('.menu').text_content().count('Друга') == 2); a.key('End'); check('FIX-05 End goes to the last tab', '#3' in A()); a.key('ArrowUp'); check('FIX-05 arrows', '#2' in A()); a.key('Enter') if False else a.p.keyboard.press('Enter'); check('FIX-05 Enter switches', cur() == 1)
        a.key('Alt+m'); a.key('Home'); check('FIX-05 Home', A().startswith('Rename')); a.key('Escape'); check('FIX-05 Esc returns focus to the canvas', a.p.locator('.menu').count() == 0 and a.js('document.activeElement.id') == 'ed')
        a.key('Alt+m'); a.key('Home'); [a.key('ArrowDown') for _ in range(2)]; a.p.keyboard.press('Enter'); check('FIX-05 Move left from the keyboard', cur() == 0); a.key('Alt+m'); check('FIX-05 first tab cannot move left', a.p.locator('.menu .mi', has_text='Move left').is_disabled()); a.key('Escape')
        a.key('Shift+F10'); a.key('t'); check('FIX-05 Shift+F10, T opens tabs', 'All tabs' in a.p.locator('.menu').text_content()); a.key('Escape'); a.type('Блок'); a.key('Alt+ь', code='KeyM'); check('FIX-05 Alt+M while typing', a.labels() == ['Блок'] and a.p.locator('.menu').count() == 1); a.key('Escape')
        a.key('Shift+F10'); a.key('t'); check('FIX-05 Tabs from a block menu', 'All tabs' in a.p.locator('.menu').text_content()); a.key('Escape')
        tabs(a).nth(0).focus(); a.key('ArrowRight'); check('FIX-05 arrow moves focus along the tab strip', a.js("[...document.querySelectorAll('.tab')].indexOf(document.activeElement)") == 1); a.key('End'); check('FIX-05 End on the strip', a.js("[...document.querySelectorAll('.tab')].indexOf(document.activeElement)") == 2)
        a.key('Shift+F10'); check('FIX-05 Shift+F10 on a tab', A() is not None and a.p.locator('.menu .mi', has_text='Rename').count() == 1); a.key('Escape'); check('FIX-05 Esc returns focus to that tab', a.js("[...document.querySelectorAll('.tab')].indexOf(document.activeElement)") == 2); a.p.keyboard.press('Enter'); check('FIX-05 Enter on the strip', cur() == 2)
        for size in ((1280, 720), (1920, 1080)):
            a.p.set_viewport_size(dict(width=size[0], height=size[1])); a.p.locator('#tabMenu').click(); r = a.p.locator('.menu').bounding_box(); a.key('Escape'); check(f'FIX-05 tab menu fits {size[0]}', r['x'] >= 0 and r['y'] + r['height'] <= size[1])
        check('no errors 5', a.errors == [], a.errors); a.close()
done()
