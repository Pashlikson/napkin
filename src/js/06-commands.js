// Реєстр команд: єдина точка для клавіатури, панелі та меню
let clip = null; // { parts, text, tabId, count }

function select(nodes = [], edges = [], group = null) { rt().sel = { nodes: new Set(nodes), edges: new Set(edges), group }; }
const selNodes = () => { const x = rt().sel; return x.group ? groupById(x.group).members.slice() : [...x.nodes]; };
const nothingSelected = () => { const x = rt().sel; return !x.nodes.size && !x.edges.size && !x.group; };
const oneNode = () => { const x = rt().sel; return x.nodes.size === 1 && !x.edges.size ? [...x.nodes][0] : null; };
const selEdges = () => [...rt().sel.edges];

function flashEdge(id) {
  flashId = id; flush(); toast('These blocks are already connected this way');
  setTimeout(() => { if (flashId === id) { flashId = null; flush(); } }, 900);
}
// roam: автоматичне місце, блок сам відсувається від сусідів, коли росте; без roam центр обрав користувач
function newNodeAt(center, kind, keepValue, roam) {
  if (!txn) txnBegin();
  const n = { id: uid('n'), kind, label: '', x: 0, y: 0, status: 0 };
  tab().nodes.push(n); select([n.id]);
  const anchor = m => {
    const z = sizeOf(m); let r = { x: snap8(center.x - z.w / 2), y: snap8(center.y - z.h / 2), w: z.w, h: z.h };
    if (roam) { const q = nearestFree(r, m.id); if (q !== r) { r = q; center = { x: r.x + z.w / 2, y: r.y + z.h / 2 }; } }
    m.x = r.x; m.y = r.y;
  };
  anchor(n); openEditor('node', n.id, { isNew: true, anchor, keepValue });
}
function addBlock(kind = 'process') {
  finishInput(); newNodeAt(viewCentre(), kind, false, true);
}
const viewCentre = () => { const v = tab().view, { w, h: hh } = stageSize(); return { x: (w / 2 - v.x) / v.zoom, y: (hh / 2 - v.y) / v.zoom }; };
function addLinked(refId, dir, links, anchorPoint) {
  finishInput(); txnBegin();
  const t = tab(), n = { id: uid('n'), kind: 'process', label: '', x: 0, y: 0, status: 0 };
  t.nodes.push(n);
  for (const [from, to] of links(n.id)) t.edges.push({ id: uid('e'), from, to, kind: 'arrow', label: '' });
  const anchor = anchorPoint || (m => placeBy(m, nodeById(refId), dir));
  anchor(n); select([n.id]);
  openEditor('node', n.id, { isNew: true, anchor });
}
const addNext = (id, dir = 'right') => addLinked(id, dir, n => [[id, n]]);
const addPrevious = id => addLinked(id, 'left', n => [[n, id]]);
function addSibling(id) {
  const t = tab(), me = nodeById(id), inn = t.edges.filter(e => e.to === id), out = t.edges.filter(e => e.from === id);
  const cx = n => { const r = rectOf(n); return r.x + r.w / 2; };
  let links = () => [];
  if (inn.length === 1 && cx(nodeById(inn[0].from)) < me.x) links = n => [[inn[0].from, n]];
  else if (!inn.length && out.length === 1 && nodeById(out[0].to).x > cx(me)) links = n => [[n, out[0].to]];
  addLinked(id, 'below', links);
}
function setSide(e, end, side) { if (side) e[end + 'Side'] = side; else delete e[end + 'Side']; }
function reverseEdge(e) { const a = e.fromSide, b = e.toSide;[e.from, e.to] = [e.to, e.from]; setSide(e, 'from', b); setSide(e, 'to', a); }
function connect(from, to, fromSide, toSide) {
  if (from === to) { toast('A block cannot connect to itself'); return false; }
  const e = { id: uid('e'), from, to, kind: 'arrow', label: '' }, dup = findDuplicate(tab(), e);
  setSide(e, 'from', fromSide); setSide(e, 'to', toSide);
  if (dup) { flashEdge(dup.id); return false; }
  return mutate(t => { t.edges.push(e); });
}
function changeEdges(ids, fn) {
  let dup = null;
  mutate(t => { for (const id of ids) { const e = edgeById(id, t); fn(e); dup = dup || findDuplicate(t, e); } return !dup; });
  if (dup) flashEdge(dup.id);
}
function insertParts(p, dx, dy) {
  return mutate(t => {
    for (const n of p.nodes) { n.x = f1(n.x + dx); n.y = f1(n.y + dy); }
    t.nodes.push(...p.nodes); t.edges.push(...p.edges); t.groups.push(...p.groups);
    select(p.nodes.map(n => n.id));
  });
}
const clipText = p => p.nodes.map(n => n.label).join('\n');
function takeClip() {
  const ids = new Set(selNodes()); if (!ids.size) return null;
  const parts = JSON.parse(JSON.stringify(cloneParts(tab(), ids)));
  clip = { parts, text: clipText(parts), tabId: doc.activeTabId, count: 0 };
  return clip.text;
}
// Копіювання через меню асинхронне: поки системний буфер не підтверджено, Ctrl+V бере внутрішній
function shareClip(text) { const c = clip; c.unsynced = true; copyText(text).then(ok => { if (ok && clip === c) c.unsynced = false; }); }
function pasteClip(at) {
  if (!clip) return;
  const p = cloneParts(clip.parts), b = union(p.nodes.map(rectOf)); clip.count++;
  let dx = 32 * clip.count, dy = 32 * clip.count;
  if (!at && clip.tabId !== doc.activeTabId) {
    const r = view.getBoundingClientRect(); at = toWorld(r.left + r.width / 2 + 24 * (clip.count - 1), r.top + r.height / 2 + 24 * (clip.count - 1));
  }
  if (at) { dx = snap8(at.x - b.w / 2) - b.x; dy = snap8(at.y - b.h / 2) - b.y; }
  insertParts(p, dx, dy);
}
function deleteSelection() {
  const x = copySel(rt().sel);
  mutate(t => {
    if (x.group) { t.groups = t.groups.filter(g => g.id !== x.group); return; }
    t.nodes = t.nodes.filter(n => !x.nodes.has(n.id)); t.edges = t.edges.filter(e => !x.edges.has(e.id));
  });
}
function groupSelection() {
  const ids = selNodes();
  if (ids.length < 2) return toast('Select at least 2 blocks to group');
  if (tab().groups.some(g => g.members.length === ids.length && ids.every(i => g.members.includes(i)))) return toast('Already grouped. Nested groups are not supported');
  mutate(t => {
    for (const g of t.groups) g.members = g.members.filter(m => !ids.includes(m));
    let n = 1; while (t.groups.some(g => g.label === 'Group ' + n)) n++;
    const g = { id: uid('g'), label: 'Group ' + n, members: ids }; t.groups.push(g); select([], [], g.id);
  });
}
function ungroupSelection() {
  const x = rt().sel, ids = selNodes();
  mutate(t => { t.groups = t.groups.filter(g => g.id !== x.group && !g.members.some(m => ids.includes(m))); select(ids); });
}
async function deleteGroupWithContents(id) {
  const g = groupById(id);
  if (!await confirmDialog(`Delete “${oneLine(g.label)}” with contents?`, `${g.members.length} blocks and their arrows will be removed. You can undo this.`, 'Delete')) return;
  mutate(t => { const m = new Set(g.members); t.nodes = t.nodes.filter(n => !m.has(n.id)); });
}
function nudge(dx, dy, repeat) {
  const ids = new Set(selNodes()); if (!ids.size) return;
  mutate(t => { for (const n of t.nodes) if (ids.has(n.id)) { n.x += dx; n.y += dy; } }, repeat);
}
function neighbour(fromId, dx, dy) {
  const t = tab(); if (!t.nodes.length) return null;
  const mid = n => { const r = rectOf(n); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };
  const src = fromId && nodeById(fromId), { w, h: hh } = stageSize();
  const c = src ? mid(src) : { x: (w / 2 - cam.x) / cam.zoom, y: (hh / 2 - cam.y) / cam.zoom };
  let best = null, score = Infinity;
  for (const n of t.nodes) {
    if (n.id === fromId) continue;
    const p = mid(n), ax = p.x - c.x, ay = p.y - c.y, along = ax * dx + ay * dy, side = Math.abs(ax * dy) + Math.abs(ay * dx);
    if (src && along < 8) continue;
    const v = src ? along + 2 * side : Math.hypot(ax, ay); if (v < score) { score = v; best = n.id; }
  }
  return best;
}
function navigate(dx, dy) {
  const es = selEdges(); let id;
  if (es.length === 1 && !selNodes().length) { // від вибраної стрілки до того її кінця, що лежить у напрямку клавіші
    const e = edgeById(es[0]), a = rectOf(nodeById(e.from)), b = rectOf(nodeById(e.to));
    id = (b.x + b.w / 2 - a.x - a.w / 2) * dx + (b.y + b.h / 2 - a.y - a.h / 2) * dy >= 0 ? e.to : e.from;
  } else id = neighbour(selNodes().pop(), dx, dy);
  if (id) { select([id]); flush(); reveal(rectOf(nodeById(id))); }
}
// Перебір стрілок з клавіатури: спершу стрілки вибраного блока, далі по колу
let edgeAnchor = null;
function cycleEdges() {
  const cur = selEdges(), node = oneNode();
  if (node) edgeAnchor = node;
  const e = cur.length === 1 && edgeById(cur[0]);
  if (!node && !(e && (e.from === edgeAnchor || e.to === edgeAnchor))) edgeAnchor = e ? e.from : null;
  const list = tab().edges.filter(q => q.from === edgeAnchor || q.to === edgeAnchor);
  if (!list.length) return toast('This block has no arrows');
  const next = list[(list.findIndex(q => e && q.id === e.id) + 1) % list.length]; select([], [next.id]); flush();
  reveal(union([rectOf(nodeById(next.from)), rectOf(nodeById(next.to))]));
}
function setKind(kind) { const ids = new Set(selNodes()); mutate(t => { for (const n of t.nodes) if (ids.has(n.id) && n.kind !== kind) { const a = rectOf(n); n.kind = kind; const b = sizeOf(n); n.x = f1(n.x + (a.w - b.w) / 2); n.y = f1(n.y + (a.h - b.h) / 2); } }); }
function setStatus(v) { const ids = new Set(selNodes()); mutate(t => { for (const n of t.nodes) if (ids.has(n.id)) n.status = v; }); }

let statusPending = false;
function askStatus(on) {
  statusPending = on; const hud = $('hud');
  hud.hidden = !on; if (on) hud.textContent = 'STATUS  ' + STATUS.map((q, i) => `${i} ${q.mark} ${q.name}`).join('  ·  ') + '  ·  Esc';
}

// З'єднання через C або кнопку: { from, aim }
let linking = null;
function startLinking() { const from = oneNode(); finishInput(); linking = { from }; flush(); linkHud(); }
function linkHud() { const hud = $('hud'); hud.hidden = !linking; if (linking) hud.textContent = linking.from ? 'CONNECT  Click a target, or arrows + Enter  ·  Esc' : 'CONNECT  Click the source block  ·  Esc'; }
function stopLinking() { linking = null; aimId = null; tempPath = ''; linkHud(); flush(); }
function pickLink(id) {
  if (!linking.from) { linking.from = id; select([id]); linkHud(); flush(); return; }
  const from = linking.from; stopLinking(); select([from]); connect(from, id); flush();
}
function aimLink(dx, dy) {
  if (!linking.from) return;
  const id = neighbour(aimId || linking.from, dx, dy); if (!id || id === linking.from) return;
  aimId = id; tempPath = previewPath(linking.from, rectOf(nodeById(id))); flush(); reveal(rectOf(nodeById(id)));
}
function previewPath(fromId, target, fromSide, toSide) { return roundedPath(pickSides(rectOf(nodeById(fromId)), target, fromSide, toSide, []).pts); }

const hasNodes = () => selNodes().length > 0;
const CMD = {
  add: { name: 'Add block', key: 'Insert', run: () => addBlock() },
  next: { name: 'Add next', key: 'Tab', on: oneNode, run: () => addNext(oneNode()) },
  prev: { name: 'Add previous', key: 'Shift+Tab', on: oneNode, run: () => addPrevious(oneNode()) },
  sibling: { name: 'Add sibling', key: 'Enter', on: oneNode, run: () => addSibling(oneNode()) },
  edit: { name: 'Edit label', key: 'F2', on: () => oneNode() || rt().sel.group || (selEdges().length === 1 && !rt().sel.nodes.size), run: () => {
    const x = rt().sel; if (x.group) openEditor('group', x.group); else if (oneNode()) openEditor('node', oneNode()); else openEditor('edge', selEdges()[0]); } },
  arrows: { name: 'Select arrow', key: 'A', on: () => oneNode() || selEdges().length === 1, run: cycleEdges },
  connect: { name: 'Connect', key: 'C', run: startLinking },
  status: { name: 'Status', key: 'S', on: hasNodes, run: () => askStatus(true) },
  reverse: { name: 'Reverse', key: 'R', on: () => selEdges().length, run: () => changeEdges(selEdges(), reverseEdge) },
  line: { name: 'Line type', key: 'L', on: () => selEdges().length, run: () => changeEdges(selEdges(), e => { e.kind = EDGE_KINDS[(EDGE_KINDS.indexOf(e.kind) + 1) % 3]; }) },
  all: { name: 'Select all', key: 'Ctrl+A', on: () => tab().nodes.length, run: () => { select(tab().nodes.map(n => n.id)); flush(); } },
  duplicate: { name: 'Duplicate', key: 'D', on: hasNodes, run: () => insertParts(cloneParts(tab(), new Set(selNodes())), 32, 32) },
  del: { name: 'Delete', key: 'Del', on: () => rt().sel.group || hasNodes() || selEdges().length, run: deleteSelection },
  group: { name: 'Group', key: 'G', on: () => selNodes().length > 1, run: groupSelection },
  ungroup: { name: 'Ungroup', key: 'Shift+G', on: () => rt().sel.group || selNodes().some(i => groupOf(i)), run: ungroupSelection },
  copy: { name: 'Copy', key: 'Ctrl+C', on: hasNodes, run: () => { const v = takeClip(); if (v != null) shareClip(v); } },
  cut: { name: 'Cut', key: 'Ctrl+X', on: hasNodes, run: () => { const v = takeClip(); if (v != null) { shareClip(v); cutNodes(); } } },
  paste: { name: 'Paste', key: 'Ctrl+V', on: () => clip, run: at => pasteClip(at) },
  undo: { name: 'Undo', key: 'Ctrl+Z', on: () => rt().undo.length || editor, run: () => timeTravel('undo', 'redo') },
  redo: { name: 'Redo', key: 'Ctrl+Y', on: () => rt().redo.length, run: () => timeTravel('redo', 'undo') },
  zoomIn: { name: 'Zoom in', key: '+', run: () => zoomAt(1.25) },
  zoomOut: { name: 'Zoom out', key: '-', run: () => zoomAt(0.8) },
  zoom100: { name: 'Zoom 100%', key: '0', run: () => zoomAt(0, null, null, 1) },
  fit: { name: 'Fit all', key: 'F', run: fitAll },
  tabNew: { name: 'New tab', key: 'Alt+N', run: () => createTab() },
  tabPrev: { name: 'Previous tab', key: 'Alt+[', run: () => stepTab(-1) },
  tabNext: { name: 'Next tab', key: 'Alt+]', run: () => stepTab(1) },
  tabMenu: { name: 'Tabs', key: 'Alt+M', run: () => openTabsMenu() },
  tabReopen: { name: 'Reopen closed tab', on: () => closedTabs.length, run: () => reopenTab() },
  export: { name: 'Export menu', key: 'E', run: () => openExportMenu() },
  help: { name: 'Keyboard shortcuts', key: '?', run: () => helpDialog() }
};
function cutNodes() { const ids = new Set(selNodes()); mutate(t => { t.nodes = t.nodes.filter(n => !ids.has(n.id)); }); }
function run(id, arg) { const c = CMD[id]; if (c.on && !c.on()) return false; c.run(arg); return true; }

const PLAIN = { KeyA: 'arrows', KeyC: 'connect', KeyS: 'status', KeyR: 'reverse', KeyL: 'line', KeyD: 'duplicate', KeyG: 'group', KeyF: 'fit', KeyE: 'export', Digit0: 'zoom100', Numpad0: 'zoom100', Equal: 'zoomIn', NumpadAdd: 'zoomIn', Minus: 'zoomOut', NumpadSubtract: 'zoomOut' };
const CTRL = { KeyA: 'all', KeyZ: 'undo', KeyY: 'redo' }, ALT = { KeyN: 'tabNew', BracketLeft: 'tabPrev', BracketRight: 'tabNext', KeyM: 'tabMenu' };
const TAB_KEYS = new Set(Object.values(ALT));
const tabCommand = e => { const id = e.altKey && commandFor(e); return TAB_KEYS.has(id) ? id : null; }; // діють і під час введення тексту
function commandFor(e) {
  const altGr = e.getModifierState('AltGraph') || (e.ctrlKey && e.altKey);
  if (altGr || e.metaKey) return null;
  if (e.altKey) return e.shiftKey ? null : ALT[e.code];
  if (e.ctrlKey) return e.shiftKey ? (e.code === 'KeyZ' ? 'redo' : null) : CTRL[e.code];
  if (e.key === '?') return 'help';
  if (e.key === 'Insert' && !e.shiftKey) return 'add';
  if (e.key === 'F2') return 'edit';
  if (e.key === 'Delete' || e.key === 'Backspace') return 'del';
  if (e.key === 'Enter' && !e.shiftKey) return 'sibling';
  if (e.key === 'Tab') return e.shiftKey ? 'prev' : 'next';
  if (e.shiftKey) return e.code === 'KeyG' ? 'ungroup' : e.code === 'Equal' ? 'zoomIn' : null;
  return PLAIN[e.code] || null;
}
