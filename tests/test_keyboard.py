# G02, G03, схема A
from lib import *
import time
with sync_playwright() as pw:
    a = App(pw)
    a.type('Telegram'); a.key('Tab'); a.type('Webhook'); a.key('Tab'); a.type('CRM'); a.key('Ctrl+Enter')
    check('G02 en chain', a.labels() == ['Telegram', 'Webhook', 'CRM'] and a.links() == [('Telegram', 'Webhook'), ('Webhook', 'CRM')], a.labels())
    check('G02 startup <=1s', a.js("performance.getEntriesByType('navigation')[0].loadEventEnd") <= 1000, a.js("performance.getEntriesByType('navigation')[0].loadEventEnd"))
    a.key('Alt+n'); check('new tab', len(a.state()['tabs']) == 2 and a.tab()['title'] == 'Sketch 2')
    a.type('Їжак'); a.key('Tab'); a.type('Ґанок'); a.key('Tab'); a.type('Склад'); a.key('Ctrl+Enter')
    check('G02 ua chain', a.labels() == ['Їжак', 'Ґанок', 'Склад'], a.labels())
    a.key('Alt+n'); a.type('Ґанок'); a.key('Ctrl+Enter'); check('first char AltGr Ґ', a.labels() == ['Ґанок'], a.labels())
    # порожній Tab/Enter, Esc
    a.key('Tab'); a.key('Tab'); check('empty tab no node', a.labels() == ['Ґанок'] and not a.js('__napkin.editing()') and a.links() == [])
    a.key('Tab'); a.type('xx'); a.key('Escape'); check('esc removes new', a.labels() == ['Ґанок'] and a.js('__napkin.history().undo') == 1)
    a.key('F2'); a.key('Ctrl+a'); a.key('Backspace'); a.key('Enter'); check('empty edit reverts', a.labels() == ['Ґанок'])
    a.key('F2'); a.type('Рядок\nдва'); a.key('Ctrl+Enter'); check('multiline', a.labels() == ['Рядок\nдва'], a.labels())
    a.type('йц'); check('letters with a selection are commands, not text', len(a.labels()) == 1); a.key('Escape')
    a.key('?', code='Digit7'); check('help', a.js("document.getElementById('dlg').open")); a.key('Escape'); a.settle(); check('help closed', not a.js("document.getElementById('dlg').open"))
    a.key('Alt+n'); a.key('?'); a.settle(); a.key('Escape'); a.type('Після'); a.key('Ctrl+Enter'); check('first char right after dialog', a.labels() == ['Після'], a.labels())
    # пріоритет IME
    a.key('Alt+n'); a.cdp.send('Input.imeSetComposition', dict(text='に', selectionStart=1, selectionEnd=1)); a.cdp.send('Input.imeSetComposition', dict(text='にほ', selectionStart=2, selectionEnd=2)); a.cdp.send('Input.insertText', dict(text='日本')); a.key('Ctrl+Enter')
    check('IME first node', a.labels() == ['日本'], a.labels())
    for lay in ('en', 'ua'):  # G03 обидві розкладки
        L = (lambda c: c) if lay == 'en' else (lambda c: {'c': 'с', 's': 'і', 'g': 'п', 'z': 'я', 'd': 'в', 'n': 'т', '[': 'х', ']': 'ї', 'a': 'ф', 'f': 'а', 'y': 'н', 'v': 'м', 'x': 'ч'}[c])
        k = lambda combo: a.key('+'.join(combo.split('+')[:-1] + [L(combo.split('+')[-1])]))
        k('Alt+n'); a.type('One'); a.key('Tab'); a.type('Two'); a.key('Enter'); a.type('Three'); a.key('Ctrl+Enter')
        check(f'G03 {lay} branch', a.links() == [('One', 'Three'), ('One', 'Two')], a.links())
        k('c'); a.key('ArrowUp'); a.key('Enter'); check(f'G03 {lay} connect', ('Three', 'Two') in a.links(), a.links())
        k('c'); a.key('ArrowUp'); a.key('Enter'); check(f'G03 {lay} duplicate refused', len(a.links()) == 3)
        a.key('3'); k('s'); a.key('2'); n = a.tab()['nodes'][2]; check(f'G03 {lay} shape+status', (n['kind'], n['status']) == ('decision', 2), n)
        k('s'); a.key('Escape'); check(f'G03 {lay} status esc', a.tab()['nodes'][2]['status'] == 2)
        a.key('F2'); a.type('Renamed'); a.key('Ctrl+Enter'); check(f'G03 {lay} label', a.labels()[2] == 'Renamed')
        k('Ctrl+a'); k('g'); check(f'G03 {lay} group', len(a.tab()['groups']) == 1); k('Ctrl+z'); check(f'G03 {lay} undo', a.tab()['groups'] == []); k('Ctrl+y'); check(f'G03 {lay} redo', len(a.tab()['groups']) == 1)
        k('Ctrl+Shift+z'); before = a.tab(); k('Alt+n'); k('Alt+['); check(f'G03 {lay} tab return', a.tab() == before)
        k('Ctrl+a'); k('Ctrl+c'); k('Alt+]'); k('Ctrl+v'); check(f'G03 {lay} copy across tabs', len(a.labels()) == 3 and len(a.links()) == 3, a.labels())
        k('d'); check(f'G03 {lay} duplicate', len(a.labels()) == 6); k('Ctrl+x'); check(f'G03 {lay} cut', len(a.labels()) == 3)
    # Enter: сусід із тією самою ціллю; Shift+Tab
    a.key('Alt+n'); a.type('CRM'); a.key('Ctrl+Enter'); a.key('Shift+Tab'); a.type('Web'); a.key('Enter'); a.type('Chat'); a.key('Ctrl+Enter')
    check('shift+tab & sibling to target', a.links() == [('Chat', 'CRM'), ('Web', 'CRM')], a.links())
    x = a.tab()['nodes'][2]['x']; a.key('Shift+ArrowRight'); check('nudge 8', a.tab()['nodes'][2]['x'] == x + 8)
    a.key('Alt+n'); t = time.time(); build_a(a)
    for s, d in (('Pay', 'Notify'), ('Stock', 'Log'), ('Stock', 'Notify'), ('Tasks', 'Notify')):
        a.click(s); a.key('c'); a.click(d)
    check('A links', a.links() == A_LINKS, a.links()); a.ctxmenu('f'); a.settle(); a.shot('a.png')
    r = a.js('__napkin.sizes()'); check('A no overlap', not any(p['x'] < q['x'] + q['w'] and q['x'] < p['x'] + p['w'] and p['y'] < q['y'] + q['h'] and q['y'] < p['y'] + p['h'] for i, p in enumerate(r) for q in r[i + 1:]))
    check('no console errors', a.errors == [], a.errors); a.close()
done()
