use crate::files::{atomic_write, err, ext, Result};
use crate::Locale;
use rfd::AsyncFileDialog;
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    process::{Command, Stdio},
};

// Keep Pandoc optional. Pass the format and paths as arguments, never through a shell.
fn pandoc() -> Command {
    #[cfg(target_os = "macos")]
    let program = ["/opt/homebrew/bin/pandoc", "/usr/local/bin/pandoc"]
        .into_iter()
        .find(|p| Path::new(p).is_file())
        .unwrap_or("pandoc");
    #[cfg(not(target_os = "macos"))]
    let program = "pandoc";
    #[allow(unused_mut)]
    let mut cmd = Command::new(program);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    cmd
}
fn convert(mut cmd: Command) -> Result<Vec<u8>> {
    let out = cmd.stdin(Stdio::null()).output().map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            "未找到 Pandoc。安装 Pandoc 并重新打开墨页后即可使用此格式。".to_string()
        } else {
            err(e)
        }
    })?;
    if !out.status.success() {
        return Err(format!(
            "格式转换失败，{}",
            String::from_utf8_lossy(&out.stderr)
                .chars()
                .take(260)
                .collect::<String>()
        ));
    }
    Ok(out.stdout)
}
fn extension(format: &str) -> Result<&str> {
    match format {
        "docx" | "epub" | "odt" => Ok(format),
        _ => Err("不支持的文件格式".into()),
    }
}
#[tauri::command]
pub async fn export_other(
    locale: Locale,
    name: String,
    format: String,
    content: String,
    base: Option<PathBuf>,
) -> Result<bool> {
    let suffix = extension(&format)?;
    let Some(dest) = AsyncFileDialog::new()
        .set_title(locale.text("导出文档", "文書を書き出す", "Export document"))
        .set_file_name(format!("{name}.{suffix}"))
        .add_filter(suffix.to_uppercase(), &[suffix])
        .save_file()
        .await
    else {
        return Ok(false);
    };
    if ext(dest.path()) != suffix {
        return Err(format!("请选择 .{suffix} 文件名"));
    }
    let mut input = tempfile::Builder::new()
        .suffix(".md")
        .tempfile()
        .map_err(err)?;
    input.write_all(content.as_bytes()).map_err(err)?;
    let mut cmd = pandoc();
    cmd.args([
        "-f",
        "markdown+pipe_tables+task_lists+tex_math_dollars",
        "-t",
        suffix,
        "-o",
        "-",
    ]);
    if let Some(parent) = base
        .as_ref()
        .and_then(|p| p.parent())
        .filter(|p| p.is_dir())
    {
        cmd.arg("--resource-path").arg(parent);
    }
    cmd.arg(input.path());
    let data = convert(cmd)?;
    if data.is_empty() {
        return Err("转换结果为空".into());
    }
    atomic_write(dest.path(), &data, None)?;
    Ok(true)
}
#[tauri::command]
pub async fn import_other(locale: Locale) -> Result<Option<(String, String)>> {
    let Some(file) = AsyncFileDialog::new()
        .set_title(locale.text("导入文档", "文書を読み込む", "Import document"))
        .add_filter("Word / OpenDocument / EPUB", &["docx", "odt", "epub"])
        .pick_file()
        .await
    else {
        return Ok(None);
    };
    let path = file.path();
    let kind = ext(path);
    extension(&kind)?;
    if fs::metadata(path).map_err(err)?.len() > 32 * 1024 * 1024 {
        return Err("源文档超过 32 MB".into());
    }
    let mut cmd = pandoc();
    cmd.args([
        "-f",
        &kind,
        "-t",
        "gfm+tex_math_dollars-raw_html",
        "--wrap=none",
        "--sandbox",
    ])
    .arg(path);
    let md = String::from_utf8(convert(cmd)?).map_err(err)?;
    let name = Path::new(path)
        .with_extension("md")
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    Ok(Some((name, md)))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn supported_formats_only() {
        assert_eq!(extension("docx").unwrap(), "docx");
        assert!(extension("html").is_err());
        assert!(extension("--version").is_err());
    }
}
