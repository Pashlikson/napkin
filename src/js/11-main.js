// Старт
buildToolbar();
loadState();
stopCam(); renderTabs(); flush(); focusCanvas();
new ResizeObserver(() => { drawCamera(); }).observe($('stage'));
window.addEventListener('focus', () => { if (!dlg.open && !menuEl && document.activeElement === document.body) focusCanvas(); });
// Лише читання: діагностика й автотести
window.__napkin = Object.freeze({
  state: () => JSON.parse(serialize()),
  selection: () => { const x = rt().sel; return { nodes: [...x.nodes], edges: [...x.edges], group: x.group }; },
  history: () => ({ undo: rt().undo.length, redo: rt().redo.length }),
  routes: () => [...routes].map(([id, r]) => ({ id, pts: r.pts, label: r.label })),
  sizes: () => tab().nodes.map(n => ({ id: n.id, ...rectOf(n) })),
  mermaid: () => toMermaid(tab()), svg: () => toSvg(tab()).xml,
  editing: () => !!editor, version: VERSION
});
