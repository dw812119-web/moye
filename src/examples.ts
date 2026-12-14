import { locale, t } from './i18n'

export const mac = /Mac|iPad|iPhone/.test(navigator.platform)
export const mod = mac ? '⌘' : 'Ctrl'
const chineseIntro = '# 欢迎使用墨页\n\n一款轻量、专注的 Markdown 编辑器。'
const chinese: Record<string, string> = {
  '欢迎使用墨页.md': `${chineseIntro}

## 即时排版

输入 Markdown，文字就会自动排版。试试 **加粗**、*斜体*、~~删除线~~ 和 \`行内代码\`。

> 点击排版后的文字，就能看到它背后的 Markdown 语法。

## 任务清单

- [x] 打开第一篇 Markdown 文档
- [ ] 按 ${mod} + N 新建一篇笔记
- [ ] 点击左侧大纲，跳转到指定章节

## 代码块

\`\`\`rust
fn main() {
    println!("你好，墨页！");
}
\`\`\`

## 表格

点击单元格直接输入，按 Tab 切换到下一格，右键可增删行列。

| 功能 | 快捷键 | 说明 |
| :--- | :--- | :--- |
| 打开文档 | ${mod} + O | 读取本地文件 |
| 保存文档 | ${mod} + S | 保存为 Markdown |
| 源码模式 | ${mod} + / | 切换显示方式 |

## 数学公式

行内公式 $E = mc^2$ 与独立的公式块都可以直接编辑。

$$
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
$$

## 开始写作

从「文件」菜单打开自己的文档，或新建一篇空白笔记。通过「视图」菜单可以开启 **专注模式** 和 **打字机模式**。
`,
  'Markdown 语法.md': `# Markdown 语法

## 标题

在行首输入一到六个井号，再输入一个空格。

### 三级标题

#### 四级标题

## 文字样式

**粗体**、*斜体*、~~删除~~、==高亮== 和 \`code\`。

按住 ${mod} 再单击 [Markdown 指南](https://www.markdownguide.org/basic-syntax/) 可以打开链接。

## 列表

1. 输入数字、句点和空格创建有序列表
2. 回车继续列表，再按一次回车结束

- 无序列表
- 第二项
  - 子项

## 分隔线

---

## 引用

> 纸上得来终觉浅，绝知此事要躬行。

## 图表

\`\`\`mermaid
flowchart LR
  A[构思] --> B[起草] --> C[校对] --> D[发布]
\`\`\`

## 图片

![湖光山色](moye-lake.webp)

把图片拖入编辑器，或通过「格式」插入。保存文档后粘贴截图，图片会存放在同级 assets 文件夹中。
`,
  '快捷键.md': `# 常用快捷键

## 文件

| 操作 | 快捷键 |
| --- | --- |
| 新建 | ${mod} + N |
| 打开 | ${mod} + O |
| 打开文件夹 | ${mod} + Shift + O |
| 保存 | ${mod} + S |
| 另存为 | ${mod} + Shift + S |
| 打印 | ${mod} + P |

## 编辑与视图

| 操作 | 快捷键 |
| --- | --- |
| 撤销 | ${mod} + Z |
| 重做 | ${mod} + Shift + Z |
| 加粗 | ${mod} + B |
| 斜体 | ${mod} + I |
| 链接 | ${mod} + K |
| 标题 | ${mod} + 1 至 6 |
| 查找与替换 | ${mod} + F |
| 文件夹全文搜索 | ${mod} + Shift + F |
| 切换侧边栏 | ${mod} + Shift + L |
| 源码模式 | ${mod} + / |
| 专注模式 | F8，按 Esc 退出 |
| 打字机模式 | F9 |
| 全屏 | F11 |
`,
}

const english = {
  'Welcome to Moye.md': `# Welcome to Moye

A quiet space to write in Markdown.

## Live preview

Try **bold**, *italics*, ~~strikethrough~~ or \`inline code\`.

> Click formatted text to edit the Markdown underneath.

## Tasks

- [x] Open your first document
- [ ] Press ${mod} + N to start a new note
- [ ] Choose a heading in the outline to jump to it

## Code

\`\`\`rust
fn main() {
    println!("Hello, Moye!");
}
\`\`\`

## Tables

Click a cell to edit it, press Tab to move on and right-click to add a row.

| Action | Shortcut |
| --- | --- |
| Open | ${mod} + O |
| Save | ${mod} + S |
| Source mode | ${mod} + / |

## Math

Write inline math like $E = mc^2$ or use a separate block.

$$
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
$$

## Start writing

Open a document from File or start a blank note. Try Focus mode or Typewriter mode from View.
`,
  'Markdown guide.md': `# Markdown guide

## Headings

Start a line with one to six hashes and a space.

### Level three

#### Level four

## Formatting

**Bold**, *italic*, ~~strike~~, ==highlight== and \`code\`.

Hold ${mod} and click the [Markdown guide](https://www.markdownguide.org/basic-syntax/).

## Lists

1. Start with a number, a period and a space.
2. Press Enter to continue or twice to finish.

- One
- Two
  - Nested item

## Horizontal rule

---

## Quote

> Every page starts with a word.

## Diagram

\`\`\`mermaid
flowchart LR
  A[Plan] --> B[Draft] --> C[Review] --> D[Publish]
\`\`\`

## Images

![Lake](moye-lake.webp)

Drag in an image or use Format. After saving the note, pasted images go into the adjacent assets folder.
`,
}
const japanese = {
  '墨頁へようこそ.md': `# 墨頁へようこそ

Markdown で、書くことに集中できる場所。

## ライブプレビュー

**太字**、*斜体*、~~取り消し線~~、\`インラインコード\` を試してみましょう。

> 整形されたテキストをクリックすると、Markdown を直接編集できます。

## タスクリスト

- [x] 最初の文書を開く
- [ ] ${mod} + N で新しいノートを作る
- [ ] 左の目次から見出しに移動する

## コードブロック

\`\`\`rust
fn main() {
    println!("こんにちは、墨頁！");
}
\`\`\`

## 表

セルをクリックして編集し、Tab で次のセルに移動します。右クリックで行や列を追加できます。

| 操作 | キー |
| --- | --- |
| 開く | ${mod} + O |
| 保存 | ${mod} + S |
| ソースモード | ${mod} + / |

## 数式

文中の $E = mc^2$ も、独立した数式も編集できます。

$$
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
$$

## 書き始める

「ファイル」から文書を開くか、新しいノートを作成します。「表示」から集中モードやタイプライターモードを試してみましょう。
`,
  'Markdown 記法.md': `# Markdown 記法

## 見出し

行頭に 1〜6 個の # と空白を入力します。

### 見出し 3

#### 見出し 4

## 書式

**太字**、*斜体*、~~取り消し線~~、==ハイライト==、\`コード\`。

${mod} を押しながら [Markdown ガイド](https://www.markdownguide.org/basic-syntax/) をクリックします。

## リスト

1. 数字、ピリオド、空白の順に入力します。
2. Enter で続け、もう一度押すと終了します。

- 項目 1
- 項目 2
  - 子項目

## 水平線

---

## 引用

> 一文字から、一枚の原稿へ。

## 図

\`\`\`mermaid
flowchart LR
  A[構想] --> B[下書き] --> C[校正] --> D[公開]
\`\`\`

## 画像

![湖](moye-lake.webp)

画像をドラッグするか「書式」から挿入します。文書の保存後に貼り付けた画像は、同じ場所の assets フォルダに保存されます。
`,
}

export let examples: Record<string, string> = chinese
export let welcomeIntro = chineseIntro
export function updateExamples() {
  if (locale === 'zh') examples = chinese
  else {
    const shortcuts = [
      [t('新建文档'), 'N'],
      [t('打开文件'), 'O'],
      [t('打开文件夹'), 'Shift + O'],
      [t('保存'), 'S'],
      [t('另存为…'), 'Shift + S'],
      [t('打印 / 另存为 PDF'), 'P'],
      [t('撤销'), 'Z'],
      [t('重做'), 'Shift + Z'],
      [t('加粗'), 'B'],
      [t('斜体'), 'I'],
      [t('链接'), 'K'],
      [t('标题'), '1 – 6'],
      [t('查找与替换'), 'F'],
      [t('在文件夹中查找…'), 'Shift + F'],
      [t('切换侧边栏'), 'Shift + L'],
      [t('源码模式'), '/'],
    ].map(([action, key]) => '| ' + action + ' | ' + mod + ' + ' + key + ' |')
    const title = t('快捷键')
    examples = {
      ...(locale === 'ja' ? japanese : english),
      [title + '.md']: [
        '# ' + title,
        '',
        locale === 'ja' ? '| 操作 | キー |' : '| Action | Shortcut |',
        '| --- | --- |',
        ...shortcuts,
        '| ' + t('专注模式') + ' | F8 / Esc |',
        '| ' + t('打字机模式') + ' | F9 |',
        '| ' + t('全屏') + ' | F11 |',
        '',
      ].join('\n'),
    }
  }
  welcomeIntro = Object.values(examples)[0].split('\n').slice(0, 3).join('\n')
}
