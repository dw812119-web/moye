use crate::files::{err, Result};
use std::path::Path;

#[test]
#[ignore = "需要可用的系统废纸篓，仅手动运行"]
fn recycle_temporary_document() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().canonicalize().unwrap().join(format!(
        "Moye-回收测试-{}.md",
        dir.path().file_name().unwrap().to_string_lossy()
    ));
    std::fs::write(&path, "墨页临时测试文件").unwrap();
    move_file(&path).unwrap();
    assert!(!path.try_exists().unwrap());
    assert!(move_file(&path).is_err());
}

#[cfg(target_os = "macos")]
pub fn move_file(path: &Path) -> Result<()> {
    use objc2_foundation::{NSFileManager, NSURL};
    let url = NSURL::from_file_path(path).ok_or("无法识别文件路径")?;
    NSFileManager::defaultManager()
        .trashItemAtURL_resultingItemURL_error(&url, None)
        .map_err(err)
}

#[cfg(target_os = "linux")]
pub fn move_file(path: &Path) -> Result<()> {
    use gio::prelude::FileExt;
    gio::File::for_path(path)
        .trash(None::<&gio::Cancellable>)
        .map_err(err)
}

#[cfg(windows)]
pub fn move_file(path: &Path) -> Result<()> {
    use windows::{
        core::HSTRING,
        Win32::{
            System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED},
            UI::Shell::{
                BHID_Transfer, FOLDERID_RecycleBinFolder, IShellItem, ITransferSource,
                SHCreateItemFromParsingName, SHGetKnownFolderItem, KF_FLAG_DEFAULT, TSF_NORMAL,
            },
        },
    };
    // Shell 使用普通盘符路径，转换后必须仍然指向同一文件。
    let name = path.to_str().ok_or("无法识别文件路径")?;
    let name = name.strip_prefix(r"\\?\").unwrap_or(name);
    if name.starts_with('\\') || Path::new(name).canonicalize().map_err(err)? != path {
        return Err("该路径不支持回收".into());
    }
    // 仅使用回收接口，避免普通删除接口在回收站不可用时永久删除。
    // COM 对象均在当前线程初始化后创建，并在反初始化前释放。
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED)
            .ok()
            .map_err(err)?;
        let result = (|| -> windows::core::Result<()> {
            let file: IShellItem = SHCreateItemFromParsingName(&HSTRING::from(name), None)?;
            let bin: IShellItem =
                SHGetKnownFolderItem(&FOLDERID_RecycleBinFolder, KF_FLAG_DEFAULT, None)?;
            let source: ITransferSource = file.GetParent()?.BindToHandler(None, &BHID_Transfer)?;
            source.RecycleItem(&file, &bin, TSF_NORMAL.0 as u32)?;
            Ok(())
        })();
        CoUninitialize();
        result.map_err(err)
    }
}
