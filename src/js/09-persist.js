// Autosave, збереження та імпорт .napkin.json, очищення
const KEY = 'napkin_v1_state', PREFIX = 'napkin_v1_', MAX_FILE = 10 * 1024 * 1024;
let storageOk = true, saveTimer = 0, pending = false, paused = true;

function setStatusText(text, bad) { const e = $('status'); if (e.textContent !== text) e.textContent = text; e.className = bad ? 'bad' : ''; $('backupBtn').hidden = !bad; }
// Незавершена правка: непорожній текст зберігається, порожній чернетковий вузол або drag — ні
function stableTab(t) {
  if (!txn || txn.tabId !== t.id) return t;
  const typed = editor && cleanLabel(ed.value);
  const c = JSON.parse(typed ? snapshot(t) : txn.before);
  if (typed) { const o = [...c.nodes, ...c.edges, ...c.groups].find(q => q.id === editor.id); if (o) o.label = typed; }
  return { ...t, ...c };
}
const serialize = () => JSON.stringify({ ...doc, tabs: doc.tabs.map(stableTab) });
function dirty() {
  if (paused) return;
  if (!storageOk) return setStatusText('Memory only', true);
  pending = true; if (!saveTimer) { setStatusText('Saving'); saveTimer = setTimeout(saveNow, 350); }
}
function saveNow() {
  clearTimeout(saveTimer); saveTimer = 0;
  if (!pending || !storageOk) return;
  try { localStorage.setItem(KEY, serialize()); pending = false; setStatusText('Saved locally'); }
  catch (err) { setStatusText('Save failed', true); }
}
window.addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

function loadState() {
  let raw = null, note = '';
  try { const k = PREFIX + 'probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); raw = localStorage.getItem(KEY); }
  catch (err) {
    storageOk = false;
    try { raw = localStorage.getItem(KEY); } catch (e2) { /* сховище повністю недоступне */ }
  }
  if (raw) {
    try { const d = validateDoc(JSON.parse(raw)); bumpUid(d); doc = d; }
    catch (err) { // не затираємо пошкоджений стан мовчки
      try { localStorage.setItem(PREFIX + 'damaged', raw); } catch (e2) { /* немає місця */ }
      note = 'Saved state was damaged. A raw copy is kept in local storage.';
    }
  }
  if (!doc) freshDoc();
  paused = false;
  setStatusText(storageOk ? 'Saved locally' : 'Memory only', !storageOk);
  if (note) toast(note, true);
}

function download(name, data, type) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
// Та сама канонічна схема, але з однією вкладкою
function saveDiagram() {
  const t = exportTab(); if (!t) return;
  download(fileName(t.title) + '.napkin.json', JSON.stringify({ ...doc, activeTabId: t.id, nextSketch: 1, tabs: [t] }, null, 2), 'application/json');
}
function backup() {
  finishInput();
  const d = new Date(), p = v => String(v).padStart(2, '0');
  download(`Napkin-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.napkin.json`, JSON.stringify(JSON.parse(serialize()), null, 2), 'application/json');
}
function importProject(text) {
  let d; try { d = validateDoc(JSON.parse(text)); } catch (err) { toast('Not imported: ' + (err instanceof SyntaxError ? 'invalid JSON' : err.message), true); return false; }
  finishInput();
  const added = d.tabs.map(t => ({ id: uid('t'), title: t.title, view: t.view, ...cloneParts(t) }));
  doc.tabs.push(...added); doc.nextSketch = Math.max(doc.nextSketch, d.nextSketch);
  doc.settings = d.settings; // сітка і snap як у файлі
  activate(added[Math.max(0, d.tabs.findIndex(t => t.id === d.activeTabId))].id);
  toast(added.length === 1 ? `Imported “${added[0].title}”` : `Imported ${added.length} tabs`); return true;
}
$('file').addEventListener('change', async () => {
  const f = $('file').files[0]; $('file').value = ''; if (!f) return;
  if (f.size > MAX_FILE) return toast('Not imported: file is larger than 10 MiB', true);
  let text; try { text = await f.text(); } catch (err) { return toast('Could not read the file', true); }
  importProject(text);
});
async function clearLocal() {
  if (!await confirmDialog('Clear local data?', 'All tabs will be closed and Napkin data in this browser removed. This cannot be undone. Back up first if you need it.', 'Clear data')) return;
  paused = true; clearTimeout(saveTimer); saveTimer = 0; pending = false;
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k); }
  catch (err) { paused = false; return toast('Could not clear local data', true); }
  freshDoc(); activate(doc.activeTabId); paused = false; toast('Local data cleared');
}
