// Побудова SVG (спільна для екрана й експорту) та keyed-оновлення екрана
function textEl(lines, x, y, font, color, anchor = 'middle') {
  const f = FONT[font];
  return s('text', { class: 'label', 'font-family': f.family, 'font-size': f.size, 'font-weight': f.weight, fill: color, 'text-anchor': anchor, 'xml:space': 'preserve' },
    ...lines.map((l, i) => s('tspan', { x: f1(x), y: f1(y + i * f.lh + f.lh * 0.5 + f.size * 0.35), text: l })));
}
function buildNode(n, forExport) {
  const z = sizeOf(n), st = STATUS[n.status], d = shapePath(n.kind, z.w, z.h), stroke = n.status ? st.color : COL.line, fold = foldPath(n.kind, z.w);
  const g = s('g', { class: 'node', 'data-n': n.id });
  if (!forExport) g.append(s('path', { class: 'halo', d }));
  g.append(s('path', { class: 'shape', d, fill: COL.surf, stroke, 'stroke-width': 1.25, 'stroke-linejoin': 'round' }));
  if (n.status) g.append(s('path', { d, fill: st.color, 'fill-opacity': 0.08, 'pointer-events': 'none' }));
  if (fold) g.append(s('path', { class: 'fold', d: fold, fill: 'none', stroke, 'stroke-width': 1.25 }));
  g.append(textEl(z.lines, z.w / 2, z.cy - z.lines.length * 10, 'node', COL.text));
  if (n.status) {
    const b = badgePos(n);
    g.append(s('rect', { x: b.x, y: b.y, width: 18, height: 18, rx: 5, fill: COL.bg, stroke: st.color, 'stroke-width': 1.25 }),
      s('text', { x: b.x + 9, y: b.y + 13.2, 'font-family': SANS, 'font-size': 12, 'font-weight': 700, fill: st.color, 'text-anchor': 'middle', text: st.mark }));
  }
  if (!forExport) {
    const m = 6; // контур фокусу трохи більший за фігуру
    g.append(s('path', { class: 'kf', d: shapePath(n.kind, z.w + 2 * m, z.h + 2 * m), transform: `translate(${-m} ${-m})` }), s('title', { text: n.status ? st.name : '' }));
  }
  return g;
}
function buildEdge(e, r, forExport) {
  const pts = r.pts, n = pts.length, both = e.kind === 'both';
  let line = trimEnd(pts, 6);
  if (both) line = trimEnd(line.slice().reverse(), 6).reverse();
  const g = s('g', { class: 'edge', 'data-e': e.id });
  if (!forExport) g.append(s('path', { d: roundedPath(pts), fill: 'none', stroke: 'transparent', 'stroke-width': 14 }));
  g.append(s('path', { class: 'ln', d: roundedPath(line), fill: 'none', stroke: COL.edge, 'stroke-width': 1.5, 'stroke-dasharray': e.kind === 'dashed' ? '6 4' : null }),
    s('path', { class: 'hd', d: headPath(pts[n - 2], pts[n - 1]), fill: COL.edge }),
    both ? s('path', { class: 'hd', d: headPath(pts[1], pts[0]), fill: COL.edge }) : s('circle', { class: 'dt', cx: f1(pts[0].x), cy: f1(pts[0].y), r: 2.5, fill: COL.edge }));
  return g;
}
function buildEdgeLabel(e, b) {
  return s('g', { class: 'elabel', 'data-e': e.id }, s('rect', { x: f1(b.x), y: f1(b.y), width: b.w, height: b.h, rx: 4, fill: COL.bg }),
    textEl(b.lines, b.x + b.w / 2, b.y + 2, 'edge', '#D3DDF5'));
}
function buildGroup(g, r, forExport) {
  const label = oneLine(g.label);
  return s('g', { class: 'group', 'data-g': g.id },
    s('rect', { class: 'frame', x: r.x, y: r.y, width: r.w, height: r.h, rx: 10, fill: '#22293A', 'fill-opacity': 0.25, stroke: COL.line, 'stroke-opacity': 0.6, 'stroke-width': 1.25, 'stroke-dasharray': '6 4' }),
    !forExport && s('rect', { class: 'ghit', x: r.x, y: r.y, width: r.w, height: r.h, rx: 10 }),
    !forExport && s('rect', { class: 'gtop', x: r.x, y: r.y, width: r.w, height: 16 }),
    textEl([label], r.x + 11, r.y + 3, 'group', COL.eng, 'start'));
}

const view = $('view'), scene = $('scene'); // view: область подій, scene: композитний шар зі схемою
// live: окремий шар для того, що рухається зараз, та оверлея. Нерухома схема при drag не перемальовується.
const live = $('live'), layer = {}, lifted = {};
const world = s('g'), liveWorld = s('g');
for (const k of ['groups', 'edges', 'nodes', 'labels']) { world.append(layer[k] = s('g')); liveWorld.append(lifted[k] = s('g')); }
liveWorld.append(layer.over = s('g'));
scene.append(world); live.append(liveWorld);
let drawn = { tab: null, nodes: new Map(), edges: new Map(), labels: new Map(), groups: new Map() };
let routes = new Map();
let hoverId = null, hoverEdge = null, flashId = null, guides = [], marquee = null, tempPath = '', aimId = null;
let cam = { x: 0, y: 0, zoom: 1 }; // показана камера; tab().view: цільова
let camAnim = 0;

const toWorld = (cx, cy) => { const b = view.getBoundingClientRect(); return { x: (cx - b.left - cam.x) / cam.zoom, y: (cy - b.top - cam.y) / cam.zoom }; };
const toScreen = (x, y) => ({ x: x * cam.zoom + cam.x, y: y * cam.zoom + cam.y });
const stageSize = () => ({ w: view.clientWidth, h: view.clientHeight });

function sync(store, parent, items, keyOf, make) {
  const seen = new Set();
  for (const it of items) {
    seen.add(it.id);
    const key = keyOf(it); let o = store.get(it.id);
    if (!o || o.key !== key) {
      const e = make(it);
      if (o) o.el.replaceWith(e); else parent.append(e);
      o = { el: e, key, cls: e.getAttribute('class'), pos: '' }; o.base = o.cls;
      store.set(it.id, o);
    }
  }
  for (const [id, o] of store) if (!seen.has(id)) { o.el.remove(); store.delete(id); }
}
const setCls = (o, extra) => { const c = o.base + extra; if (c !== o.cls) { o.cls = c; o.el.setAttribute('class', c); } };

let frame = 0;
function schedule() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; gestureFrame(); flush(); }); }

function flush() {
  const t = tab(), x = rt().sel;
  if (drawn.tab !== t.id) {
    for (const k of ['nodes', 'edges', 'labels', 'groups']) drawn[k].clear();
    for (const k in layer) layer[k].replaceChildren();
    for (const k in lifted) lifted[k].replaceChildren();
    drawn.tab = t.id; hoverId = hoverEdge = null;
  }
  const map = new Map(t.nodes.map(n => [n.id, n]));
  sync(drawn.nodes, layer.nodes, t.nodes, n => n.kind + n.status + n.label, n => buildNode(n));
  const one = x.nodes.size === 1 && !x.edges.size, hot = hotEdge(t, x);
  for (const n of t.nodes) {
    const o = drawn.nodes.get(n.id), pos = `translate(${f1(n.x)} ${f1(n.y)})`;
    if (o.pos !== pos) { o.pos = pos; o.el.setAttribute('transform', pos); }
    setCls(o, (x.nodes.has(n.id) ? one ? ' sel one' : ' sel' : '') + (aimId === n.id ? ' aim' : '') + (hot && (hot.from === n.id || hot.to === n.id) ? ' end' : '') + (editor && editor.id === n.id ? ' editing' : ''));
  }
  routes = routeAll(t);
  const ek = e => { const r = routes.get(e.id); return e.kind + '|' + r.pts.map(p => f1(p.x) + ',' + f1(p.y)).join(' '); };
  sync(drawn.edges, layer.edges, t.edges, ek, e => buildEdge(e, routes.get(e.id)));
  sync(drawn.labels, layer.labels, t.edges.filter(e => routes.get(e.id).label), e => ek(e) + e.label, e => buildEdgeLabel(e, routes.get(e.id).label));
  for (const m of [drawn.edges, drawn.labels]) for (const [id, o] of m) setCls(o, (x.edges.has(id) ? ' sel' : '') + (flashId === id ? ' flash' : '') + (editor && editor.id === id ? ' editing' : ''));
  const gr = new Map(t.groups.map(g => [g.id, groupRect(g, map)]));
  sync(drawn.groups, layer.groups, t.groups, g => { const r = gr.get(g.id); return [r.x, r.y, r.w, r.h, g.label].join('|'); }, g => buildGroup(g, gr.get(g.id)));
  for (const [id, o] of drawn.groups) setCls(o, (x.group === id ? ' sel' : '') + (editor && editor.id === id ? ' editing' : ''));
  drawOverlay(t, x, map, hot);
  drawCamera();
  updateChrome();
}

function liftMoving(ids) {
  const t = tab(), mv = (k, id) => { const o = drawn[k].get(id); if (o) lifted[k].append(o.el); };
  for (const g of t.groups) if (g.members.some(m => ids.has(m))) mv('groups', g.id);
  for (const n of t.nodes) if (ids.has(n.id)) mv('nodes', n.id);
  for (const e of t.edges) if (ids.has(e.from) || ids.has(e.to)) { mv('edges', e.id); mv('labels', e.id); }
}
function dropLifted() { // повертає елементи на місце, зберігаючи порядок накладання
  const t = tab();
  for (const [k, list] of [['groups', t.groups], ['nodes', t.nodes], ['edges', t.edges], ['labels', t.edges]]) {
    if (!lifted[k].firstChild) continue;
    let next = null;
    for (let i = list.length - 1; i >= 0; i--) { const o = drawn[k].get(list[i].id); if (!o) continue; if (o.el.parentNode === lifted[k]) layer[k].insertBefore(o.el, next); next = o.el; }
    lifted[k].replaceChildren();
  }
}

// Стрілка, шлях якої зараз показуємо цілком: під курсором або єдина вибрана
function hotEdge(t, x) {
  if (editor || gesture || linking) return null;
  const id = hoverEdge || (x.edges.size === 1 && !x.nodes.size ? [...x.edges][0] : null);
  return id ? edgeById(id, t) || null : null;
}
let overKey = '';
function drawOverlay(t, x, map, hot) {
  const portIds = new Set();
  if (!editor && !linking && !(gesture && gesture.moved)) {
    if (hoverId && map.has(hoverId)) portIds.add(hoverId);
    if (x.nodes.size === 1 && !x.edges.size) portIds.add([...x.nodes][0]);
  }
  if (gesture && gesture.moved && (gesture.type === 'link' || gesture.type === 'end') && aimId) portIds.add(aimId); // порти цілі: куди кинути, щоб зафіксувати сторону
  const selEdge = !editor && !gesture && x.edges.size === 1 && !x.nodes.size ? routes.get([...x.edges][0]) : null;
  const key = JSON.stringify([[...portIds].map(i => [i, rectOf(map.get(i))]), selEdge && selEdge.pts, guides, marquee, tempPath, cam.zoom, [...x.edges], hot && [hot.id, hot.kind, routes.get(hot.id).pts], gesture && gesture.side]);
  if (key === overKey && layer.over.childNodes.length) return;
  overKey = key;
  const k = 1 / clamp(cam.zoom, 0.6, 1.6), px = 1 / cam.zoom, out = [];
  if (hot) { // поверх блоків: увесь шлях, обидва кінці й напрямок
    const p = routes.get(hot.id).pts, n = p.length, big = (a, b) => { const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / l, uy = (b.y - a.y) / l; return `M${f1(b.x)} ${f1(b.y)}L${f1(b.x - ux * 13 - uy * 6.5)} ${f1(b.y - uy * 13 + ux * 6.5)}L${f1(b.x - ux * 13 + uy * 6.5)} ${f1(b.y - uy * 13 - ux * 6.5)}Z`; };
    out.push(s('g', { class: 'hot', 'data-hot': hot.id }, s('path', { class: 'hl', d: roundedPath(trimEnd(p, 8)) }), s('path', { class: 'hh', d: big(p[n - 2], p[n - 1]) }),
      hot.kind === 'both' ? s('path', { class: 'hh', d: big(p[1], p[0]) }) : s('circle', { class: 'hh', cx: p[0].x, cy: p[0].y, r: 4.5 })));
  }
  for (const id of portIds) {
    const r = rectOf(map.get(id));
    for (const side of SIDES) {
      const p = portPoint(r, side);
      out.push(s('g', {}, s('circle', { class: 'ph', 'data-port': side, 'data-of': id, cx: p.x, cy: p.y, r: 11 * k }), s('circle', { class: 'port' + (gesture && gesture.side === side && aimId === id ? ' on' : ''), cx: p.x, cy: p.y, r: 4.5 * k })));
    }
  }
  if (selEdge) {
    const id = [...x.edges][0], p = selEdge.pts;
    out.push(s('circle', { class: 'eh', 'data-end': 'from', 'data-of': id, cx: p[0].x, cy: p[0].y, r: 6 * k }), s('circle', { class: 'eh', 'data-end': 'to', 'data-of': id, cx: p[p.length - 1].x, cy: p[p.length - 1].y, r: 6 * k }));
  }
  for (const g of guides) out.push(s('path', { class: 'guide', d: `M${g[0]} ${g[1]}L${g[2]} ${g[3]}`, 'stroke-width': px }));
  if (marquee) out.push(s('rect', { class: 'marquee', x: marquee.x, y: marquee.y, width: marquee.w, height: marquee.h, 'stroke-width': px }));
  if (tempPath) out.push(s('path', { class: 'temp', d: tempPath }));
  layer.over.replaceChildren(...out);
}

const grid = $('grid'), gctx = grid.getContext('2d');
let gridKey = '', sceneZoom = 0;
function drawCamera() {
  const { w, h: hh } = stageSize(), dpr = window.devicePixelRatio || 1, px1 = v => Math.round(v * dpr) / dpr;
  scene.style.transform = live.style.transform = `translate(${px1(cam.x)}px,${px1(cam.y)}px)`;
  if (sceneZoom !== cam.zoom) { sceneZoom = cam.zoom; for (const g of [world, liveWorld]) g.setAttribute('transform', `scale(${cam.zoom})`); }
  const key = [cam.x, cam.y, cam.zoom, w, hh, dpr, doc.settings.grid].join();
  if (key !== gridKey) {
    gridKey = key;
    const W = Math.round(w * dpr), H = Math.round(hh * dpr);
    if (grid.width !== W || grid.height !== H) { grid.width = W; grid.height = H; }
    gctx.clearRect(0, 0, W, H);
    if (doc.settings.grid) {
      let step = 32; while (step * cam.zoom < 14) step *= 4;
      const px = step * cam.zoom, lw = Math.max(1, Math.round(dpr));
      for (const major of [false, true]) {
        gctx.fillStyle = major ? 'rgba(133,156,235,.17)' : 'rgba(133,156,235,.07)';
        for (let i = Math.ceil(-cam.x / px); i * px + cam.x < w; i++) if ((i % 4 === 0) === major) gctx.fillRect(Math.round((i * px + cam.x) * dpr), 0, lw, H);
        for (let i = Math.ceil(-cam.y / px); i * px + cam.y < hh; i++) if ((i % 4 === 0) === major) gctx.fillRect(0, Math.round((i * px + cam.y) * dpr), W, lw);
      }
    }
  }
  placeEditor();
  $('zoomPct').textContent = Math.round(tab().view.zoom * 100) + '%';
}

function stopCam() { cancelAnimationFrame(camAnim); camAnim = 0; cam = { ...tab().view }; }
function setView(v, animate) {
  const t = tab(), from = { ...cam };
  t.view = { x: f1(v.x), y: f1(v.y), zoom: clamp(v.zoom, ZMIN, ZMAX) };
  cancelAnimationFrame(camAnim); camAnim = 0; dirty();
  if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { cam = { ...t.view }; drawCamera(); return; }
  const start = performance.now(), to = t.view;
  const step = now => {
    const p = clamp((now - start) / 140, 0, 1), k = 1 - (1 - p) ** 3;
    cam = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, zoom: from.zoom + (to.zoom - from.zoom) * k };
    drawCamera(); camAnim = p < 1 ? requestAnimationFrame(step) : 0;
  };
  camAnim = requestAnimationFrame(step);
}
function zoomAt(factor, sx, sy, absolute) {
  stopCam();
  const { w, h: hh } = stageSize(); if (sx == null) { sx = w / 2; sy = hh / 2; }
  const z = clamp(absolute || cam.zoom * factor, ZMIN, ZMAX), k = z / cam.zoom;
  setView({ x: sx - (sx - cam.x) * k, y: sy - (sy - cam.y) * k, zoom: z }); schedule();
}
function fitAll() {
  const b = contentBounds(tab()), { w, h: hh } = stageSize();
  if (!b) return setView({ x: 0, y: 0, zoom: 1 }, true);
  const bottom = 72, z = clamp(Math.min((w - 96) / b.w, (hh - 48 - bottom) / b.h), ZMIN, 1);
  setView({ zoom: z, x: (w - b.w * z) / 2 - b.x * z, y: 48 + (hh - 48 - bottom - b.h * z) / 2 - b.y * z }, true);
}
function reveal(r) {
  const v = tab().view, { w, h: hh } = stageSize(), z = v.zoom, L = r.x * z + v.x, T = r.y * z + v.y, R = L + r.w * z, B = T + r.h * z;
  const mx = Math.min(100, w / 6), mt = 48, mb = 96; let dx = 0, dy = 0;
  if (R > w - mx) dx = w - mx - R; if (L + dx < mx) dx = mx - L;
  if (B > hh - mb) dy = hh - mb - B; if (T + dy < mt) dy = mt - T;
  if (dx || dy) setView({ x: v.x + dx, y: v.y + dy, zoom: z }, true);
}
