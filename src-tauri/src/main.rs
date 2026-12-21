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

// „Import Font“/„Import Master“: eine .glyphs-Datei über ihren vollen Pfad lesen (nur diese Endung)
#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    if !p.extension().map(|x| x.eq_ignore_ascii_case("glyphs")).unwrap_or(false) {
        return Err("only .glyphs files".into());
    }
    std::fs::read_to_string(p).map_err(|e| e.to_string())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![ttfautohint_version, ttfautohint_run, user_files_list, user_file_write, user_file_delete, user_folder_open, read_text_file])
        .run(tauri::generate_context!())
        .expect("Ductus konnte nicht starten");
}
