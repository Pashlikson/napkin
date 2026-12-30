# Changelog

Napkin follows [Semantic Versioning](https://semver.org). The app version is separate from the version of the `.napkin.json` format, which is still 1.

## [1.0.0] - 2026-12-30

First numbered release. Changes are relative to the unnumbered build published on 2026-12-29.

### Added
- Reopen up to 10 closed tabs with their undo history.
- Drag tabs into order, move them from a menu, and see all tabs in one list (`Alt+M` or the **▾** button).
- `E`, then `S`, `P` or `M` exports SVG, PNG or a Mermaid file.
- Choose the side of a block that an arrow uses, or return it to **Auto**.
- Hovering over or selecting an arrow shows its whole path, both ends and direction.
- `A` selects the arrows of a block from the keyboard.
- The app version is shown in the shortcuts window.

### Changed
- With nothing selected, any letter, digit or symbol starts a new block, not only on an empty canvas. With a selection, letters are commands. Without a selection, use `Shift+F10` and then `F`, `E` or `T` for Fit, Export and Tabs.
- Arrows no longer share the same line where there is room to separate them.
- New independent blocks go to the nearest free place.

### Fixed
- Two open windows could silently overwrite each other's sketches.
- `Alt+N`, `Alt+[` and `Alt+]` did not work while typing a label.
- **Clear local data** left the last copied blocks available through **Paste**.
- Damaged saved data could be replaced by an empty sketch, and the message claimed a copy was kept even if it was not.

### Compatibility
- Existing sketches and `.napkin.json` files open without conversion.
- Close windows with the previous build before updating: they cannot detect conflicts.

[1.0.0]: https://github.com/Pashlikson/napkin/releases/tag/v1.0.0
