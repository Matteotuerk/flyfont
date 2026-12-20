// Flyfont für Windows: dieselbe Oberfläche wie im Browser, in einem eigenen Fenster (WebView2)
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("Flyfont konnte nicht starten");
}
