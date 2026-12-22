// Ductus für Windows: dieselbe Oberfläche wie im Browser, in einem eigenen Fenster (WebView2)
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;
use std::process::Command;

// ttfautohint ist GPL und wird darum NICHT eingebaut, sondern nur als eigenständiges Programm aufgerufen,
// das die Person selbst installiert (Pfad in Ductus einstellbar; sonst neben Ductus.exe oder im PATH).
fn ttfa_command(exe: &Option<String>) -> Command {
    let mut prog: PathBuf = PathBuf::from("ttfautohint");
    if let Some(p) = exe.as_ref().filter(|p| !p.trim().is_empty()) {
        prog = PathBuf::from(p.trim());
    } else if let Ok(me) = std::env::current_exe() {
        if let Some(dir) = me.parent() {
            let local = dir.join(if cfg!(windows) { "ttfautohint.exe" } else { "ttfautohint" });
            if local.exists() {
                prog = local;
            }
        }
    }
    #[allow(unused_mut)]
    let mut c = Command::new(prog);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW: kein schwarzes Konsolenfenster
    }
    c
}

#[tauri::command]
fn ttfautohint_version(exe: Option<String>) -> Result<String, String> {
    let out = ttfa_command(&exe).arg("--version").output().map_err(|e| format!("ttfautohint not found: {e}"))?;
    let txt = String::from_utf8_lossy(&out.stdout).to_string() + &String::from_utf8_lossy(&out.stderr);
    Ok(txt.lines().next().unwrap_or("").trim().to_string())
}

#[tauri::command]
fn ttfautohint_run(exe: Option<String>, args: Vec<String>, font: Vec<u8>, control: Option<String>) -> Result<Vec<u8>, String> {
    let dir = std::env::temp_dir();
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let inp = dir.join(format!("ductus-{stamp}-in.ttf"));
    let outp = dir.join(format!("ductus-{stamp}-out.ttf"));
    std::fs::write(&inp, &font).map_err(|e| e.to_string())?;
    // Glyphs-Parameter „TTFAutohint control instructions“: als Steuerdatei (-m) übergeben
    let ctl = dir.join(format!("ductus-{stamp}-ctl.txt"));
    let mut cmd = ttfa_command(&exe);
    cmd.args(&args);
    if let Some(c) = control.as_ref().filter(|c| !c.trim().is_empty()) {
        std::fs::write(&ctl, c).map_err(|e| e.to_string())?;
        cmd.arg("-m").arg(&ctl);
    }
    let res = cmd.arg(&inp).arg(&outp).output();
    let _ = std::fs::remove_file(&inp);
    let _ = std::fs::remove_file(&ctl);
    let out = res.map_err(|e| format!("ttfautohint not found: {e}"))?;
    if !out.status.success() {
        let _ = std::fs::remove_file(&outp);
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    let data = std::fs::read(&outp).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&outp);
    Ok(data)
}

// Eigene Skripte und Erweiterungen als Dateien: Dokumente\Ductus\Scripts bzw. \Plugins (Unterordner erlaubt)
fn user_dir(kind: &str) -> Result<PathBuf, String> {
    if kind != "Scripts" && kind != "Plugins" {
        return Err("unknown folder".into());
    }
    let home = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")).map_err(|e| e.to_string())?;
    let dir = PathBuf::from(home).join("Documents").join("Ductus").join(kind);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn safe_rel(name: &str) -> Result<PathBuf, String> {
    let mut p = PathBuf::new();
    for part in name.split(|c| c == '/' || c == '\\') {
        if part.is_empty() || part == "." || part == ".." || part.contains(':') {
            return Err("invalid file name".into());
        }
        p.push(part);
    }
    Ok(p)
}

fn collect_py(base: &PathBuf, dir: &PathBuf, out: &mut Vec<(String, String)>) {
    if let Ok(rd) = std::fs::read_dir(dir) {
        for e in rd.flatten() {
            let path = e.path();
            if path.is_dir() {
                collect_py(base, &path, out);
            } else if path.extension().map(|x| x.eq_ignore_ascii_case("py")).unwrap_or(false) {
                if let (Ok(rel), Ok(code)) = (path.strip_prefix(base), std::fs::read_to_string(&path)) {
                    let name = rel.components().map(|c| c.as_os_str().to_string_lossy().to_string()).collect::<Vec<_>>().join("/");
                    out.push((name, code));
                }
            }
        }
    }
}

#[tauri::command]
fn user_files_list(kind: String) -> Result<Vec<(String, String)>, String> {
    let dir = user_dir(&kind)?;
    let mut out = Vec::new();
    collect_py(&dir, &dir, &mut out);
    out.sort();
    Ok(out)
}

#[tauri::command]
fn user_file_write(kind: String, name: String, content: String) -> Result<(), String> {
    let path = user_dir(&kind)?.join(safe_rel(&name)?);
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(path, content).map_err(|e| e.to_string())
}

#[tauri::command]
fn user_file_delete(kind: String, name: String) -> Result<(), String> {
    let path = user_dir(&kind)?.join(safe_rel(&name)?);
    std::fs::remove_file(path).map_err(|e| e.to_string())
}

#[tauri::command]
fn user_folder_open(kind: String) -> Result<(), String> {
    let dir = user_dir(&kind)?;
    let prog = if cfg!(windows) { "explorer" } else if cfg!(target_os = "macos") { "open" } else { "xdg-open" };
    Command::new(prog).arg(dir).spawn().map(|_| ()).map_err(|e| e.to_string())
}

// „Import Font“/„Import Master“ und Kommandozeile: .glyphs- oder .py-Datei über ihren vollen Pfad lesen
#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    if !p.extension().map(|x| x.eq_ignore_ascii_case("glyphs") || x.eq_ignore_ascii_case("py")).unwrap_or(false) {
        return Err("only .glyphs or .py files".into());
    }
    std::fs::read_to_string(p).map_err(|e| e.to_string())
}

// ---- Test Install (wie „Test“ beim Export in Glyphs): Schriften nur für diese Windows-Sitzung anmelden ----
// Jede Testfassung bekommt einen neuen Dateinamen, die vorige wird abgemeldet und gelöscht: so zeigen Programme
// nach dem Neuladen der Schriftliste die neuen Umrisse und nicht eine zwischengespeicherte alte Fassung.
fn test_dir() -> Result<PathBuf, String> {
    let dir = std::env::temp_dir().join("Ductus-Test-Install");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn plain_name(name: &str) -> Result<String, String> {
    let base = name.rsplit(|c| c == '/' || c == '\\').next().unwrap_or("");
    let lower = base.to_ascii_lowercase();
    if base.is_empty() || base.contains("..") || !(lower.ends_with(".otf") || lower.ends_with(".ttf")) {
        return Err("only .otf or .ttf files".into());
    }
    Ok(base.to_string())
}

#[cfg(windows)]
mod gdi {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Graphics::Gdi::{AddFontResourceW, RemoveFontResourceW};
    use windows_sys::Win32::UI::WindowsAndMessaging::{SendMessageTimeoutW, HWND_BROADCAST, SMTO_ABORTIFHUNG, WM_FONTCHANGE};
    fn wide(p: &std::path::Path) -> Vec<u16> { p.as_os_str().encode_wide().chain(std::iter::once(0)).collect() }
    pub fn add(p: &std::path::Path) -> bool { unsafe { AddFontResourceW(wide(p).as_ptr()) > 0 } }
    pub fn remove(p: &std::path::Path) { unsafe { RemoveFontResourceW(wide(p).as_ptr()); } }
    pub fn notify() { unsafe { let mut r = 0usize; SendMessageTimeoutW(HWND_BROADCAST, WM_FONTCHANGE, 0, 0, SMTO_ABORTIFHUNG, 1000, &mut r); } }
}
#[cfg(not(windows))]
mod gdi {
    pub fn add(_p: &std::path::Path) -> bool { false }
    pub fn remove(_p: &std::path::Path) {}
    pub fn notify() {}
}

fn uninstall_tests(dir: &PathBuf, stem: Option<&str>) {
    if let Ok(rd) = std::fs::read_dir(dir) {
        for e in rd.flatten() {
            let path = e.path();
            let n = path.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
            // Dateien heißen „<Zeitstempel>-<Name>“
            let orig = n.splitn(2, '-').nth(1).unwrap_or("").to_string();
            if stem.map(|s| s == orig).unwrap_or(true) {
                gdi::remove(&path);
                let _ = std::fs::remove_file(&path);
            }
        }
    }
}

#[tauri::command]
fn font_test_install(name: String, data: Vec<u8>) -> Result<String, String> {
    let base = plain_name(&name)?;
    let dir = test_dir()?;
    uninstall_tests(&dir, Some(&base));
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
    let path = dir.join(format!("{}-{}", stamp, base));
    std::fs::write(&path, data).map_err(|e| e.to_string())?;
    if !gdi::add(&path) {
        let _ = std::fs::remove_file(&path);
        return Err("Windows did not accept the font".into());
    }
    gdi::notify();
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn font_test_uninstall_all() -> Result<(), String> {
    uninstall_tests(&test_dir()?, None);
    gdi::notify();
    Ok(())
}

// Export in den Adobe-Schriftordner (Adobe-Programme laden Schriften dort ohne Installation)
fn adobe_dir() -> PathBuf {
    let base = std::env::var("CommonProgramFiles").unwrap_or_else(|_| "C:\\Program Files\\Common Files".into());
    PathBuf::from(base).join("Adobe").join("Fonts")
}

#[tauri::command]
fn adobe_fonts_write(name: String, data: Vec<u8>) -> Result<String, String> {
    let base = plain_name(&name)?;
    let dir = adobe_dir();
    std::fs::create_dir_all(&dir).map_err(|e| format!("{} ({})", e, dir.display()))?;
    let path = dir.join(base);
    std::fs::write(&path, data).map_err(|e| format!("{} ({})", e, path.display()))?;
    Ok(path.to_string_lossy().to_string())
}

// „Show in Explorer“: Datei im Explorer markieren bzw. Ordner öffnen
#[tauri::command]
fn reveal_path(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if !p.exists() {
        return Err("file not found".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let arg = if p.is_dir() { format!("\"{}\"", path) } else { format!("/select,\"{}\"", path) };
        return Command::new("explorer").raw_arg(arg).spawn().map(|_| ()).map_err(|e| e.to_string());
    }
    #[cfg(not(windows))]
    {
        let dir = if p.is_dir() { p } else { p.parent().map(|x| x.to_path_buf()).unwrap_or(p) };
        Command::new(if cfg!(target_os = "macos") { "open" } else { "xdg-open" }).arg(dir).spawn().map(|_| ()).map_err(|e| e.to_string())
    }
}

// Window › Minimize (Strg+M), Zoom (maximieren), Beenden (Strg+Q) – Glyphs-Befehle auf Windows
#[tauri::command]
fn window_minimize(window: tauri::Window) -> Result<(), String> { window.minimize().map_err(|e| e.to_string()) }
#[tauri::command]
fn window_toggle_maximize(window: tauri::Window) -> Result<(), String> {
    if window.is_maximized().map_err(|e| e.to_string())? { window.unmaximize().map_err(|e| e.to_string()) } else { window.maximize().map_err(|e| e.to_string()) }
}
#[tauri::command]
fn app_quit(app: tauri::AppHandle) { app.exit(0); }

// Start von außen (Kommandozeile, „Öffnen mit“): Dateien, --script, --no-plugins; Umschalt beim Start = ohne Plug-ins
static SHIFT_AT_START: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
#[cfg(windows)]
fn shift_down() -> bool {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_SHIFT};
    unsafe { (GetAsyncKeyState(VK_SHIFT as i32) as u16 & 0x8000) != 0 }
}
#[cfg(not(windows))]
fn shift_down() -> bool { false }

#[tauri::command]
fn launch_args() -> (Vec<String>, bool) {
    (std::env::args().skip(1).collect(), SHIFT_AT_START.load(std::sync::atomic::Ordering::Relaxed))
}

fn main() {
    SHIFT_AT_START.store(shift_down(), std::sync::atomic::Ordering::Relaxed);
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![ttfautohint_version, ttfautohint_run, user_files_list, user_file_write, user_file_delete, user_folder_open, read_text_file, font_test_install, font_test_uninstall_all, adobe_fonts_write, reveal_path, launch_args, window_minimize, window_toggle_maximize, app_quit])
        .run(tauri::generate_context!())
        .expect("Ductus konnte nicht starten");
}
