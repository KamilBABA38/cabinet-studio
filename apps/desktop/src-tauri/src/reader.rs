//! Passes a page of a plan on to Ollama, the free AI program on this computer. Ollama does not answer
//! web pages it does not know, and the page of this app is one of them. Only this one request is
//! possible, only to this computer, and nothing of Ollama's settings is changed.

use std::{
    io::{Read, Write},
    net::{Ipv4Addr, SocketAddr, TcpStream},
    time::Duration,
};

use tauri::http::{Method, Request, Response, StatusCode, header};

const PAGE: &str = "https://tauri.localhost";
const OLLAMA: SocketAddr = SocketAddr::new(std::net::IpAddr::V4(Ipv4Addr::LOCALHOST), 11434);
/// A page takes one to three minutes. The page itself gives up earlier than this.
const LONGEST: Duration = Duration::from_secs(8 * 60);
const MOST_SENT: usize = 30_000_000;
const MOST_BACK: u64 = 5_000_000;

fn reply(status: StatusCode, body: Vec<u8>) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, PAGE)
        .body(body)
        .unwrap_or_default()
}

/// Splits an answer of a web server into its status and what follows the headers.
fn split_answer(answer: &[u8]) -> Option<(StatusCode, &[u8])> {
    let end = answer.windows(4).position(|w| w == b"\r\n\r\n")?;
    let first = std::str::from_utf8(answer.get(..end)?)
        .ok()?
        .lines()
        .next()?;
    let status = first.split(' ').nth(1)?.parse::<u16>().ok()?;
    Some((StatusCode::from_u16(status).ok()?, answer.get(end + 4..)?))
}

fn ask(body: &[u8]) -> std::io::Result<Vec<u8>> {
    let mut stream = TcpStream::connect_timeout(&OLLAMA, Duration::from_secs(5))?;
    stream.set_read_timeout(Some(LONGEST))?;
    stream.set_write_timeout(Some(Duration::from_secs(30)))?;
    // Version 1.0 makes the server send the answer in one piece and then hang up.
    write!(
        stream,
        "POST /api/chat HTTP/1.0\r\nHost: 127.0.0.1:11434\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n",
        body.len()
    )?;
    stream.write_all(body)?;
    let mut answer = Vec::new();
    stream.take(MOST_BACK).read_to_end(&mut answer)?;
    Ok(answer)
}

/// Blocks until Ollama has answered, so it needs a thread of its own.
pub fn answer(request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let from = request.headers().get(header::ORIGIN);
    if request.method() != Method::POST
        || request.uri().path() != "/chat"
        || from.is_none_or(|v| v != PAGE)
        || request.body().len() > MOST_SENT
    {
        return reply(StatusCode::BAD_REQUEST, Vec::new());
    }
    match ask(request.body()) {
        Ok(got) => match split_answer(&got) {
            Some((status, body)) => reply(status, body.to_vec()),
            None => reply(StatusCode::BAD_GATEWAY, Vec::new()),
        },
        Err(_) => reply(StatusCode::BAD_GATEWAY, Vec::new()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_an_answer() {
        let (status, body) =
            split_answer(b"HTTP/1.0 404 Not Found\r\nA: b\r\n\r\n{\"error\":\"x\"}").unwrap();
        assert_eq!(status, StatusCode::NOT_FOUND);
        assert_eq!(body, b"{\"error\":\"x\"}");
        assert!(split_answer(b"HTTP/1.0 200 OK\r\n").is_none());
        assert!(split_answer(b"nonsense\r\n\r\n").is_none());
    }

    #[test]
    fn refuses_everything_but_the_one_request() {
        let ask = |method: &str, path: &str, origin: &str| {
            let request = Request::builder()
                .method(method)
                .uri(format!("https://reader.localhost{path}"))
                .header("origin", origin)
                .body(Vec::new())
                .unwrap();
            answer(&request).status()
        };
        assert_eq!(ask("GET", "/chat", PAGE), StatusCode::BAD_REQUEST);
        assert_eq!(ask("POST", "/api/delete", PAGE), StatusCode::BAD_REQUEST);
        assert_eq!(
            ask("POST", "/chat", "https://example.com"),
            StatusCode::BAD_REQUEST
        );
    }
}
