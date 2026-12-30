// Клавіатура, вказівник, жести
let gesture = null; // { type, id, sx, sy, moved, ... }
let lastMove = null, spaceDown = false, lastClick = { t: 0 }, portClick = null; // другий клік подвійного кліку по порту не має закрити щойно відкритий редактор

document.addEventListener('keydown', e => {
  if (e.isComposing || e.keyCode === 229 || dlg.open) return;
  if (tabDrag && tabDrag.on) { e.preventDefault(); if (e.key === 'Escape') endTabDrag(false); return; }
  if (menuEl) return menuKey(e);
  const el = e.target, tabCmd = !gesture && tabCommand(e);
  if (tabCmd) { e.preventDefault(); if (!e.repeat || tabCmd === 'tabPrev' || tabCmd === 'tabNext') run(tabCmd); return; }
  if (el !== ed && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
  if (editor) { document.body.classList.add('kbd'); return editorKey(e); }
  if (gesture) { if (e.key === 'Escape') { e.preventDefault(); cancelGesture(); } else if (!e.ctrlKey && e.key !== 'Alt') e.preventDefault(); return; }
  if (el !== ed && el !== document.body) { // фокус на кнопці
    if (['Tab', 'Enter', ' ', 'Shift', 'Control', 'Alt'].includes(e.key)) return;
    focusCanvas(); if (e.key === 'Escape') { e.preventDefault(); return; }
  } else focusCanvas();
  canvasKey(e);
});
function canvasKey(e) {
  lastClick = { t: 0 };
  if (!['Shift', 'Control', 'Alt', 'Meta', ' '].includes(e.key)) document.body.classList.add('kbd');
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code), plain = !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey, x = rt().sel;
  if (statusPending) {
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    askStatus(false); e.preventDefault();
    if (digit && plain && +digit[1] <= 5) setStatus(+digit[1]);
    return;
  }
  const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (linking && (arrow || e.key === 'Enter' || e.key === 'Escape')) {
    e.preventDefault();
    if (e.key === 'Escape') stopLinking(); else if (arrow) aimLink(...arrow); else if (aimId) pickLink(aimId);
    return;
  }
  if (e.key === ' ' && !e.ctrlKey && !e.altKey) { e.preventDefault(); if (!spaceDown) { spaceDown = true; updateChrome(); } return; }
  const altGr = e.getModifierState('AltGraph') || (e.ctrlKey && e.altKey), printable = e.key.length === 1 && ((!e.ctrlKey && !e.altKey && !e.metaKey) || altGr);
  // Без виділення символ іде прямо в textarea і починає новий блок
  if ((printable || e.key === 'Dead') && e.key !== '?' && canStartTyping()) { if (linking) stopLinking(); return; }
  if (e.key === 'Escape') { e.preventDefault(); select(); if (tool === 'hand') tool = 'select'; flush(); return; }
  if (arrow && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); e.shiftKey ? nudge(arrow[0] * SNAP, arrow[1] * SNAP, e.repeat) : navigate(...arrow); return; }
  if (digit && plain && digit[1] >= 1 && digit[1] <= 5 && selNodes().length) { e.preventDefault(); setKind(KINDS[digit[1] - 1]); return; }
  if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) { e.preventDefault(); menuAtSelection(); return; }
  const id = commandFor(e);
  if (id === 'next' || id === 'prev') { if (!CMD[id].on()) return; } // без вузла Tab іде по кнопках
  if (id) { e.preventDefault(); if (e.repeat && !['undo', 'redo', 'zoomIn', 'zoomOut', 'tabPrev', 'tabNext'].includes(id)) return; run(id); return; }
  if (printable || e.key === 'Enter') e.preventDefault();
}
document.addEventListener('keyup', e => { if (e.key === ' ' && spaceDown) { spaceDown = false; updateChrome(); } });
window.addEventListener('blur', () => { spaceDown = false; if (clip) clip.unsynced = false; // в іншому вікні могли скопіювати нове
  if (gesture) cancelGesture(); updateChrome(); });

for (const type of ['copy', 'cut']) ed.addEventListener(type, e => {
  if (editor) return;
  e.preventDefault(); const v = takeClip(); if (v == null) return;
  e.clipboardData.setData('text/plain', v); if (type === 'cut') cutNodes();
});
ed.addEventListener('paste', e => {
  if (editor) return;
  e.preventDefault(); const text = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
  if (clip && (clip.unsynced || !text || text === clip.text)) return pasteClip();
  const label = cleanLabel(text).slice(0, 5000); if (!label) return;
  addBlock(); ed.value = label; onEditorInput(); closeEditor(true);
});

const hitNode = (p, skip) => { const ns = tab().nodes; for (let i = ns.length - 1; i >= 0; i--) if (ns[i].id !== skip && inside(rectOf(ns[i]), p.x, p.y)) return ns[i].id; return null; };
function targetOf(el) {
  const f = a => { const q = el.closest(`[data-${a}]`); return q && q.getAttribute('data-' + a); };
  return { port: f('port'), end: f('end'), of: f('of'), node: f('n'), edge: f('e'), group: f('g') };
}
view.addEventListener('mousedown', e => e.preventDefault());
view.addEventListener('pointerdown', e => {
  document.body.classList.remove('kbd'); focusCanvas();
  if (gesture) return;
  if (portClick && performance.now() - portClick.t < 350 && Math.hypot(e.clientX - portClick.x, e.clientY - portClick.y) < 6) return;
  const T = targetOf(e.target); stopCam();
  if (editor) closeEditor(true);
  askStatus(false);
  if (e.button === 2) return;
  const p = toWorld(e.clientX, e.clientY), g = { pid: e.pointerId, sx: e.clientX, sy: e.clientY, start: p, moved: false, T, add: e.shiftKey || e.ctrlKey };
  if (e.button === 1 || spaceDown || tool === 'hand') { e.preventDefault(); g.type = 'pan'; g.cam = { ...cam }; }
  else if (linking) { const id = hitNode(p); if (id) pickLink(id); else stopLinking(); return; }
  else if (T.port && nodeById(T.of)) { g.type = 'link'; g.from = T.of; }
  else if (T.end && edgeById(T.of)) { g.type = 'end'; g.edge = T.of; g.end = T.end; }
  else if (T.node && nodeById(T.node)) {
    g.type = 'move'; const x = rt().sel; g.was = x.nodes.has(T.node);
    if (g.add) { if (!g.was) { x.nodes.add(T.node); x.group = null; } } else if (!g.was) select([T.node]);
  } else if (T.edge && edgeById(T.edge)) { g.type = 'click'; const x = rt().sel; if (g.add) { x.edges.has(T.edge) ? x.edges.delete(T.edge) : x.edges.add(T.edge); x.group = null; } else select([], [T.edge]); }
  else if (T.group && groupById(T.group)) { g.type = 'move'; select([], [], T.group); }
  else { g.type = 'marquee'; g.base = g.add ? copySel(rt().sel) : emptySel(); }
  gesture = g; view.setPointerCapture(e.pointerId); flush();
});
view.addEventListener('pointermove', e => {
  lastMove = { x: e.clientX, y: e.clientY, alt: e.altKey };
  if (gesture) { schedule(); return; }
  if (linking) { schedule(); return; }
  const T = targetOf(e.target), id = T.port ? T.of : T.node;
  const eid = id ? null : T.edge;
  if ((id !== hoverId || eid !== hoverEdge) && !editor) { hoverId = id; hoverEdge = eid; schedule(); }
});
view.addEventListener('pointerleave', () => { if ((hoverId || hoverEdge) && !gesture) { hoverId = hoverEdge = null; schedule(); } });

function gestureFrame() { // викликається раз на кадр перед flush
  const m = lastMove; if (!m) return;
  if (linking && !gesture) {
    if (!linking.from) { aimId = hitNode(toWorld(m.x, m.y)); return; }
    const p = toWorld(m.x, m.y); aimId = hitNode(p, linking.from);
    tempPath = previewPath(linking.from, aimId ? rectOf(nodeById(aimId)) : { x: p.x, y: p.y, w: 0, h: 0 }); lastMove = null; return;
  }
  const g = gesture; if (!g) return;
  if (!g.moved) {
    if (Math.hypot(m.x - g.sx, m.y - g.sy) < 4) return;
    g.moved = true;
    if (g.type === 'move') { txnBegin(); const ids = new Set(selNodes()); g.items = tab().nodes.filter(n => ids.has(n.id)).map(n => ({ id: n.id, x: n.x, y: n.y })); prepareSnap(g, ids); liftMoving(ids); }
  }
  const p = toWorld(m.x, m.y);
  if (g.type === 'pan') setView({ x: g.cam.x + m.x - g.sx, y: g.cam.y + m.y - g.sy, zoom: g.cam.zoom });
  else if (g.type === 'move') {
    let dx = p.x - g.start.x, dy = p.y - g.start.y; guides = [];
    if (doc.settings.snap && !m.alt) [dx, dy] = snapDelta(g, dx, dy);
    const at = new Map(g.items.map(i => [i.id, i]));
    for (const n of tab().nodes) { const i = at.get(n.id); if (i) { n.x = f1(i.x + dx); n.y = f1(i.y + dy); } }
  } else if (g.type === 'marquee') {
    marquee = { x: Math.min(p.x, g.start.x), y: Math.min(p.y, g.start.y), w: Math.abs(p.x - g.start.x), h: Math.abs(p.y - g.start.y) };
    const x = copySel(g.base); x.group = null;
    for (const n of tab().nodes) { const r = rectOf(n); if (r.x >= marquee.x && r.y >= marquee.y && r.x + r.w <= marquee.x + marquee.w && r.y + r.h <= marquee.y + marquee.h) x.nodes.add(n.id); }
    rt().sel = x;
  } else if (g.type === 'link' || g.type === 'end') {
    const e = g.type === 'end' && edgeById(g.edge), fixed = e ? (g.end === 'to' ? e.from : e.to) : g.from;
    const hit = aimAt(p, fixed); aimId = hit.id; g.side = hit.side;
    const to = aimId ? rectOf(nodeById(aimId)) : { x: p.x, y: p.y, w: 0, h: 0 }, other = e ? e[g.end === 'to' ? 'fromSide' : 'toSide'] : g.side && g.T.port;
    tempPath = previewPath(fixed, to, other, g.side);
  }
}
// Ціль стрілки: блок під курсором і, якщо курсор на порту, його сторона
function aimAt(p, skip) {
  const id = hitNode(p, skip), tol = 13 / clamp(cam.zoom, 0.6, 1.6); let side = null, best = tol, over = id;
  for (const n of tab().nodes) if (n.id !== skip && (!id || n.id === id)) {
    const r = rectOf(n); if (p.x < r.x - tol || p.y < r.y - tol || p.x > r.x + r.w + tol || p.y > r.y + r.h + tol) continue;
    for (const q of SIDES) { const c = portPoint(r, q), d = Math.hypot(c.x - p.x, c.y - p.y); if (d < best) { best = d; side = q; over = n.id; } }
  }
  return { id: over, side };
}
function prepareSnap(g, ids) {
  g.box = union(g.items.map(i => rectOf(nodeById(i.id))));
  const a = toWorld(0, 0), b = toWorld(innerWidth, innerHeight), view = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
  g.others = tab().nodes.filter(n => !ids.has(n.id)).map(rectOf).filter(r => overlap(r, view));
}
function snapDelta(g, dx, dy) {
  const b = g.box, tol = 6 / cam.zoom;
  const axis = (pos, len, d, c, l) => { // лінії: край, центр, край
    let best = null;
    for (const o of g.others) for (const f of [0, 0.5, 1]) for (const k of f === 0.5 ? [0.5] : [0, 1]) {
      const v = o[c] + o[l] * k - (b[c] + len * f + d); if (Math.abs(v) <= tol && (!best || Math.abs(v) < Math.abs(best.v) - 0.01)) best = { v, line: o[c] + o[l] * k, o };
    }
    return best;
  };
  const X = axis(b.x, b.w, dx, 'x', 'w'), Y = axis(b.y, b.h, dy, 'y', 'h');
  dx = X ? dx + X.v : snap8(b.x + dx) - b.x; dy = Y ? dy + Y.v : snap8(b.y + dy) - b.y;
  if (X) guides.push([X.line, Math.min(X.o.y, b.y + dy) - 12, X.line, Math.max(X.o.y + X.o.h, b.y + dy + b.h) + 12]);
  if (Y) guides.push([Math.min(Y.o.x, b.x + dx) - 12, Y.line, Math.max(Y.o.x + Y.o.w, b.x + dx + b.w) + 12, Y.line]);
  return [dx, dy];
}
function clearGesture() {
  const g = gesture; if (g && g.type === 'move' && g.moved) dropLifted(); gesture = null; guides = []; marquee = null; tempPath = ''; aimId = null; lastMove = null;
  if (g && view.hasPointerCapture(g.pid)) view.releasePointerCapture(g.pid);
}
function cancelGesture() {
  const g = gesture; clearGesture();
  if (g.type === 'move' && g.moved) txnCancel();
  if (g.type === 'pan') setView(g.cam);
  if (g.type === 'marquee') rt().sel = g.base;
  flush();
}
view.addEventListener('pointercancel', () => { if (gesture) cancelGesture(); });
view.addEventListener('pointerup', e => {
  const g = gesture; if (!g || e.pointerId !== g.pid) return;
  lastMove = { x: e.clientX, y: e.clientY, alt: e.altKey }; gestureFrame();
  const p = toWorld(e.clientX, e.clientY), aim = aimId; clearGesture();
  if (g.moved) {
    lastClick = { t: 0 };
    if (g.type === 'move') txnCommit();
    else if (g.type === 'link') {
      if (aim) { select([g.from]); connect(g.from, aim, g.side && g.T.port, g.side); } // сторони фіксує лише кидок точно на порт
      else if (!hitNode(p)) dropNew(g.from, p);
    } else if (g.type === 'end' && aim) changeEdges([g.edge], q => { q[g.end] = aim; setSide(q, g.end, g.side); });
    flush(); return;
  }
  click(g, e, p); flush();
});
function dropNew(from, p) {
  const r = rectOf(nodeById(from)), dx = p.x - (r.x + r.w / 2), dy = p.y - (r.y + r.h / 2), hor = Math.abs(dx) / r.w >= Math.abs(dy) / r.h / 2;
  addLinked(from, null, n => [[from, n]], m => {
    const z = sizeOf(m);
    m.x = snap8(hor ? (dx > 0 ? p.x : p.x - z.w) : p.x - z.w / 2); m.y = snap8(hor ? p.y - z.h / 2 : dy > 0 ? p.y : p.y - z.h);
    // Майже на одному рівні з джерелом: вирівняти, щоб стрілка була прямою
    if (hor && Math.abs(m.y + z.h / 2 - (r.y + r.h / 2)) <= 10) m.y = r.y + r.h / 2 - z.h / 2;
  });
}
function click(g, e, p) {
  const T = g.T, key = T.port ? 'port' : T.node || T.edge || T.group || 'bg', now = performance.now();
  const dbl = g.type !== 'pan' && key === lastClick.key && now - lastClick.t < 400 && Math.hypot(e.clientX - lastClick.x, e.clientY - lastClick.y) < 6;
  lastClick = dbl ? { t: 0 } : { key, t: now, x: e.clientX, y: e.clientY };
  if (g.type === 'link') { portClick = lastClick; ({ r: () => addNext(g.from), l: () => addPrevious(g.from), b: () => addNext(g.from, 'down'), t: () => addNext(g.from, 'up') })[T.port](); return; }
  if (dbl && !g.add) {
    if (T.node) { select([T.node]); openEditor('node', T.node); } else if (T.edge) openEditor('edge', T.edge); else if (T.group) openEditor('group', T.group); else newNodeAt(p, 'process');
    return;
  }
  if (g.type === 'move' && T.node) { if (g.add) { if (g.was) rt().sel.nodes.delete(T.node); } else select([T.node]); }
  else if (g.type === 'marquee') rt().sel = g.base;
}

view.addEventListener('contextmenu', e => {
  e.preventDefault(); if (gesture) return;
  finishInput(); const T = targetOf(e.target), x = rt().sel, id = T.port ? T.of : T.node;
  if (id && nodeById(id)) { if (!x.nodes.has(id)) select([id]); flush(); nodeMenu(e.clientX, e.clientY); }
  else if (T.end || T.edge) { const q = T.end ? T.of : T.edge; select([], [q]); flush(); edgeMenu(q, e.clientX, e.clientY); }
  else if (T.group) { select([], [], T.group); flush(); groupMenu(T.group, e.clientX, e.clientY); }
  else canvasMenu(e.clientX, e.clientY);
});
function menuAtSelection() {
  const x = rt().sel, b = view.getBoundingClientRect(), at = (wx, wy) => { const q = toScreen(wx, wy); return [q.x + b.left, q.y + b.top]; };
  if (x.group) { const r = groupRect(groupById(x.group), new Map(tab().nodes.map(n => [n.id, n]))); groupMenu(x.group, ...at(r.x + 12, r.y + 20)); }
  else if (x.nodes.size) { const r = rectOf(nodeById([...x.nodes][0])); nodeMenu(...at(r.x + r.w, r.y + r.h / 2)); }
  else if (x.edges.size) { const p = routes.get([...x.edges][0]).pts, m = p[p.length >> 1]; edgeMenu([...x.edges][0], ...at((p[0].x + m.x) / 2, (p[0].y + m.y) / 2)); }
  else canvasMenu(b.left + b.width / 2, b.top + b.height / 2);
}

// Миша: колесо масштабує. Трекпад: два пальці панорамують, щипок (ctrlKey) масштабує.
let wheelMode = '', wheelAt = 0;
$('stage').addEventListener('wheel', e => {
  e.preventDefault(); if (gesture || e.target.closest('.float')) return;
  const now = performance.now(), b = view.getBoundingClientRect();
  if (now - wheelAt > 250) wheelMode = e.deltaMode !== 0 || (e.deltaX === 0 && e.wheelDeltaY && Math.abs(e.wheelDeltaY) % 120 === 0) ? 'mouse' : 'pad';
  wheelAt = now;
  const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
  if (e.ctrlKey || (wheelMode === 'mouse' && !e.shiftKey)) {
    const k = wheelMode === 'mouse' ? 0.0018 : 0.01; zoomAt(Math.exp(-clamp(e.deltaY * unit, -240, 240) * k), e.clientX - b.left, e.clientY - b.top);
  } else { stopCam(); const sx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX, sy = e.shiftKey && !e.deltaX ? 0 : e.deltaY; setView({ x: cam.x - sx * unit, y: cam.y - sy * unit, zoom: cam.zoom }); }
}, { passive: false });
