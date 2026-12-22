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
    if kind != "Scripts" && kind != "Plugins" && kind != "Snippets" {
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
            } else if path.extension().map(|x| x.eq_ignore_ascii_case("py") || x.eq_ignore_ascii_case("plist")).unwrap_or(false) {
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
    if !p.extension().map(|x| x.eq_ignore_ascii_case("glyphs") || x.eq_ignore_ascii_case("py") || x.eq_ignore_ascii_case("fea")).unwrap_or(false) {
        return Err("only .glyphs, .py or .fea files".into());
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

// Bilder wie in Glyphs nur verlinken: Bilddatei lesen (nur Bild-Endungen) und Bilder über den Windows-Dateidialog wählen (Pfad bleibt bekannt)
const IMG_EXT: [&str; 12] = ["png", "jpg", "jpeg", "gif", "webp", "bmp", "tif", "tiff", "psd", "pdf", "svg", "heic"];
#[tauri::command]
fn read_image_file(path: String) -> Result<Vec<u8>, String> {
    let p = PathBuf::from(&path);
    let ok = p.extension().and_then(|x| x.to_str()).map(|x| IMG_EXT.iter().any(|e| x.eq_ignore_ascii_case(e))).unwrap_or(false);
    if !ok {
        return Err("only image files".into());
    }
    std::fs::read(p).map_err(|e| e.to_string())
}
#[tauri::command]
fn pick_image_files(multi: bool) -> Result<Vec<String>, String> {
    #[cfg(windows)]
    {
        let d = rfd::FileDialog::new().add_filter("Images", &IMG_EXT).set_title("Add Image");
        let r: Vec<PathBuf> = if multi { d.pick_files().unwrap_or_default() } else { d.pick_file().map(|p| vec![p]).unwrap_or_default() };
        return Ok(r.into_iter().map(|p| p.to_string_lossy().into_owned()).collect());
    }
    #[cfg(not(windows))]
    {
        let _ = multi;
        Err("the native file dialog is only available on Windows".into())
    }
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

// ---- Settings › Sharing › External Preview: kleiner Vorschau-Server im eigenen Netz (Telefon/Tablet im Browser) ----
// Zeigt das aktuelle Edit-Bild (SVG, von Ductus geschickt). Zugang nur mit dem 4-stelligen Code aus den Einstellungen.
use std::io::{Read as IoRead, Write as IoWrite};
use std::sync::{Mutex, OnceLock};

struct Share { svg: String, pin: String, port: u16, run: bool, devices: Vec<String> }
static SHARE: OnceLock<Mutex<Share>> = OnceLock::new();
fn share() -> &'static Mutex<Share> { SHARE.get_or_init(|| Mutex::new(Share { svg: String::new(), pin: String::new(), port: 0, run: false, devices: vec![] })) }

fn lan_ip() -> String {
    // kein Paket wird gesendet: connect() auf UDP wählt nur die Schnittstelle aus
    std::net::UdpSocket::bind("0.0.0.0:0").and_then(|u| { u.connect("8.8.8.8:80")?; u.local_addr() }).map(|a| a.ip().to_string()).unwrap_or_else(|_| "127.0.0.1".into())
}
const PREVIEW_PAGE: &str = r#"<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no"><title>Ductus Preview</title>
<style>html,body{margin:0;height:100%;background:#f4f8fe;font:16px system-ui,sans-serif;color:#1d2a44;overflow:hidden;touch-action:none}#v{position:absolute;inset:0;transform-origin:0 0}#v svg{width:100%;height:100%}#c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px}input{font-size:28px;width:5em;text-align:center;border:1px solid #9fb6dc;border-radius:8px;padding:6px}button{font-size:18px;border:0;background:#2f6fdf;color:#fff;border-radius:8px;padding:8px 18px}</style></head>
<body><div id="v"></div><div id="c"><b>Ductus Preview</b><input id="k" inputmode="numeric" maxlength="4" placeholder="Code"><button id="go">Connect</button><span id="m"></span></div>
<script>
var dev=localStorage.dk||(localStorage.dk=Math.random().toString(36).slice(2,10)),code=localStorage.dc||'',last='',s=1,x=0,y=0,v=document.getElementById('v'),c=document.getElementById('c');
function ap(){v.style.transform='translate('+x+'px,'+y+'px) scale('+s+')'}
function poll(){fetch('/frame?code='+encodeURIComponent(code)+'&dev='+dev,{cache:'no-store'}).then(function(r){if(r.status==403){c.style.display='flex';document.getElementById('m').textContent=code?'Wrong code':'';return null}return r.text()}).then(function(t){if(t==null)return;c.style.display='none';if(t!==last){last=t;v.innerHTML=t}}).catch(function(){}).then(function(){setTimeout(poll,400)})}
document.getElementById('go').onclick=function(){code=document.getElementById('k').value.trim();localStorage.dc=code};
var t0=null,d0=0,s0=1,p0=null;document.addEventListener('touchstart',function(e){if(e.touches.length==2){d0=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);s0=s}else{p0=[e.touches[0].clientX-x,e.touches[0].clientY-y]}},{passive:true});
document.addEventListener('touchmove',function(e){if(e.touches.length==2&&d0){s=Math.max(.3,Math.min(12,s0*Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY)/d0));ap()}else if(p0){x=e.touches[0].clientX-p0[0];y=e.touches[0].clientY-p0[1];ap()}},{passive:true});
document.addEventListener('touchend',function(){d0=0;p0=null});poll();
</script></body></html>"#;
fn serve(mut st: std::net::TcpStream) {
    let _ = st.set_read_timeout(Some(std::time::Duration::from_secs(3)));
    let mut buf = [0u8; 4096]; let n = st.read(&mut buf).unwrap_or(0); let req = String::from_utf8_lossy(&buf[..n]);
    let path = req.split_whitespace().nth(1).unwrap_or("/").to_string();
    let (status, ctype, body): (&str, &str, String) = if path == "/" || path.starts_with("/?") { ("200 OK", "text/html; charset=utf-8", PREVIEW_PAGE.to_string()) }
    else if path.starts_with("/frame") {
        let q = path.splitn(2, '?').nth(1).unwrap_or("");
        let get = |k: &str| q.split('&').find_map(|kv| { let mut it = kv.splitn(2, '='); if it.next() == Some(k) { it.next().map(|v| v.to_string()) } else { None } }).unwrap_or_default();
        let mut s = share().lock().unwrap();
        if !s.pin.is_empty() && get("code") == s.pin { let d = get("dev"); if !d.is_empty() && !s.devices.contains(&d) { s.devices.push(d); } ("200 OK", "image/svg+xml; charset=utf-8", s.svg.clone()) } else { ("403 Forbidden", "text/plain", "code".into()) }
    } else { ("404 Not Found", "text/plain", "not found".into()) };
    let head = format!("HTTP/1.1 {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n", status, ctype, body.len());
    let _ = st.write_all(head.as_bytes()); let _ = st.write_all(body.as_bytes());
}
#[tauri::command]
fn preview_start(pin: String) -> Result<String, String> {
    let mut s = share().lock().unwrap(); s.pin = pin;
    if s.run { return Ok(format!("http://{}:{}/", lan_ip(), s.port)); }
    let l = std::net::TcpListener::bind("0.0.0.0:8765").or_else(|_| std::net::TcpListener::bind("0.0.0.0:0")).map_err(|e| e.to_string())?;
    s.port = l.local_addr().map_err(|e| e.to_string())?.port(); s.run = true;
    std::thread::spawn(move || { for st in l.incoming() { if !share().lock().unwrap().run { break; } if let Ok(st) = st { std::thread::spawn(move || serve(st)); } } });
    Ok(format!("http://{}:{}/", lan_ip(), s.port))
}
#[tauri::command]
fn preview_stop() { let port = { let mut s = share().lock().unwrap(); if !s.run { return; } s.run = false; s.port }; let _ = std::net::TcpStream::connect(("127.0.0.1", port)); }
#[tauri::command]
fn preview_push(svg: String) { share().lock().unwrap().svg = svg; }
#[tauri::command]
fn preview_reset(pin: String) -> usize { let mut s = share().lock().unwrap(); s.pin = pin; s.devices.clear(); 0 }
#[tauri::command]
fn preview_devices() -> usize { share().lock().unwrap().devices.len() }

// ---- URL-Schema ductus://show/?path=…&glyph=…&production=…&layer=… (Handbuch „URL Scheme“) ----
// Windows: Schema beim Start für den eigenen Benutzer anmelden (HKCU, keine Adminrechte). Läuft Ductus schon,
// gibt ein zweiter Start seine Links an das laufende Programm weiter (lokaler Port) und beendet sich.
const LINK_PORT: u16 = 47613;
static PENDING: OnceLock<Mutex<Vec<String>>> = OnceLock::new();
fn pending() -> &'static Mutex<Vec<String>> { PENDING.get_or_init(|| Mutex::new(Vec::new())) }
#[tauri::command]
fn pending_links() -> Vec<String> { let mut p = pending().lock().unwrap(); std::mem::take(&mut *p) }
fn abs(p: &str) -> String { std::fs::canonicalize(p).map(|x| x.to_string_lossy().trim_start_matches(r"\\?\").to_string()).unwrap_or_else(|_| p.to_string()) }
fn is_link(a: &str) -> bool { a.to_ascii_lowercase().starts_with("ductus://") }
fn enc(s: &str) -> String { s.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{:02X}", b) }).collect() }
// Läuft Ductus schon, gehen .glyphs-Dateien als ductus://show/?path=… an das laufende Programm statt in ein zweites Fenster.
// Links führen nie Code aus (nur Datei/Glyphe/Ebene zeigen).
fn forward_links() -> bool {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut links: Vec<String> = Vec::new(); let mut i = 0;
    while i < args.len() {
        let a = &args[i];
        if is_link(a) { links.push(a.clone()); }
        else if a.to_ascii_lowercase().ends_with(".glyphs") { links.push(format!("ductus://show/?path={}", enc(&abs(a)))); }
        i += 1;
    }
    if links.is_empty() { return false; }
    match std::net::TcpStream::connect_timeout(&std::net::SocketAddr::from(([127, 0, 0, 1], LINK_PORT)), std::time::Duration::from_millis(400)) {
        Ok(mut st) => { let _ = st.write_all(links.join("\n").as_bytes()); true }
        Err(_) => false,
    }
}
fn listen_links() {
    if let Ok(l) = std::net::TcpListener::bind(("127.0.0.1", LINK_PORT)) {
        std::thread::spawn(move || { for st in l.incoming() { if let Ok(mut st) = st { let mut s = String::new(); let _ = st.read_to_string(&mut s); let mut p = pending().lock().unwrap(); for line in s.lines() { if is_link(line) { p.push(line.to_string()); } } } } });
    }
}
#[cfg(windows)]
fn register_scheme() {
    use std::os::windows::process::CommandExt;
    let exe = match std::env::current_exe() { Ok(p) => p.to_string_lossy().to_string(), Err(_) => return };
    let cmd = format!("\"{}\" \"%1\"", exe);
    let base = "HKCU\\Software\\Classes\\ductus";
    let runs: Vec<Vec<String>> = vec![
        vec!["add".into(), base.into(), "/ve".into(), "/d".into(), "URL:Ductus".into(), "/f".into()],
        vec!["add".into(), base.into(), "/v".into(), "URL Protocol".into(), "/d".into(), "".into(), "/f".into()],
        vec!["add".into(), format!("{}\\shell\\open\\command", base), "/ve".into(), "/d".into(), cmd, "/f".into()],
    ];
    for a in runs { let _ = std::process::Command::new("reg").args(&a).creation_flags(0x0800_0000).status(); }
}
#[cfg(not(windows))]
fn register_scheme() {}

fn main() {
    if forward_links() { return; }
    SHIFT_AT_START.store(shift_down(), std::sync::atomic::Ordering::Relaxed);
    listen_links();
    std::thread::spawn(register_scheme);
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![ttfautohint_version, ttfautohint_run, user_files_list, user_file_write, user_file_delete, user_folder_open, read_text_file, read_image_file, pick_image_files, font_test_install, font_test_uninstall_all, adobe_fonts_write, reveal_path, launch_args, preview_start, preview_stop, preview_push, preview_reset, preview_devices, window_minimize, window_toggle_maximize, app_quit, pending_links])
        .run(tauri::generate_context!())
        .expect("Ductus konnte nicht starten");
}
