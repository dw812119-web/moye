<img src="src-tauri/icons/128x128.png" alt="Moye" width="84" />

# Moye

[简体中文](README.md) · [日本語](README.ja.md) · **English**

Moye is a local Markdown editor for Windows, macOS and Ubuntu. Write directly in the formatted document. Click a passage to edit the Markdown behind it, or switch to source mode to see the entire file. Editing, syntax highlighting, math and diagrams work offline.

![Welcome to Moye with the outline open in Twilight](docs/images/welcome-en.png)

## Getting started

1. Check a task in the welcome document. Press **Ctrl+N** for a blank note or **Ctrl+O** to open a file. On macOS use **⌘** instead of **Ctrl**.
2. Choose **Open folder** in the lower left or drop a folder onto the window. Use **Files** to browse and **Outline** to jump to a heading.
3. Press **Ctrl+S** and choose a location. To enable autosave for saved files, open the gear menu and select **Autosave**. It starts off.
4. Open **Help** from the main menu to revisit the welcome document, Markdown guide or keyboard shortcuts.

## Language and appearance

Choose **Language** from the gear menu or **Help → Language**. Select English, 日本語, 简体中文 or System. System maps Chinese to Simplified Chinese, Japanese to Japanese and all other languages to English. The selection takes effect immediately and is saved locally. Native controls may follow the OS language. Switching languages updates untouched examples and keeps your edits, selection and undo history in documents you are working on.

The theme menu offers [Daylight](docs/images/welcome-zh.png), Paper, Mist, [Blossom](docs/images/welcome-ja.png), Celadon, Midnight and Twilight. System switches between Daylight and Midnight. **Editor background** accepts a local image up to 16 MB and lets you adjust opacity, gradient and blur. A custom background takes precedence over the welcome illustration. Neither appears in saved files or exports.

## Writing and navigation

| Action | Windows / Ubuntu | macOS |
| --- | --- | --- |
| New, open, save | Ctrl+N / O / S | ⌘N / O / S |
| Save as, open folder | Ctrl+Shift+S / O | ⌘⇧S / O |
| Find and replace, search folder | Ctrl+F / Ctrl+Shift+F | ⌘F / ⌘⇧F |
| Toggle sidebar, source mode | Ctrl+Shift+L / Ctrl+/ | ⌘⇧L / ⌘/ |
| Headings, body text | Ctrl+1–6 / Ctrl+0 | ⌘1–6 / ⌘0 |
| Bold, italic, link, table | Ctrl+B / I / K / T | ⌘B / I / K / T |
| Print or save as PDF | Ctrl+P | ⌘P |
| Focus, typewriter, full screen | F8 / F9 / F11 | F8 / F9 / F11, sometimes with Fn |

- Click table cells to edit. Use Tab and Shift+Tab to move horizontally, Enter to move down, and the context menu to insert or delete rows or columns. Press Esc to finish.
- Markdown features include task lists, footnotes, code blocks, KaTeX math and common Mermaid diagrams. Text colors use restricted inline HTML styles that other readers may ignore. Other raw HTML is escaped.
- Choose a folder before searching. Use ↑ and ↓ to select a result and Enter to jump to its line. Search reads files on disk and skips hidden items, symbolic links, `node_modules`, `target` and files over 4 MiB. Limits are 100 hits, 10,000 entries and about 100 MiB of data.

## Files and privacy

- Moye opens UTF-8 text up to 32 MiB. Files over 500,000 characters start in source mode. Saves preserve the BOM and LF or CRLF style. Mixed endings are normalized. If the file changed externally, save a separate copy. Keep backups as local draft recovery depends on available WebView storage.
- Right-click a file in the sidebar or recent list to open it, copy its path or move it to the system Trash or Recycle Bin. Check the full path before confirming. This affects the file on disk. Save pending edits first. If the operation fails, Moye leaves the file in place.
- Pasted images go into an adjacent `assets` folder after saving the document. Move linked images together with the document. Remote images may contact external servers.
- HTML export can embed local images and includes static diagrams and MathML. For PDF, use system printing. DOCX, ODT and EPUB conversion requires [Pandoc 3](https://pandoc.org/installing.html) on your PATH. Imports open as unsaved Markdown. Complex layouts and attachments may change.

## Build from source

Install Node.js 24, the pnpm version in [package.json](package.json), stable Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform. Run from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
node tests/production.mjs
cargo test --manifest-path src-tauri/Cargo.toml --locked
pnpm tauri dev
```

`pnpm dev` previews the interface in a browser. Native file dialogs, saving in place, folder search and Pandoc need the desktop app.

| Target | Tools | Build on the target OS |
| --- | --- | --- |
| Windows x64 | MSVC C++ Build Tools, Windows SDK, WebView2 | `pnpm tauri build --bundles nsis` |
| macOS Universal | Xcode Command Line Tools, both Rust targets below | `pnpm tauri build --target universal-apple-darwin --bundles dmg` |
| Ubuntu 24.04 x64 | WebKitGTK 4.1 and [Linux build packages](.github/workflows/desktop.yml) | `pnpm tauri build --bundles deb,appimage` |

On macOS run `rustup target add aarch64-apple-darwin x86_64-apple-darwin` first. The [desktop workflow](.github/workflows/desktop.yml) uploads build artifacts for manual runs, pull requests and `v*` tags. Successful tag builds prepare a release draft with the source, installers, individual ZIP archives and SHA-256 checksums. Signing and publication are separate steps. See the [release checklist in Chinese](docs/release.md).

## License

[MIT](LICENSE) © Moye contributors. The Chinese welcome heading uses a subset of [Ma Shan Zheng](https://github.com/googlefonts/mashanzheng) under the [SIL Open Font License 1.1](src/assets/OFL.txt).
