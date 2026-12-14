<img src="src-tauri/icons/128x128.png" alt="墨頁" width="84" />

# 墨頁 Moye

[简体中文](README.md) · **日本語** · [English](README.en.md)

墨頁は Windows、macOS、Ubuntu で使えるローカルの Markdown エディターです。整形された文書の中で文章を書き、クリックした箇所の Markdown を直接編集できます。ソースモードではファイル全体の記法を確認できます。通常の編集、コードの色分け、数式や図の描画はオフラインでも利用できます。

![桜テーマの日本語版。左側に目次、右側にウェルカム文書を表示](docs/images/welcome-ja.png)

## はじめに

1. ウェルカム文書のタスクにチェックを入れてみましょう。**Ctrl+N** で新規作成、**Ctrl+O** でファイルを開きます。macOS では Ctrl の代わりに **⌘** を使います。
2. 左下の「フォルダを開く」を選ぶか、フォルダをウィンドウにドロップします。左上の「ファイル」で文書を選び、「目次」で見出しに移動できます。
3. **Ctrl+S** で保存先を選びます。保存済みの文書を自動で保存するには、左下の歯車から「自動保存」をオンにします。初期設定はオフです。
4. メインメニューの「ヘルプ」からウェルカム文書、Markdown 記法、ショートカットを開けます。

## 言語とテーマ

歯車の「言語」または「ヘルプ」→「言語」から、日本語、简体中文、English、システム設定を選択できます。システム設定では日本語環境で日本語、中国語環境で簡体字中国語、それ以外で英語を表示します。変更はすぐに反映され、端末に保存されます。システムダイアログのボタンには OS の言語が使われる場合があります。

言語を切り替えると、未編集のサンプルも切り替わります。編集中の内容、選択範囲、元に戻す履歴は保持されます。

右上のテーマメニューから[昼光](docs/images/welcome-zh.png)、和紙、霧青、桜、青磁、夜更け、[夕紫](docs/images/welcome-en.png)を選べます。システム設定では昼光と夜更けが自動で切り替わります。「エディターの背景」では端末上の画像（16 MB まで）を選び、不透明度、グラデーション、ぼかしを調整できます。選択した背景はウェルカム文書の挿絵より優先されます。背景と挿絵は保存や書き出しの対象外です。

## 編集と移動

| 操作 | Windows / Ubuntu | macOS |
| --- | --- | --- |
| 新規作成、開く、保存 | Ctrl+N / O / S | ⌘N / O / S |
| 名前を付けて保存、フォルダを開く | Ctrl+Shift+S / O | ⌘⇧S / O |
| 検索と置換、フォルダ内を検索 | Ctrl+F / Ctrl+Shift+F | ⌘F / ⌘⇧F |
| サイドバー、ソースモードの切り替え | Ctrl+Shift+L / Ctrl+/ | ⌘⇧L / ⌘/ |
| 見出し、本文 | Ctrl+1～6 / Ctrl+0 | ⌘1～6 / ⌘0 |
| 太字、斜体、リンク、表 | Ctrl+B / I / K / T | ⌘B / I / K / T |
| 印刷、PDF として保存 | Ctrl+P | ⌘P |
| 集中、タイプライター、全画面 | F8 / F9 / F11 | F8 / F9 / F11（必要に応じて Fn を併用） |

- 表のセルをクリックすると編集できます。Tab と Shift+Tab で左右、Enter で下に移動します。右クリックで行や列を追加・削除し、Esc で編集を終了できます。
- タスクリスト、脚注、コードブロック、KaTeX 数式、主な Mermaid 図に対応します。文字色と背景色には制限付きの HTML スタイルを使用するため、ほかのビューアーでは色が表示されないことがあります。それ以外の生の HTML はエスケープされます。
- フォルダ検索では ↑ と ↓ で結果を選び、Enter で該当行に移動できます。ディスク上の文書を対象とし、隠し項目、シンボリックリンク、`node_modules`、`target`、4 MiB を超えるファイルを除外します。検索結果は最大 100 件、走査は 1 万項目、読み込みは約 100 MiB までです。

## ファイルの管理

- UTF-8 のテキストを 32 MiB まで開けます。50 万文字を超える文書はソースモードで開きます。保存時には BOM と LF または CRLF を保持し、混在する改行は統一します。外部で変更された場合は別名で保存してください。下書きの復元は WebView の空き容量に依存します。重要な文書はバックアップを取ってください。
- ファイル一覧や最近開いた文書を右クリックすると、開く、パスをコピーする、ゴミ箱に移動する操作を選べます。ゴミ箱への移動はディスク上のファイルに適用されます。未保存の変更を保存し、確認画面でフルパスを確認してください。移動に失敗した場合、ファイルは削除されません。
- 貼り付けた画像は、保存した文書と同じ階層の `assets` フォルダに入ります。文書を移動するときは参照画像も移動してください。外部画像の表示時には通信が発生する場合があります。
- HTML にはローカル画像、静的な図、MathML を含められます。PDF の保存にはシステムの印刷機能を使います。DOCX、ODT、EPUB の変換には [Pandoc 3](https://pandoc.org/installing.html) をインストールし、PATH を設定してください。読み込み結果は未保存の Markdown 文書になります。複雑なレイアウトや添付ファイルは完全に引き継げない場合があります。

## ソースからビルドする

Node.js 24、[package.json](package.json) 指定の pnpm、安定版 Rust、各 OS 用の [Tauri 開発環境](https://v2.tauri.app/start/prerequisites/) を用意し、リポジトリのルートで実行します。

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
node tests/production.mjs
cargo test --manifest-path src-tauri/Cargo.toml --locked
pnpm tauri dev
```

`pnpm dev` はブラウザーでの表示確認用です。ファイル選択、上書き保存、フォルダ検索、Pandoc 連携にはデスクトップ版が必要です。

| 対象 | 必要なツール | 各 OS でのビルドコマンド |
| --- | --- | --- |
| Windows x64 | MSVC C++ Build Tools、Windows SDK、WebView2 | `pnpm tauri build --bundles nsis` |
| macOS Universal | Xcode Command Line Tools、下記の Rust ターゲット | `pnpm tauri build --target universal-apple-darwin --bundles dmg` |
| Ubuntu 24.04 x64 | WebKitGTK 4.1 と [Linux 用パッケージ](.github/workflows/desktop.yml) | `pnpm tauri build --bundles deb,appimage` |

macOS では先に `rustup target add aarch64-apple-darwin x86_64-apple-darwin` を実行します。[ビルドワークフロー](.github/workflows/desktop.yml) は手動実行、プルリクエスト、`v*` タグで起動し、成果物をアップロードします。タグのビルドがすべて成功すると、ソース、インストーラー、各 ZIP、SHA-256 チェックサムを含むリリースの下書きが作成されます。署名と公開は別途行います。[公開前チェックリスト（中国語）](docs/release.md)も参照してください。

## ライセンス

[MIT](LICENSE) © Moye contributors。中国語のウェルカム文書の見出しには [Ma Shan Zheng](https://github.com/googlefonts/mashanzheng) のサブセットを使用しています。フォントのライセンスは [SIL Open Font License 1.1](src/assets/OFL.txt) です。
