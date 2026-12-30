// Константи, DOM-утиліти, іконки
const VERSION = '@VERSION@'; // версія застосунку; версія схеми даних окрема (validateDoc)
const NS = 'http://www.w3.org/2000/svg';
const SANS = "'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif";
const MONO = "Consolas,'JetBrains Mono',monospace";
const COL = { bg: '#1B2030', surf: '#22293A', line: '#5D6B85', text: '#F4F7FF', edge: '#8E9DBB', eng: '#9FB3DE' };
const KINDS = ['process', 'terminal', 'decision', 'database', 'note'];
const KIND_NAME = { process: 'Process', terminal: 'Terminal', decision: 'Decision', database: 'Database', note: 'Note' };
const EDGE_KINDS = ['arrow', 'both', 'dashed'];
const STATUS = [
  { name: 'Current', mark: '', color: '#9EABC4' }, { name: 'Problem', mark: '!', color: '#FF806F' },
  { name: 'Proposed', mark: '✓', color: '#53D6B4' }, { name: 'Unknown', mark: '?', color: '#FFDA79' },
  { name: 'External', mark: '↗', color: '#85B5FF' }, { name: 'Automation', mark: '⚡\uFE0E', color: '#C4A1FF' }];
const GAP_X = 80, GAP_Y = 40, SNAP = 8, ZMIN = 0.2, ZMAX = 4, HISTORY = 300;

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const snap8 = v => Math.round(v / SNAP) * SNAP;
function fill(e, attrs, kids) {
  for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids) if (c) e.append(c);
  return e;
}
const h = (tag, attrs = {}, ...kids) => fill(document.createElement(tag), attrs, kids);
const s = (tag, attrs = {}, ...kids) => fill(document.createElementNS(NS, tag), attrs, kids);

const ICONS = {
  select: 'M5 3l9 6-4.2 1L7.500 14z', hand: 'M9 2v14M2 9h14M9 2L7 4M9 2l2 2M9 16l-2-2M9 16l2-2M2 9l2-2M2 9l2 2M16 9l-2-2M16 9l-2 2',
  connect: 'M3 13a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0-3 0M6 13h3V5h5M12 3l2.500 2L12 7', group: 'M3 6V3h3M12 3h3v3M15 12v3h-3M6 15H3v-3M6.500 6.500h5v5h-5z',
  undo: 'M6 4L3 7l3 3M3 7h7a4 4 0 0 1 0 8H7', redo: 'M12 4l3 3-3 3M15 7H8a4 4 0 0 0 0 8h3', caret: 'M6 11l3-3 3 3',
  process: 'M2.500 5h13v8h-13z', terminal: 'M6 5h6a4 4 0 0 1 0 8H6a4 4 0 0 1 0-8z', decision: 'M9 2.500L16 9l-7 6.500L2 9z',
  database: 'M3 5c0-3 12-3 12 0v8c0 3-12 3-12 0zM3 5c0 3 12 3 12 0', note: 'M3 3h9l3 3v9H3zM12 3v3h3',
  arrow: 'M2 9h13M12 6l3 3-3 3', both: 'M3 9h12M12 6l3 3-3 3M6 6L3 9l3 3', dashed: 'M2 9h2.500M7 9h2.500M12 9h3M12 6l3 3-3 3'
};
const icon = name => s('svg', { class: 'ic', viewBox: '0 0 18 18', 'aria-hidden': 'true' }, s('path', { d: ICONS[name] }));

let toastTimer;
function toast(msg, bad) {
  const t = $('toast');
  t.textContent = msg; t.className = bad ? 'bad' : ''; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
}
