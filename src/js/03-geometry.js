// Вимірювання тексту, розміри фігур, порти, маршрути, розміщення
const measureEl = s('text', { 'xml:space': 'preserve' });
document.body.append(s('svg', { width: 1, height: 1, 'aria-hidden': 'true', style: 'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none' }, measureEl));
const FONT = { node: { size: 15, weight: 500, lh: 20, family: SANS }, edge: { size: 12, weight: 500, lh: 16, family: SANS }, group: { size: 11, weight: 400, lh: 14, family: MONO } };
const widths = new Map();
let measureFont = '';
function textWidth(str, font) {
  const key = font + '\0' + str;
  let w = widths.get(key);
  if (w === undefined) {
    if (measureFont !== font) {
      const f = FONT[font]; measureFont = font;
      measureEl.setAttribute('font-family', f.family); measureEl.setAttribute('font-size', f.size); measureEl.setAttribute('font-weight', f.weight);
    }
    measureEl.textContent = str; w = measureEl.getComputedTextLength();
    if (widths.size > 20000) widths.clear();
    widths.set(key, w);
  }
  return w;
}
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
function wrap(text, max, font) {
  const out = [];
  for (const para of text.replace(/\r\n?/g, '\n').replace(/\t/g, '  ').split('\n')) {
    let line = '';
    for (const word of para.split(/(?<= )/)) {
      if (textWidth((line + word).trimEnd(), font) <= max) { line += word; continue; }
      if (line) { out.push(line.trimEnd()); line = ''; }
      if (textWidth(word.trimEnd(), font) <= max) { line = word; continue; }
      for (const { segment } of segmenter.segment(word)) {
        if (line && textWidth(line + segment, font) > max) { out.push(line); line = ''; }
        line += segment;
      }
    }
    out.push(line.trimEnd());
  }
  return { lines: out, w: Math.max(...out.map(l => textWidth(l, font))), h: out.length * FONT[font].lh };
}

const sizes = new Map();
const up8 = v => Math.ceil(v / 8) * 8;
// { w, h, lines, tw: ширина тексту для редактора, cy: центр тексту відносно верху }
function sizeOf(n) {
  const key = n.kind + '\0' + n.label;
  let r = sizes.get(key);
  if (r) return r;
  if (n.kind === 'decision') {
    const t = wrap(n.label, 142, 'node');
    const w = clamp(up8(2 * (t.w + 18)), 160, 320), hh = Math.max(88, 2 * Math.ceil((t.h + 10) / (1 - (t.w + 18) / w) / 2));
    r = { w, h: hh, lines: t.lines, tw: 142, cy: hh / 2 };
  } else {
    const px = n.kind === 'terminal' ? 22 : 16, t = wrap(n.label, 320 - 2 * px, 'node');
    const w = clamp(up8(t.w + 2 * px), 160, 320), db = n.kind === 'database';
    const hh = db ? Math.max(76, t.h + 48) : Math.max(60, t.h + 28 + (n.kind === 'note' ? 4 : 0));
    r = { w, h: hh, lines: t.lines, tw: 320 - 2 * px, cy: db ? hh / 2 + 7 : hh / 2 };
  }
  if (sizes.size > 5000) sizes.clear();
  sizes.set(key, r);
  return r;
}
const rectOf = n => { const z = sizeOf(n); return { x: n.x, y: n.y, w: z.w, h: z.h, kind: n.kind }; };
function union(rects) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const r of rects) { a = Math.min(a, r.x); b = Math.min(b, r.y); c = Math.max(c, r.x + r.w); d = Math.max(d, r.y + r.h); }
  return a === Infinity ? null : { x: a, y: b, w: c - a, h: d - b };
}
const overlap = (a, b, mx = 0, my = 0) => a.x < b.x + b.w + mx && b.x < a.x + a.w + mx && a.y < b.y + b.h + my && b.y < a.y + a.h + my;
const inside = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
const groupRect = (g, map) => { const r = union(g.members.map(m => rectOf(map.get(m)))); return { x: r.x - 24, y: r.y - 24, w: r.w + 48, h: r.h + 48 }; };

function shapePath(kind, w, hh) {
  const rr = (r) => `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${hh - r}A${r} ${r} 0 0 1 ${w - r} ${hh}H${r}A${r} ${r} 0 0 1 0 ${hh - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
  if (kind === 'terminal') return rr(30);
  if (kind === 'decision') return `M${w / 2} 0L${w} ${hh / 2}L${w / 2} ${hh}L0 ${hh / 2}Z`;
  if (kind === 'database') return `M0 10A${w / 2} 10 0 0 1 ${w} 10V${hh - 10}A${w / 2} 10 0 0 1 0 ${hh - 10}Z`;
  if (kind === 'note') return `M4 0H${w - 16}L${w} 16V${hh - 4}A4 4 0 0 1 ${w - 4} ${hh}H4A4 4 0 0 1 0 ${hh - 4}V4A4 4 0 0 1 4 0Z`;
  return rr(8);
}
const foldPath = (kind, w) => kind === 'database' ? `M0 10A${w / 2} 10 0 0 0 ${w} 10` : kind === 'note' ? `M${w - 16} 0V16H${w}` : '';

const DIR = { r: [1, 0], l: [-1, 0], b: [0, 1], t: [0, -1] };
// Точка на контурі фігури зі зсувом off уздовж сторони
function portPoint(r, side, off = 0) {
  const [dx, dy] = DIR[side], half = (dx ? r.h : r.w) / 2, k = clamp(off, -half * 0.7, half * 0.7);
  let inset = 0;
  if (k && r.kind === 'decision') inset = Math.abs(k) / half * (dx ? r.w : r.h) / 2;
  else if (k && r.kind === 'terminal' && dx) { const over = Math.max(0, Math.abs(k) - (half - 30)); inset = 30 - Math.sqrt(Math.max(0, 900 - over * over)); }
  else if (k && r.kind === 'database' && dy) inset = 10 * (1 - Math.sqrt(1 - (k / half) ** 2));
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  return dx ? { x: cx + dx * (r.w / 2 - inset), y: cy + k } : { x: cx + k, y: cy + dy * (r.h / 2 - inset) };
}

const SIDES = ['r', 'l', 'b', 't'];
function connectPorts(a, sa, b, sb, off, lane) {
  const p = portPoint(a, sa, off), q = portPoint(b, sb, off), da = DIR[sa], db = DIR[sb], hor = da[0] !== 0;
  // u: вісь виходу, v: поперечна
  const P = hor ? [p.x, p.y] : [p.y, p.x], Q = hor ? [q.x, q.y] : [q.y, q.x], sg = hor ? da[0] : da[1];
  const pt = (u, v) => hor ? { x: u, y: v } : { x: v, y: u };
  if (da[0] === -db[0] && da[1] === -db[1]) {
    const gap = (Q[0] - P[0]) * sg;
    if (gap < 20) return null;
    if (Math.abs(P[1] - Q[1]) <= 6) { const v = (P[1] + Q[1]) / 2; return { pts: [pt(P[0], v), pt(Q[0], v)], cost: gap + (hor ? 0 : 20) }; }
    const room = Math.max(0, gap / 2 - 14), shift = clamp(lane - off * Math.sign((Q[1] - P[1]) * sg), -room, room);
    const m = (P[0] + Q[0]) / 2 + shift;
    return { pts: [pt(P[0], P[1]), pt(m, P[1]), pt(m, Q[1]), pt(Q[0], Q[1])], cost: gap + Math.abs(P[1] - Q[1]) + (hor ? 10 : 40) };
  }
  if (sa === sb) {
    const m = (sg > 0 ? Math.max(P[0], Q[0]) : Math.min(P[0], Q[0])) + sg * (24 + off + Math.abs(off));
    return { pts: [pt(P[0], P[1]), pt(m, P[1]), pt(m, Q[1]), pt(Q[0], Q[1])], cost: Math.abs(m - P[0]) + Math.abs(m - Q[0]) + Math.abs(P[1] - Q[1]) + 140 };
  }
  const c = hor ? { x: q.x, y: p.y } : { x: p.x, y: q.y };
  if ((c.x - p.x) * da[0] + (c.y - p.y) * da[1] < 14 || (c.x - q.x) * db[0] + (c.y - q.y) * db[1] < 14) return null;
  return { pts: [p, c, q], cost: Math.abs(p.x - q.x) + Math.abs(p.y - q.y) + 70 };
}
function crossings(pts, rects) {
  let n = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
    for (const r of rects) if (x1 < r.x + r.w - 2 && x2 > r.x + 2 && y1 < r.y + r.h - 2 && y2 > r.y + 2) n++;
  }
  return n;
}
function bestRoute(a, b, off, lane, others) {
  const cand = [];
  for (const sa of SIDES) for (const sb of SIDES) {
    const c = connectPorts(a, sa, b, sb, off, lane);
    if (c) { c.cost += 2000 * crossings(c.pts, [a, b]); cand.push(c); }
  }
  cand.sort((x, y) => x.cost - y.cost);
  let best = null, bc = Infinity;
  for (const c of cand) {
    if (c.cost >= bc) break;
    const total = c.cost + 400 * crossings(c.pts, others);
    if (total < bc) { bc = total; best = c; }
  }
  return best.pts;
}
const f1 = v => Math.round(v * 100) / 100;
function roundedPath(pts, r = 6) {
  let d = `M${f1(pts[0].x)} ${f1(pts[0].y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], p = pts[i], b = pts[i + 1];
    const la = Math.hypot(p.x - a.x, p.y - a.y), lb = Math.hypot(b.x - p.x, b.y - p.y), k = Math.min(r, la / 2, lb / 2);
    if (k < 0.5) { d += `L${f1(p.x)} ${f1(p.y)}`; continue; }
    d += `L${f1(p.x - (p.x - a.x) / la * k)} ${f1(p.y - (p.y - a.y) / la * k)}Q${f1(p.x)} ${f1(p.y)} ${f1(p.x + (b.x - p.x) / lb * k)} ${f1(p.y + (b.y - p.y) / lb * k)}`;
  }
  const z = pts[pts.length - 1];
  return d + `L${f1(z.x)} ${f1(z.y)}`;
}
function trimEnd(pts, d) { // коротить останній сегмент під наконечник
  const n = pts.length, a = pts[n - 2], b = pts[n - 1], l = Math.hypot(b.x - a.x, b.y - a.y), k = Math.min(d, l * 0.8) / (l || 1);
  return [...pts.slice(0, -1), { x: b.x - (b.x - a.x) * k, y: b.y - (b.y - a.y) * k }];
}
function headPath(a, b) {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / l, uy = (b.y - a.y) / l, bx = b.x - ux * 8, by = b.y - uy * 8;
  return `M${f1(b.x)} ${f1(b.y)}L${f1(bx - uy * 4)} ${f1(by + ux * 4)}L${f1(bx + uy * 4)} ${f1(by - ux * 4)}Z`;
}
// Підпис на найдовшому сегменті; якщо місце зайняте вузлом чи іншим підписом, пробує інші точки маршруту
function labelBox(e, pts, blocks = [], placed = []) {
  if (!e.label) return null;
  const segs = [];
  for (let i = 1; i < pts.length; i++) segs.push({ i, a: pts[i - 1], b: pts[i], len: Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) });
  const len = i => segs[i - 1].len;
  segs.sort((p, q) => q.len - p.len);
  let best = null, score = Infinity;
  segs.forEach((g, rank) => {
    const hor = Math.abs(g.a.y - g.b.y) < 0.5, room = hor ? g.len - 26 : pts.length === 4 && g.i === 2 ? 2 * Math.min(len(1), len(3)) - 16 : 160;
    const t = wrap(e.label, clamp(room, 60, 180), 'edge'), w = Math.ceil(t.w) + 10, hh = t.h + 4;
    for (const f of [0.5, 0.35, 0.65, 0.2, 0.8]) {
      const box = { x: g.a.x + (g.b.x - g.a.x) * f - w / 2, y: g.a.y + (g.b.y - g.a.y) * f - hh / 2, w, h: hh, lines: t.lines };
      let v = rank * 3 + Math.abs(f - 0.5) + (g.len < (hor ? w : hh) ? 4 : 0);
      for (const r of placed) if (overlap(box, r, 2, 2)) v += 100;
      for (const r of blocks) if (overlap(box, r)) v += 30;
      if (v < score) { score = v; best = box; }
      if (v === 0) return;
    }
  });
  return best;
}

// Усі маршрути вкладки: Map edgeId -> { pts, d, label }
function routeAll(t) {
  const rects = new Map(t.nodes.map(n => [n.id, rectOf(n)])), all = [...rects.values()];
  const pairs = new Map(), outs = new Map(), sources = new Map();
  for (const e of t.edges) {
    const k = e.from < e.to ? e.from + '|' + e.to : e.to + '|' + e.from;
    (pairs.get(k) || pairs.set(k, []).get(k)).push(e);
    outs.set(e.from, (outs.get(e.from) || 0) + 1);
    (sources.get(e.to) || sources.set(e.to, new Set()).get(e.to)).add(e.from);
  }
  const res = new Map();
  for (const list of pairs.values()) {
    const step = list.length > 1 && list.some(e => e.label) ? 22 : 14;
    list.forEach((e, i) => {
      const a = rects.get(e.from), b = rects.get(e.to);
      // Окремі «доріжки» джерел, коли віяла перетинаються в одному каналі
      const src = sources.get(e.to), busy = src.size > 1 && [...src].some(x => outs.get(x) > 1);
      const lane = busy ? (((Math.round((a.y + a.h / 2) / 100) % 3) + 3) % 3 - 1) * 13 : 0;
      const pts = bestRoute(a, b, (i - (list.length - 1) / 2) * step, lane, all.filter(r => r !== a && r !== b));
      res.set(e.id, { pts, label: null });
    });
  }
  const placed = [];
  for (const e of t.edges) if (e.label) { const r = res.get(e.id); r.label = labelBox(e, r.pts, all, placed); placed.push(r.label); }
  return res;
}
// Повні межі графа для Fit та експорту
function contentBounds(t) {
  const map = new Map(t.nodes.map(n => [n.id, n])), rs = t.nodes.map(rectOf);
  for (const n of t.nodes) if (n.status) { const b = badgePos(n); rs.push({ x: n.x + b.x, y: n.y + b.y, w: 18, h: 18 }); }
  for (const g of t.groups) { const r = groupRect(g, map); rs.push(r, { x: r.x, y: r.y, w: textWidth(oneLine(g.label), 'group') * 1.02 + 20, h: 20 }); }
  for (const r of routeAll(t).values()) { for (const p of r.pts) rs.push({ x: p.x - 4, y: p.y - 4, w: 8, h: 8 }); if (r.label) rs.push(r.label); }
  return union(rs);
}
const oneLine = x => x.replace(/\s*\n\s*/g, ' ');
function badgePos(n) {
  const z = sizeOf(n);
  return n.kind === 'decision' ? { x: z.w / 4 - 9, y: z.h / 4 - 9 } : { x: 10, y: n.kind === 'database' ? -6 : -9 };
}

// Найближче вільне місце в тому ж стовпці
function freeSpot(r, skip, step = 1) {
  const list = tab().nodes.filter(n => n.id !== skip).map(rectOf);
  for (let i = 0; i <= list.length; i++) {
    const hit = list.filter(o => overlap(r, o, 24, GAP_Y - 1));
    if (!hit.length) break;
    r.y = step > 0 ? Math.min(...hit.map(o => o.y + o.h)) + GAP_Y : Math.max(...hit.map(o => o.y)) - GAP_Y - r.h;
  }
  return r;
}
function placeBy(n, ref, dir) {
  const z = sizeOf(n), r = rectOf(ref), cx = r.x + r.w / 2 - z.w / 2, cy = r.y + r.h / 2 - z.h / 2;
  const p = { right: [r.x + r.w + GAP_X, cy], left: [r.x - GAP_X - z.w, cy], below: [r.x, r.y + r.h + GAP_Y], down: [cx, r.y + r.h + GAP_Y], up: [cx, r.y - GAP_Y - z.h] }[dir];
  const q = freeSpot({ x: p[0], y: p[1], w: z.w, h: z.h }, n.id, dir === 'up' ? -1 : 1);
  n.x = q.x; n.y = q.y;
}
