<img src="src-tauri/icons/128x128.png" alt="墨页" width="84" />

# 墨页 Moye

**简体中文** · [日本語](README.ja.md) · [English](README.en.md)

墨页是一款适用于 Windows、macOS 和 Ubuntu 的本地 Markdown 编辑器。直接在排版后的文档里写作，点击文字就能修改对应的 Markdown 语法。文件保存在你选择的目录，普通写作、代码高亮、公式和图表渲染都可离线使用。

![墨页中文欢迎文档，白昼主题，左侧显示文档大纲](docs/images/welcome-zh.png)

## 快速上手

1. 打开墨页，试着勾选欢迎文档中的任务。按 `Ctrl+N` 新建文档，或按 `Ctrl+O` 打开已有文件。macOS 请用 `⌘` 代替 `Ctrl`。
2. 点击左下角的「打开文件夹」，也可以将文件或文件夹拖到窗口。左上角的「文件」和「大纲」分别用于切换文档和跳转到标题。
3. 按 `Ctrl+S` 选择保存位置。首次保存后，可以在左下角齿轮菜单中开启自动保存。默认关闭。
4. 从主菜单的「帮助」重新打开欢迎文档、Markdown 语法或快捷键。需要自己构建桌面版时，参见[三平台构建](#三平台构建)。

## 语言和主题

- 点击左下角齿轮 →「语言」，或打开主菜单 →「帮助」→「语言」。可选简体中文、日本語、English 或跟随系统。系统语言为中文时使用简体中文，日语使用日文，其他语言使用英文。选择即时生效并保存在本机。系统对话框的部分按钮仍由操作系统决定。
- 切换语言会更新界面和未修改的内置示例。正在编辑的内容保持原文，选区和撤销记录会保留。
- 右上角主题按钮提供白昼、纸张、雾蓝、樱粉、青瓷、深夜、暮紫七套配色。「跟随系统」在白昼和深夜之间切换。可预览[日文樱粉](docs/images/welcome-ja.png)和[英文暮紫](docs/images/welcome-en.png)。
- 欢迎页的水彩插画仅在即时排版模式下显示。设置自定义背景后优先显示你的图片。插画不会写入 Markdown。

## 界面和写作区

- 点击顶栏的三条横线可以打开文件、编辑、段落、格式、视图、主题和帮助菜单。常用格式放在写作区上方，光标所在的粗体、引用、列表等格式会亮起。窄窗口可通过「更多格式」查找收起的按钮。
- 侧栏顶部可切换文件和大纲，点击铅笔图标新建笔记。拖动分隔线调整宽度，向左拖到底可收起侧栏。点击左下角设置齿轮左侧的按钮可收起或展开侧栏。状态栏还会显示保存状态，右侧可切换源码模式。

## 颜色、背景与右键菜单

- 选中文字，点击工具栏带下划线的 A，或从右键菜单选择「文字与背景颜色」。可分别设置文字色和背景高亮色，也能单独去色。普通高亮仍支持 `==文字==`。自定义颜色会以受限的 `<span style="color:#2468bd;background-color:#d8efbd">文字</span>` 写入 Markdown。只接受六位十六进制颜色。在不支持行内样式的其他阅读器中，颜色可能不显示。
- 在右上角主题菜单或左下角设置中打开「编辑器背景…」。选择本机图片后可调整 0–100% 不透明度、四个渐变方向、渐变强度和 0–20 px 模糊。支持 JPG、PNG、WebP、AVIF、GIF、BMP，单张上限 16 MB。点击「应用」后保存在本机，所有文档共用。点击「移除」再应用可清空背景。取消会还原上次设置。背景不会进入 Markdown 文件、打印或导出结果。
- 编辑区根据右击的标题、选区、代码、列表、任务、表格、链接、公式、引用或图片提供对应操作。菜单不包含语音输入，系统听写功能保持原样。若 WebView 拒绝剪贴板访问，可直接使用系统复制和粘贴快捷键。

## 窗口与标题栏

菜单、文件名和窗口按钮在同一行。拖动顶栏的文件名或空白区域可以移动窗口，双击可以在最大化和还原间切换。未保存的文档名旁会显示小圆点，长文件名会缩略显示，悬停可查看完整路径或文件名。按 F8 进入专注模式，收起侧栏、格式栏与状态栏，突出光标所在段落或选区。按 Esc 或点击左上角“退出专注”即可恢复原来的布局。

Windows 和 Ubuntu 的普通窗口采用 16 像素圆角和细描边，四角外侧透明。最大化或进入全屏后切换为直角，恢复窗口后重新显示圆角。Ubuntu 上的透明效果取决于桌面合成器。macOS 保留系统原生圆角。

Windows 和 Ubuntu 使用自绘窗口按钮。右上角的关闭按钮保留未保存文档确认，在全屏时中间按钮变为退出全屏。macOS 使用同一行左侧的系统红黄绿按钮。

## 写作与文件

文件列表为空时，点击「打开文件」或「新建文档」即可开始写作。点击状态栏的「未保存」也可以保存。出现离开确认框时会暂停自动保存，取消离开后恢复。

在一次运行中，切换文档或切换到大纲后，当前文件夹仍保留展开状态。重新打开最近 12 份文档中的已保存文件时，如果内容没变，会恢复光标、选区和阅读位置。文件夹搜索结果显示相对路径和行号，可用 ↑、↓ 选择，按 Enter 直接跳到对应行。

在左侧「文件」中，右击文件夹列表或「最近打开」中的文档，可以打开文件、复制完整路径或将文件移到系统废纸篓或回收站。也可以悬停后点击文件名右侧的垃圾桶。回收前会显示完整路径，确认后才会操作磁盘文件。当前文档有未保存的修改时，请先保存或另存为。系统无法回收时，墨页会提示失败，不会永久删除文件。欢迎文档、Markdown 语法和快捷键可在主菜单的「帮助」中查看。

| 操作 | Windows / Ubuntu | macOS |
| --- | --- | --- |
| 新建、打开、保存 | Ctrl+N / O / S | ⌘N / O / S |
| 另存为 | Ctrl+Shift+S | ⌘⇧S |
| 打开文件夹 | Ctrl+Shift+O | ⌘⇧O |
| 查找与替换 | Ctrl+F | ⌘F |
| 文件夹全文搜索 | Ctrl+Shift+F | ⌘⇧F |
| 收起或展开侧栏 | Ctrl+Shift+L | ⌘⇧L |
| 切换源码 | Ctrl+/ | ⌘/ |
| 标题与正文 | Ctrl+1 至 6、Ctrl+0 | ⌘1 至 6、⌘0 |
| 加粗、斜体、超链接 | Ctrl+B / I / K | ⌘B / I / K |
| 表格 | Ctrl+T | ⌘T |
| 打印与系统 PDF 输出 | Ctrl+P | ⌘P |
| 专注、打字机、全屏 | F8 / F9 / F11 | F8 / F9 / F11，可能需要 Fn |

- 即时模式下，移动光标到文字或点击块可以编辑 Markdown。勾选任务直接更新原文。插入表格后可直接输入首格，单击其他格可就地编辑。Tab 和 Shift+Tab 横向移动，Enter 向下移，到达末尾可自动增行。右键可增删行列、复制或粘贴单元格、调整对齐。按 Esc 或点击外部结束输入，Alt 或 Option 加单击可编辑源码。表格操作可撤销。
- 支持常用 Markdown、删除线、高亮、行内代码、围栏代码、引用、任务、KaTeX 数学公式、Mermaid 常用图表、图片和链接。用 Ctrl 或 ⌘ 点击外部链接。可调字体、字号和页面宽度。
- UTF-8 文档保留 BOM 和 LF / CRLF 风格。混合换行会统一。保存通过同目录临时文件替换，自动保存默认关闭。保存过的文件若无变化，重复保存会直接跳过。保存期间继续编辑并再次按保存会接着写入新内容。已打开文件发生外部修改时会阻止直接覆盖并允许另存。草稿恢复依赖本地 WebView 存储容量，大文档请及时手动保存。
- 文件夹侧栏显示常用 Markdown 和 TXT 文件。全文搜索扫描磁盘上的内容，跳过隐藏项、符号链接、`node_modules`、`target` 和大于 4 MiB 的文件。上限为 100 个结果、1 万个目录项和约 100 MiB 读取量。单个文档上限 32 MiB，超过 50 万字符默认用源码模式打开。
- 粘贴截图时，桌面版将图片存放在文档旁的 `assets` 中。未命名文档会先请求保存。插入现有图片使用路径引用，迁移文档时请同时迁移相关图片。相对图片优先在文档所在目录及已授权文件夹中查找。文档内的 HTTP / HTTPS 图片可能访问外部站点。
- HTML 导出支持本地图片嵌入、脚注、表格、静态图表和 MathML。PDF 通过系统打印对话框选择保存。额外的 Word `.docx`、EPUB、ODT 导入导出依赖可选的 [Pandoc 3](https://pandoc.org/installing.html)，需在系统 PATH 上可用。导入生成新的未保存 Markdown，复杂版式和内嵌附件不能保证无损转换。

## 三平台构建

墨页使用 Tauri 2、Rust、TypeScript 和 CodeMirror 6。`pnpm dev` 仅用于预览网页界面。系统对话框、原文件保存、文件夹搜索和 Pandoc 集成需要 `pnpm tauri dev`。

需要 Node.js 24、`package.json` 指定的 pnpm、Rust stable 与 [Tauri 开发依赖](https://v2.tauri.app/start/prerequisites/)。生产安装包不依赖 Node.js 或 Rust。下列命令在项目根目录运行。

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
node tests/production.mjs
cargo test --manifest-path src-tauri/Cargo.toml --locked
pnpm tauri dev
```

### Windows x64

推荐 Visual Studio C++ Build Tools、Windows SDK、Rust MSVC 和 WebView2。若使用 MinGW，旧版链接器和 windres 可能无法处理含中文的编译路径，建议在英文路径下构建。

```sh
pnpm tauri build --bundles nsis
```

### macOS 通用包

需要 Xcode Command Line Tools。Intel 和 Apple Silicon 两套架构合成一份通用 DMG。公开分发还需要开发者签名和公证。

```sh
rustup target add aarch64-apple-darwin x86_64-apple-darwin
pnpm tauri build --target universal-apple-darwin --bundles dmg
```

### Ubuntu 24.04 x64

```sh
sudo apt-get update
sudo apt-get install -y build-essential pkg-config libwebkit2gtk-4.1-dev libayatana-appindicator3-dev libgtk-3-dev librsvg2-dev libssl-dev libxdo-dev libfuse2t64 patchelf
pnpm tauri build --bundles deb,appimage
```

原生产物位于 `src-tauri/target/` 下对应的 `release/bundle/`。`.github/workflows/desktop.yml` 提供三平台原生构建和测试任务，支持手动触发、版本标签和拉取请求，生成的安装包通过工作流制品下载。推送版本标签并通过全部构建后，工作流会创建含源码、各平台安装包、独立 ZIP 和 SHA-256 校验值的发布草稿。公开发布和签名需单独完成。

构建和上架前的检查项见 [GitHub 发布清单](docs/release.md)。

## 兼容性与许可

正文会转义原始 HTML，支持上文列出的受限颜色样式。部分 Mermaid 语法和复杂排版可能无法完整呈现。草稿依赖本机存储，重要文档请另行备份。

项目采用 [MIT 许可证](LICENSE)，署名 Moye contributors。中文欢迎题字使用 [Ma Shan Zheng](https://github.com/googlefonts/mashanzheng) 字形子集，随附 [SIL Open Font License 1.1](src/assets/OFL.txt)。
