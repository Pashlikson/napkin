// Меню, діалоги, панелі, вкладки
let menuEl = null;
let menuBack = null; // звідки відкрили меню: Esc повертає фокус туди
function closeMenu(refocus = true, back) { if (menuEl) { menuEl.remove(); menuEl = null; if (back && menuBack && menuBack.isConnected && menuBack !== document.body) menuBack.focus({ preventScroll: true }); else if (refocus) focusCanvas(); } }
// items: null (роздільник) | { name, key, code, run, off, danger, check }, де code: клавіша всередині меню | { head } | { title, row: [{ icon|text, tip, on, run }] }
function openMenu(items, x, y, alignRight) {
  finishInput(); if (!menuEl) menuBack = document.activeElement; closeMenu(false); askStatus(false);
  const act = f => () => { closeMenu(); f(); };
  const m = h('div', { class: 'menu', role: 'menu', tabindex: -1 });
  for (const it of items) {
    if (!it) m.append(h('hr'));
    else if (it.head) m.append(h('div', { class: 'rt', text: it.head }));
    else if (it.row) m.append(h('div', { class: 'rt', text: it.title }), h('div', { class: 'row' }, ...it.row.map(b => {
      const e = h('button', { class: b.on ? 'on' : '', role: 'menuitem', title: b.tip, 'aria-label': b.tip, onclick: act(b.run) }, b.icon && icon(b.icon));
      if (b.text) { e.textContent = b.text; if (b.color) e.style.color = b.color; } return e;
    })));
    else m.append(h('button', { class: 'mi' + (it.danger ? ' danger' : ''), role: 'menuitem', disabled: !!it.off, 'data-code': it.code, title: it.tip, onclick: act(it.run) }, h('span', { text: (it.check ? '✓ ' : '') + it.name }), it.key && h('kbd', { text: it.key })));
  }
  m.addEventListener('contextmenu', e => e.preventDefault());
  document.body.append(m); menuEl = m;
  const r = m.getBoundingClientRect(); if (alignRight) x -= r.width;
  m.style.left = clamp(x, 6, Math.max(6, innerWidth - r.width - 6)) + 'px'; m.style.top = clamp(y, 6, Math.max(6, innerHeight - r.height - 6)) + 'px';
  m.focus();
}
function menuKey(e) {
  if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); return closeMenu(true, true); }
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (step || e.key === 'Home' || e.key === 'End') {
    e.preventDefault(); const b = [...menuEl.querySelectorAll('button:not(:disabled)')], i = b.indexOf(document.activeElement);
    if (b.length) b[e.key === 'Home' ? 0 : e.key === 'End' ? b.length - 1 : i < 0 ? (step > 0 ? 0 : b.length - 1) : (i + step + b.length) % b.length].focus();
  } else if (e.key !== 'Enter' && e.key !== ' ') {
    e.preventDefault(); if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.repeat) return;
    const b = [...menuEl.querySelectorAll('[data-code]:not(:disabled)')].find(q => q.dataset.code === e.code); if (b) b.click();
  }
}
document.addEventListener('pointerdown', e => { if (menuEl && !menuEl.contains(e.target)) closeMenu(); }, true);

const item = (id, extra) => ({ name: CMD[id].name, key: CMD[id].key, off: CMD[id].on && !CMD[id].on(), run: () => run(id), ...extra });
const shapeRow = (title, fn, cur) => ({ title, row: KINDS.map((k, i) => ({ icon: k, tip: `${KIND_NAME[k]}${cur !== undefined ? ' · ' + (i + 1) : ''}`, on: cur === k, run: () => fn(k) })) });
function nodeMenu(x, y) {
  const ns = selNodes().map(i => nodeById(i)), same = f => ns.every(n => n[f] === ns[0][f]) ? ns[0][f] : null;
  openMenu([item('edit'), item('next'), item('prev'), item('sibling'), item('connect', { off: !oneNode() }), null,
    shapeRow('Shape · 1–5', setKind, same('kind')),
    { title: 'Status · S, 0–5', row: STATUS.map((q, i) => ({ text: q.mark || '○', color: q.color, tip: q.name, on: same('status') === i, run: () => setStatus(i) })) }, null,
    item('copy'), item('cut'), item('duplicate'), null, item('group'), item('ungroup'), item('del', { danger: true }), null, tabsItem()], x, y);
}
function edgeMenu(id, x, y) {
  const e = edgeById(id), names = { arrow: 'Arrow', both: 'Both ways', dashed: 'Dashed' };
  const sideRow = (title, end) => ({ title, row: [['', 'Auto', 'Automatic side'], ['l', '←', 'Left side'], ['r', '→', 'Right side'], ['t', '↑', 'Top side'], ['b', '↓', 'Bottom side']].map(([side, text, tip]) =>
    ({ text, tip: `${title}: ${tip}`, on: (e[end + 'Side'] || '') === side, run: () => changeEdges([id], q => { setSide(q, end, side); }) })) });
  openMenu([item('edit'), { title: 'Line type · L', row: EDGE_KINDS.map(k => ({ icon: k, tip: names[k], on: e.kind === k, run: () => changeEdges([id], q => { q.kind = k; }) })) }, item('reverse'),
    sideRow('From side', 'from'), sideRow('To side', 'to'), null, item('del', { danger: true }), null, tabsItem()], x, y);
}
function groupMenu(id, x, y) {
  openMenu([item('edit', { name: 'Rename' }), { name: 'Select members', run: () => { select(groupById(id).members); flush(); } }, item('duplicate'), item('ungroup'), null,
    { name: 'Delete with contents…', danger: true, run: () => deleteGroupWithContents(id) }, null, tabsItem()], x, y);
}
const tabsItem = () => item('tabMenu', { name: 'Tabs…', key: 'T', code: 'KeyT' });
const exportRow = () => ({ title: 'Export', row: [['SVG', exportSvg], ['PNG', exportPng], ['Mermaid', exportMermaid]].map(([text, f]) => ({ text, tip: 'Export ' + text, run: f })) });
const toggle = (key, name) => ({ name, check: doc.settings[key], run: () => { doc.settings[key] = !doc.settings[key]; dirty(); flush(); } });
function canvasMenu(x, y) {
  const at = toWorld(x, y);
  openMenu([shapeRow('Add block', k => newNodeAt(at, k)), null, item('paste', { run: () => run('paste', at) }), item('all'), item('fit', { key: 'F', code: 'KeyF' }),
    { title: 'Zoom', row: [['-', 'zoomOut'], ['100%', 'zoom100'], ['+', 'zoomIn']].map(([text, id]) => ({ text, tip: CMD[id].name, run: () => run(id) })) }, null, toggle('grid', 'Show grid'), toggle('snap', 'Snap'), null, exportRow(), item('export', { name: 'Export menu…', key: 'E', code: 'KeyE' }), tabsItem(), ...noticeItems()], x, y);
}

const dlg = $('dlg');
function showDialog(build) {
  finishInput(); closeMenu(false);
  if (dlg.open) dlg.close();
  return new Promise(res => {
    let result = false;
    const close = v => { result = v; dlg.close(); };
    dlg.replaceChildren(...build(close));
    dlg.onclose = () => { dlg.replaceChildren();
      // Браузер повертає фокус, поки сторінка ще inert: без blur курсор уведення не з'являється й перша літера губиться
      ed.blur(); focusCanvas(); res(result); };
    dlg.showModal(); const f = dlg.querySelector('[data-focus]'); if (f) f.focus();
  });
}
const confirmDialog = (title, text, ok) => showDialog(close => [h('h2', { text: title }), h('p', { text }), h('div', { class: 'acts' },
  h('button', { text: 'Cancel', 'data-focus': true, onclick: () => close(false) }), h('button', { class: 'danger', text: ok, onclick: () => close(true) }))]);
function helpDialog() {
  const extra = [['Type', 'New block, when nothing is selected'], ['Letters', 'Commands, when something is selected'], ['Shift+F10', 'Menu: Fit, Export, Tabs without a mouse'], ['Shift+Enter', 'New line in a label'], ['Ctrl+Enter', 'Finish label'], ['1–5', 'Process, Terminal, Decision, Database, Note'], ['S then 0–5', 'Set status'],
    ['Arrows', 'Move between blocks'], ['Shift+Arrows', 'Move selection 8 px'], ['Space+drag', 'Pan (or middle button)'], ['Wheel', 'Zoom; two fingers pan, pinch zooms'], ['Alt+drag', 'Move without snap'], ['Esc', 'Cancel or clear selection'],
    ['E then S, P, M', 'Export SVG, PNG, Mermaid'], ['E then C', 'Copy Mermaid (Markdown)']];
  const list = Object.values(CMD).filter(c => c !== CMD.status && c.key).map(c => [c.key, c.name]).concat(extra);
  showDialog(close => [h('h2', { text: 'Keyboard shortcuts' }, h('small', { id: 'version', text: 'Napkin ' + VERSION })), h('div', { class: 'keys' }, ...list.map(([k, v]) => h('div', {}, h('span', { text: v }), h('kbd', { text: k })))),
    h('div', { class: 'acts' }, h('a', { class: 'credit', href: $('credit').href, target: '_blank', rel: 'noopener noreferrer', text: 'Made by Pashlikson' }), h('button', { class: 'go', text: 'Close', 'data-focus': true, onclick: () => close(true) }))]);
}

// Панель інструментів
let tool = 'select';
const btns = {};
function setTool(v) { if (linking) stopLinking(); tool = v; flush(); }
function buildToolbar() {
  const b = (id, ic, tip, fn, cls = '') => btns[id] = h('button', { class: cls, 'data-tip': tip, 'aria-label': tip, onclick: fn }, icon(ic));
  $('tools').append(b('select', 'select', 'Select · Esc', () => { finishInput(); setTool('select'); }), b('hand', 'hand', 'Pan · Space+drag', () => { finishInput(); setTool('hand'); }), h('i'),
    b('add', 'process', 'Add block · Insert', () => run('add')),
    b('shape', 'caret', 'Choose shape', () => { const r = btns.shape.getBoundingClientRect(); openMenu([shapeRow('Add block', addBlock)], r.left - 90, r.top - 84); }, 'caret'),
    b('connect', 'connect', 'Connect · C', () => { if (linking) stopLinking(); else { tool = 'select'; startLinking(); } }), b('group', 'group', 'Group · G', () => { finishInput(); groupSelection(); }), h('i'),
    b('undo', 'undo', 'Undo · Ctrl+Z', () => run('undo')), b('redo', 'redo', 'Redo · Ctrl+Y', () => run('redo')));
  const z = (text, tip, id) => h('button', { text, 'data-tip': tip, 'data-tip-r': true, 'aria-label': tip, onclick: () => run(id) });
  const pct = z('100%', 'Zoom to 100% · 0', 'zoom100'); pct.id = 'zoomPct';
  $('zoom').append(z('-', 'Zoom out · -', 'zoomOut'), pct, z('+', 'Zoom in · +', 'zoomIn'), z('Fit', 'Fit all · F with a selection', 'fit'));
  $('credit').addEventListener('mousedown', e => e.preventDefault()); // клік відкриває посилання, але фокус лишається на полотні
  $('newTab').onclick = () => createTab();
  $('tabMenu').onclick = () => openTabsMenu();
  $('helpBtn').onclick = helpDialog;
  $('backupBtn').onclick = backup;
  $('fileBtn').onclick = () => {
    const r = $('fileBtn').getBoundingClientRect();
    openMenu([item('tabNew'), item('tabReopen'), null, { name: 'Save diagram', key: tab().nodes.length ? '.napkin.json' : 'canvas is empty', off: !tab().nodes.length, run: saveDiagram },
      { name: 'Save all tabs', key: 'workspace backup', run: backup }, { name: 'Import project…', key: '.napkin.json', run: () => $('file').click() }, null, toggle('grid', 'Show grid'), toggle('snap', 'Snap'), null, { name: 'Clear local data…', danger: true, run: clearLocal }], r.right, r.bottom + 6, true);
  };
  $('exportBtn').onclick = openExportMenu;
  // Кліки мишею по панелях не забирають фокус у полотна
  for (const id of ['tools', 'zoom', 'bar']) $(id).addEventListener('mousedown', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
}
function openExportMenu() {
  const r = $('exportBtn').getBoundingClientRect(), off = !tab().nodes.length;
  openMenu([{ name: 'SVG (.svg)', key: 'S', code: 'KeyS', off, run: exportSvg }, { name: 'PNG 2× (.png)', key: 'P', code: 'KeyP', off, run: exportPng }, { name: 'Mermaid (.mmd)', key: 'M', code: 'KeyM', off, run: exportMermaid }, null, { name: 'Copy Mermaid (Markdown)', key: 'C', code: 'KeyC', off, run: () => copyMermaid(true) }, { name: 'Copy raw Mermaid', key: 'no backticks', off, run: () => copyMermaid(false) }], r.right, r.bottom + 6, true);
}
function updateChrome() {
  $('empty').hidden = tab().nodes.length > 0;
  btns.undo.disabled = !CMD.undo.on(); btns.redo.disabled = !CMD.redo.on(); btns.group.disabled = !CMD.group.on();
  btns.select.classList.toggle('on', tool === 'select' && !linking); btns.hand.classList.toggle('on', tool === 'hand'); btns.connect.classList.toggle('on', !!linking);
  view.setAttribute('class', gesture && gesture.type === 'pan' ? 'panning' : spaceDown || tool === 'hand' ? 'pan' : linking ? 'link' : '');
}

// Вкладки
const tabEls = new Map();
function renderTabs(showId = doc.activeTabId) {
  const box = $('tabs');
  for (const [id, e] of tabEls) if (!doc.tabs.some(t => t.id === id)) { e.remove(); tabEls.delete(id); }
  doc.tabs.forEach((t, i) => {
    let e = tabEls.get(t.id);
    if (!e) {
      e = h('div', { class: 'tab', role: 'tab', tabindex: -1, 'aria-haspopup': 'menu' }, h('span'), h('button', { class: 'x', text: '×', tabindex: -1, 'aria-label': 'Close tab', onclick: ev => { ev.stopPropagation(); closeTab(t.id); } }));
      e.addEventListener('click', ev => { if (ev.target.tagName !== 'INPUT') switchTab(t.id); });
      e.addEventListener('keydown', ev => { if (ev.target === e) tabKey(ev, t.id); });
      e.addEventListener('pointerdown', ev => { if (ev.button === 0 && !ev.target.closest('input,button')) tabDrag = { id: t.id, x: ev.clientX, y: ev.clientY, pid: ev.pointerId, on: false }; });
      e.addEventListener('dblclick', ev => { if (!ev.target.closest('input,button')) renameTab(t.id); });
      e.addEventListener('mousedown', ev => { if (ev.button === 1) ev.preventDefault(); });
      e.addEventListener('auxclick', ev => { if (ev.button === 1) { ev.preventDefault(); closeTab(t.id); } });
      e.addEventListener('contextmenu', ev => {
        if (ev.target.tagName === 'INPUT') return;
        ev.preventDefault();
        const r = e.getBoundingClientRect(); openMenu(tabItems(t.id), ev.clientX || r.left, ev.clientY || r.bottom + 4);
      });
      tabEls.set(t.id, e);
    }
    const on = t.id === doc.activeTabId;
    e.classList.toggle('on', on); e.setAttribute('aria-selected', on); e.title = t.title; e.tabIndex = on ? 0 : -1;
    e.firstChild.textContent = t.title;
    if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null);
  });
  const shown = tabEls.get(showId); if (shown) shown.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function activate(id) { doc.activeTabId = id; hoverId = null; stopCam(); dirty(); renderTabs(); flush(); focusCanvas(); }
function switchTab(id) { finishInput(); askStatus(false); if (id !== doc.activeTabId) activate(id); else focusCanvas(); }
function stepTab(d) { const i = doc.tabs.findIndex(t => t.id === doc.activeTabId), n = doc.tabs.length; switchTab(doc.tabs[(i + d + n) % n].id); }
function insertTab(t) { doc.tabs.splice(doc.tabs.findIndex(q => q.id === doc.activeTabId) + 1, 0, t); activate(t.id); }
function createTab() { finishInput(); askStatus(false); if (!roomFor(1)) return; insertTab(newTab()); }
function duplicateTab(id) {
  finishInput(); if (!roomFor(1)) return; const t = doc.tabs.find(q => q.id === id), c = cloneParts(t);
  doc.activeTabId = id; insertTab({ ...newTab(t.title.slice(0, 75) + ' copy'), view: { ...t.view }, ...c });
}
// Закриті вкладки: лише пам'ять сторінки, останні 10, у збереження та експорт не потрапляють
let closedTabs = []; // { tab, state, at }
function reopenTab() {
  finishInput(); askStatus(false); if (!closedTabs.length || !roomFor(1)) return;
  const c = closedTabs.pop();
  if (doc.tabs.some(t => t.id === c.tab.id)) c.tab.id = uid('t');
  runtime.set(c.tab.id, c.state); doc.tabs.splice(Math.min(c.at, doc.tabs.length), 0, c.tab); activate(c.tab.id);
}
function moveTab(id, to) {
  const i = doc.tabs.findIndex(t => t.id === id); to = clamp(to, 0, doc.tabs.length - 1); if (i < 0 || i === to) return false;
  doc.tabs.splice(to, 0, doc.tabs.splice(i, 1)[0]); dirty(); renderTabs(id); return true;
}
function tabItems(id) {
  const i = doc.tabs.findIndex(t => t.id === id), n = doc.tabs.length;
  return [{ name: 'Rename', run: () => renameTab(id) }, { name: 'Duplicate', run: () => duplicateTab(id) }, { name: 'Move left', off: i <= 0, run: () => moveTab(id, i - 1) }, { name: 'Move right', off: i >= n - 1, run: () => moveTab(id, i + 1) }, null,
    item('tabNew'), item('tabReopen'), null, { name: 'Close', danger: true, run: () => closeTab(id) }];
}
function openTabsMenu() {
  const r = $('tabMenu').getBoundingClientRect(), id = doc.activeTabId;
  openMenu([{ head: 'Current tab' }, ...tabItems(id), null, { head: `All tabs · ${doc.tabs.length}` },
    ...doc.tabs.map((t, i) => ({ name: t.title, key: '#' + (i + 1), tip: t.title, check: t.id === id, run: () => switchTab(t.id) }))], r.left, r.bottom + 6);
}
function tabKey(ev, id) {
  const i = doc.tabs.findIndex(t => t.id === id), n = doc.tabs.length;
  if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
  const to = { ArrowLeft: (i - 1 + n) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[ev.key], e = tabEls.get(id);
  if (to !== undefined) { const q = tabEls.get(doc.tabs[to].id); q.focus({ preventScroll: true }); q.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  else if (ev.key === 'Enter' || ev.key === ' ') switchTab(id);
  else if (ev.key === 'F2') renameTab(id);
  else if (ev.key === 'ContextMenu' || (ev.key === 'F10' && ev.shiftKey)) { const r = e.getBoundingClientRect(); openMenu(tabItems(id), r.left, r.bottom + 4); }
  else return;
  ev.preventDefault(); ev.stopPropagation();
}
// Перетягування вкладок: починається після 5 px, Esc або pointercancel скасовує
let tabDrag = null, swallowClick = false; // після перетягування чи його скасування клік того самого натискання не перемикає вкладку
const dropMark = h('div', { id: 'dropMark', hidden: true });
function dropPlace(d) { // { at: перед якою вкладкою, x: де малювати позначку }
  let x = 0;
  for (let i = 0; i < doc.tabs.length; i++) { const r = tabEls.get(doc.tabs[i].id).getBoundingClientRect(); if (d.mx < r.left + r.width / 2) return { at: i, x: r.left - 3 }; x = r.right + 1; }
  return { at: doc.tabs.length, x };
}
function dragTabFrame() {
  const d = tabDrag; if (!d || !d.on) return;
  const box = $('tabs'), b = box.getBoundingClientRect(), edge = 32;
  if (d.mx < b.left + edge) box.scrollLeft -= 9; else if (d.mx > b.right - edge) box.scrollLeft += 9;
  dropMark.style.left = clamp(dropPlace(d).x - b.left + box.scrollLeft, 0, Math.max(0, box.scrollWidth - 3)) + 'px';
  requestAnimationFrame(dragTabFrame);
}
function endTabDrag(commit) {
  const d = tabDrag; tabDrag = null; if (!d || !d.on) return;
  const at = commit ? dropPlace(d).at : 0;
  dropMark.hidden = true; dropMark.remove(); $('tabs').classList.remove('drop'); const e = tabEls.get(d.id); if (e) e.classList.remove('drag');
  if ($('tabs').hasPointerCapture(d.pid)) $('tabs').releasePointerCapture(d.pid);
  swallowClick = true;
  const i = doc.tabs.findIndex(t => t.id === d.id); if (commit && i >= 0) moveTab(d.id, at > i ? at - 1 : at);
}
window.addEventListener('pointermove', ev => {
  const d = tabDrag; if (!d || ev.pointerId !== d.pid) return;
  d.mx = ev.clientX; if (d.on) return;
  if (!(ev.buttons & 1)) { tabDrag = null; return; }
  if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 5 || !doc.tabs.some(t => t.id === d.id)) return;
  finishInput(); d.on = true; tabEls.get(d.id).classList.add('drag'); $('tabs').classList.add('drop'); $('tabs').append(dropMark); dropMark.hidden = false; $('tabs').setPointerCapture(d.pid); dragTabFrame();
});
window.addEventListener('pointerup', ev => { if (tabDrag && ev.pointerId === tabDrag.pid) endTabDrag(true); });
window.addEventListener('pointercancel', () => endTabDrag(false));
window.addEventListener('blur', () => endTabDrag(false));
window.addEventListener('pointerdown', () => { swallowClick = false; }, true);
$('tabs').addEventListener('click', ev => { if (swallowClick) { swallowClick = false; ev.stopPropagation(); ev.preventDefault(); } }, true);
async function closeTab(id) {
  finishInput(); const t = doc.tabs.find(q => q.id === id);
  if (t.nodes.length && !await confirmDialog(`Close “${t.title}”?`, 'You can bring it back with Reopen closed tab until this page is reloaded or closed. Save a project file to keep it for longer.', 'Close tab')) return;
  const i = doc.tabs.indexOf(t); if (i < 0) return;
  if (t.nodes.length || rt(id).undo.length) closedTabs.push({ tab: t, state: rt(id), at: i }); // порожні вкладки не витісняють справжні
  if (closedTabs.length > 10) closedTabs.shift();
  doc.tabs.splice(i, 1); runtime.delete(id);
  if (!doc.tabs.length) doc.tabs.push(newTab());
  activate(doc.activeTabId === id ? doc.tabs[Math.min(i, doc.tabs.length - 1)].id : doc.activeTabId);
}
function renameTab(id) {
  finishInput(); const t = doc.tabs.find(q => q.id === id), e = tabEls.get(id), span = e.firstChild;
  const inp = h('input', { maxlength: 80, 'aria-label': 'Tab name' }); inp.value = t.title;
  let done = false;
  const end = ok => {
    if (done) return; done = true;
    const v = inp.value.trim().slice(0, 80); if (ok && v) { t.title = v; dirty(); }
    inp.remove(); span.hidden = false; renderTabs(); if (ok !== 'blur') focusCanvas();
  };
  inp.addEventListener('keydown', ev => { if (!ev.isComposing && tabCommand(ev)) return; ev.stopPropagation(); if (ev.isComposing) return; if (ev.key === 'Enter') end(true); else if (ev.key === 'Escape') { ev.preventDefault(); end(false); } });
  inp.addEventListener('blur', () => end('blur'));
  span.hidden = true; span.after(inp); inp.focus(); inp.select();
}
$('tabs').addEventListener('wheel', e => { $('tabs').scrollLeft += e.deltaY || e.deltaX; e.preventDefault(); }, { passive: false });
