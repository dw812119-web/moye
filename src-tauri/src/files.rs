use serde::{Deserialize, Serialize};
use std::{
    collections::hash_map::DefaultHasher,
    fs,
    hash::{Hash, Hasher},
    io::{self, Write},
    path::{Path, PathBuf},
};

pub type Result<T> = std::result::Result<T, String>;
pub fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
pub const MD: &[&str] = &["md", "markdown", "mdown", "mkd", "txt"];
pub const IMAGES: &[&str] = &["png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "bmp"];
pub fn ext(path: &Path) -> String {
    path.extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_ascii_lowercase()
}
pub fn supported(path: &Path) -> bool {
    MD.contains(&ext(path).as_str())
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Document {
    pub path: PathBuf,
    pub content: String,
    pub stamp: String,
    pub crlf: bool,
    pub bom: bool,
}

fn signature(data: &[u8]) -> String {
    let mut hash = DefaultHasher::new();
    data.hash(&mut hash);
    format!("{:016x}", hash.finish())
}

pub fn read(path: PathBuf) -> Result<Document> {
    if !supported(&path) {
        return Err("仅支持 Markdown 与文本文件".into());
    }
    let info = fs::metadata(&path).map_err(err)?;
    if !info.is_file() || info.len() > 32 * 1024 * 1024 {
        return Err("请打开 32 MB 以内的文本文件".into());
    }
    let raw = fs::read_to_string(&path).map_err(|e| {
        if e.kind() == io::ErrorKind::InvalidData {
            "无法读取，请先将文件转为 UTF-8 编码".into()
        } else {
            err(e)
        }
    })?;
    if raw.contains('\0') {
        return Err("无法编辑二进制文件".into());
    }
    let stamp = signature(raw.as_bytes());
    let bom = raw.starts_with('\u{feff}');
    let crlf = raw.contains("\r\n");
    let content = raw
        .strip_prefix('\u{feff}')
        .unwrap_or(&raw)
        .replace("\r\n", "\n")
        .replace('\r', "\n");
    Ok(Document {
        path,
        content,
        stamp,
        crlf,
        bom,
    })
}

pub fn atomic_write(path: &Path, data: &[u8], expected: Option<&str>) -> Result<String> {
    let parent = path.parent().ok_or("路径无效")?;
    let mut tmp = tempfile::NamedTempFile::new_in(parent).map_err(err)?;
    tmp.write_all(data).map_err(err)?;
    if let Ok(info) = fs::metadata(path) {
        if info.permissions().readonly() {
            return Err("文件为只读，请另存为".into());
        }
        tmp.as_file()
            .set_permissions(info.permissions())
            .map_err(err)?;
    }
    tmp.as_file().sync_all().map_err(err)?;
    // A repeated request for the exact bytes already on disk is a successful no-op.
    if let Some(stamp) = expected {
        if !path.is_file() {
            return Err("CONFLICT".into());
        }
        let current = fs::read(path).map_err(err)?;
        if current == data {
            return Ok(signature(data));
        }
        if signature(&current) != stamp {
            return Err("CONFLICT".into());
        }
    }
    tmp.persist(path).map_err(err)?;
    Ok(signature(data))
}

pub fn write(doc: &Document, check: bool) -> Result<String> {
    if !supported(&doc.path) {
        return Err("请选择 Markdown 或文本扩展名".into());
    }
    let mut text = if doc.crlf {
        doc.content.replace('\n', "\r\n")
    } else {
        doc.content.clone()
    };
    if doc.bom {
        text.insert(0, '\u{feff}');
    }
    atomic_write(
        &doc.path,
        text.as_bytes(),
        check.then_some(doc.stamp.as_str()),
    )
}

#[derive(Serialize)]
pub struct Entry {
    path: PathBuf,
    name: String,
    folder: bool,
}

pub fn list(dir: &Path) -> Result<Vec<Entry>> {
    let mut entries = Vec::new();
    for item in fs::read_dir(dir).map_err(err)?.flatten() {
        let name = item.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') || matches!(name.as_str(), "node_modules" | "target") {
            continue;
        }
        let Ok(kind) = item.file_type() else { continue };
        let path = item.path();
        if kind.is_dir() || (kind.is_file() && supported(&path)) {
            entries.push(Entry {
                path,
                name,
                folder: kind.is_dir(),
            })
        }
    }
    entries.sort_by_key(|item| (!item.folder, item.name.to_lowercase()));
    Ok(entries)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn roundtrip_bom_crlf_and_chinese() {
        let t = tempfile::tempdir().unwrap();
        let path = t.path().join("写作 01.MD");
        let text = "\u{feff}# 你好 🌱\r\n\r\n**测试**\r\n";
        fs::write(&path, text).unwrap();
        let mut doc = read(path.clone()).unwrap();
        assert_eq!(doc.content, "# 你好 🌱\n\n**测试**\n");
        doc.content.push_str("下一行\n");
        write(&doc, true).unwrap();
        assert_eq!(
            fs::read_to_string(&path).unwrap(),
            format!("{text}下一行\r\n")
        );
    }
    #[test]
    fn repeat_save_is_idempotent_and_keeps_the_file_in_place() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("笔记.md");
        fs::write(&path, "旧内容").unwrap();
        let mut doc = read(path.clone()).unwrap();
        doc.content = "第一次修改".into();
        let stamp = write(&doc, true).unwrap();
        let link = dir.path().join("原文件.md");
        fs::hard_link(&path, &link).unwrap();
        assert_eq!(write(&doc, true).unwrap(), stamp);
        doc.stamp = stamp;
        write(&doc, true).unwrap();
        fs::write(&link, "外部修改").unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "外部修改");
        doc.content = "后续修改".into();
        assert_eq!(write(&doc, true).unwrap_err(), "CONFLICT");
    }
    #[test]
    fn external_change_and_removal_are_protected() {
        let t = tempfile::tempdir().unwrap();
        let path = t.path().join("note.md");
        fs::write(&path, "old").unwrap();
        let doc = read(path.clone()).unwrap();
        fs::write(&path, "new").unwrap();
        assert_eq!(write(&doc, true).unwrap_err(), "CONFLICT");
        assert_eq!(fs::read_to_string(&path).unwrap(), "new");
        fs::remove_file(&path).unwrap();
        assert_eq!(write(&doc, true).unwrap_err(), "CONFLICT");
        assert!(!path.exists());
    }
    #[test]
    fn tree_filters_non_markdown_and_hidden_files() {
        let t = tempfile::tempdir().unwrap();
        fs::create_dir(t.path().join("目录")).unwrap();
        for name in ["x.markdown", "x.exe", ".a.md", "a.md"] {
            fs::write(t.path().join(name), "").unwrap();
        }
        let files = list(t.path()).unwrap();
        assert_eq!(files.len(), 3);
        assert!(files[0].folder);
        assert_eq!(files[1].name, "a.md");
    }
    #[test]
    fn rejects_invalid_text() {
        let t = tempfile::tempdir().unwrap();
        let p = t.path().join("invalid.md");
        fs::write(&p, [255, 254, 0]).unwrap();
        assert!(read(p).is_err());
    }
}

#[derive(Serialize)]
pub struct Hit {
    pub path: PathBuf,
    pub line: usize,
    pub filename: bool,
    pub excerpt: String,
}

#[derive(Serialize)]
pub struct Matches {
    pub hits: Vec<Hit>,
    pub limited: bool,
}

// Bound the work for a single search. list() never follows directory symlinks.
pub fn search(root: PathBuf, query: &str) -> Result<Matches> {
    let term = query.trim().to_lowercase();
    if term.is_empty() {
        return Err("请输入要搜索的文字".into());
    }
    let mut dirs = vec![root];
    let mut hits = Vec::new();
    let mut limited = false;
    let mut visited = 0;
    let mut bytes = 0;
    'folders: while let Some(dir) = dirs.pop() {
        let Ok(entries) = list(&dir) else {
            limited = true;
            continue;
        };
        for entry in entries {
            visited += 1;
            if visited > 10000 || bytes > 100 * 1024 * 1024 {
                limited = true;
                break 'folders;
            }
            if entry.folder {
                dirs.push(entry.path);
                continue;
            }
            let Ok(meta) = fs::metadata(&entry.path) else {
                limited = true;
                continue;
            };
            if meta.len() > 4 * 1024 * 1024 {
                limited = true;
                continue;
            }
            bytes += meta.len();
            let Ok(content) = fs::read_to_string(&entry.path) else {
                limited = true;
                continue;
            };
            if entry.name.to_lowercase().contains(&term) {
                hits.push(Hit {
                    path: entry.path.clone(),
                    line: 1,
                    filename: true,
                    excerpt: String::new(),
                });
                if hits.len() >= 100 {
                    limited = true;
                    break 'folders;
                }
            }
            for (index, line) in content.lines().enumerate() {
                let lower = line.to_lowercase();
                if let Some(pos) = lower.find(&term) {
                    let start = lower[..pos].chars().count().saturating_sub(16);
                    let excerpt = line.chars().skip(start).take(90).collect();
                    hits.push(Hit {
                        path: entry.path.clone(),
                        line: index + 1,
                        filename: false,
                        excerpt,
                    });
                    if hits.len() >= 100 {
                        limited = true;
                        break 'folders;
                    }
                }
            }
        }
    }
    Ok(Matches { hits, limited })
}

#[cfg(test)]
mod search_tests {
    use super::*;
    #[test]
    fn nested_utf8_results_and_limit() {
        let dir = tempfile::tempdir().unwrap();
        let sub = dir.path().join("资料");
        fs::create_dir(&sub).unwrap();
        fs::write(sub.join("笔记.md"), "# 标题\n你好，Rust!\n").unwrap();
        fs::write(sub.join(".hidden.md"), "rust").unwrap();
        let found = search(dir.path().to_path_buf(), "rUst").unwrap();
        assert_eq!(found.hits.len(), 1);
        assert_eq!(found.hits[0].line, 2);
        assert_eq!(found.hits[0].excerpt, "你好，Rust!");
        fs::write(sub.join("many.txt"), "重复\n".repeat(200)).unwrap();
        let found = search(dir.path().to_path_buf(), "重复").unwrap();
        assert_eq!(found.hits.len(), 100);
        assert!(found.limited);
    }
}
