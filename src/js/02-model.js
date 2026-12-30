// Канонічний стан, історія, транзакції, валідація
let doc;                  // те, що зберігається
const runtime = new Map(); // tabId -> { sel, undo, redo }: живе лише в пам'яті
let uidCounter = 0;
let txn = null;           // незавершена зміна: { tabId, before, sel }

const uid = p => p + (++uidCounter);
const emptySel = () => ({ nodes: new Set(), edges: new Set(), group: null });
const tab = () => doc.tabs.find(t => t.id === doc.activeTabId);
function rt(id = doc.activeTabId) {
  if (!runtime.has(id)) runtime.set(id, { sel: emptySel(), undo: [], redo: [] });
  return runtime.get(id);
}
const nodeById = (id, t = tab()) => t.nodes.find(n => n.id === id);
const edgeById = (id, t = tab()) => t.edges.find(e => e.id === id);
const groupById = (id, t = tab()) => t.groups.find(g => g.id === id);
const groupOf = (id, t = tab()) => t.groups.find(g => g.members.includes(id));

// Більше вкладок не прочитав би й валідатор, тому не даємо їх створити
const MAX_TABS = 1000;
function roomFor(n) { if (doc.tabs.length + n <= MAX_TABS) return true; toast(`Napkin opens up to ${MAX_TABS} tabs. Close some first`, true); return false; }
function newTab(title) {
  return { id: uid('t'), title: title || 'Sketch ' + doc.nextSketch++, view: { x: 0, y: 0, zoom: 1 }, nodes: [], edges: [], groups: [] };
}
function freshDoc() {
  doc = { format: 'napkin', version: 1, activeTabId: '', nextSketch: 1, tabs: [], settings: { grid: true, snap: true } };
  runtime.clear();
  const t = newTab(); doc.tabs.push(t); doc.activeTabId = t.id;
}

const snapshot = t => JSON.stringify({ nodes: t.nodes, edges: t.edges, groups: t.groups });
function loadContent(t, str) { const c = JSON.parse(str); t.nodes = c.nodes; t.edges = c.edges; t.groups = c.groups; }
const copySel = x => ({ nodes: new Set(x.nodes), edges: new Set(x.edges), group: x.group });
function pruneSel(t) {
  const x = rt(t.id).sel;
  for (const id of x.nodes) if (!nodeById(id, t)) x.nodes.delete(id);
  for (const id of x.edges) if (!edgeById(id, t)) x.edges.delete(id);
  if (x.group && !groupById(x.group, t)) x.group = null;
}
function normalize(t) {
  const ids = new Set(t.nodes.map(n => n.id));
  t.edges = t.edges.filter(e => ids.has(e.from) && ids.has(e.to) && e.from !== e.to);
  for (const g of t.groups) g.members = g.members.filter(m => ids.has(m));
  t.groups = t.groups.filter(g => g.members.length >= 2);
  pruneSel(t);
}

function txnBegin() { txn = { tabId: doc.activeTabId, before: snapshot(tab()), sel: copySel(rt().sel), n: changes }; }
function txnCommit(merge) {
  const x = txn, t = tab(), r = rt(); txn = null;
  if (!x) return false;
  normalize(t);
  if (snapshot(t) === x.before) return false;
  if (!(merge && r.undo.length)) { r.undo.push({ c: x.before, sel: x.sel }); if (r.undo.length > HISTORY) r.undo.shift(); }
  r.redo = [];
  dirty();
  return true;
}
function txnCancel() {
  if (!txn) return;
  loadContent(tab(), txn.before); rt().sel = txn.sel; const touched = changes !== txn.n; txn = null; pruneSel(tab()); if (touched) dirty(); // скасовано без жодної зміни: вікно лишається недоторканим
}
// fn повертає false, щоб відмовитися від зміни
function mutate(fn, merge) {
  finishInput(); txnBegin();
  if (fn(tab()) === false) { txnCancel(); flush(); return false; }
  const ok = txnCommit(merge); flush(); return ok;
}
function timeTravel(from, to) {
  finishInput();
  const r = rt(), t = tab(), item = r[from].pop();
  if (!item) return;
  r[to].push({ c: snapshot(t), sel: copySel(r.sel) });
  loadContent(t, item.c); r.sel = copySel(item.sel); pruneSel(t); dirty(); flush();
}

function findDuplicate(t, e) {
  return t.edges.find(o => o.id !== e.id && o.kind === e.kind && o.label === e.label &&
    ((o.from === e.from && o.to === e.to) || (e.kind === 'both' && o.from === e.to && o.to === e.from)));
}

// Клонує вміст із новими ID; ребра й групи беруться лише повністю внутрішні
function cloneParts(src, ids) {
  const map = new Map(), nodes = [];
  for (const n of src.nodes) if (!ids || ids.has(n.id)) { const id = uid('n'); map.set(n.id, id); nodes.push({ ...n, id }); }
  const edges = src.edges.filter(e => map.has(e.from) && map.has(e.to)).map(e => ({ ...e, id: uid('e'), from: map.get(e.from), to: map.get(e.to) }));
  const groups = src.groups.filter(g => g.members.every(m => map.has(m))).map(g => ({ ...g, id: uid('g'), members: g.members.map(m => map.get(m)) }));
  return { nodes, edges, groups };
}

// Сувора перевірка зовнішніх даних. Повертає очищену копію або кидає Error.
function validateDoc(d) {
  const bad = (m, kind) => { throw Object.assign(new Error(m), { kind }); };
  const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const num = v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e7;
  const str = (v, max) => typeof v === 'string' && v.length <= max;
  const idOk = v => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);
  if (!obj(d) || d.format !== 'napkin') bad('Not a Napkin file');
  if (d.version !== 1) bad('Unsupported version', 'version');
  if (!Array.isArray(d.tabs) || !d.tabs.length || d.tabs.length > MAX_TABS) bad('No tabs');
  const tabIds = new Set();
  const tabs = d.tabs.map(t => {
    if (!obj(t) || !idOk(t.id) || tabIds.has(t.id)) bad('Bad tab id');
    tabIds.add(t.id);
    if (!str(t.title, 80) || !t.title.trim()) bad('Bad tab title');
    const v = t.view;
    if (!obj(v) || !num(v.x) || !num(v.y) || !num(v.zoom) || v.zoom < ZMIN || v.zoom > ZMAX) bad('Bad view');
    if (![t.nodes, t.edges, t.groups].every(Array.isArray)) bad('Bad tab content');
    const ids = new Set(), nodeIds = new Set(), grouped = new Set();
    const take = id => { if (!idOk(id) || ids.has(id)) bad('Bad or repeated id'); ids.add(id); };
    const nodes = t.nodes.map(n => {
      if (!obj(n)) bad('Bad block');
      take(n.id); nodeIds.add(n.id);
      if (!KINDS.includes(n.kind) || !str(n.label, 5000) || !num(n.x) || !num(n.y) || !Number.isInteger(n.status) || n.status < 0 || n.status > 5) bad('Bad block');
      return { id: n.id, kind: n.kind, label: n.label, x: n.x, y: n.y, status: n.status };
    });
    const edges = t.edges.map(e => {
      if (!obj(e)) bad('Bad arrow');
      take(e.id);
      if (!EDGE_KINDS.includes(e.kind) || !str(e.label, 5000) || !nodeIds.has(e.from) || !nodeIds.has(e.to) || e.from === e.to) bad('Bad arrow');
      const out = { id: e.id, from: e.from, to: e.to, kind: e.kind, label: e.label };
      for (const k of ['fromSide', 'toSide']) if (e[k] !== undefined) { if (!SIDES.includes(e[k])) bad('Bad arrow side'); out[k] = e[k]; }
      return out;
    });
    const groups = t.groups.map(g => {
      if (!obj(g)) bad('Bad group');
      take(g.id);
      if (!str(g.label, 5000) || !Array.isArray(g.members) || g.members.length < 2) bad('Bad group');
      for (const m of g.members) { if (!nodeIds.has(m) || grouped.has(m)) bad('Bad group member'); grouped.add(m); }
      return { id: g.id, label: g.label, members: g.members.slice() };
    });
    return { id: t.id, title: t.title.trim(), view: { x: v.x, y: v.y, zoom: v.zoom }, nodes, edges, groups };
  });
  const st = obj(d.settings) ? d.settings : {};
  return {
    format: 'napkin', version: 1, tabs, activeTabId: tabIds.has(d.activeTabId) ? d.activeTabId : tabs[0].id,
    nextSketch: Number.isSafeInteger(d.nextSketch) && d.nextSketch > 0 ? d.nextSketch : tabs.length + 1,
    settings: { grid: st.grid !== false, snap: st.snap !== false }
  };
}
function bumpUid(d) {
  for (const t of d.tabs) for (const o of [t, ...t.nodes, ...t.edges, ...t.groups]) {
    const m = /(\d{1,12})$/.exec(o.id); if (m) uidCounter = Math.max(uidCounter, +m[1]);
  }
}
