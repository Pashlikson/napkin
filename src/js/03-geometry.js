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
// Простий маршрут між двома сторонами. oa, ob: зсув уздовж сторони; lane: зсув середнього відрізка. null, якщо не вміщається
function connectPorts(a, sa, b, sb, oa = 0, ob = 0, lane = 0) {
  const p = portPoint(a, sa, oa), q = portPoint(b, sb, ob), da = DIR[sa], db = DIR[sb], hor = da[0] !== 0;
  // u: вісь виходу, v: поперечна
  const P = hor ? [p.x, p.y] : [p.y, p.x], Q = hor ? [q.x, q.y] : [q.y, q.x], sg = hor ? da[0] : da[1];
  const pt = (u, v) => hor ? { x: u, y: v } : { x: v, y: u };
  if (da[0] === -db[0] && da[1] === -db[1]) {
    const gap = (Q[0] - P[0]) * sg;
    if (gap < 20) return null;
    if (Math.abs(P[1] - Q[1]) <= 6) { const v = (P[1] + Q[1]) / 2; return { pts: [pt(P[0], v), pt(Q[0], v)], cost: gap + (hor ? 0 : 20), room: 0 }; }
    const room = Math.max(0, gap / 2 - 14), m = (P[0] + Q[0]) / 2 + clamp(lane, -room, room);
    return { pts: [pt(P[0], P[1]), pt(m, P[1]), pt(m, Q[1]), pt(Q[0], Q[1])], cost: gap + Math.abs(P[1] - Q[1]) + (hor ? 10 : 40), room };
  }
  if (sa === sb) {
    const m = (sg > 0 ? Math.max(P[0], Q[0]) : Math.min(P[0], Q[0])) + sg * (24 + Math.abs(lane));
    return { pts: [pt(P[0], P[1]), pt(m, P[1]), pt(m, Q[1]), pt(Q[0], Q[1])], cost: Math.abs(m - P[0]) + Math.abs(m - Q[0]) + Math.abs(P[1] - Q[1]) + 140, room: -1 };
  }
  const c = hor ? { x: q.x, y: p.y } : { x: p.x, y: q.y };
  if ((c.x - p.x) * da[0] + (c.y - p.y) * da[1] < 14 || (c.x - q.x) * db[0] + (c.y - q.y) * db[1] < 14) return null;
  return { pts: [p, c, q], cost: Math.abs(p.x - q.x) + Math.abs(p.y - q.y) + 70, room: 0 };
}
function crossings(pts, rects, skipA, skipB) {
  let n = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
    for (const r of rects) if (x1 < r.x + r.w - 2 && x2 > r.x + 2 && y1 < r.y + r.h - 2 && y2 > r.y + 2 && r !== skipA && r !== skipB) n++;
  }
  return n;
}
// Чи проходить маршрут крізь власні блоки (вихідний і вхідний відрізки торкаються їх законно)
const selfHits = (pts, a, b) => crossings(pts.slice(1), [a]) + crossings(pts.slice(0, -1), [b]);
// Обхід для вручну вибраних сторін, які простий маршрут не з'єднує
function detour(a, sa, b, sb, oa = 0, ob = 0) {
  const p = portPoint(a, sa, oa), q = portPoint(b, sb, ob), k = 24, u = union([a, b]);
  const stub = (c, side, o) => { // виступ від блока; коротший, якщо сусід впритул
    const [dx, dy] = DIR[side], faces = dx ? c.y > o.y - 8 && c.y < o.y + o.h + 8 : c.x > o.x - 8 && c.x < o.x + o.w + 8;
    const d = dx ? (dx > 0 ? o.x - c.x : c.x - o.x - o.w) : dy > 0 ? o.y - c.y : c.y - o.y - o.h, l = faces && d > 0 ? Math.min(k, d / 2) : k;
    return { x: c.x + dx * l, y: c.y + dy * l };
  };
  const P = stub(p, sa, b), Q = stub(q, sb, a);
  const ways = [[{ x: P.x, y: Q.y }], [{ x: Q.x, y: P.y }]];
  for (const y of [u.y - k, u.y + u.h + k, (p.y + q.y) / 2]) ways.push([{ x: P.x, y }, { x: Q.x, y }]);
  for (const x of [u.x - k, u.x + u.w + k, (p.x + q.x) / 2]) ways.push([{ x, y: P.y }, { x, y: Q.y }]);
  let best = null;
  for (const w of ways) {
    const raw = [p, P, ...w, Q, q]; let turnBack = 0, cost = 0; const pts = [raw[0]];
    for (let i = 1; i < raw.length; i++) {
      const c = raw[i], l = pts[pts.length - 1]; if (Math.hypot(c.x - l.x, c.y - l.y) < 0.5) continue;
      if (pts.length > 1) { // зайві точки на прямій прибираємо, розворот на місці забороняємо
        const m = pts[pts.length - 2], cross = (l.x - m.x) * (c.y - l.y) - (l.y - m.y) * (c.x - l.x), dot = (l.x - m.x) * (c.x - l.x) + (l.y - m.y) * (c.y - l.y);
        if (Math.abs(cross) < 0.5) { if (dot < 0) turnBack++; else pts.pop(); }
      }
      pts.push(c);
    }
    for (let i = 1; i < pts.length; i++) cost += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) + 15;
    cost += 4000 * turnBack + 2000 * selfHits(pts, a, b);
    if (!best || cost < best.cost) best = { pts, cost, room: 0 };
  }
  return best;
}
// Найкраща пара сторін; fa і fb: вибір користувача, якщо є
function pickSides(a, b, fa, fb, others) {
  const cand = [];
  for (const sa of fa ? [fa] : SIDES) for (const sb of fb ? [fb] : SIDES) {
    let c = connectPorts(a, sa, b, sb);
    if ((fa || fb) && (!c || selfHits(c.pts, a, b))) { c = detour(a, sa, b, sb); c.cost += 200; }
    if (c) { c.sa = sa; c.sb = sb; c.cost += 2000 * selfHits(c.pts, a, b); cand.push(c); }
  }
  cand.sort((x, y) => x.cost - y.cost);
  let best = null, bc = Infinity;
  for (const c of cand) {
    if (c.cost >= bc) break;
    const total = c.cost + 400 * crossings(c.pts, others, a, b);
    if (total < bc) { bc = total; best = c; }
  }
  return best;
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

// Усі маршрути вкладки: Map edgeId -> { pts, label }.
// 1) пара сторін для кожної стрілки; 2) окреме місце на стороні для кожного кінця; 3) окремі доріжки для середніх відрізків
const LANES = [0, 12, -12, 24, -24, 36, -36, 48, -48, 60, -60, 72, -72], PORT_GAP = 16;
function routeAll(t) {
  const rects = new Map(t.nodes.map(n => [n.id, rectOf(n)])), all = [...rects.values()], ports = new Map(), pairs = new Map();
  const plan = t.edges.map((e, i) => {
    const a = rects.get(e.from), b = rects.get(e.to), c = pickSides(a, b, e.fromSide, e.toSide, all), p = { e, i, a, b, sa: c.sa, sb: c.sb, from: 0, to: 0, pair: e.from < e.to ? e.from + '|' + e.to : e.to + '|' + e.from };
    const add = (id, side, end, o) => { const k = id + '|' + side, v = DIR[side][0] ? o.y + o.h / 2 : o.x + o.w / 2; if (!ports.has(k)) ports.set(k, []); ports.get(k).push({ p, end, v }); };
    add(e.from, p.sa, 'from', b); add(e.to, p.sb, 'to', a);
    if (!pairs.has(p.pair)) pairs.set(p.pair, []); pairs.get(p.pair).push(e);
    return p;
  });
  const alone = new Set();
  for (const list of ports.values()) {
    if (list.length === 1) { alone.add(list[0].p.i + list[0].end); continue; }
    list.sort((x, y) => x.v - y.v || x.p.i - y.p.i);
    const { p, end } = list[0], r = end === 'from' ? p.a : p.b, len = DIR[end === 'from' ? p.sa : p.sb][0] ? r.h : r.w;
    const wide = list.some(o => { const q = pairs.get(o.p.pair); return q.length > 1 && q.some(e => e.label); });
    const gap = Math.min(wide ? 22 : PORT_GAP, len * 0.7 / (list.length - 1));
    list.forEach((o, i) => { o.p[o.end] = (i - (list.length - 1) / 2) * gap; });
  }
  for (const p of plan) { // самотній кінець підлаштовується під сусідній, щоб не було дрібної сходинки
    const one = alone.has(p.i + 'from'), two = alone.has(p.i + 'to'), da = DIR[p.sa], db = DIR[p.sb];
    if (one === two || da[0] !== -db[0] || da[1] !== -db[1]) continue;
    const ax = da[0] ? 'y' : 'x', d = portPoint(p.a, p.sa, p.from)[ax] - portPoint(p.b, p.sb, p.to)[ax];
    if (Math.abs(d) <= 24) { if (one) p.from -= d; else p.to += d; }
  }
  // Розкладені відрізки лежать у смугах по 128 px, тож кожен порівнюється лише з близькими
  const res = new Map(), H = new Map(), V = new Map(), band = v => Math.floor(v / 128);
  const put = g => { const m = g.hor ? H : V, k = band(g.c); if (!m.has(k)) m.set(k, []); m.get(k).push(g); };
  const cut = g => { const l = (g.hor ? H : V).get(band(g.c)); l.splice(l.indexOf(g), 1); };
  const segs = pts => { const o = []; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], hor = Math.abs(a.y - b.y) < 0.5; o.push(hor ? { hor, c: a.y, lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x) } : { hor, c: a.x, lo: Math.min(a.y, b.y), hi: Math.max(a.y, b.y) }); } return o; };
  const clash = list => {
    let v = 0;
    for (const g of list) {
      const same = g.hor ? H : V, other = g.hor ? V : H;
      for (let k = band(g.c - 7), z = band(g.c + 7); k <= z; k++) for (const q of same.get(k) || []) if (Math.abs(q.c - g.c) < 7) { const l = Math.min(q.hi, g.hi) - Math.max(q.lo, g.lo); if (l > 1) v += 60 + l; }
      for (let k = band(g.lo), z = band(g.hi); k <= z; k++) for (const q of other.get(k) || []) if (q.c > g.lo + 1 && q.c < g.hi - 1 && g.c > q.lo + 1 && g.c < q.hi - 1) v += 12;
    }
    return v;
  };
  const place = p => {
    const fixed = p.e.fromSide || p.e.toSide; let best = null, score = Infinity;
    for (const lane of LANES) {
      let c = connectPorts(p.a, p.sa, p.b, p.sb, p.from, p.to, lane);
      if (!c || (fixed && selfHits(c.pts, p.a, p.b))) c = detour(p.a, p.sa, p.b, p.sb, p.from, p.to);
      if (lane && (c.room === -1 ? lane < 0 : Math.abs(lane) > c.room)) continue;
      const list = segs(c.pts), near = clash(list); if (near + Math.abs(lane) * 0.3 >= score) continue;
      const bump = near + 400 * crossings(c.pts, all, p.a, p.b), v = Math.abs(lane) * 0.3 + bump;
      if (v < score) { score = v; best = { pts: c.pts, list, bump }; }
      if (!c.room || !bump) break; // нема куди зсувати або вже ідеально
    }
    best.list.forEach(put);
    p.route = best;
  };
  const span = p => Math.abs(p.a.x - p.b.x) + Math.abs(p.a.y - p.b.y);
  const order = plan.slice().sort((x, y) => span(x) - span(y) || x.i - y.i); // короткі першими: у них менше вибору
  order.forEach(place);
  for (const p of order) { // друга спроба для конфліктів, коли всі сусіди вже на місцях
    p.route.list.forEach(cut);
    if (p.route.bump >= 400 || clash(p.route.list)) place(p); else p.route.list.forEach(put);
  }
  for (const p of plan) res.set(p.e.id, { pts: p.route.pts, label: null });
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

// Найближче вільне місце для незалежного блока; рамки груп теж зайняті, щоб блок не здавався їхнім учасником
function nearestFree(r, skip) {
  const t = tab(), map = new Map(t.nodes.map(n => [n.id, n]));
  const list = t.nodes.filter(n => n.id !== skip).map(n => ({ r: rectOf(n), m: GAP_Y - 1 })).concat(t.groups.map(g => ({ r: groupRect(g, map), m: 15 })));
  const free = q => !list.some(o => overlap(q, o.r, Math.min(o.m, 24), o.m));
  if (free(r)) return r;
  const step = 20;
  for (let k = 1, best = null, bd = Infinity; ; k++) {
    if (best && k * step >= bd) return best;
    const tryAt = (i, j) => { const d = Math.hypot(i, j) * step; if (d >= bd - 0.01) return; const q = { ...r, x: r.x + i * step, y: r.y + j * step }; if (free(q)) { bd = d; best = q; } };
    for (let i = 0; i <= k; i++) { for (const q of i ? [i, -i] : [0]) { tryAt(q, k); tryAt(k, q); tryAt(-k, q); tryAt(q, -k); } }
  }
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
