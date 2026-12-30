// Autosave, збереження та імпорт .napkin.json, очищення
const KEY = 'napkin_v1_state', PREFIX = 'napkin_v1_', MAX_FILE = 10 * 1024 * 1024;
let storageOk = true, saveTimer = 0, paused = true;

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

// ---- Спільне сховище кількох вікон ----
// base: точний рядок, який це вікно востаннє прочитало або записало (null: ключа немає). Писати можна лише поверх base.
// Поле sync додається тільки під час запису в сховище: в експорт і резервні копії воно не потрапляє, старі версії його ігнорують.
const LOCK = PREFIX + 'write', DRAFT = PREFIX + 'draft_', LOCK_HOLD = 40;
const randomId = () => Array.from(crypto.getRandomValues(new Uint32Array(3)), v => v.toString(36)).join('');
const writer = randomId();
let base = null, changes = 0, saved = 0; // changes: лічильник змін, saved: скільки з них уже в сховищі
let baseAt = 0, emptySince = 0; // коли це вікно дізналося про base і коли востаннє бачило сховище порожнім
function setBase(raw) { base = raw; baseAt = Date.now(); if (raw === null) emptySince = baseAt; }
const rootOf = raw => { const q = syncOf(raw); return q && Number.isFinite(q.root) ? q.root : 0; };
let conflict = null;   // null | { lost, cleared, wiped }: інше вікно змінило сховище, автозапис зупинено. wiped: дані хоч раз було очищено, стирається лише разом із конфліктом
let recovery = null;   // { raw, kind }: збережене не читається, ключ не чіпаємо
let epoch = 0;         // зростає після очищення: запізнілі асинхронні дії себе скасовують
let locksOk = !!(navigator.locks && navigator.locks.request);

const unsaved = () => saved !== changes || !!(conflict && conflict.lost);
const parseRaw = raw => { try { return JSON.parse(raw); } catch (err) { return null; } };
const syncOf = raw => { const d = raw && parseRaw(raw); return (d && typeof d === 'object' && d.sync && typeof d.sync === 'object' && d.sync) || null; };
// Ідентичність версії: випадковий токен запису, а для даних старої версії без sync — відбиток рядка
const tokenOf = raw => {
  if (raw === null) return null;
  const q = syncOf(raw); if (q && typeof q.token === 'string') return q.token;
  let x = 0; for (let i = 0; i < raw.length; i++) x = (Math.imul(x, 31) + raw.charCodeAt(i)) | 0;
  return `raw:${raw.length}:${x}`;
};
const readKey = () => localStorage.getItem(KEY);
const tabContent = t => JSON.stringify([t.title, t.nodes, t.edges, t.groups]);
function savedDoc(raw) { try { return raw ? validateDoc(JSON.parse(raw)) : null; } catch (err) { return null; } }
const contentOf = d => d && JSON.stringify([d.tabs.map(t => [t.id, tabContent(t)]), d.settings]);
function draftKeys() { try { return Object.keys(localStorage).filter(k => k.startsWith(DRAFT)); } catch (err) { return []; } }

function dirty() {
  if (paused) return;
  changes++;
  if (!storageOk) return setStatusText('Memory only', true);
  if (recovery || conflict) setStatusText('Not saved', true); else if (!saveTimer) setStatusText('Saving');
  if (!saveTimer) saveTimer = setTimeout(saveNow, 350);
}
function record() {
  // root: з якої миті почався цей ряд версій (очищення починає новий); past: останні версії, на які спирається запис
  const prev = syncOf(base), root = base === null ? emptySince : rootOf(base), past = base === null ? [] : [...(prev && Array.isArray(prev.past) ? prev.past : []).slice(-19), tokenOf(base)];
  return JSON.stringify({ ...JSON.parse(serialize()), sync: { rev: (prev && prev.rev || 0) + 1, writer, token: randomId(), base: tokenOf(base), root, past, at: Date.now(), n: changes } });
}
// Синхронне «порівняти й записати». Викликати всередині критичної секції.
function commitSave() {
  if (paused || !storageOk || recovery || conflict || !unsaved()) return;
  try {
    const cur = readKey();
    if (cur !== base && !adoptBase(cur)) return enterConflict(cur);
    if (!unsaved()) return setStatusText('Saved locally');
    const raw = record(), n = changes;
    localStorage.setItem(KEY, raw);
    if (readKey() !== raw) throw new Error('not stored');
    setBase(raw); saved = n;
  } catch (err) { setStatusText('Save failed', true); return; }
  setStatusText('Saved locally');
  if (locksOk) dropDrafts();
}
function saveNow() {
  clearTimeout(saveTimer); saveTimer = 0;
  if (paused || !storageOk || !unsaved()) return;
  if (recovery || conflict) { writeDraft(); return; }
  if (!locksOk) return saveUncoordinated();
  // Блокування тримаємо ще мить після запису: сусіднє вікно дізнається про нове значення localStorage не миттєво
  const slow = setTimeout(() => { if (writeDraft()) setStatusText('Kept as draft', true); }, 4000); // блокування не дають: принаймні чернетка
  navigator.locks.request(LOCK, async () => { clearTimeout(slow); commitSave(); await new Promise(r => setTimeout(r, LOCK_HOLD)); })
    .catch(() => { clearTimeout(slow); locksOk = false; saveNow(); });
}
// Без Web Locks: спершу незалежна чернетка, потім запис і перевірка, що саме він уцілів
function saveUncoordinated() {
  checkExternal(); if (conflict || !unsaved()) return; // чуже очищення чи зміну видно вже зараз
  writeDraft(); commitSave();
  if (!conflict) setTimeout(() => { checkExternal(); if (!conflict && !unsaved()) dropDrafts(); }, 250);
}

// Чернетка цього вікна: окремий ключ, який не конкурує з основним
let draftSources = []; // чернетки, вже підхоплені цим вікном: { k, raw }
const taken = k => draftSources.some(d => d.k === k && d.raw === localStorage.getItem(k));
// Власник міг дописати чернетку після того, як ми її прочитали: таку не видаляємо
function dropDraft(d) { const cur = localStorage.getItem(d.k); if (cur === d.raw) localStorage.removeItem(d.k); return cur === d.raw || cur === null; }
function dropSources() {
  const list = draftSources.filter(d => d.k !== DRAFT + writer); draftSources = [];
  if (list.map(dropDraft).includes(false)) setTimeout(offerDraft);
}
function writeDraft() {
  if (paused || !storageOk || !unsaved()) return false;
  if (conflict) noteWipe(readKey());
  const d = JSON.parse(serialize());
  if (conflict) { d.tabs = myTabs(); if (!d.tabs.length) return false; } // лише моя робота: очищене в іншому вікні назад не записуємо
  try { localStorage.setItem(DRAFT + writer, JSON.stringify({ ...d, sync: { writer, base: tokenOf(base), n: changes, at: Date.now(), partial: !!conflict } })); }
  catch (err) { return false; }
  dropSources(); return true;
}
function dropDrafts() { try { localStorage.removeItem(DRAFT + writer); dropSources(); } catch (err) { /* сховище зникло */ } }

// Втрачати нічого, просто беремо нову базу: інше вікно змінило лише вигляд (зум, активну вкладку) або вже зберегло те саме, що й у мене
function adoptBase(cur) {
  const theirs = cur === null ? null : savedDoc(cur); if (!theirs) return false;
  const key = contentOf(theirs);
  if (contentOf(savedDoc(serialize())) === key) { setBase(cur); saved = changes; dropDrafts(); setStatusText('Saved locally'); return true; }
  if (base === null || contentOf(savedDoc(base)) !== key) return false;
  setBase(cur); return true;
}
// Сховище спорожніло вже після того, як ми бачили в ньому base: її вміст видалено навмисно
function noteWipe(cur) { if (cur === null || (base !== null && rootOf(cur) > baseAt)) conflict.wiped = true; }
function enterConflict(cur) {
  const q = syncOf(cur), mine = tokenOf(base);
  // lost: чужий запис не спирався на мою останню версію, отже вона існує тільки в цьому вікні
  if (!conflict) conflict = { lost: cur !== null && base !== null && !(q && (q.base === mine || (Array.isArray(q.past) && q.past.includes(mine)))), cleared: cur === null };
  else conflict.cleared = cur === null;
  noteWipe(cur); if (conflict.wiped) conflict.lost = false;
  setStatusText(unsaved() ? 'Not saved' : 'Changed elsewhere', true);
  writeDraft();
  showConflict();
}
// У цьому вікні ще нічого не робили: просто показуємо свіжі збережені дані
function followSaved(cur) {
  const d = savedDoc(cur); if (!d) return false;
  if (contentOf(d) !== contentOf(savedDoc(base))) { closeMenu(false); if (linking) stopLinking(); askStatus(false); edgeAnchor = null; if (notice) hideNotice(); paused = true; bumpUid(d); doc = d; runtime.clear(); drawn.tab = null; activate(d.activeTabId); paused = false; }
  setBase(cur); setStatusText('Saved locally'); offerDraft(); return true;
}
// Щось розпочато, але ще не змінено: відкритий діалог, назва вкладки, порожня правка, перетягування
const busy = () => dlg.open || !!gesture || !!txn || composing || !!tabDrag || !!document.querySelector('.tab input');
let followTimer = 0;
function checkExternal() {
  clearTimeout(followTimer);
  if (paused || !storageOk || recovery) return;
  let cur; try { cur = readKey(); } catch (err) { return; }
  if (cur === base && !conflict) return;
  if (!conflict && !changes && cur !== null && savedDoc(cur)) {
    if (busy()) { followTimer = setTimeout(checkExternal, 300); return; }
    if (followSaved(cur)) return;
  }
  if (conflict) noteWipe(cur);
  if (conflict ? (cur === null) !== conflict.cleared : !adoptBase(cur)) enterConflict(cur);
}
window.addEventListener('storage', e => {
  if (e.key === null || e.key === KEY) checkExternal();
  if (offered && (e.key === null || e.key === offered)) { hideNotice(); offerDraft(); } // запропоновану чернетку змінено або вже збережено
});
window.addEventListener('focus', checkExternal);
window.addEventListener('pageshow', e => { if (e.persisted) checkExternal(); });

// Мої вкладки, яких немає у збереженій версії або які я змінив
function myTabs(cur) {
  const ref = conflict && conflict.lost && !conflict.wiped ? savedDoc(cur === undefined ? readKey() : cur) : savedDoc(base);
  const same = new Map(ref ? ref.tabs.map(t => [t.id, tabContent(t)]) : []);
  return (savedDoc(serialize()) || JSON.parse(serialize())).tabs.filter(t => t.nodes.length && same.get(t.id) !== tabContent(t));
}
function addCopies(tabs, suffix) {
  const added = tabs.map(t => ({ id: uid('t'), title: t.title.slice(0, 80 - suffix.length) + suffix, view: { ...t.view }, ...cloneParts(t) }));
  doc.tabs.push(...added); activate(added[0].id); return added.length;
}
const plural = n => n === 1 ? '1 sketch' : n + ' sketches';
// Відкриває збережену версію та додає мої змінені схеми окремими вкладками. Графи не зливаються.
function keepAsCopies() {
  finishInput(); let cur; try { cur = readKey(); } catch (err) { return toast('Could not read saved data', true); }
  const theirs = savedDoc(cur); if (cur !== null && !theirs) return toast('The saved version cannot be read. Back up your version first', true);
  const mine = conflict.cleared || cur === null ? JSON.parse(serialize()).tabs.filter(t => t.nodes.length) : myTabs(cur);
  if (!mine.length) return toast('You have no changed sketches to add. Reload the saved version', true);
  if (theirs && theirs.tabs.length + mine.length > MAX_TABS) return toast(`There is no room: Napkin opens up to ${MAX_TABS} tabs. Back up your version`, true);
  runtime.clear(); if (theirs) { bumpUid(theirs); doc = theirs; } else freshDoc();
  setBase(cur); conflict = null; saved = changes; hideNotice();
  const blank = !theirs && doc.tabs[0], n = addCopies(mine, theirs ? ' (my copy)' : '');
  if (blank) { doc.tabs.splice(doc.tabs.indexOf(blank), 1); renderTabs(); }
  toast(`Added ${plural(n)} from this window`); offerDraft();
}
async function reloadSaved() {
  finishInput();
  if (unsaved() && !await confirmDialog('Discard unsaved changes?', 'Changes made in this window since the last save will be lost. Use Backup my version first if you need them.', 'Discard and reload')) return;
  clearTimeout(saveTimer); saveTimer = 0; dropDrafts(); paused = true; location.reload();
}
function showConflict() {
  const c = conflict;
  showNotice(c.cleared ? 'Saved data was cleared in another window' : 'Saved data was changed in another window',
    'Autosave is paused here so that neither version is overwritten.' + (unsaved() ? ' This window has work that is not saved.' : ''),
    [{ name: 'Backup my version', run: backup }, { name: 'Add my sketches as copies', run: keepAsCopies }, { name: c.cleared ? 'Start empty' : 'Reload saved version', cls: 'danger', run: reloadSaved }]);
}

// Повідомлення над полотном: лишається, доки не вирішено
let notice = null, offered = ''; // offered: ключ чернетки, про яку зараз повідомляємо
function showNotice(title, text, actions) {
  notice = actions; offered = '';
  $('notice').replaceChildren(h('b', { text: title }), h('p', { text }), h('div', { class: 'acts' }, ...actions.map(a => h('button', { class: a.cls || '', text: a.name, onclick: a.run }))));
  $('notice').hidden = false;
}
function hideNotice() { notice = null; offered = ''; $('notice').hidden = true; $('notice').replaceChildren(); }
const noticeItems = () => notice ? [null, { head: 'Unresolved' }, ...notice.map(a => ({ name: a.name, danger: a.cls === 'danger', run: a.run }))] : [];
$('notice').addEventListener('mousedown', e => e.preventDefault());

// Закриття сторінки не може чекати на блокування, тому незбережене синхронно йде в чернетку цього вікна
function saveOnExit() {
  checkExternal(); // повідомлення про чужі зміни могло ще не дійти
  if (paused || !storageOk || !unsaved() || writeDraft() || recovery || conflict) return;
  commitSave(); // для чернетки не вистачило місця: звичайний запис із перевіркою бази
}
window.addEventListener('pagehide', saveOnExit);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

function loadState() {
  let raw = null, note = '', full = false;
  try { raw = readKey(); } catch (err) { storageOk = false; note = 'Browser storage cannot be read. Work is kept only until this page closes'; }
  if (storageOk) try { const k = PREFIX + 'probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); }
  catch (err) {
    if (err && err.name === 'QuotaExceededError') { full = true; note = 'Browser storage is full. New changes may not be saved: make a backup'; }
    else { storageOk = false; note = 'Browser storage is read-only. Changes are kept only until this page closes'; }
  }
  setBase(raw);
  if (raw !== null) {
    try { const d = validateDoc(JSON.parse(raw)); bumpUid(d); doc = d; }
    catch (err) { recovery = { raw, kind: err instanceof SyntaxError ? 'syntax' : err.kind || 'invalid' }; }
  }
  if (!doc) freshDoc();
  paused = false;
  if (!recovery) resumeDraft();
  if (recovery) setStatusText('Not saved', true);
  else if (!unsaved()) setStatusText(!storageOk ? 'Memory only' : full ? 'Storage full' : 'Saved locally', !storageOk || full);
  if (recovery) showRecovery(); else offerDraft();
  if (note) toast(note, true);
}
const readDraft = k => { const raw = localStorage.getItem(k); return { k, raw, sync: syncOf(raw), doc: savedDoc(raw) }; };
// Чернетка, що продовжує саме збережену версію, підхоплюється одразу: це текст, введений перед закриттям
function resumeDraft() {
  if (!storageOk) return;
  const main = syncOf(base), list = draftKeys().map(readDraft).filter(d => d.doc && d.sync).sort((a, b) => b.sync.at - a.sync.at);
  for (const d of list) {
    if (d.sync.partial) continue; // не повний набір вкладок: лише пропонуємо
    const sameWriter = main && main.writer === d.sync.writer;
    if (sameWriter && main.n >= d.sync.n) { dropDraft(d); continue; }
    if (sameWriter || d.sync.base === tokenOf(base)) { bumpUid(d.doc); doc = d.doc; draftSources = [d]; dirty(); return; }
  }
}
function offerDraft() {
  if (!storageOk || conflict || recovery || notice) return;
  const k = draftKeys().find(q => q !== DRAFT + writer && !taken(q)); if (!k) return;
  const d = readDraft(k), next = () => { if (conflict) return showConflict(); hideNotice(); offerDraft(); }; // поки діалог був відкритий, міг виникнути конфлікт
  const fresh = () => { if (localStorage.getItem(k) === d.raw) return true; next(); toast('That draft has just changed. Check it again', true); return false; };
  const drop = () => { if (fresh()) { dropDraft(d); next(); } };
  const get = { name: 'Download draft', run: () => fresh() && download('Napkin-draft.napkin.json', d.doc ? JSON.stringify(d.doc, null, 2) : d.raw, 'application/json') };
  const discard = { name: 'Discard draft', cls: 'danger', run: async () => { if (await confirmDialog('Discard this draft?', 'The unsaved changes in it will be deleted from this browser.', 'Discard')) drop(); } };
  const known = new Map(doc.tabs.map(t => [t.id, tabContent(t)])), mine = d.doc ? d.doc.tabs.filter(t => t.nodes.length && known.get(t.id) !== tabContent(t)) : [];
  if (d.doc && !mine.length) { dropDraft(d); return offerDraft(); }
  showNotice('Unsaved changes from another window', 'They were not merged with your saved sketches. If that window is still open, it may be using this draft.',
    d.doc ? [{ name: `Add ${plural(mine.length)} as copies`, cls: 'go', run: () => { finishInput(); if (!fresh() || !roomFor(mine.length)) return; draftSources.push(d); addCopies(mine, ' (draft)'); hideNotice(); offerDraft(); } }, get, discard] : [get, discard]);
  offered = k;
}

const WHY = {
  syntax: ['Saved data is damaged', 'It is not valid JSON, so your sketches could not be opened.'],
  version: ['Saved data needs another version of Napkin', 'It uses a data format that this version does not know.'],
  invalid: ['Saved data is damaged', 'Its contents do not match the Napkin format.']
};
function showRecovery() {
  const [title, text] = WHY[recovery.kind], kept = draftKeys().filter(k => k !== DRAFT + writer && !taken(k)).map(readDraft).filter(d => d.doc && d.doc.tabs.some(t => t.nodes.length)); // робота з попередніх спроб
  showNotice(title, text + ' The original is untouched. Autosave is off until you decide.', [
    { name: 'Download recovery file', cls: 'go', run: () => download('Napkin-recovery.json', recovery.raw, 'application/json') },
    ...(kept.length ? [{ name: `Open unsaved work (${plural(kept.flatMap(d => d.doc.tabs).filter(t => t.nodes.length).length)})`, run: () => {
      if (kept.some(d => localStorage.getItem(d.k) !== d.raw)) { showRecovery(); return toast('Unsaved work has just changed. Check it again', true); }
      finishInput(); const list = kept.flatMap(d => d.doc.tabs).filter(t => t.nodes.length); if (!roomFor(list.length)) return;
      draftSources.push(...kept); addCopies(list, ''); saveNow(); showRecovery();
    } }] : []),
    { name: 'Retry', run: retryLoad }, { name: 'Reset…', cls: 'danger', run: resetSaved }]);
}
function retryLoad() {
  let cur; try { cur = readKey(); } catch (err) { return toast('Browser storage cannot be read', true); }
  if (cur !== null && !savedDoc(cur)) { setBase(cur); recovery.raw = cur; return toast('Still cannot read the saved data', true); }
  finishInput(); if (unsaved() && !writeDraft()) return toast('Back up the current sketch first: there is no room to keep it', true);
  paused = true; location.reload();
}
async function resetSaved() {
  if (!await confirmDialog('Delete the damaged data?', 'The unreadable saved data will be removed from this browser. Download the recovery file first if you may need it. This cannot be undone.', 'Delete and continue')) return;
  try {
    if (readKey() !== recovery.raw) return retryLoad();
    localStorage.removeItem(KEY); if (readKey() !== null) throw new Error('not removed');
  } catch (err) { return toast('Could not reset: browser storage refused the change', true); }
  recovery = null; setBase(null); hideNotice();
  if (unsaved()) { setStatusText('Saving'); saveNow(); } else setStatusText('Saved locally');
  offerDraft();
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
  if (!roomFor(d.tabs.length)) return false;
  finishInput();
  const added = d.tabs.map(t => ({ id: uid('t'), title: t.title, view: t.view, ...cloneParts(t) }));
  doc.tabs.push(...added); doc.nextSketch = Math.max(doc.nextSketch, d.nextSketch);
  doc.settings = d.settings; // сітка і snap як у файлі
  activate(added[Math.max(0, d.tabs.findIndex(t => t.id === d.activeTabId))].id);
  toast(added.length === 1 ? `Imported “${added[0].title}”` : `Imported ${added.length} tabs`); return true;
}
$('file').addEventListener('change', async () => {
  const f = $('file').files[0], ep = epoch; $('file').value = ''; if (!f) return;
  if (f.size > MAX_FILE) return toast('Not imported: file is larger than 10 MiB', true);
  let text; try { text = await f.text(); } catch (err) { return toast('Could not read the file', true); }
  if (ep !== epoch) return;
  importProject(text);
});
async function clearLocal() {
  if (!await confirmDialog('Clear local data?', 'All tabs will be closed and Napkin data in this browser removed, including drafts and closed tabs. This cannot be undone. Back up first if you need it.', 'Clear data')) return;
  if (gesture) cancelGesture();
  const wipe = () => {
    if (!storageOk) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
    if (Object.keys(localStorage).some(k => k.startsWith(PREFIX))) throw new Error('not removed');
  };
  // Під тим самим блокуванням, що й запис: інакше запізніле збереження могло б повернути дані
  let entered = false; const all = () => { entered = true; wipe(); resetMemory(); };
  try {
    if (locksOk && storageOk) try { await navigator.locks.request(LOCK, async () => { all(); await new Promise(r => setTimeout(r, LOCK_HOLD)); }); } catch (err) { if (entered) throw err; locksOk = false; }
    if (!entered) all();
  } catch (err) { return toast('Could not clear local data: browser storage refused the change', true); }
  toast(storageOk ? 'Local data cleared' : 'This window is cleared. Browser storage is unavailable, so saved data there was not removed', !storageOk);
}
function resetMemory() {
  epoch++; paused = true; clearTimeout(saveTimer); saveTimer = 0;
  if (editor) closeEditor(false); if (linking) stopLinking(); askStatus(false); endTabDrag(false);
  txn = null; clip = null; closedTabs = []; draftSources = []; edgeAnchor = null; flashId = null; ed.value = '';
  setBase(null); conflict = null; recovery = null; hideNotice();
  widths.clear(); sizes.clear(); measureEl.textContent = '';
  freshDoc(); activate(doc.activeTabId); saved = changes; paused = false;
  setStatusText(storageOk ? 'Saved locally' : 'Memory only', !storageOk);
}
