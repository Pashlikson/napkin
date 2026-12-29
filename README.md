# Napkin

**Think. Sketch. Connect.**

Napkin is an offline diagram scratchpad for people who think in systems. Sketch a flow at the speed of a conversation, then share it as Mermaid, SVG or PNG.

- **[Live Demo](https://pashlikson.github.io/napkin/)**: opens in the browser, nothing to install.
- **Offline Use**: download [`index.html`](index.html) and double-click it. That one file is the whole app.

![An order flow in Napkin with statuses, labelled arrows and a group](docs/screenshots/hero.png)

## Why Napkin

Napkin is for solution owners, analysts, architects and anyone who has to draw a process while people are still describing it. Most diagram tools make you stop listening to pick a shape, drag it into place and hunt for a connector. Napkin keeps your hands on the keyboard: type a name, press `Tab`, type the next one.

- **Keyboard-first.** Chains, branches, shapes and statuses need no mouse. The mouse covers the same actions through the toolbar, block ports and context menus.
- **Private by design.** No server, account, telemetry or external requests. Your sketches stay in your browser's local storage unless you export them.
- **One file.** HTML, CSS and plain JavaScript in a single `index.html`, about 110 KB, with no third-party libraries.

## Quick Start (60-Second Flow)

1. Open Napkin and type `Telegram`. The first block appears as you type.
2. Press `Tab`, type `Webhook`, press `Tab`, type `CRM`, then press `Ctrl+Enter`. You have three blocks and two arrows.
3. Press `Enter` on a block to add a sibling below it. If the block has one incoming arrow, the sibling branches from the same source.
4. Press `Shift+Tab` on a block to add something before it.
5. Press `C`, choose a target with the arrow keys and press `Enter` to connect two existing blocks.
6. Press `1`–`5` to change the shape, or `S` and then `0`–`5` to set a status.
7. The conversation changed direction? `Alt+N` opens a clean tab. `Alt+[` and `Alt+]` move between tabs, and each one keeps its own zoom, position, selection and undo history while the page is open.

![Adding a sibling block from the keyboard](docs/screenshots/typing.png)

## Features & Shortcuts

- **Shapes:** Process, Terminal, Decision, Database and Note.
- **Statuses:** Current, Problem `!`, Proposed `✓`, Unknown `?`, External `↗` and Automation `⚡`. Each marked status has a symbol as well as a colour.
- **Arrows:** one-way, two-way and dashed, with optional labels and automatic routing.
- **Groups:** a named frame that follows its blocks.
- **Tabs:** independent sketches you can rename, duplicate and close.
- **Editing:** alignment guides, 8 px snap, copy and paste between tabs, and up to 300 undo steps per tab.
- **Autosave:** the header shows whether your work is saved locally.

![Context menu with shapes and statuses](docs/screenshots/context-menu.png)

| Key | Action |
|---|---|
| Type | Create the first block on an empty canvas |
| `Insert` | Add an independent block |
| `Tab` / `Shift+Tab` | Add the next / previous block |
| `Enter` | Add a sibling block |
| `Shift+Enter` / `Ctrl+Enter` | New line in a label / finish the label |
| `F2` | Edit the selected label |
| `1`–`5` | Process, Terminal, Decision, Database, Note |
| `S`, then `0`–`5` | Set the status |
| `C` | Connect the selected block to another |
| `R` / `L` | Reverse the selected arrow / change its line type |
| Arrows / `Shift`+arrows | Move between blocks / move the selection by 8 px |
| `D` / `Delete` | Duplicate / delete |
| `G` / `Shift+G` | Group / ungroup |
| `Ctrl+A`, `Ctrl+C`, `Ctrl+X`, `Ctrl+V` | Select all, copy, cut, paste |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `Space`+drag or middle button | Pan |
| `+` / `-` / `0` / `F` | Zoom in / zoom out / 100% / fit all |
| `Alt+N`, `Alt+[`, `Alt+]` | New, previous, next tab |
| `E` | Open the Export menu (`E`, then `C` copies Mermaid) |
| `Esc` | Cancel or clear the selection |
| `?` | Show all shortcuts |

Letter shortcuts follow the physical key, so they work in both English and Ukrainian layouts. The mouse wheel zooms; on a trackpad, two fingers pan and a pinch zooms.

## Export & Project Files

![Export menu](docs/screenshots/export-menu.png)

| Command | Result |
|---|---|
| **Export → SVG** | Self-contained vector file of the whole diagram |
| **Export → PNG** | 2× image; very large diagrams are scaled down to fit browser limits |
| **Export → Mermaid** | Plain `.mmd` file |
| **Export → Copy Mermaid (Markdown)** | Mermaid in a fenced code block for Obsidian, GitHub and Linear |
| **Export → Copy raw Mermaid** | Mermaid without backticks for mermaid.live and other editors |
| **File → Save diagram** | The active tab as `.napkin.json` |
| **File → Save all tabs** | Every tab in one `.napkin.json` backup |
| **File → Import project…** | Opens either kind of file in new tabs and leaves your open sketches unchanged |

Mermaid keeps blocks, labels, arrows, groups and status colours, but lays the diagram out itself. Use `.napkin.json` to keep exact positions. Importing a project also applies its grid and snap settings.

Sketches live in the storage of one browser on one device. Clearing browser data removes them, so save a project file for anything you want to keep. Use one Napkin window at a time: two open windows overwrite each other's autosave.

## Development & Testing

The app is written as small plain-JavaScript files and assembled into `index.html` by a script with no dependencies. Edit `src/`, not `index.html`.

```text
src/
  index.html      page template
  styles.css      styles
  logo.svg        header logo
  favicon.svg     tab icon
  js/             model, geometry, rendering, editor, commands, UI, input, storage, export
build.js          builds index.html
docs/             screenshots, known limitations and roadmap
tests/            browser tests and the README screenshot script
```

Build with Node.js:

```bash
node build.js
```

The tests need Python 3, Playwright for Python, and installed Google Chrome and Microsoft Edge. Mermaid is used only to check that exported diagrams render, so install it outside the project or let `.gitignore` skip `node_modules/`.

```bash
pip install playwright
npm install --no-save mermaid@11
python tests/run_all.py --mermaid node_modules/mermaid/dist/mermaid.min.js
```

Add `--channel msedge` to run the suite in Edge. Labels such as `G01` in the output are the project's acceptance checks. To refresh the images in this README, run `python tests/make_screenshots.py`.

Napkin is tested in desktop Chrome and Edge on Windows. See the [known limitations](docs/TECH_DEBT.md) and the [roadmap](docs/TO_DO.md).

## License & Author

Released under the [MIT License](LICENSE). Made by [Pashlikson](https://github.com/Pashlikson).
