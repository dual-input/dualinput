//! Gives `dualinput-core-helper.exe` Dual Input's icon and name. Windows' volume mixer lists
//! the helper while it plays Dual Input's audio, and the mixer and Task Manager show a program
//! by the icon and the file description its Windows resources carry, so without them the
//! helper shows there with no icon. src/apps/core/build.rs gives the core the same resources,
//! so change both together.

/// The desktop app's icon, which tools/icons.ts draws, relative to this crate's folder, where
/// Cargo runs the script and rc.exe looks for it.
const ICON: &str = "../desktop/icons/icon.ico";

fn main() {
    println!("cargo::rerun-if-changed={ICON}");
    // `WindowsResource::new` sets the version from CARGO_PKG_VERSION, the workspace's.
    // tauri.conf.json's productName gives the desktop app the same name, Dual Input, so
    // change them together.
    winresource::WindowsResource::new()
        .set_icon(ICON)
        .set("ProductName", "Dual Input")
        .set("FileDescription", "Dual Input")
        .compile()
        .expect("the Windows SDK's rc.exe should compile the helper's icon and version");
}
