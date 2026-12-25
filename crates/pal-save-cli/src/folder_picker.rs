#[cfg(target_os = "windows")]
mod imp {
    use std::ffi::c_void;
    use std::path::{Path, PathBuf};
    use std::ptr::{null, null_mut};
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::thread;

    static GLOBAL_PICKER_BUSY: AtomicBool = AtomicBool::new(false);

    pub struct PickerLockGuard;

    impl Drop for PickerLockGuard {
        fn drop(&mut self) {
            GLOBAL_PICKER_BUSY.store(false, Ordering::SeqCst);
        }
    }

    pub fn try_acquire_picker_lock() -> Option<PickerLockGuard> {
        GLOBAL_PICKER_BUSY
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .ok()
            .map(|_| PickerLockGuard)
    }

    #[allow(dead_code)]
    #[derive(Debug, Clone, PartialEq, Eq)]
    pub enum FolderPickOutcome {
        Selected(PathBuf),
        Cancelled,
        Error(String),
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Guid {
        data1: u32,
        data2: u16,
        data3: u16,
        data4: [u8; 8],
    }

    // CLSID_FileOpenDialog = {DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7}
    const CLSID_FILE_OPEN_DIALOG: Guid = Guid {
        data1: 0xDC1C_5A9C,
        data2: 0xE88A,
        data3: 0x4DDE,
        data4: [0xA5, 0xA1, 0x60, 0xF8, 0x2A, 0x20, 0xAE, 0xF7],
    };

    // IID_IFileDialog = {42F85136-DB7E-439C-85F1-E4075D135FC8}
    const IID_IFILE_DIALOG: Guid = Guid {
        data1: 0x42F8_5136,
        data2: 0xDB7E,
        data3: 0x439C,
        data4: [0x85, 0xF1, 0xE4, 0x07, 0x5D, 0x13, 0x5F, 0xC8],
    };

    // IID_IShellItem = {43826D1E-E718-42EE-BC55-A1E261C37BFE}
    const IID_ISHELL_ITEM: Guid = Guid {
        data1: 0x4382_6D1E,
        data2: 0xE718,
        data3: 0x42EE,
        data4: [0xBC, 0x55, 0xA1, 0xE2, 0x61, 0xC3, 0x7B, 0xFE],
    };

    const COINIT_APARTMENTTHREADED: u32 = 0x2;
    const COINIT_DISABLE_OLE1DDE: u32 = 0x4;
    const CLSCTX_INPROC_SERVER: u32 = 0x1;

    const FOS_PICKFOLDERS: u32 = 0x0000_0020;
    const FOS_FORCEFILESYSTEM: u32 = 0x0000_0040;
    const FOS_PATHMUSTEXIST: u32 = 0x0000_0800;
    const SIGDN_FILESYSPATH: u32 = 0x8005_8000;

    const HRESULT_CANCELLED: i32 = 0x8007_04C7u32 as i32;
    const S_OK: i32 = 0;
    const S_FALSE: i32 = 1;

    const WS_EX_TOPMOST: u32 = 0x0000_0008;
    const WS_EX_TOOLWINDOW: u32 = 0x0000_0080;
    const WS_POPUP: u32 = 0x8000_0000;

    #[repr(C)]
    struct IShellItemVtbl {
        query_interface: unsafe extern "system" fn(*mut IShellItem, *const Guid, *mut *mut c_void) -> i32,
        add_ref: unsafe extern "system" fn(*mut IShellItem) -> u32,
        release: unsafe extern "system" fn(*mut IShellItem) -> u32,
        bind_to_handler: *const c_void,
        get_parent: *const c_void,
        get_display_name: unsafe extern "system" fn(*mut IShellItem, u32, *mut *mut u16) -> i32,
    }

    #[repr(C)]
    struct IShellItem {
        vtbl: *const IShellItemVtbl,
    }

    #[repr(C)]
    struct IFileDialogVtbl {
        // IUnknown (0..=2)
        query_interface: unsafe extern "system" fn(*mut IFileDialog, *const Guid, *mut *mut c_void) -> i32,
        add_ref: unsafe extern "system" fn(*mut IFileDialog) -> u32,
        release: unsafe extern "system" fn(*mut IFileDialog) -> u32,
        // IModalWindow (3)
        show: unsafe extern "system" fn(*mut IFileDialog, isize) -> i32,
        // IFileDialog (4..=20)
        set_file_types: *const c_void,
        set_file_type_index: *const c_void,
        get_file_type_index: *const c_void,
        advise: *const c_void,
        unadvise: *const c_void,
        set_options: unsafe extern "system" fn(*mut IFileDialog, u32) -> i32,
        get_options: unsafe extern "system" fn(*mut IFileDialog, *mut u32) -> i32,
        set_default_folder: unsafe extern "system" fn(*mut IFileDialog, *mut IShellItem) -> i32,
        set_folder: unsafe extern "system" fn(*mut IFileDialog, *mut IShellItem) -> i32,
        get_folder: *const c_void,
        get_current_selection: *const c_void,
        set_file_name: *const c_void,
        get_file_name: *const c_void,
        set_title: unsafe extern "system" fn(*mut IFileDialog, *const u16) -> i32,
        set_ok_button_label: unsafe extern "system" fn(*mut IFileDialog, *const u16) -> i32,
        set_file_name_label: *const c_void,
        get_result: unsafe extern "system" fn(*mut IFileDialog, *mut *mut IShellItem) -> i32,
    }

    #[repr(C)]
    struct IFileDialog {
        vtbl: *const IFileDialogVtbl,
    }

    #[link(name = "ole32")]
    extern "system" {
        fn CoInitializeEx(pv_reserved: *mut c_void, dw_co_init: u32) -> i32;
        fn CoUninitialize();
        fn CoCreateInstance(
            rclsid: *const Guid,
            p_unk_outer: *mut c_void,
            dw_cls_context: u32,
            riid: *const Guid,
            ppv: *mut *mut c_void,
        ) -> i32;
        fn CoTaskMemFree(pv: *mut c_void);
    }

    #[link(name = "shell32")]
    extern "system" {
        fn SHCreateItemFromParsingName(
            psz_path: *const u16,
            pbc: *mut c_void,
            riid: *const Guid,
            ppv: *mut *mut c_void,
        ) -> i32;
    }

    #[link(name = "user32")]
    extern "system" {
        fn CreateWindowExW(
            dw_ex_style: u32,
            lp_class_name: *const u16,
            lp_window_name: *const u16,
            dw_style: u32,
            x: i32,
            y: i32,
            n_width: i32,
            n_height: i32,
            h_wnd_parent: isize,
            h_menu: isize,
            h_instance: isize,
            lp_param: *const c_void,
        ) -> isize;
        fn DestroyWindow(hwnd: isize) -> i32;
        fn SetForegroundWindow(hwnd: isize) -> i32;
        fn GetSystemMetrics(n_index: i32) -> i32;
    }

    const SM_CXSCREEN: i32 = 0;
    const SM_CYSCREEN: i32 = 1;

    fn to_wide_null(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    unsafe fn wide_ptr_to_string(ptr: *const u16) -> String {
        if ptr.is_null() {
            return String::new();
        }
        let mut len = 0usize;
        while *ptr.add(len) != 0 {
            len += 1;
        }
        let slice = std::slice::from_raw_parts(ptr, len);
        String::from_utf16_lossy(slice)
    }

    unsafe fn create_topmost_owner_window() -> isize {
        let cls = to_wide_null("STATIC");
        let empty = to_wide_null("");
        let cx = GetSystemMetrics(SM_CXSCREEN) / 2;
        let cy = GetSystemMetrics(SM_CYSCREEN) / 2;
        let hwnd = CreateWindowExW(
            WS_EX_TOPMOST | WS_EX_TOOLWINDOW,
            cls.as_ptr(),
            empty.as_ptr(),
            WS_POPUP,
            cx,
            cy,
            1,
            1,
            0,
            0,
            0,
            null(),
        );
        if hwnd != 0 {
            let _ = SetForegroundWindow(hwnd);
        }
        hwnd
    }

    unsafe fn configure_file_dialog(
        dialog: *mut IFileDialog,
        title: &str,
        initial_dir: Option<&Path>,
    ) -> Result<(), i32> {
        let mut opts: u32 = 0;
        let hr_get = ((*(*dialog).vtbl).get_options)(dialog, &mut opts);
        if hr_get < 0 {
            return Err(hr_get);
        }
        let hr_set = ((*(*dialog).vtbl).set_options)(
            dialog,
            opts | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST,
        );
        if hr_set < 0 {
            return Err(hr_set);
        }

        let title_w = to_wide_null(title);
        let _ = ((*(*dialog).vtbl).set_title)(dialog, title_w.as_ptr());

        let ok_w = to_wide_null("选择此文件夹");
        let _ = ((*(*dialog).vtbl).set_ok_button_label)(dialog, ok_w.as_ptr());

        if let Some(dir) = initial_dir.filter(|p| p.is_dir()) {
            // SHCreateItemFromParsingName 要求使用 Windows 反斜杠分隔符
            let win_dir = dir.to_string_lossy().replace('/', "\\");
            let dir_w = to_wide_null(&win_dir);
            let mut item_ptr: *mut c_void = null_mut();
            let hr_item = SHCreateItemFromParsingName(
                dir_w.as_ptr(),
                null_mut(),
                &IID_ISHELL_ITEM,
                &mut item_ptr,
            );
            if hr_item >= 0 && !item_ptr.is_null() {
                let item = item_ptr as *mut IShellItem;
                let _ = ((*(*dialog).vtbl).set_folder)(dialog, item);
                ((*(*item).vtbl).release)(item);
            }
        }
        Ok(())
    }

    fn pick_folder_on_sta_thread(title: &str, initial_dir: Option<&Path>) -> FolderPickOutcome {
        unsafe {
            let hr_init = CoInitializeEx(
                null_mut(),
                COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE,
            );
            let should_uninit = hr_init == S_OK || hr_init == S_FALSE;
            if hr_init < 0 && hr_init != 0x8001_0106u32 as i32 {
                return FolderPickOutcome::Error(format!(
                    "无法初始化系统文件夹选择器 (0x{:08X})",
                    hr_init as u32
                ));
            }

            let mut raw_dialog: *mut c_void = null_mut();
            let hr_create = CoCreateInstance(
                &CLSID_FILE_OPEN_DIALOG,
                null_mut(),
                CLSCTX_INPROC_SERVER,
                &IID_IFILE_DIALOG,
                &mut raw_dialog,
            );
            if hr_create < 0 || raw_dialog.is_null() {
                if should_uninit {
                    CoUninitialize();
                }
                return FolderPickOutcome::Error(format!(
                    "无法创建系统文件夹选择窗口 (0x{:08X})",
                    hr_create as u32
                ));
            }

            let dialog = raw_dialog as *mut IFileDialog;
            let outcome = if let Err(hr_cfg) = configure_file_dialog(dialog, title, initial_dir) {
                FolderPickOutcome::Error(format!(
                    "初始化系统文件夹选择窗口失败 (0x{:08X})",
                    hr_cfg as u32
                ))
            } else {
                let owner = create_topmost_owner_window();
                let hr_show = ((*(*dialog).vtbl).show)(dialog, owner);
                if owner != 0 {
                    let _ = DestroyWindow(owner);
                }

                if hr_show == HRESULT_CANCELLED {
                    FolderPickOutcome::Cancelled
                } else if hr_show < 0 {
                    FolderPickOutcome::Error(format!(
                        "打开系统文件夹选择窗口失败 (0x{:08X})",
                        hr_show as u32
                    ))
                } else {
                    let mut result_item: *mut IShellItem = null_mut();
                    let hr_res = ((*(*dialog).vtbl).get_result)(dialog, &mut result_item);
                    if hr_res < 0 || result_item.is_null() {
                        FolderPickOutcome::Cancelled
                    } else {
                        let mut name_ptr: *mut u16 = null_mut();
                        let hr_name = ((*(*result_item).vtbl).get_display_name)(
                            result_item,
                            SIGDN_FILESYSPATH,
                            &mut name_ptr,
                        );
                        let res = if hr_name >= 0 && !name_ptr.is_null() {
                            let path_str = wide_ptr_to_string(name_ptr);
                            CoTaskMemFree(name_ptr as *mut c_void);
                            if path_str.trim().is_empty() {
                                FolderPickOutcome::Cancelled
                            } else {
                                FolderPickOutcome::Selected(PathBuf::from(path_str))
                            }
                        } else {
                            FolderPickOutcome::Error("未能读取所选文件夹路径".to_string())
                        };
                        ((*(*result_item).vtbl).release)(result_item);
                        res
                    }
                }
            };

            ((*(*dialog).vtbl).release)(dialog);
            if should_uninit {
                CoUninitialize();
            }
            outcome
        }
    }

    /// 打开现代 Windows 资源管理器风格文件夹选择器（自带地址栏可粘贴路径，原生 COM 零外部进程依赖）。
    pub fn pick_folder_modern(title: &str, initial_dir: Option<&Path>) -> FolderPickOutcome {
        let title_owned = title.to_string();
        let initial_owned = initial_dir.map(Path::to_path_buf);
        match thread::spawn(move || {
            pick_folder_on_sta_thread(&title_owned, initial_owned.as_deref())
        })
        .join()
        {
            Ok(outcome) => outcome,
            Err(_) => FolderPickOutcome::Error("系统文件夹选择器线程异常中止".to_string()),
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn test_modern_com_folder_dialog_initializes_cleanly() {
            // 验证原生 COM IFileDialog 创建、设置 FOS_PICKFOLDERS、标题与初始目录（不阻塞弹窗）
            let tmp = std::env::temp_dir();
            let res = thread::spawn(move || unsafe {
                let hr_init = CoInitializeEx(
                    null_mut(),
                    COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE,
                );
                assert!(hr_init == S_OK || hr_init == S_FALSE, "CoInitializeEx failed: 0x{:08X}", hr_init as u32);
                let mut raw_dialog: *mut c_void = null_mut();
                let hr_create = CoCreateInstance(
                    &CLSID_FILE_OPEN_DIALOG,
                    null_mut(),
                    CLSCTX_INPROC_SERVER,
                    &IID_IFILE_DIALOG,
                    &mut raw_dialog,
                );
                assert!(hr_create >= 0 && !raw_dialog.is_null(), "CoCreateInstance failed: 0x{:08X}", hr_create as u32);
                let dialog = raw_dialog as *mut IFileDialog;
                configure_file_dialog(dialog, "测试选择目录", Some(&tmp)).expect("configure_file_dialog");
                let mut opts = 0u32;
                let hr_get = ((*(*dialog).vtbl).get_options)(dialog, &mut opts);
                assert!(hr_get >= 0);
                assert_ne!(opts & FOS_PICKFOLDERS, 0, "必须启用 FOS_PICKFOLDERS");
                assert_ne!(opts & FOS_FORCEFILESYSTEM, 0, "必须启用 FOS_FORCEFILESYSTEM");
                ((*(*dialog).vtbl).release)(dialog);
                CoUninitialize();
            })
            .join();
            assert!(res.is_ok());
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use std::path::{Path, PathBuf};
    use std::sync::atomic::{AtomicBool, Ordering};

    static GLOBAL_PICKER_BUSY: AtomicBool = AtomicBool::new(false);

    pub struct PickerLockGuard;

    impl Drop for PickerLockGuard {
        fn drop(&mut self) {
            GLOBAL_PICKER_BUSY.store(false, Ordering::SeqCst);
        }
    }

    pub fn try_acquire_picker_lock() -> Option<PickerLockGuard> {
        GLOBAL_PICKER_BUSY
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .ok()
            .map(|_| PickerLockGuard)
    }

    #[allow(dead_code)]
    #[derive(Debug, Clone, PartialEq, Eq)]
    pub enum FolderPickOutcome {
        Selected(PathBuf),
        Cancelled,
        Error(String),
    }

    pub fn pick_folder_modern(_title: &str, _initial_dir: Option<&Path>) -> FolderPickOutcome {
        FolderPickOutcome::Error("当前操作系统不支持原生文件夹选择器，请直接粘贴完整目录路径。".to_string())
    }
}

pub use imp::{pick_folder_modern, try_acquire_picker_lock, FolderPickOutcome};
