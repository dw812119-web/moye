#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod convert;
mod files;
mod recycle;
use base64::{engine::general_purpose::STANDARD, Engine};
use files::{err, ext, Document, Entry, Result, IMAGES, MD};
use rfd::AsyncFileDialog;
use serde::Serialize;
use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(serde::Deserialize, Clone, Copy)]
#[serde(rename_all = "lowercase")]
enum Locale {
    Zh,
    Ja,
    En,
}

impl Locale {
    fn text(self, zh: &'static str, ja: &'static str, en: &'static str) -> &'static str {
        match self {
            Self::Zh => zh,
            Self::Ja => ja,
            Self::En => en,
        }
    }
}

#[derive(Default)]
struct Session {
    files: HashSet<PathBuf>,
    roots: HashSet<PathBuf>,
    pending: Option<PathBuf>,
    recent: Vec<PathBuf>,
}

type Shared = Mutex<Session>;
impl Session {
    fn grant(&mut self, path: &Path) -> Result<PathBuf> {
        let path = path.canonicalize().map_err(err)?;
        if path.is_dir() {
            self.roots.insert(path.clone());
        } else {
            self.files.insert(path.clone());
        }
        Ok(path)
    }
    fn allowed(&self, path: &Path) -> Result<PathBuf> {
        let p = path.canonicalize().map_err(err)?;
        if self.files.contains(&p) || self.roots.iter().any(|d| p.starts_with(d)) {
            Ok(p)
        } else {
            Err("请通过“打开”选择该文件或所在文件夹".into())
        }
    }
    fn remember(&mut self, app: &AppHandle, path: PathBuf) {
        self.files.insert(path.clone());
        if self.recent.first() == Some(&path)
            && app
                .path()
                .app_data_dir()
                .is_ok_and(|dir| dir.join("recent.json").is_file())
        {
            return;
        }
        self.recent.retain(|p| p != &path);
        self.recent.insert(0, path);
        self.recent.truncate(12);
        self.persist_recent(app);
    }
    fn persist_recent(&self, app: &AppHandle) {
        if let Ok(dir) = app.path().app_data_dir() {
            if let Ok(bytes) = serde_json::to_vec(&self.recent) {
                let _ = fs::create_dir_all(&dir);
                let _ = files::atomic_write(&dir.join("recent.json"), &bytes, None);
            }
        }
    }
    fn check_trash_target(&self, path: &Path) -> Result<()> {
        if !path.is_absolute()
            || !files::supported(path)
            || self.allowed(path)? != path
            || !fs::symlink_metadata(path).map_err(err)?.is_file()
        {
            return Err("只能回收已授权的 Markdown 或文本文件，不支持目录和链接".into());
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_authorized_regular_documents_can_be_trashed() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path().canonicalize().unwrap();
        let doc = root.join("中文 文档.md");
        let dir = root.join("folder.md");
        let other = root.join("image.png");
        fs::write(&doc, "测试").unwrap();
        fs::write(&other, "").unwrap();
        fs::create_dir(&dir).unwrap();
        let mut session = Session::default();
        assert!(session.check_trash_target(&doc).is_err());
        session.grant(&doc).unwrap();
        session.check_trash_target(&doc).unwrap();
        session.files.clear();
        session.grant(&root).unwrap();
        session.check_trash_target(&doc).unwrap();
        assert!(session.check_trash_target(&dir).is_err());
        assert!(session.check_trash_target(&other).is_err());
        assert!(session
            .check_trash_target(&root.join("missing.txt"))
            .is_err());
        #[cfg(unix)]
        {
            let link = root.join("link.md");
            std::os::unix::fs::symlink(&doc, &link).unwrap();
            assert!(session.check_trash_target(&link).is_err());
        }
    }
}

#[derive(Serialize)]
struct Start {
    recent: Vec<PathBuf>,
    pending: Option<PathBuf>,
}
#[tauri::command]
fn startup(state: State<Shared>) -> Start {
    let mut s = state.lock().unwrap();
    Start {
        recent: s.recent.clone(),
        pending: s.pending.take(),
    }
}

#[tauri::command]
async fn choose(kind: String, locale: Locale, state: State<'_, Shared>) -> Result<Option<PathBuf>> {
    let dialog = AsyncFileDialog::new();
    let file = match kind.as_str() {
        "folder" => {
            dialog
                .set_title(locale.text("打开文件夹", "フォルダを開く", "Open folder"))
                .pick_folder()
                .await
        }
        "image" => {
            dialog
                .set_title(locale.text("插入图片", "画像を挿入", "Insert image"))
                .add_filter(locale.text("图片", "画像", "Images"), IMAGES)
                .pick_file()
                .await
        }
        _ => {
            dialog
                .set_title(locale.text("打开文档", "文書を開く", "Open document"))
                .add_filter("Markdown", MD)
                .pick_file()
                .await
        }
    };
    file.map(|f| state.lock().unwrap().grant(f.path()))
        .transpose()
}

#[tauri::command]
async fn directory(path: PathBuf, state: State<'_, Shared>) -> Result<Vec<Entry>> {
    let path = state.lock().unwrap().allowed(&path)?;
    files::list(&path)
}

#[tauri::command]
async fn search_folder(
    path: PathBuf,
    query: String,
    state: State<'_, Shared>,
) -> Result<files::Matches> {
    let dir = state.lock().unwrap().allowed(&path)?;
    tauri::async_runtime::spawn_blocking(move || files::search(dir, &query))
        .await
        .map_err(err)?
}

#[tauri::command]
async fn load_doc(path: PathBuf, state: State<'_, Shared>, app: AppHandle) -> Result<Document> {
    let path = state.lock().unwrap().allowed(&path)?;
    let doc = files::read(path.clone())?;
    state.lock().unwrap().remember(&app, path);
    Ok(doc)
}

#[tauri::command]
async fn trash_doc(path: PathBuf, app: AppHandle) -> Result<()> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<Shared>();
        let mut s = state.lock().unwrap();
        s.check_trash_target(&path)?;
        recycle::move_file(&path)?;
        s.files.remove(&path);
        if s.pending.as_ref() == Some(&path) {
            s.pending = None;
        }
        s.recent.retain(|p| p != &path);
        s.persist_recent(&app);
        Ok(())
    })
    .await
    .map_err(err)?
}

#[tauri::command]
async fn save_doc(
    locale: Locale,
    mut doc: Document,
    save_as: bool,
    name: String,
    folder: Option<PathBuf>,
    state: State<'_, Shared>,
    app: AppHandle,
) -> Result<Option<(PathBuf, String)>> {
    if save_as {
        let mut dialog = AsyncFileDialog::new()
            .set_title(locale.text("保存 Markdown", "Markdown を保存", "Save Markdown"))
            .set_file_name(
                Path::new(&name)
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy(),
            )
            .add_filter("Markdown", MD);
        if let Some(parent) = doc
            .path
            .parent()
            .filter(|p| p.is_dir())
            .or(folder.as_deref())
        {
            dialog = dialog.set_directory(parent);
        }
        let Some(file) = dialog.save_file().await else {
            return Ok(None);
        };
        doc.path = file.path().to_owned();
        if doc.path.extension().is_none() {
            doc.path.set_extension("md");
            if doc.path.exists() {
                return Err("同名文件已存在，请选择其他文件名".into());
            }
        }
    } else {
        let s = state.lock().unwrap();
        if !s.files.contains(&doc.path) {
            return Err("请另存为新文件".into());
        }
        if !doc.path.is_file() || doc.path.canonicalize().map_err(err)? != doc.path {
            return Err("CONFLICT".into());
        }
    }
    let stamp = files::write(&doc, !save_as)?;
    let path = doc.path.canonicalize().map_err(err)?;
    state.lock().unwrap().remember(&app, path.clone());
    Ok(Some((path, stamp)))
}

#[tauri::command]
async fn export_html(locale: Locale, name: String, html: String) -> Result<bool> {
    let Some(out) = AsyncFileDialog::new()
        .set_title(locale.text("导出文档", "文書を書き出す", "Export document"))
        .set_file_name(name)
        .add_filter("HTML", &["html"])
        .save_file()
        .await
    else {
        return Ok(false);
    };
    if ext(out.path()) != "html" {
        return Err("请使用 .html 扩展名".into());
    }
    files::atomic_write(out.path(), html.as_bytes(), None)?;
    Ok(true)
}

#[tauri::command]
async fn image_data(
    doc: Option<PathBuf>,
    source: PathBuf,
    state: State<'_, Shared>,
) -> Result<String> {
    let path = {
        let s = state.lock().unwrap();
        let parent = doc
            .as_ref()
            .map(|p| s.allowed(p))
            .transpose()?
            .and_then(|p| p.parent().map(Path::to_owned));
        let file = if source.is_absolute() {
            source
        } else {
            parent.as_ref().ok_or("请先保存文档")?.join(source)
        };
        let p = file.canonicalize().map_err(err)?;
        if !parent.is_some_and(|dir| p.starts_with(dir)) {
            s.allowed(&p)?;
        }
        p
    };
    let suffix = ext(&path);
    if !IMAGES.contains(&suffix.as_str())
        || fs::metadata(&path).map_err(err)?.len() > 16 * 1024 * 1024
    {
        return Err("图片过大或格式不支持".into());
    }
    let mime = match suffix.as_str() {
        "jpg" => "jpeg",
        "svg" => "svg+xml",
        other => other,
    };
    Ok(format!(
        "data:image/{mime};base64,{}",
        STANDARD.encode(fs::read(path).map_err(err)?)
    ))
}

#[tauri::command]
async fn paste_image(doc: PathBuf, data: String, state: State<'_, Shared>) -> Result<String> {
    let path = state.lock().unwrap().allowed(&doc)?;
    let folder = path.parent().ok_or("无法确定图片目录")?.join("assets");
    let bytes = STANDARD.decode(data).map_err(err)?;
    let suffix = if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        "png"
    } else if bytes.starts_with(&[255, 216, 255]) {
        "jpg"
    } else if bytes.starts_with(b"GIF8") {
        "gif"
    } else if bytes.get(8..12) == Some(b"WEBP") {
        "webp"
    } else {
        return Err("不支持的剪贴板图片格式".into());
    };
    fs::create_dir_all(&folder).map_err(err)?;
    if folder.canonicalize().map_err(err)? != folder {
        return Err("请勿使用链接目录保存图片".into());
    }
    let mut out = tempfile::Builder::new()
        .prefix("image-")
        .suffix(&format!(".{suffix}"))
        .tempfile_in(&folder)
        .map_err(err)?;
    std::io::Write::write_all(&mut out, &bytes).map_err(err)?;
    let (_, file) = out.keep().map_err(err)?;
    Ok(format!(
        "assets/{}",
        file.file_name().unwrap().to_string_lossy()
    ))
}

#[tauri::command]
fn visit(url: String) -> Result<()> {
    let url = tauri::Url::parse(&url).map_err(err)?;
    if !matches!(url.scheme(), "https" | "http" | "mailto") {
        return Err("链接协议不受支持".into());
    }
    open::that_detached(url.as_str()).map_err(err)
}

fn main() {
    let app = tauri::Builder::default()
        .setup(|app| {
            let mut s = Session::default();
            let recent = app.path().app_data_dir()?.join("recent.json");
            if let Ok(data) = fs::read(recent) {
                for p in serde_json::from_slice::<Vec<PathBuf>>(&data)
                    .unwrap_or_default()
                    .into_iter()
                    .take(12)
                {
                    if p.is_file() && files::supported(&p) {
                        if let Ok(path) = s.grant(&p) {
                            s.recent.push(path);
                        }
                    }
                }
            }
            if let Some(p) = std::env::args_os()
                .skip(1)
                .map(PathBuf::from)
                .find(|p| p.is_file() && files::supported(p))
            {
                s.pending = s.grant(&p).ok();
            }
            app.manage(Mutex::new(s));
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                if let Some(p) = paths.first() {
                    let path = window.state::<Shared>().lock().unwrap().grant(p);
                    if let Ok(path) = path {
                        let _ = window.emit("file-drop", (&path, path.is_dir()));
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            startup,
            choose,
            directory,
            search_folder,
            load_doc,
            trash_doc,
            save_doc,
            export_html,
            convert::export_other,
            convert::import_other,
            image_data,
            paste_image,
            visit
        ])
        .build(tauri::generate_context!())
        .expect("无法启动墨页");
    app.run(|_app, _event| {
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Opened { urls } = _event {
            if let Some(p) = urls.first().and_then(|u| u.to_file_path().ok()) {
                if let Some(state) = _app.try_state::<Shared>() {
                    let mut s = state.lock().unwrap();
                    if let Ok(path) = s.grant(&p) {
                        s.pending = Some(path.clone());
                        let _ = _app.emit("file-drop", (&path, path.is_dir()));
                    }
                }
            }
        }
    });
}
