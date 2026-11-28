//! Downloads a release's `.vsix`, which every release attaches already, and takes the MCP server
//! and the builder out of its `extension/bin/`, so the release workflow attaches nothing for the
//! launcher (record/areas/profiles/08-the-mcp-server.md, "Staying on the core's release").

use std::io::{Cursor, Read};
use std::path::Path;

use crate::{BUILDER, SERVER};

/// Puts `release`'s server and builder in `root/<release>/`, from the `.vsix` at `url`. They
/// go into a folder of this process's own, renamed into place, so two launchers downloading
/// one release at once never write into one folder, and the second's rename finds the first's.
pub(crate) fn release(url: &str, root: &Path, release: &str) -> Result<(), String> {
    let failed = |what: &str| {
        format!("Dual Input's MCP launcher couldn't download release {release}: {what}")
    };
    let response = reqwest::blocking::get(url)
        .and_then(reqwest::blocking::Response::error_for_status)
        .map_err(|e| failed(&e.to_string()))?;
    let bytes = response.bytes().map_err(|e| failed(&e.to_string()))?;
    let mut vsix = zip::ZipArchive::new(Cursor::new(bytes))
        .map_err(|e| failed(&format!("its .vsix didn't open: {e}")))?;
    let temp = root.join(format!(".{release}-{}", std::process::id()));
    let into = root.join(release);
    let result = (|| {
        std::fs::create_dir_all(&temp).map_err(|e| failed(&e.to_string()))?;
        for name in [SERVER, BUILDER] {
            let mut file = vsix
                .by_name(&format!("extension/bin/{name}"))
                .map_err(|_| failed(&format!("its .vsix carries no {name}")))?;
            let mut bytes = Vec::new();
            file.read_to_end(&mut bytes)
                .map_err(|e| failed(&e.to_string()))?;
            std::fs::write(temp.join(name), bytes).map_err(|e| failed(&e.to_string()))?;
        }
        std::fs::rename(&temp, &into).or_else(|e| {
            if into.join(SERVER).is_file() {
                Ok(())
            } else {
                Err(failed(&e.to_string()))
            }
        })
    })();
    let _ = std::fs::remove_dir_all(&temp);
    result
}

#[cfg(test)]
mod tests {
    use std::io::{BufRead, BufReader, Write};
    use std::net::TcpListener;

    use super::*;

    /// A `.vsix` holding the two programs, each its name's bytes.
    fn vsix() -> Vec<u8> {
        let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
        for name in [SERVER, BUILDER] {
            zip.start_file(
                format!("extension/bin/{name}"),
                zip::write::SimpleFileOptions::default(),
            )
            .expect("a file starts");
            zip.write_all(name.as_bytes()).expect("a file writes");
        }
        zip.finish().expect("the zip finishes").into_inner()
    }

    /// Serves `body` with `status` once, on a port of its own, and gives its URL.
    fn serve_once(status: &'static str, body: Vec<u8>) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").expect("a port");
        let url = format!(
            "http://{}/r.vsix",
            listener.local_addr().expect("an address")
        );
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().expect("a connection");
            let mut reader = BufReader::new(stream.try_clone().expect("a stream"));
            let mut line = String::new();
            while reader.read_line(&mut line).is_ok_and(|n| n > 2) {
                line.clear();
            }
            let head = format!(
                "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                body.len()
            );
            let _ = stream.write_all(head.as_bytes());
            let _ = stream.write_all(&body);
        });
        url
    }

    fn folder(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "dualinput-mcp-launcher-{name}-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("a folder");
        dir
    }

    #[test]
    fn a_release_s_vsix_gives_its_server_and_builder_into_a_folder_of_its_own() {
        let root = folder("fetch");
        release(&serve_once("200 OK", vsix()), &root, "0.3.0").expect("the release downloads");
        for name in [SERVER, BUILDER] {
            let bytes = std::fs::read(root.join("0.3.0").join(name)).expect("the program is there");
            assert_eq!(bytes, name.as_bytes());
        }
        let left: Vec<_> = std::fs::read_dir(&root).expect("lists").flatten().collect();
        assert_eq!(left.len(), 1, "the download's own folder is gone");
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_release_with_no_vsix_says_so_and_leaves_no_folder() {
        let root = folder("missing");
        let error = release(&serve_once("404 Not Found", Vec::new()), &root, "0.3.0")
            .expect_err("nothing downloads");
        assert!(error.contains("release 0.3.0"), "{error}");
        assert_eq!(std::fs::read_dir(&root).expect("lists").count(), 0);
        let _ = std::fs::remove_dir_all(&root);
    }
}
