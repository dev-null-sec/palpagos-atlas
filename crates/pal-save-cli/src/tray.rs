#[cfg(target_os = "windows")]
mod imp {
    use std::ffi::c_void;
    use std::mem::{size_of, zeroed};
    use std::path::PathBuf;
    use std::ptr::{null, null_mut};
    use std::sync::atomic::{AtomicIsize, AtomicU64, Ordering};
    use std::sync::{Arc, Mutex, OnceLock};
    use std::thread;
    use std::time::{SystemTime, UNIX_EPOCH};

    const BRAND_ICON_PNG: &[u8] = include_bytes!("../../../public/brand/favicon.png");

    const WM_NULL: u32 = 0x0000;
    const WM_DESTROY: u32 = 0x0002;
    const WM_CLOSE: u32 = 0x0010;
    const WM_ENDSESSION: u32 = 0x0016;
    const WM_LBUTTONUP: u32 = 0x0202;
    const WM_RBUTTONUP: u32 = 0x0205;
    const WM_USER: u32 = 0x0400;
    const WM_TRAYICON: u32 = WM_USER + 1;
    const WM_TRAY_REFRESH: u32 = WM_USER + 2;
    const WM_TRAY_BALLOON: u32 = WM_USER + 3;

    const NIM_ADD: u32 = 0x00000000;
    const NIM_MODIFY: u32 = 0x00000001;
    const NIM_DELETE: u32 = 0x00000002;

    const NIF_MESSAGE: u32 = 0x00000001;
    const NIF_ICON: u32 = 0x00000002;
    const NIF_TIP: u32 = 0x00000004;
    const NIF_INFO: u32 = 0x00000010;

    const NIIF_INFO: u32 = 0x00000001;
    const NIIF_NOSOUND: u32 = 0x00000010;

    const MF_STRING: u32 = 0x00000000;
    const MF_GRAYED: u32 = 0x00000001;
    const MF_DISABLED: u32 = 0x00000002;
    const MF_SEPARATOR: u32 = 0x00000800;

    const TPM_LEFTALIGN: u32 = 0x0000;
    const TPM_RIGHTBUTTON: u32 = 0x0002;
    const TPM_BOTTOMALIGN: u32 = 0x0020;
    const TPM_NONOTIFY: u32 = 0x0080;
    const TPM_RETURNCMD: u32 = 0x0100;

    const SW_HIDE: i32 = 0;
    const SM_CXSMICON: i32 = 49;
    const SM_CYSMICON: i32 = 50;
    const IDI_APPLICATION: usize = 32512;

    const TRAY_UID: u32 = 1;
    const MENU_OPEN_WEB: usize = 1001;
    const MENU_STATUS: usize = 1002;
    const MENU_PICK_DIR: usize = 1003;
    const MENU_OPEN_APP_DIR: usize = 1004;
    const MENU_EXIT: usize = 1005;

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[repr(C)]
    struct Msg {
        hwnd: isize,
        message: u32,
        w_param: usize,
        l_param: isize,
        time: u32,
        pt: Point,
        l_private: u32,
    }

    #[repr(C)]
    struct WndClassW {
        style: u32,
        lpfn_wnd_proc: Option<unsafe extern "system" fn(isize, u32, usize, isize) -> isize>,
        cb_cls_extra: i32,
        cb_wnd_extra: i32,
        h_instance: isize,
        h_icon: isize,
        h_cursor: isize,
        hbr_background: isize,
        lpsz_menu_name: *const u16,
        lpsz_class_name: *const u16,
    }

    #[repr(C)]
    struct Guid {
        data1: u32,
        data2: u16,
        data3: u16,
        data4: [u8; 8],
    }

    #[repr(C)]
    pub struct NotifyIconDataW {
        cb_size: u32,
        h_wnd: isize,
        u_id: u32,
        u_flags: u32,
        u_callback_message: u32,
        h_icon: isize,
        sz_tip: [u16; 128],
        dw_state: u32,
        dw_state_mask: u32,
        sz_info: [u16; 256],
        u_version: u32,
        sz_info_title: [u16; 64],
        dw_info_flags: u32,
        guid_item: Guid,
        h_balloon_icon: isize,
    }

    #[link(name = "user32")]
    extern "system" {
        fn RegisterClassW(lp_wnd_class: *const WndClassW) -> u16;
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
        fn DefWindowProcW(hwnd: isize, msg: u32, w_param: usize, l_param: isize) -> isize;
        fn GetMessageW(lp_msg: *mut Msg, h_wnd: isize, min: u32, max: u32) -> i32;
        fn TranslateMessage(lp_msg: *const Msg) -> i32;
        fn DispatchMessageW(lp_msg: *const Msg) -> isize;
        fn PostQuitMessage(exit_code: i32);
        fn PostMessageW(hwnd: isize, msg: u32, w_param: usize, l_param: isize) -> i32;
        fn DestroyWindow(hwnd: isize) -> i32;
        fn CreatePopupMenu() -> isize;
        fn AppendMenuW(h_menu: isize, u_flags: u32, u_id_new_item: usize, lp_new_item: *const u16) -> i32;
        fn SetMenuDefaultItem(h_menu: isize, u_item: u32, f_by_pos: u32) -> i32;
        fn TrackPopupMenuEx(
            h_menu: isize,
            fu_flags: u32,
            x: i32,
            y: i32,
            h_wnd: isize,
            lptpm: *const c_void,
        ) -> i32;
        fn DestroyMenu(h_menu: isize) -> i32;
        fn SetForegroundWindow(hwnd: isize) -> i32;
        fn GetCursorPos(lp_point: *mut Point) -> i32;
        fn CreateIconFromResourceEx(
            presbits: *const u8,
            dw_res_size: u32,
            f_icon: i32,
            dw_ver: u32,
            cx_desired: i32,
            cy_desired: i32,
            flags: u32,
        ) -> isize;
        fn DestroyIcon(h_icon: isize) -> i32;
        fn LoadIconW(h_instance: isize, lp_icon_name: *const u16) -> isize;
        fn ShowWindow(hwnd: isize, n_cmd_show: i32) -> i32;
        fn IsWindowVisible(hwnd: isize) -> i32;
        fn RegisterWindowMessageW(lp_string: *const u16) -> u32;
        fn GetSystemMetrics(n_index: i32) -> i32;
    }

    #[link(name = "shell32")]
    extern "system" {
        fn Shell_NotifyIconW(dw_message: u32, lp_data: *mut NotifyIconDataW) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetModuleHandleW(lp_module_name: *const u16) -> isize;
        fn GetConsoleWindow() -> isize;
        fn GetConsoleProcessList(lpdw_process_list: *mut u32, dw_process_count: u32) -> u32;
    }

    pub struct TrayCallbacks {
        pub version: String,
        pub port: u16,
        pub app_dir: Option<PathBuf>,
        pub get_world_count: Arc<dyn Fn() -> usize + Send + Sync>,
        pub open_web: Arc<dyn Fn() + Send + Sync>,
        pub pick_save_dir: Arc<dyn Fn() -> Option<Result<usize, String>> + Send + Sync>,
        pub open_app_dir: Arc<dyn Fn() + Send + Sync>,
    }

    struct TrayContext {
        callbacks: TrayCallbacks,
        icon: isize,
        owns_icon: bool,
        taskbar_created_msg: u32,
        last_open_ms: AtomicU64,
        pending_balloon: Mutex<Option<(String, String)>>,
    }

    static TRAY_CTX: OnceLock<Arc<TrayContext>> = OnceLock::new();
    static TRAY_HWND: AtomicIsize = AtomicIsize::new(0);

    pub fn notify_tray_tooltip_refresh() {
        let hwnd = TRAY_HWND.load(Ordering::SeqCst);
        if hwnd != 0 {
            unsafe {
                let _ = PostMessageW(hwnd, WM_TRAY_REFRESH, 0, 0);
            }
        }
    }

    fn post_tray_balloon(ctx: &TrayContext, title: String, body: String) {
        {
            let mut slot = ctx
                .pending_balloon
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            *slot = Some((title, body));
        }
        let hwnd = TRAY_HWND.load(Ordering::SeqCst);
        if hwnd != 0 {
            unsafe {
                let _ = PostMessageW(hwnd, WM_TRAY_BALLOON, 0, 0);
            }
        }
    }

    fn now_ms() -> u64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0)
    }

    fn to_wide_null(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn copy_wide_fixed<const N: usize>(dst: &mut [u16; N], s: &str) {
        dst.fill(0);
        let max_units = N.saturating_sub(1);
        let mut idx = 0usize;
        let mut buf = [0u16; 2];
        for ch in s.chars() {
            let encoded = ch.encode_utf16(&mut buf);
            if idx + encoded.len() > max_units {
                break;
            }
            for &unit in encoded.iter() {
                dst[idx] = unit;
                idx += 1;
            }
        }
    }

    fn build_tooltip(version: &str, port: u16, world_count: usize) -> String {
        if world_count > 0 {
            format!("帕洛斯图志 v{version}（端口 {port} · {world_count} 个世界）\n左键打开网页 · 右键管理或退出")
        } else {
            format!("帕洛斯图志 v{version}（端口 {port} · 未挂载存档）\n左键打开网页 · 右键选择存档或退出")
        }
    }

    unsafe fn init_notify_data(hwnd: isize, icon: isize) -> NotifyIconDataW {
        let mut nid: NotifyIconDataW = zeroed();
        nid.cb_size = size_of::<NotifyIconDataW>() as u32;
        nid.h_wnd = hwnd;
        nid.u_id = TRAY_UID;
        nid.u_callback_message = WM_TRAYICON;
        nid.h_icon = icon;
        nid
    }

    unsafe fn add_tray_icon(hwnd: isize, ctx: &TrayContext, show_balloon: bool) {
        let mut nid = init_notify_data(hwnd, ctx.icon);
        nid.u_flags = NIF_MESSAGE | NIF_ICON | NIF_TIP;
        let tip = build_tooltip(
            &ctx.callbacks.version,
            ctx.callbacks.port,
            (ctx.callbacks.get_world_count)(),
        );
        copy_wide_fixed(&mut nid.sz_tip, &tip);
        if show_balloon {
            nid.u_flags |= NIF_INFO;
            copy_wide_fixed(&mut nid.sz_info_title, "帕洛斯图志已在后台运行");
            copy_wide_fixed(
                &mut nid.sz_info,
                "左键点击托盘图标打开工作台；右键可切换存档目录或退出程序。",
            );
            nid.dw_info_flags = NIIF_INFO | NIIF_NOSOUND;
        }
        let _ = Shell_NotifyIconW(NIM_ADD, &mut nid);
    }

    unsafe fn update_tray_tooltip_only(hwnd: isize, ctx: &TrayContext) {
        let mut nid = init_notify_data(hwnd, ctx.icon);
        nid.u_flags = NIF_TIP;
        let tip = build_tooltip(
            &ctx.callbacks.version,
            ctx.callbacks.port,
            (ctx.callbacks.get_world_count)(),
        );
        copy_wide_fixed(&mut nid.sz_tip, &tip);
        let _ = Shell_NotifyIconW(NIM_MODIFY, &mut nid);
    }

    unsafe fn update_tray_balloon(hwnd: isize, ctx: &TrayContext, title: &str, body: &str) {
        let mut nid = init_notify_data(hwnd, ctx.icon);
        nid.u_flags = NIF_TIP | NIF_INFO;
        let tip = build_tooltip(
            &ctx.callbacks.version,
            ctx.callbacks.port,
            (ctx.callbacks.get_world_count)(),
        );
        copy_wide_fixed(&mut nid.sz_tip, &tip);
        copy_wide_fixed(&mut nid.sz_info_title, title);
        copy_wide_fixed(&mut nid.sz_info, body);
        nid.dw_info_flags = NIIF_INFO | NIIF_NOSOUND;
        let _ = Shell_NotifyIconW(NIM_MODIFY, &mut nid);
    }

    unsafe fn delete_tray_icon(hwnd: isize) {
        let mut nid: NotifyIconDataW = zeroed();
        nid.cb_size = size_of::<NotifyIconDataW>() as u32;
        nid.h_wnd = hwnd;
        nid.u_id = TRAY_UID;
        let _ = Shell_NotifyIconW(NIM_DELETE, &mut nid);
    }

    unsafe fn create_brand_icon() -> (isize, bool) {
        // 使用 32x32 清晰图标（避免 DPI-unaware 下 16x16 在 150%/200% 任务栏被拉糊）
        let cx = GetSystemMetrics(SM_CXSMICON).max(32);
        let cy = GetSystemMetrics(SM_CYSMICON).max(32);
        let icon = CreateIconFromResourceEx(
            BRAND_ICON_PNG.as_ptr(),
            BRAND_ICON_PNG.len() as u32,
            1,
            0x0003_0000,
            cx,
            cy,
            0,
        );
        if icon != 0 {
            return (icon, true);
        }
        (LoadIconW(0, IDI_APPLICATION as *const u16), false)
    }

    unsafe fn show_context_menu(hwnd: isize, ctx: &Arc<TrayContext>) {
        let menu = CreatePopupMenu();
        if menu == 0 {
            return;
        }
        let open_label = to_wide_null("打开工作台网页");
        let wc = (ctx.callbacks.get_world_count)();
        let status_text = if wc > 0 {
            format!("运行中 · v{} · 端口 {} · {} 个世界", ctx.callbacks.version, ctx.callbacks.port, wc)
        } else {
            format!("运行中 · v{} · 端口 {} · 未挂载存档", ctx.callbacks.version, ctx.callbacks.port)
        };
        let status_label = to_wide_null(&status_text);
        let pick_label = to_wide_null("重新选择存档目录…");
        let app_dir_label = to_wide_null("打开程序所在目录");
        let exit_label = to_wide_null("退出《帕洛斯图志》");

        let _ = AppendMenuW(menu, MF_STRING, MENU_OPEN_WEB, open_label.as_ptr());
        let _ = SetMenuDefaultItem(menu, MENU_OPEN_WEB as u32, 0);
        let _ = AppendMenuW(menu, MF_STRING | MF_GRAYED | MF_DISABLED, MENU_STATUS, status_label.as_ptr());
        let _ = AppendMenuW(menu, MF_SEPARATOR, 0, null());
        let _ = AppendMenuW(menu, MF_STRING, MENU_PICK_DIR, pick_label.as_ptr());
        if ctx.callbacks.app_dir.is_some() {
            let _ = AppendMenuW(menu, MF_STRING, MENU_OPEN_APP_DIR, app_dir_label.as_ptr());
        }
        let _ = AppendMenuW(menu, MF_SEPARATOR, 0, null());
        let _ = AppendMenuW(menu, MF_STRING, MENU_EXIT, exit_label.as_ptr());

        let mut pt = Point { x: 0, y: 0 };
        let _ = GetCursorPos(&mut pt);
        let _ = SetForegroundWindow(hwnd);
        let cmd = TrackPopupMenuEx(
            menu,
            TPM_LEFTALIGN | TPM_BOTTOMALIGN | TPM_RIGHTBUTTON | TPM_NONOTIFY | TPM_RETURNCMD,
            pt.x,
            pt.y,
            hwnd,
            null_mut(),
        );
        let _ = PostMessageW(hwnd, WM_NULL, 0, 0);
        let _ = DestroyMenu(menu);

        match cmd as usize {
            MENU_OPEN_WEB => (ctx.callbacks.open_web)(),
            MENU_PICK_DIR => {
                if let Some(pick_guard) = crate::folder_picker::try_acquire_picker_lock() {
                    let ctx_bg = Arc::clone(ctx);
                    thread::spawn(move || {
                        let _guard = pick_guard;
                        let res = (ctx_bg.callbacks.pick_save_dir)();
                        match res {
                            Some(Ok(count)) => {
                                let (title, msg) = if count > 0 {
                                    (
                                        "存档目录已更新",
                                        format!("发现 {count} 个世界，已记住目录并同步到工作台网页。"),
                                    )
                                } else {
                                    (
                                        "未切换存档目录",
                                        "所选目录未找到 Level.sav，已保留原存档目录（请选到 SaveGames\\0 或含 Level.sav 的文件夹）。".to_string(),
                                    )
                                };
                                post_tray_balloon(&ctx_bg, title.to_string(), msg);
                            }
                            Some(Err(err)) => {
                                post_tray_balloon(&ctx_bg, "切换存档目录失败".to_string(), err);
                            }
                            None => {}
                        }
                    });
                } else {
                    update_tray_balloon(
                        hwnd,
                        ctx,
                        "文件夹选择窗口已打开",
                        "已有文件夹选择窗口正在等待操作，请切换到该窗口完成选择或取消。",
                    );
                }
            }
            MENU_OPEN_APP_DIR => (ctx.callbacks.open_app_dir)(),
            MENU_EXIT => {
                let _ = DestroyWindow(hwnd);
            }
            _ => {}
        }
    }

    unsafe extern "system" fn wnd_proc(hwnd: isize, msg: u32, w_param: usize, l_param: isize) -> isize {
        if let Some(ctx) = TRAY_CTX.get() {
            if msg == ctx.taskbar_created_msg && ctx.taskbar_created_msg != 0 {
                add_tray_icon(hwnd, ctx, false);
                return 0;
            }
            if msg == WM_TRAY_REFRESH {
                update_tray_tooltip_only(hwnd, ctx);
                return 0;
            }
            if msg == WM_TRAY_BALLOON {
                let pending = ctx
                    .pending_balloon
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .take();
                if let Some((title, body)) = pending {
                    update_tray_balloon(hwnd, ctx, &title, &body);
                }
                return 0;
            }
            if msg == WM_TRAYICON {
                let event = (l_param as u32) & 0xFFFF;
                match event {
                    WM_LBUTTONUP => {
                        // 防抖 500ms：避免玩家习惯性双击托盘图标时连开 2~3 个浏览器标签页
                        let now = now_ms();
                        let prev = ctx.last_open_ms.load(Ordering::SeqCst);
                        if now.saturating_sub(prev) >= 500 {
                            ctx.last_open_ms.store(now, Ordering::SeqCst);
                            (ctx.callbacks.open_web)();
                        }
                        return 0;
                    }
                    WM_RBUTTONUP => {
                        show_context_menu(hwnd, ctx);
                        return 0;
                    }
                    _ => {}
                }
            }
            if msg == WM_CLOSE {
                let _ = DestroyWindow(hwnd);
                return 0;
            }
            if msg == WM_ENDSESSION {
                // 仅在系统真正确认关机/注销（wParam != 0）时卸载托盘图标，避免用户取消关机后图标永久消失
                if w_param != 0 {
                    delete_tray_icon(hwnd);
                }
                return 0;
            }
            if msg == WM_DESTROY {
                TRAY_HWND.store(0, Ordering::SeqCst);
                delete_tray_icon(hwnd);
                if ctx.owns_icon && ctx.icon != 0 {
                    let _ = DestroyIcon(ctx.icon);
                }
                PostQuitMessage(0);
                return 0;
            }
        }
        DefWindowProcW(hwnd, msg, w_param, l_param)
    }

    /// 探测当前进程是否处于被隐藏的控制台窗口中（例如热重启 `-WindowStyle Hidden` 拉起）。
    pub fn is_console_hidden() -> bool {
        unsafe {
            let hwnd = GetConsoleWindow();
            hwnd != 0 && IsWindowVisible(hwnd) == 0
        }
    }

    /// 若当前控制台窗口仅归本进程独享（例如双击 exe 启动，而非在用户打开的 cmd/PowerShell 中运行），则隐藏黑框。
    pub fn hide_console_if_owned() -> bool {
        unsafe {
            let hwnd = GetConsoleWindow();
            if hwnd == 0 {
                return false;
            }
            let mut pids = [0u32; 4];
            let count = GetConsoleProcessList(pids.as_mut_ptr(), pids.len() as u32);
            if count == 1 {
                let _ = ShowWindow(hwnd, SW_HIDE);
                return true;
            }
            false
        }
    }

    /// 在当前线程启动系统托盘消息循环（阻塞直到用户右键「退出《帕洛斯图志》」或系统注销）。
    pub fn run_tray_loop(callbacks: TrayCallbacks, show_startup_balloon: bool) {
        unsafe {
            let class_name = to_wide_null("PalpagosAtlasTrayWindow");
            let window_name = to_wide_null("帕洛斯图志");
            let h_instance = GetModuleHandleW(null());
            let (icon, owns_icon) = create_brand_icon();
            let taskbar_created_msg = RegisterWindowMessageW(to_wide_null("TaskbarCreated").as_ptr());

            let ctx = Arc::new(TrayContext {
                callbacks,
                icon,
                owns_icon,
                taskbar_created_msg,
                last_open_ms: AtomicU64::new(0),
                pending_balloon: Mutex::new(None),
            });
            let _ = TRAY_CTX.set(Arc::clone(&ctx));

            let wc = WndClassW {
                style: 0,
                lpfn_wnd_proc: Some(wnd_proc),
                cb_cls_extra: 0,
                cb_wnd_extra: 0,
                h_instance,
                h_icon: icon,
                h_cursor: 0,
                hbr_background: 0,
                lpsz_menu_name: null(),
                lpsz_class_name: class_name.as_ptr(),
            };
            let _ = RegisterClassW(&wc);

            let hwnd = CreateWindowExW(
                0,
                class_name.as_ptr(),
                window_name.as_ptr(),
                0,
                0,
                0,
                0,
                0,
                0,
                0,
                h_instance,
                null(),
            );
            if hwnd == 0 {
                // 无法创建托盘隐藏窗口时保持线程不退出以免意外中止 HTTP 服务
                loop {
                    thread::park();
                }
            }

            TRAY_HWND.store(hwnd, Ordering::SeqCst);
            add_tray_icon(hwnd, &ctx, show_startup_balloon);

            let mut msg: Msg = zeroed();
            while GetMessageW(&mut msg, 0, 0, 0) > 0 {
                let _ = TranslateMessage(&msg);
                let _ = DispatchMessageW(&msg);
            }
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn test_notify_icon_data_x64_layout_and_png_icon() {
            if size_of::<usize>() == 8 {
                assert_eq!(size_of::<NotifyIconDataW>(), 976, "x64 NOTIFYICONDATAW 必须是 976 字节");
                assert_eq!(size_of::<Msg>(), 48, "x64 MSG 必须是 48 字节");
            }
            assert!(BRAND_ICON_PNG.starts_with(b"\x89PNG\r\n\x1a\n"));
            unsafe {
                let (icon, owns) = create_brand_icon();
                assert_ne!(icon, 0, "应成功从内置 PNG 生成系统托盘 HICON");
                assert!(owns);
                let _ = DestroyIcon(icon);
            }
        }
    }
}

#[cfg(target_os = "windows")]
pub use imp::{
    hide_console_if_owned, is_console_hidden, notify_tray_tooltip_refresh, run_tray_loop,
    TrayCallbacks,
};

#[cfg(not(target_os = "windows"))]
#[allow(dead_code)]
pub fn is_console_hidden() -> bool {
    false
}

#[cfg(not(target_os = "windows"))]
#[allow(dead_code)]
pub fn hide_console_if_owned() -> bool {
    false
}

#[cfg(not(target_os = "windows"))]
#[allow(dead_code)]
pub fn notify_tray_tooltip_refresh() {}
