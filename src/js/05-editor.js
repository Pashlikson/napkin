// Один постійно сфокусований <textarea>: у спокої приймає клавіатуру полотна,
// а з першим символом стає редактором підпису (фокус не рухається, тож IME не рветься).
const ed = $('ed');
let editor = null; // { mode, id, isNew, anchor }
let composing = false; // триває складання символу (IME)

const cleanLabel = v => v.replace(/\r\n?/g, '\n').replace(/^\s*\n/, '').trim();
function focusCanvas() { if (document.activeElement !== ed) ed.focus({ preventScroll: true }); }

function openEditor(mode, id, opt = {}) {
  if (!txn) txnBegin();
  editor = { mode, id, isNew: !!opt.isNew, anchor: opt.anchor };
  hoverId = null; lastClick = { t: 0 }; // клік після введення тексту не продовжує подвійний клік
  ed.className = '';
  if (!opt.keepValue) {
    const o = mode === 'node' ? nodeById(id) : mode === 'edge' ? edgeById(id) : groupById(id);
    ed.value = o.label;
  }
  focusCanvas();
  if (!opt.keepValue) ed.select();
  flush();
  if (mode === 'node') reveal(rectOf(nodeById(id)));
}
function onEditorInput() {
  if (editor.mode === 'node') {
    const n = nodeById(editor.id);
    n.label = ed.value.replace(/\r\n?/g, '\n');
    if (editor.anchor) editor.anchor(n);
    flush(); reveal(rectOf(n));
  } else if (editor.mode === 'edge') { edgeById(editor.id).label = ed.value; flush(); }
  else { groupById(editor.id).label = ed.value; flush(); }
  dirty();
}
// Повертає id об'єкта, якщо він лишився з непорожнім текстом
function closeEditor(commit) {
  if (!editor) return null;
  if (composing) { ed.blur(); composing = false; } // браузер завершує складання, і текст потрапляє саме в цей редактор
  const { mode, id, isNew, anchor } = editor, text = cleanLabel(ed.value);
  editor = null; ed.value = ''; ed.className = 'idle'; ed.removeAttribute('style');
  let ok = null;
  if (commit && (text || mode === 'edge')) {
    const o = mode === 'node' ? nodeById(id) : mode === 'edge' ? edgeById(id) : groupById(id);
    o.label = text;
    const dup = mode === 'edge' && findDuplicate(tab(), o);
    if (dup) { txnCancel(); flashEdge(dup.id); }
    else { if (isNew && anchor) anchor(o); txnCommit(); ok = id; }
  } else txnCancel();
  flush();
  return ok;
}
function placeEditor() {
  if (!editor) return;
  const f = FONT[editor.mode], z = cam.zoom, k = Math.max(z, 0.8);
  let cx, cy, w;
  if (editor.mode === 'node') { const n = nodeById(editor.id), q = sizeOf(n); cx = n.x + q.w / 2; cy = n.y + q.cy; w = q.tw + 3; }
  else if (editor.mode === 'edge') {
    const r = routes.get(editor.id); if (!r) return;
    const b = r.label || labelBox({ label: ' ' }, r.pts);
    cx = b.x + b.w / 2; cy = b.y + b.h / 2; w = Math.max(b.w, 90);
  } else { const r = groupRect(groupById(editor.id), new Map(tab().nodes.map(n => [n.id, n]))); w = Math.max(160, r.w - 22); cx = r.x + 11 + w / 2; cy = r.y + 10; }
  const p = toScreen(cx, cy), st = ed.style;
  ed.className = editor.mode !== 'node' || z < 0.8 ? 'solid' : '';
  st.fontFamily = f.family; st.fontWeight = f.weight; st.fontSize = f.size + 'px'; st.lineHeight = f.lh + 'px'; st.textAlign = editor.mode === 'group' ? 'left' : 'center';
  st.width = w + 'px'; st.height = '0px';
  const hh = Math.max(f.lh, ed.scrollHeight); st.height = hh + 'px';
  st.left = p.x - w * k / 2 + 'px'; st.top = p.y - hh * k / 2 + 'px'; st.transform = `scale(${k})`;
}
function editorKey(e) {
  const node = editor.mode === 'node';
  if (e.key === 'Escape') { e.preventDefault(); closeEditor(false); return; }
  if (e.key === 'Tab') {
    e.preventDefault(); if (e.ctrlKey || e.altKey) return;
    const id = closeEditor(true); if (id && node) e.shiftKey ? addPrevious(id) : addNext(id);
  } else if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault(); const quiet = e.ctrlKey || e.metaKey, id = closeEditor(true);
    if (id && node && !quiet) addSibling(id);
  }
}
// Завершує будь-який активний ввід або жест перед іншою дією
function finishInput() {
  if (gesture) cancelGesture();
  if (linking) stopLinking();
  if (editor) closeEditor(true);
  const a = document.activeElement;
  if (a && a.closest && a.closest('.tab') && a.tagName === 'INPUT') a.blur();
}

// Без виділення друк починає новий незалежний блок, з виділенням літери є командами
const canStartTyping = () => !editor && !gesture && !statusPending && nothingSelected();
ed.addEventListener('compositionstart', () => { composing = true; if (canStartTyping()) startTypedNode(); });
ed.addEventListener('compositionend', () => { composing = false; if (!editor) ed.value = ''; });
ed.addEventListener('beforeinput', e => { if (!editor && !canStartTyping() && e.cancelable) e.preventDefault(); });
ed.addEventListener('input', () => {
  if (editor) return onEditorInput();
  if (!canStartTyping() || !ed.value.trim()) { ed.value = ''; return; }
  startTypedNode(); onEditorInput();
});
function startTypedNode() { if (linking) stopLinking(); newNodeAt(viewCentre(), 'process', true, true); }
