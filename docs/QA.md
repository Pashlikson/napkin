# Test Report: 1.0.0

Tested file: `index.html`, 153,833 bytes, SHA-256 `cb1086a9ec61d08555df33026748a62f97c0f7a2b93a3fa7ccb843bca6475216`.

The commit, deployment and downloadable file are linked from the [release page](https://github.com/Pashlikson/napkin/releases/tag/v1.0.0).

## Environment

| | |
|---|---|
| OS | Windows 10 Pro 22H2 (19045) |
| Computer | Intel Core i7-8650U, 4 cores / 8 threads, 16 GB RAM |
| Browsers | Chrome 158.0.8127.108, Edge 159.0.4402.78, headless |
| Tools | Node.js 24.19.0, Python 3.12.7, Playwright 1.61.0, Mermaid 11.17.2 |

## Results

<!-- results -->
The full suite runs twice in a row in each browser. Performance is measured after the other tests, with nothing else running.

## What Is Covered

| Check | Scope |
|---|---|
| G01 | Works offline as one file, from `file://` and over HTTP |
| G02 | Starts within a second and builds a chain, English and Ukrainian input |
| G03, G04 | Complete diagram with the keyboard only, and with the mouse only |
| G05 | Tabs: order, closing, reopening, undo, 30 tabs |
| G06 | Saving, project files, damaged files, data from the previous build and rollback to it |
| G07 | 100 undo and redo steps; five random runs of 300 actions |
| G08 | Mermaid output rendered with the real library, including every arrow direction |
| G09, G10 | SVG and PNG export; no data from other tabs in exported files |
| G11 | Layout at 1280 × 720 and 1920 × 1080 |
| G12 | Frame times with 200 blocks and 300 arrows |
| Stress | 30 rounds of edits in two windows for each of 8 combinations: HTTP or `file://`, with or without Web Locks, in turn or together |

G13, building a real diagram by hand within 60 seconds, needs a person and is **not covered** here.

## Before and After

The regression tests were also run on the previous build, where they fail.

| Problem | Previous build | 1.0.0 |
|---|---|---|
| Two windows edit at the same time | The first window's sketch was lost | Both are kept; conflicts are shown |
| Clear local data with another window open | Cleared sketches could return | They stay cleared |
| Damaged saved data | Replaced by the next autosave | Left untouched until you decide |
| Example A: arrows sharing a line | 13 pairs, 667 px | 0 |
| Example B: arrows sharing a line | 1 pair, 56 px | 0 |

| Example A before | Example A after |
|---|---|
| ![Arrows merged into shared lines](screenshots/routes-a-before.png) | ![Separate arrows](screenshots/routes-a-after.png) |

## Not Tested

Firefox, Safari, macOS, Linux, touch screens, screen readers and physical Ukrainian IME hardware. Keyboard layouts were simulated through browser key events.

To repeat the tests, see [Development](../README.md#development--testing).
