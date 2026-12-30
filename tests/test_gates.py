# G01, G04, G09, G10: автономність, повна робота мишею, межі PNG, ізоляція вкладок
from lib import *
import shutil, re
folder = pathlib.Path(tempfile.mkdtemp()) / 'Мої схеми 2026'; folder.mkdir(); shutil.copy(APP, folder / 'index.html')
def export(a, item):
    a.p.locator('#exportBtn').click()
    with a.p.expect_download() as dl: a.menu(item)
    return dl.value.suggested_filename, pathlib.Path(dl.value.path()).read_bytes()
SECRET = b'OTHER_TAB_SECRET'
with sync_playwright() as pw:
    for name, url in (('file', (folder / 'index.html').as_uri()), ('http', serve(folder) + '/index.html')):
        @case(f'G01 {name}')
        def _():
            a = App(pw, url=url); a.ctx.set_offline(True); a.type('Їжак'); a.key('Tab'); a.type('CRM'); a.key('Ctrl+Enter'); got = [export(a, x)[0] for x in ('SVG', 'PNG', 'Mermaid (.mmd)')]
            ext = [r for r in a.requests if not r.startswith(('blob:', 'data:'))]; check(f'G01 {name}: only index.html, edits and exports offline', got == ['Sketch 1.svg', 'Sketch 1.png', 'Sketch 1.mmd'] and ext == [a.url] and a.errors == [], (got, ext, a.errors)); a.close()
    @case('G04 mouse only')
    def _():
        a = App(pw, size=(1400, 760)); m = a.p.mouse; off = (1300, 640); xy = dict(Web=(120, 160), Chat=(120, 280), Shop=(120, 400), CRM=(380, 280), Pay=(640, 160), Stock=(640, 280), Tasks=(640, 400), Log=(900, 180), Notify=(900, 320), Owner=(1160, 320))
        for l, p in xy.items(): m.dblclick(*p); a.type(l); m.click(*off)
        for s, d in A_LINKS: x, y, w, h = a.box(s); m.move(x + w / 2, y + h / 2); a.settle(); a.drag((x + w, y + h / 2), a.mid(d))
        check('G04 scheme A with the mouse only', a.links() == A_LINKS and len(a.labels()) == 10, a.links()); x, y, w, h = a.box('Owner'); m.move(x + w / 2, y + h / 2); a.settle(); a.drag((x + w / 2, y + h), (x + w / 2, y + h + 140)); a.type('New'); m.click(*off); check('G04 port dragged into empty space', ('Owner', 'New') in a.links())
        a.p.locator('.tab').first.click(button='right'); a.menu('Rename'); a.p.keyboard.insert_text('Мишею'); m.click(*off); a.p.locator('.tab').first.click(button='right'); a.menu('Duplicate'); a.p.locator('.tab').nth(1).click(button='right'); a.menu('Move left'); check('G04 tab menu by mouse', a.titles() == ['Мишею copy', 'Мишею']); a.p.locator('.tab').first.click(button='right'); a.p.locator('.menu').get_by_role('menuitem', name='Close', exact=True).click(); a.p.get_by_role('button', name='Close tab').last.click(); a.p.locator('#tabMenu').click(); a.menu('Reopen'); check('G04 reopen by mouse', a.titles() == ['Мишею copy', 'Мишею'])
        got = [export(a, x)[0] for x in ('SVG', 'PNG', 'Mermaid (.mmd)')]; check('G04 exports by mouse', got == ['Мишею copy.svg', 'Мишею copy.png', 'Мишею copy.mmd'], got); check('no errors 1', a.errors == [], a.errors); a.close()
    @case('G09 PNG limits')
    def _():
        a = App(pw)
        for name, x, y in (('wide', 9000, 0), ('square', 7000, 7000)):
            d = doc_b(); d['tabs'][0]['nodes'][9].update(x=x, y=y); a.load(d); f, b = export(a, 'PNG'); w, h = int.from_bytes(b[16:20], 'big'), int.from_bytes(b[20:24], 'big'); s = export(a, 'SVG')[1].decode(); vw, vh = map(float, re.search(r'viewBox="\S+ \S+ (\S+) (\S+)"', s).groups())
            ok = a.p.evaluate("async u=>{const i=new Image();i.src=u;await i.decode();return i.naturalWidth}", 'data:image/png;base64,' + __import__('base64').b64encode(b).decode()) == w
            check(f'G09 {name}: within 8192 px and 32 MP, proportions kept, decodes', max(w, h) <= 8192 and w * h <= 32e6 and abs(w / h - vw / vh) / (vw / vh) < .01 and ok, (w, h, vw, vh)); check(f'G09 {name}: user is told about the smaller scale', 'instead of 2' in a.p.locator('#toast').text_content())
        a.close()
    @case('G10 isolation')
    def _():
        a = App(pw); a.load(doc_b()); a.js("()=>{window.__clip=[];navigator.clipboard.writeText=t=>{__clip.push(t);return Promise.resolve()}}"); got = [export(a, x)[1] for x in ('SVG', 'Mermaid (.mmd)')]; a.p.locator('#fileBtn').click()
        with a.p.expect_download() as dl: a.menu('Save diagram')
        got.append(pathlib.Path(dl.value.path()).read_bytes()); a.key('e'); a.key('c'); 
        a.ctxmenu('e', 'c'); a.settle(); got += [x.encode() for x in a.js('__clip')]; check('G10 other tab never leaks into SVG, .mmd, .napkin.json, clipboard', len(got) >= 4 and not any(SECRET in x for x in got) and all('Кава'.encode() in x for x in got), len(got))
        a.p.locator('.tab').nth(1).locator('.x').click(); a.p.get_by_role('button', name='Close tab').last.click(); a.p.locator('#fileBtn').click()
        with a.p.expect_download() as dl: a.menu('Save all tabs')
        check('G10 Save all tabs holds open tabs only', SECRET not in pathlib.Path(dl.value.path()).read_bytes()); check('no errors 2', a.errors == [], a.errors); a.close()
done()
