//! Shows the designer in a window. The page gets no native commands: what it needs from Windows is
//! the owner's two private files, handed to it as text before it starts, and one address that
//! passes a page of a plan on to the free AI program on this computer (`reader.rs`), and one that reads
//! LineCraft's stock (`stock.rs`).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod reader;
mod stock;

use std::path::Path;

use tauri::{
    Manager, WebviewWindowBuilder,
    webview::{Color, PageLoadEvent},
};

const HOST: &str = "tauri.localhost";

/// The file's text, or nothing if it is not there. A file that is not UTF-8 still opens.
fn read_text(folder: &Path, name: &str) -> Option<String> {
    let bytes = std::fs::read(folder.join(name)).ok()?;
    Some(String::from_utf8_lossy(&bytes).into_owned())
}

/// Runs in the page before its own code. `apps/designer/src/private-data.desktop.js` reads it.
fn private_files_script(folder: &Path) -> String {
    let files = serde_json::json!({
        "prices": read_text(folder, "linecraft-prices.txt"),
        "projects": read_text(folder, "projects.json"),
    });
    format!("globalThis.CABINET_STUDIO_FILES = {files};")
}

fn show_error(text: &str) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{MB_ICONERROR, MB_OK, MessageBoxW};
    let wide = |text: &str| text.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let (text, title) = (wide(text), wide("Cabinet Studio"));
    // SAFETY: both strings end with a zero and live until the call returns.
    unsafe {
        MessageBoxW(
            std::ptr::null_mut(),
            text.as_ptr(),
            title.as_ptr(),
            MB_OK | MB_ICONERROR,
        );
    }
}

fn main() {
    if tauri::webview_version().is_err() {
        show_error(
            "Cabinet Studio needs Microsoft Edge WebView2, which is missing on this PC.\n\n\
             Connect to the internet and run the Cabinet Studio installer again. It adds WebView2.",
        );
        return;
    }

    let result = tauri::Builder::default()
        // Two windows would overwrite each other's projects, so a second start shows the first one.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _folder| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .register_asynchronous_uri_scheme_protocol("reader", |_app, request, responder| {
            std::thread::spawn(move || responder.respond(reader::answer(&request)));
        })
        .manage(stock::Stock::default())
        .register_asynchronous_uri_scheme_protocol("stock", |context, request, responder| {
            let (app, label) = (
                context.app_handle().clone(),
                context.webview_label().to_string(),
            );
            std::thread::spawn(move || responder.respond(stock::answer(&app, &label, &request)));
        })
        .on_window_event(stock::on_window_event)
        .setup(|app| {
            let folder = app.path().app_data_dir()?.join("private");
            // The app also works without the folder, so failing to create it is not an error.
            let _ = std::fs::create_dir_all(&folder);
            WebviewWindowBuilder::from_config(app.handle(), &app.config().app.windows[0])?
                .initialization_script(private_files_script(&folder))
                // The window starts in the page's own colour, so it does not flash. After that it has
                // to be white, because WebView2 also paints this colour on the margins of a print.
                .on_page_load(|window, page| {
                    if page.event() == PageLoadEvent::Finished {
                        let _ = window.set_background_color(Some(Color(255, 255, 255, 255)));
                    }
                })
                .on_navigation(|url| url.host_str() == Some(HOST))
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!());

    if let Err(error) = result {
        show_error(&format!("Cabinet Studio could not start.\n\n{error}"));
    }
}
