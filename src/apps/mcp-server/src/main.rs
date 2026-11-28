//! Dual Input's MCP server, which an AI tool such as Claude Code reaches through
//! `dualinput-mcp-launcher`. It runs a `serve` of its own, the profile extension's language
//! server, and gives the AI the extension's features as tools, through the author's own running
//! Dual Input, with VS Code open or closed (record/areas/profiles/08-the-mcp-server.md).
//!
//! It sits in `mcp\<release>\` in the core's data folder, beside the builder of its release, so
//! that folder's grandparent is the data folder whose `port.json` names the core.

mod files;
mod serve;
mod tools;

use std::path::{Path, PathBuf};

use rmcp::ServiceExt;

use crate::serve::Serve;

#[tokio::main(flavor = "current_thread")]
async fn main() {
    if let Err(why) = run().await {
        eprintln!("{why}");
        std::process::exit(1);
    }
}

async fn run() -> Result<(), String> {
    let folder = std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(Path::to_path_buf))
        .ok_or("Dual Input's MCP server couldn't find its own folder")?;
    // `BUILDER` in tools/profile-builder/src/serve/mcp.rs, which copies the builder beside this
    // program, names the same file, so change both together.
    let serve = Serve::start(
        &folder.join("dualinput-profile-builder.exe"),
        &data_folder(&folder)?,
    )?;
    serve.initialize().await?;
    let running = tools::Server::new(serve)
        .serve(rmcp::transport::stdio())
        .await
        .map_err(|e| format!("Dual Input's MCP server didn't start: {e}"))?;
    let _ = running.waiting().await;
    Ok(())
}

/// The core's data folder: the grandparent of `mcp\<release>\`, or `%APPDATA%\DualInput\` for a
/// server run from anywhere else.
fn data_folder(folder: &Path) -> Result<PathBuf, String> {
    let mcp = folder
        .parent()
        .filter(|p| p.file_name().is_some_and(|n| n == "mcp"));
    if let Some(data) = mcp.and_then(Path::parent) {
        return Ok(data.to_path_buf());
    }
    let app_data = std::env::var_os("APPDATA").ok_or("APPDATA isn't set")?;
    Ok(PathBuf::from(app_data).join("DualInput"))
}
