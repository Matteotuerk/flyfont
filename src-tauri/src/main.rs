// Flyfont für Windows: dieselbe Oberfläche wie im Browser, in einem eigenen Fenster (WebView2)
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;
use std::process::Command;

// ttfautohint ist GPL und wird darum NICHT eingebaut, sondern nur als eigenständiges Programm aufgerufen,
// das die Person selbst installiert (Pfad in Flyfont einstellbar; sonst neben Flyfont.exe oder im PATH).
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
fn ttfautohint_run(exe: Option<String>, args: Vec<String>, font: Vec<u8>) -> Result<Vec<u8>, String> {
    let dir = std::env::temp_dir();
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    let inp = dir.join(format!("flyfont-{stamp}-in.ttf"));
    let outp = dir.join(format!("flyfont-{stamp}-out.ttf"));
    std::fs::write(&inp, &font).map_err(|e| e.to_string())?;
    let res = ttfa_command(&exe).args(&args).arg(&inp).arg(&outp).output();
    let _ = std::fs::remove_file(&inp);
    let out = res.map_err(|e| format!("ttfautohint not found: {e}"))?;
    if !out.status.success() {
        let _ = std::fs::remove_file(&outp);
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    let data = std::fs::read(&outp).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&outp);
    Ok(data)
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![ttfautohint_version, ttfautohint_run])
        .run(tauri::generate_context!())
        .expect("Flyfont konnte nicht starten");
}
