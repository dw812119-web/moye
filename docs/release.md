# 墨页 GitHub 发布清单

适用于首次公开仓库和后续桌面版本发布。构建以 [桌面工作流](../.github/workflows/desktop.yml) 和 [Tauri 配置](../src-tauri/tauri.conf.json) 为准。

## 1. 公开前检查

- [ ] 核对仓库所有者、目标远程地址、默认分支和可见性。首次公开前检查拟公开的提交历史、分支和标签，排查凭据、内部地址、个人信息及无权公开的文件。
- [ ] 对照 `git status --short` 和 `git diff --check` 核对变更。避免上传本地草稿、调试截图、安装包、构建目录或签名材料。
- [ ] 核对 [MIT 许可](../LICENSE) 及 Moye contributors 署名，确认字体的 [OFL.txt](../src/assets/OFL.txt) 随安装包分发。复核第三方依赖、图标和插画的来源及分发许可。
- [ ] 图标源文件为 [mark.svg](../src/mark.svg)，各平台图标位于 [icons](../src-tauri/icons)。[欢迎页插画](../src/assets/writing.jpg) 由 AI 生成。检查旧版背景素材和指南示例图片的来源记录。
- [ ] 打开[中文](../README.md)、[日本語](../README.ja.md)、[English](../README.en.md) 首页检查链接和截图。截图取自前端预览，使用内置示例，避免包含真实路径和个人文件名。

## 2. 版本和本地检查

检查 `package.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock` 中的 moye 包、`src-tauri/tauri.conf.json` 和 `src/main.ts` 关于窗口的版本号是否一致。将发布说明与本次变更逐项核对。

按 [构建说明](../README.md#三平台构建) 安装工具链后，在仓库根目录执行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
node tests/production.mjs
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo test --manifest-path src-tauri/Cargo.toml --locked
git diff --check
```

默认 Rust 测试会跳过需要真实系统废纸篓的用例。回收功能请用专门创建的临时文件验收，并确认可从系统废纸篓恢复。

## 3. 获取构建产物

在 GitHub Actions 中手动运行 **Desktop builds**，也可由拉取请求或推送匹配 `v*` 的标签触发。确认三个任务通过且对应同一提交，下载并解压各自的工作流制品。

| 制品 | 目标平台 | 应有文件 |
| --- | --- | --- |
| `moye-windows-x64` | Windows x64 | NSIS 安装程序 `.exe` |
| `moye-ubuntu-x64` | Ubuntu 24.04 x64 | `.deb` 和 `.AppImage` |
| `moye-macos-universal` | macOS Intel 与 Apple Silicon | 通用 `.dmg` |

手动运行和拉取请求仅上传制品。版本标签与 package.json 一致且三平台均构建通过后，工作流根据 [发布说明](release-notes.md) 创建草稿，附上源码 ZIP、四个安装文件、各自的 ZIP 与 SHA256SUMS.txt。公开分发前另行处理 Windows 代码签名、macOS 签名和公证。核对最终包的签名状态，未签名时在说明中明确标注。

## 4. 桌面验收

- [ ] 逐平台安装、启动、退出和卸载。检查系统图标、文件关联、窗口控制、全屏、拖放和未保存关闭确认。
- [ ] 检查三种语言及系统回退，重启后核对偏好。确认切换语言保留已编辑内容、选区和撤销历史。检查原生文件对话框、表格右键菜单和文件名含中日文的路径。
- [ ] 查看七套配色、系统深浅模式、最窄窗口、侧栏展开与收起、欢迎插画和自定义背景。检查源码、打印和导出结果。
- [ ] 用临时目录检查保存与另存、外部更改冲突、草稿恢复、文件夹搜索、回收确认与取消。验证没有 Pandoc 时的提示，再安装 Pandoc 验证 DOCX、ODT 和 EPUB 的转换。
- [ ] 记录测试系统、架构、版本、已知限制及未覆盖的项目。

## 5. 发布

核对版本标签指向已验收的提交。以签名后的最终文件生成 SHA-256 校验值，macOS 可用 `shasum -a 256 <文件>`，Linux 可用 `sha256sum <文件>`，Windows 可用 `Get-FileHash -Algorithm SHA256 <文件>`。

在 GitHub 打开 Release 草稿，核对安装文件、校验值、适用架构、签名情况、变更说明和已知问题。如果重新签名，需同步替换对应的安装文件、ZIP 和校验清单。复核后再公开发布，并从发布页面重新下载文件验证校验值及安装流程。
