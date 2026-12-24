//! Reads from LineCraft's partner site what is in stock. The site is shown in a window of its own, where
//! the owner signs in once; it stays hidden otherwise. This program never sees the password, and only
//! asks the site's own product search (`stock.page.js`). The page of the app asks here, and only gets
//! names, quantities and dates.

use std::{
    sync::{Condvar, Mutex, MutexGuard, PoisonError},
    time::Duration,
};

use serde_json::{Value, json};
use tauri::{
    AppHandle, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Window, WindowEvent,
    http::{Method, Request, Response, StatusCode, header},
    webview::PageLoadEvent,
};

const PAGE: &str = "https://tauri.localhost";
const SITE: &str = "https://biz.linecraftcabinetry.com";
const SITE_HOST: &str = "biz.linecraftcabinetry.com";
pub const LABEL: &str = "linecraft";
/// A page of the site that is nearly empty, for as long as nobody looks at the window.
const QUIET: &str = "/robots.txt";
const SIGN_IN: &str = "/web/login?redirect=%2Fpartner%2Fdashboard";
const SCRIPT: &str = include_str!("stock.page.js");
const MOST_CODES: usize = 20;
const MOST_BACK: usize = 2_000_000;

#[derive(Default, PartialEq, Clone, Copy)]
enum SignIn {
    #[default]
    No,
    Open,
    Done,
    Closed,
}

#[derive(Default)]
struct Desk {
    /// The window shows a page of the site that has finished loading.
    ready: bool,
    turn: u64,
    found: Option<Value>,
    sign_in: SignIn,
}

/// What the threads of the requests and the events of the window tell each other.
#[derive(Default)]
pub struct Stock {
    desk: Mutex<Desk>,
    bell: Condvar,
    /// One question at a time.
    line: Mutex<()>,
}

impl Stock {
    fn desk(&self) -> MutexGuard<'_, Desk> {
        self.desk.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn change(&self, how: impl FnOnce(&mut Desk)) {
        how(&mut self.desk());
        self.bell.notify_all();
    }

    /// Waits until `done`, or gives up after `longest`.
    fn wait(
        &self,
        longest: Duration,
        done: impl Fn(&Desk) -> bool,
    ) -> Option<MutexGuard<'_, Desk>> {
        let (desk, _) = self
            .bell
            .wait_timeout_while(self.desk(), longest, |d| !done(d))
            .unwrap_or_else(PoisonError::into_inner);
        done(&desk).then_some(desk)
    }
}

fn go(window: &WebviewWindow, path: &str) {
    if let Ok(url) = Url::parse(&format!("{SITE}{path}")) {
        window.state::<Stock>().change(|d| d.ready = false);
        let _ = window.navigate(url);
    }
}

/// The owner arrived on a page that is only for partners.
fn signed_in(url: &Url) -> bool {
    url.path().starts_with("/partner/") && !url.path().starts_with("/partner/become-partner")
}

fn window(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    if let Some(window) = app.get_webview_window(LABEL) {
        return Ok(window);
    }
    app.state::<Stock>().change(|d| d.ready = false);
    let url = Url::parse(&format!("{SITE}{QUIET}")).map_err(|_| tauri::Error::WindowNotFound)?;
    WebviewWindowBuilder::new(app, LABEL, WebviewUrl::External(url))
        .title("Sign in to LineCraft")
        .inner_size(1000.0, 760.0)
        .center()
        .visible(false)
        .use_https_scheme(true)
        .on_navigation(|url| url.scheme() == "https" && url.host_str() == Some(SITE_HOST))
        .on_page_load(|window, page| {
            let stock = window.state::<Stock>();
            if page.event() == PageLoadEvent::Started {
                return stock.change(|d| d.ready = false);
            }
            let done = stock.desk().sign_in == SignIn::Open && signed_in(page.url());
            stock.change(|d| {
                d.ready = true;
                if done {
                    d.sign_in = SignIn::Done;
                }
            });
            if done {
                let _ = window.hide();
                go(&window, QUIET);
            }
        })
        .build()
}

/// Closing LineCraft's window only hides it. Closing the main one ends the program, which would
/// otherwise go on with a window that nobody sees.
pub fn on_window_event(window: &Window, event: &WindowEvent) {
    let app = window.app_handle();
    match event {
        WindowEvent::CloseRequested { api, .. } if window.label() == LABEL => {
            api.prevent_close();
            let _ = window.hide();
            app.state::<Stock>().change(|d| d.sign_in = SignIn::Closed);
            if let Some(window) = app.get_webview_window(LABEL) {
                go(&window, QUIET);
            }
        }
        WindowEvent::Destroyed if window.label() != LABEL => app.exit(0),
        _ => {}
    }
}

fn state(name: &str) -> Value {
    json!({ "state": name })
}

/// The codes to ask for, or nothing if this is not a short list of codes.
fn read_codes(body: &[u8]) -> Option<Vec<String>> {
    let codes: Vec<String> = serde_json::from_slice(body).ok()?;
    let fine = |c: &String| !c.is_empty() && c.len() <= 40 && !c.contains(char::is_control);
    (codes.len() <= MOST_CODES && codes.iter().all(fine)).then_some(codes)
}

fn ask(app: &AppHandle, codes: &[String]) -> Value {
    let stock = app.state::<Stock>();
    if stock.desk().sign_in == SignIn::Open {
        return state("signin");
    }
    let _line = stock.line.lock().unwrap_or_else(PoisonError::into_inner);
    let Ok(window) = window(app) else {
        return state("offline");
    };
    if stock.wait(Duration::from_secs(30), |d| d.ready).is_none() {
        go(&window, QUIET);
        return state("offline");
    }
    let turn = {
        let mut desk = stock.desk();
        desk.turn += 1;
        desk.found = None;
        desk.turn
    };
    let call = format!(
        "{SCRIPT}\nglobalThis.readLineCraftStock({turn}, {});",
        json!(codes)
    );
    if window.eval(call).is_ok() {
        let answered = |d: &Desk| d.found.as_ref().is_some_and(|f| f["id"] == turn);
        if let Some(mut desk) = stock.wait(Duration::from_secs(100), answered) {
            return desk.found.take().unwrap_or_else(|| state("offline"));
        }
    }
    // The page may be the browser's own error page. The next question gets a fresh one.
    go(&window, QUIET);
    state("offline")
}

fn sign_in(app: &AppHandle) -> Value {
    let stock = app.state::<Stock>();
    let Ok(window) = window(app) else {
        return state("offline");
    };
    let again = stock.desk().sign_in == SignIn::Open;
    if !again {
        stock.change(|d| d.sign_in = SignIn::Open);
        go(&window, SIGN_IN);
    }
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
    let ended = stock.wait(Duration::from_secs(14 * 60), |d| d.sign_in != SignIn::Open);
    let done = ended.is_some_and(|d| d.sign_in == SignIn::Done);
    state(if done { "ok" } else { "closed" })
}

fn reply(status: StatusCode, to: &'static str, body: &Value) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, to)
        .body(body.to_string().into_bytes())
        .unwrap_or_default()
}

#[derive(Debug, PartialEq)]
enum Question {
    Ask(Vec<String>),
    SignIn,
    Found(Value),
}

/// Only the page of the app may ask, and only LineCraft's window may answer.
fn understand(label: &str, request: &Request<Vec<u8>>) -> Option<Question> {
    let from = request.headers().get(header::ORIGIN)?;
    let site = label == LABEL;
    if request.method() != Method::POST
        || request.body().len() > MOST_BACK
        || from != if site { SITE } else { PAGE }
    {
        return None;
    }
    match (site, request.uri().path()) {
        (false, "/ask") => read_codes(request.body()).map(Question::Ask),
        (false, "/signin") => Some(Question::SignIn),
        (true, "/found") => serde_json::from_slice(request.body())
            .ok()
            .map(Question::Found),
        _ => None,
    }
}

/// Blocks until there is an answer, so it needs a thread of its own.
pub fn answer(app: &AppHandle, label: &str, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    match understand(label, request) {
        Some(Question::Ask(codes)) => reply(StatusCode::OK, PAGE, &ask(app, &codes)),
        Some(Question::SignIn) => reply(StatusCode::OK, PAGE, &sign_in(app)),
        Some(Question::Found(found)) => {
            app.state::<Stock>().change(|d| d.found = Some(found));
            reply(StatusCode::OK, SITE, &Value::Null)
        }
        None => reply(StatusCode::BAD_REQUEST, PAGE, &Value::Null),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(method: &str, path: &str, origin: &str, body: &str) -> Request<Vec<u8>> {
        Request::builder()
            .method(method)
            .uri(format!("https://stock.localhost{path}"))
            .header("origin", origin)
            .body(body.as_bytes().to_vec())
            .unwrap()
    }

    #[test]
    fn only_the_app_asks_and_only_the_site_answers() {
        let codes = |c: &[&str]| Some(Question::Ask(c.iter().map(|c| (*c).to_string()).collect()));
        let main = |m, p, o, b| understand("main", &request(m, p, o, b));
        let site = |m, p, o, b| understand(LABEL, &request(m, p, o, b));
        assert_eq!(main("POST", "/ask", PAGE, "[]"), codes(&[]));
        assert_eq!(
            main("POST", "/ask", PAGE, r#"["W3030"]"#),
            codes(&["W3030"])
        );
        assert_eq!(main("POST", "/signin", PAGE, "[]"), Some(Question::SignIn));
        assert_eq!(main("GET", "/ask", PAGE, "[]"), None);
        assert_eq!(main("POST", "/ask", "https://example.com", "[]"), None);
        assert_eq!(main("POST", "/found", PAGE, "{}"), None);
        assert_eq!(site("POST", "/ask", SITE, "[]"), None);
        assert_eq!(site("POST", "/signin", SITE, "[]"), None);
        assert_eq!(site("POST", "/found", "https://example.com", "{}"), None);
        assert_eq!(
            site("POST", "/found", SITE, "{}"),
            Some(Question::Found(json!({})))
        );
    }

    #[test]
    fn takes_only_a_short_list_of_codes() {
        assert!(read_codes(b"[1]").is_none());
        assert!(read_codes(br#"[""]"#).is_none());
        assert!(read_codes(br#"["a\nb"]"#).is_none());
        assert!(read_codes(format!("[\"{}\"]", "a".repeat(41)).as_bytes()).is_none());
        assert!(read_codes(json!(vec!["W3030"; 21]).to_string().as_bytes()).is_none());
    }

    #[test]
    fn knows_when_the_owner_is_signed_in() {
        let on = |path: &str| signed_in(&Url::parse(&format!("{SITE}{path}")).unwrap());
        assert!(on("/partner/dashboard"));
        assert!(!on("/web/login?redirect=%2Fpartner%2Fdashboard"));
        assert!(!on("/partner/become-partner"));
        assert!(!on(QUIET));
    }
}
