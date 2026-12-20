/*
 * Records part of the sim window at the rate the screen shows it, for a probe to measure afterward, where screenshots are too
 * slow to catch what changes from one frame to the next.
 *
 * ffmpeg's Desktop Duplication grabber (ddagrab) gives a video frame each time the screen changes and repeats none
 * (dup_frames=0), so each frame of the video is one the pilot saw, up to the monitor's rate. The GPU's own encoder (h264_nvenc,
 * at a constant quality of 16) keeps the cost to the sim small. It needs ffmpeg with ddagrab and an NVIDIA GPU, a sim in a window
 * or borderless and in front, and a monitor whose top left is the desktop's, since the region is in desktop pixels and ddagrab
 * takes it from the first output.
 *
 *   const client = simClient()                          // { x, y, width, height }: the sim window's client area on screen
 *   const r = await record("run.mkv", { x, y, width, height }, 6)   // { ok } or { error }
 */

import { execFileSync, spawn } from "node:child_process"
import { encode } from "./guide.mjs"

const CLIENT_PS = `
$ProgressPreference = "SilentlyContinue"
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class CrosscheckSimWindow {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L; public int T; public int R; public int B; }
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
"@
[void][CrosscheckSimWindow]::SetProcessDPIAware()
$p = Get-Process -Name FlightSimulator2024 -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
if (-not $p) { "none"; exit }
$r = New-Object CrosscheckSimWindow+RECT; [void][CrosscheckSimWindow]::GetClientRect($p.MainWindowHandle, [ref]$r)
$o = New-Object CrosscheckSimWindow+POINT; [void][CrosscheckSimWindow]::ClientToScreen($p.MainWindowHandle, [ref]$o)
"{0} {1} {2} {3}" -f $o.X, $o.Y, ($r.R - $r.L), ($r.B - $r.T)`

/** The sim window's client area in desktop pixels, or null with no sim window. */
export function simClient() {
  const out = execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encode(CLIENT_PS)], { encoding: "utf8" }).trim()
  const [x, y, width, height] = out.split(/\s+/).map(Number)
  return Number.isFinite(width) && width > 0 ? { x, y, width, height } : null
}

/** Records the region for so many seconds. Odd sizes are made even, which the encoder needs. */
export function record(file, { x, y, width, height }, seconds) {
  const even = (n) => Math.max(2, Math.round(n / 2) * 2)
  const grab = `ddagrab=output_idx=0:framerate=240:dup_frames=0:draw_mouse=0:video_size=${even(width)}x${even(height)}:offset_x=${Math.round(x)}:offset_y=${Math.round(y)}`
  const args = ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", grab, "-t", String(seconds), "-c:v", "h264_nvenc", "-preset", "p1", "-tune", "ull", "-rc", "constqp", "-qp", "16", "-fps_mode", "passthrough", file]
  return new Promise((resolve) => {
    const ff = spawn("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] })
    let said = ""
    ff.stderr.on("data", (d) => { said += d })
    ff.on("error", (e) => resolve({ error: e.message }))
    ff.on("close", (code) => resolve(code === 0 ? { ok: true } : { error: said.trim() || `ffmpeg ended with ${code}` }))
  })
}
