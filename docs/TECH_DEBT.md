# Known Limitations and Technical Debt

This page lists the compromises in the current version of Napkin: what you may notice, why it works that way, and how it could be improved. Planned features are in [TO_DO.md](TO_DO.md). File names refer to [`src/js/`](../src/js).

## What users may notice

### Two open windows overwrite each other
Napkin autosaves to the browser's local storage. If it is open in two windows, the last one to save wins, and changes made in the other can be lost. Use one window at a time.

- **Where:** `09-persist.js`, `saveNow`
- **Possible fix:** detect changes from other windows with the `storage` event and revision numbers.

### Local storage is small and tied to one browser
Browsers usually allow about 5 MB. If a save does not fit, the header shows `Save failed` and a **Backup** button appears. Project files of up to 10 MiB can be imported, so a very large import may work on screen but fail to autosave. When Napkin is opened from disk, separate copies of `index.html` in the same browser may share the same sketches.

- **Where:** `09-persist.js`
- **Possible fix:** move storage to IndexedDB.

### Undo history is lost on reload
Sketches, zoom, position and settings are saved. Undo history and the current selection exist only while the page is open.

- **Where:** `02-model.js`, `runtime`
- **Possible fix:** store a size-limited history separately.

### Arrows can pass behind blocks
Napkin compares up to 16 simple routes for each arrow and picks the one with the shortest path and fewest crossings. In a dense diagram, every simple route may cross a block.

- **Where:** `03-geometry.js`, `bestRoute`
- **Possible fix:** full obstacle-avoiding routing.

### Long arrow labels can touch blocks
A label is placed at the freest of several points along its arrow. If none is free, it may touch a block, and on a short arrow it can hide most of the line. Moving the blocks apart helps.

- **Where:** `03-geometry.js`, `labelBox`
- **Possible fix:** place labels beside the line when space is tight.

### Some mice pan instead of zooming
Browsers do not report whether scrolling comes from a mouse or a trackpad, so Napkin guesses from the scroll step. A mouse with a smooth-scrolling wheel may be treated as a trackpad. Holding `Ctrl` while scrolling always zooms.

- **Where:** `08-input.js`, `wheel` handler
- **Possible fix:** a setting for wheel behaviour.

### Dragging a very large selection is slow
With 200 blocks and 300 arrows on a laptop with integrated graphics, dragging one block took about 17 ms per frame (95th percentile). Dragging all 200 blocks together took 67–100 ms, which is visibly less smooth. While a block is being dragged, its arrows are also drawn above other blocks.

- **Where:** `04-render.js`, `liftMoving` and `dropLifted`
- **Possible fix:** move the whole selection as one layer and recalculate only the arrows that leave it.

### Screen readers see the canvas as a text field
A hidden text field keeps keyboard focus so that the first typed letter is never lost and input methods for languages such as Japanese work. Screen readers therefore announce the canvas as a text field and do not describe the diagram.

- **Where:** `05-editor.js`
- **Possible fix:** the EditContext API, once browser support is wide enough, plus a text description of the diagram.

## For contributors

### History stores full snapshots
Each undo step keeps a full copy of the tab's content, up to 300 steps. This is simple and reliable but uses more memory on large diagrams.

- **Where:** `02-model.js`, `txnBegin` and `txnCommit`
- **Possible fix:** store only the differences between steps.

### All arrow routes are recalculated on every redraw
This takes a few milliseconds with 200 blocks and 300 arrows, and the cost grows with diagram size.

- **Where:** `03-geometry.js`, `routeAll`
- **Possible fix:** cache routes whose surroundings have not changed.

### Clipboard fallback uses a deprecated API
If the modern clipboard API is unavailable, Napkin tries `document.execCommand('copy')` and then offers the text for manual copying.

- **Where:** `10-export.js`, `copyText`
- **Possible fix:** remove the fallback when the modern API is dependable for pages opened from disk.

### Closing a dialog needs a focus workaround
Chrome returns focus to the canvas before it is ready for typing, which used to drop the first letter. Napkin resets the focus itself.

- **Where:** `07-ui.js`, `showDialog`
- **Possible fix:** retest in newer browser versions and remove the workaround if it is no longer needed.

### A diagnostic object is present in the released page
`window.__napkin` gives read-only access to the current state. The automated tests depend on it.

- **Where:** `11-main.js`
- **Possible fix:** include it only in test builds.

### Keyboard layouts are simulated in tests
Tests send key events that match English and Ukrainian layouts, and simulate an input method for Japanese. They do not use the operating system's real layouts or input methods, so check those by hand after changing keyboard handling.

- **Where:** `tests/lib.py`
