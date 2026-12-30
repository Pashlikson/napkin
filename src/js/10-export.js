// Mermaid, SVG, PNG. Кожен експорт працює зі знімком активної вкладки
function exportTab() {
  finishInput(); const t = JSON.parse(JSON.stringify(tab()));
  if (!t.nodes.length) { toast('Nothing to export yet'); return null; }
  return t;
}
function fileName(title) {
  let n = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/[. ]+$/, '').trim();
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n)) n = '_' + n;
  return /[^-\s_.]/.test(n) ? n : 'Napkin';
}

const MM = { '&': '#amp;', '"': '#quot;', '<': '#lt;', '>': '#gt;', '#': '#35;', '|': '#124;', '[': '#91;', ']': '#93;', '{': '#123;', '}': '#125;', '`': '#96;', '\\': '#92;', '*': '#42;', '_': '#95;', '~': '#126;' };
const mmText = v => v.split('\n').map(l => l.replace(/[&"<>#|[\]{}`\\*_~]/g, c => MM[c]).replace(/^(\s*\d+)([.)])/, (_, a, c) => a + `#${c.charCodeAt(0)};`).replace(/^(\s*)([-+])(?=\s)/, (_, a, c) => a + `#${c.charCodeAt(0)};`)).join('<br/>');
function toMermaid(t) {
  const id = new Map(t.nodes.map((n, i) => [n.id, 'n' + (i + 1)])), out = ['flowchart LR'];
  const wrapKind = { process: ['["', '"]'], terminal: ['(["', '"])'], decision: ['{"', '"}'], database: ['[("', '")]'], note: ['["Note: ', '"]'] };
  const line = (n, pad) => pad + id.get(n.id) + wrapKind[n.kind][0] + mmText(n.label) + wrapKind[n.kind][1];
  const grouped = new Set(t.groups.flatMap(g => g.members));
  t.groups.forEach((g, i) => {
    out.push(`  subgraph g${i + 1}["${mmText(oneLine(g.label))}"]`);
    for (const n of t.nodes) if (g.members.includes(n.id)) out.push(line(n, '    '));
    out.push('  end');
  });
  for (const n of t.nodes) if (!grouped.has(n.id)) out.push(line(n, '  '));
  for (const e of t.edges) out.push(`  ${id.get(e.from)} ${{ arrow: '-->', both: '<-->', dashed: '-.->' }[e.kind]}${e.label ? `|"${mmText(e.label)}"|` : ''} ${id.get(e.to)}`);
  STATUS.forEach((q, i) => {
    const ns = t.nodes.filter(n => n.status === i); if (!i || !ns.length) return;
    const c = 'st' + q.name; out.push(`  classDef ${c} stroke:${q.color},stroke-width:2px`, `  class ${ns.map(n => id.get(n.id)).join(',')} ${c}`);
  });
  return out.join('\n') + '\n';
}
function toSvg(t) {
  const b = contentBounds(t), x = Math.floor(b.x - 32), y = Math.floor(b.y - 32), w = Math.ceil(b.x + b.w + 32) - x, hh = Math.ceil(b.y + b.h + 32) - y;
  const map = new Map(t.nodes.map(n => [n.id, n])), r = routeAll(t);
  const root = s('svg', { width: w, height: hh, viewBox: `${x} ${y} ${w} ${hh}` }, s('title', { text: t.title }), s('rect', { x, y, width: w, height: hh, fill: COL.bg }));
  for (const g of t.groups) root.append(buildGroup(g, groupRect(g, map), true));
  for (const e of t.edges) root.append(buildEdge(e, r.get(e.id), true));
  for (const n of t.nodes) { const g = buildNode(n, true); g.setAttribute('transform', `translate(${f1(n.x)} ${f1(n.y)})`); root.append(g); }
  for (const e of t.edges) if (r.get(e.id).label) root.append(buildEdgeLabel(e, r.get(e.id).label));
  for (const e of root.querySelectorAll('*')) for (const a of ['class', 'data-n', 'data-e', 'data-g', 'pointer-events']) e.removeAttribute(a);
  // Символи, заборонені в XML 1.0, зламали б файл
  const xml = new XMLSerializer().serializeToString(root).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');
  return { xml: '<?xml version="1.0" encoding="UTF-8"?>\n' + xml, w, h: hh };
}
async function toPng(v) {
  const scale = Math.min(2, 8192 / Math.max(v.w, v.h), Math.sqrt(32e6 / (v.w * v.h)));
  const url = URL.createObjectURL(new Blob([v.xml], { type: 'image/svg+xml' }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.floor(v.w * scale)); c.height = Math.max(1, Math.floor(v.h * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/png')); if (!blob) throw new Error('empty image');
    return { blob, scale };
  } finally { URL.revokeObjectURL(url); }
}
function exportMermaid() { const t = exportTab(); if (t) download(fileName(t.title) + '.mmd', toMermaid(t), 'text/plain;charset=utf-8'); }
function exportSvg() { const t = exportTab(); if (t) download(fileName(t.title) + '.svg', toSvg(t).xml, 'image/svg+xml'); }
async function exportPng() {
  const t = exportTab(), ep = epoch; if (!t) return;
  try {
    const r = await toPng(toSvg(t)); if (ep !== epoch) return; // дані вже очищено
    download(fileName(t.title) + '.png', r.blob);
    if (r.scale < 2) toast(`Large sketch: PNG saved at ${r.scale.toFixed(2)}× instead of 2×`);
  } catch (err) { toast('PNG export failed. Try SVG', true); }
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (err) { /* запасний шлях нижче */ }
  const ta = h('textarea', { style: 'position:fixed;left:-999px;top:0' }), back = document.activeElement;
  ta.value = text; document.body.append(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
  ta.remove(); if (back) back.focus({ preventScroll: true });
  return ok;
}
const mdFence = text => '```mermaid\n' + text.trimEnd() + '\n```\n';
async function copyMermaid(markdown) {
  const t = exportTab(); if (!t) return;
  const raw = toMermaid(t), text = markdown ? mdFence(raw) : raw, what = markdown ? 'Mermaid (Markdown)' : 'Raw Mermaid';
  const ep = epoch, ok = await copyText(text); if (ep !== epoch) return;
  if (ok) return toast(what + ' copied');
  showDialog(close => {
    const ta = h('textarea', { readonly: true, 'data-focus': true, 'aria-label': 'Mermaid source' }); ta.value = text; ta.addEventListener('focus', () => ta.select());
    return [h('h2', { text: 'Copy ' + what }), h('p', { text: 'The browser blocked the clipboard. Press Ctrl+C to copy the selected text' + (markdown ? ', already wrapped in a ```mermaid block' : '') + '. Download saves a plain .mmd file.' }), ta,
      h('div', { class: 'acts' }, h('button', { text: 'Close', onclick: () => close(false) }), h('button', { class: 'go', text: 'Download .mmd', onclick: () => download(fileName(t.title) + '.mmd', raw, 'text/plain;charset=utf-8') }))];
  });
}
