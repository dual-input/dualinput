/*
 * Reads and drives MSFS 2024's Developer Mode windows, such as Tools → Behaviors,
 * from a script.
 *
 *   node experiments/tools/devmode.mjs <step> [<step> …]
 *
 *   shot <file.png> [x y w h]   the sim's frame, or a region of it, in window pixels
 *   click <x> <y>               a left click at a point in the window
 *   rclick <x> <y>              a right click
 *   dclick <x> <y>              a double click
 *   move <x> <y>                the mouse, with no button
 *   wheel <x> <y> <notches>     the wheel, positive away from the user
 *   key <name>                  a key, such as escape, enter, tab, down, ctrl+a
 *   type <text>                 text, as typed characters
 *   wait <ms>                   a pause between steps
 *   windows                     the sim's own windows, such as a file dialog it opened
 *   clip                        the clipboard's text
 *
 * Steps run in order in one run, such as `click 286 12 wait 300 shot menu.png`.
 * Points are in the sim window's client area, at full size, from the top left.
 */

import { readFileSync } from "node:fs"
import { createInterface } from "node:readline"
import { resolve } from "node:path"

import { powershell } from "./guide.mjs"

const HOST_PS = String.raw`
$ProgressPreference = "SilentlyContinue"
Add-Type -ReferencedAssemblies System.Drawing, System.Windows.Forms -TypeDefinition @"
using System; using System.Text; using System.Drawing; using System.Drawing.Imaging;
using System.Runtime.InteropServices; using System.Threading; using System.Collections.Generic;
public static class DualInputDevMode {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L; public int T; public int R; public int B; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint mapType);
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);

  static IntPtr L(int x, int y) { return (IntPtr)(((y & 0xFFFF) << 16) | (x & 0xFFFF)); }

  public static string Shot(IntPtr h, string file, int x, int y, int w, int hh) {
    if (IsIconic(h)) return "ERR the sim is minimized";
    RECT r; GetClientRect(h, out r); POINT o = new POINT(); ClientToScreen(h, ref o);
    int cw = r.R - r.L, ch = r.B - r.T;
    bool front = GetForegroundWindow() == h;
    using (Bitmap bmp = new Bitmap(cw, ch, PixelFormat.Format24bppRgb)) {
      using (Graphics g = Graphics.FromImage(bmp)) {
        if (front) g.CopyFromScreen(o.X, o.Y, 0, 0, new Size(cw, ch));
        else { IntPtr dc = g.GetHdc(); bool ok = PrintWindow(h, dc, 3); g.ReleaseHdc(dc); if (!ok) return "ERR PrintWindow failed"; }
      }
      if (w <= 0 || hh <= 0) { x = 0; y = 0; w = cw; hh = ch; }
      x = Math.Max(0, Math.Min(x, cw - 1)); y = Math.Max(0, Math.Min(y, ch - 1));
      w = Math.Min(w, cw - x); hh = Math.Min(hh, ch - y);
      using (Bitmap part = bmp.Clone(new Rectangle(x, y, w, hh), bmp.PixelFormat)) part.Save(file, ImageFormat.Png);
      return "OK " + file + " (" + w + "x" + hh + " at " + x + "," + y + " of " + cw + "x" + ch + ")";
    }
  }

  public static string Mouse(IntPtr h, string kind, int x, int y, int n) {
    IntPtr p = L(x, y);
    PostMessage(h, 0x0200, IntPtr.Zero, p); Thread.Sleep(40);
    if (kind == "move") return "OK moved to " + x + "," + y;
    if (kind == "click") { PostMessage(h, 0x0201, (IntPtr)1, p); Thread.Sleep(40); PostMessage(h, 0x0202, IntPtr.Zero, p); }
    else if (kind == "rclick") { PostMessage(h, 0x0204, (IntPtr)2, p); Thread.Sleep(40); PostMessage(h, 0x0205, IntPtr.Zero, p); }
    else if (kind == "dclick") {
      PostMessage(h, 0x0201, (IntPtr)1, p); Thread.Sleep(30); PostMessage(h, 0x0202, IntPtr.Zero, p); Thread.Sleep(30);
      PostMessage(h, 0x0203, (IntPtr)1, p); Thread.Sleep(30); PostMessage(h, 0x0202, IntPtr.Zero, p);
    } else if (kind == "wheel") {
      // WM_MOUSEWHEEL carries the point in screen pixels.
      POINT s = new POINT(); s.X = x; s.Y = y; ClientToScreen(h, ref s);
      PostMessage(h, 0x020A, (IntPtr)((n * 120) << 16), L(s.X, s.Y));
    } else return "ERR unknown mouse step " + kind;
    return "OK " + kind + " at " + x + "," + y;
  }

  static void KeyMsg(IntPtr h, ushort vk, bool down) {
    uint scan = MapVirtualKey(vk, 0);
    long lp = 1 | ((long)scan << 16);
    if (!down) lp |= (1L << 30) | (1L << 31);
    PostMessage(h, down ? 0x0100u : 0x0101u, (IntPtr)vk, (IntPtr)lp);
  }
  public static string Key(IntPtr h, ushort[] vks) {
    foreach (ushort vk in vks) { KeyMsg(h, vk, true); Thread.Sleep(30); }
    for (int i = vks.Length - 1; i >= 0; i--) { KeyMsg(h, vks[i], false); Thread.Sleep(30); }
    return "OK key";
  }
  public static string Type(IntPtr h, string text) {
    foreach (char c in text) { PostMessage(h, 0x0102, (IntPtr)c, (IntPtr)1); Thread.Sleep(15); }
    return "OK typed " + text.Length + " characters";
  }

  public static string Windows(uint pid) {
    var o = new StringBuilder();
    EnumWindows((w, l) => {
      uint p; GetWindowThreadProcessId(w, out p);
      if (p == pid && IsWindowVisible(w)) {
        var t = new StringBuilder(256); var c = new StringBuilder(256);
        GetWindowText(w, t, 256); GetClassName(w, c, 256); RECT r; GetWindowRect(w, out r);
        o.Append("  " + w.ToString("X") + "  " + c + "  \"" + t + "\"  " + r.L + "," + r.T + " " + (r.R - r.L) + "x" + (r.B - r.T) + "\n");
      }
      return true;
    }, IntPtr.Zero);
    return o.Length > 0 ? o.ToString().TrimEnd() : "  (none visible)";
  }
}
"@
[void][DualInputDevMode]::SetProcessDPIAware()
$vk = @{ escape = 0x1B; enter = 0x0D; tab = 0x09; space = 0x20; back = 0x08; backspace = 0x08; delete = 0x2E;
  up = 0x26; down = 0x28; left = 0x25; right = 0x27; home = 0x24; end = 0x23; pageup = 0x21; pagedown = 0x22;
  ctrl = 0x11; shift = 0x10; alt = 0x12; f1 = 0x70; f2 = 0x71; f3 = 0x72; f4 = 0x73; f5 = 0x74 }
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  $f = $line | ConvertFrom-Json
  $p = Get-Process -Name FlightSimulator2024 -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
  if (-not $p) { [Console]::Out.WriteLine("ERR no sim window"); continue }
  $h = $p.MainWindowHandle
  try {
    switch ($f.step) {
      "shot" { $r = [DualInputDevMode]::Shot($h, $f.file, [int]$f.x, [int]$f.y, [int]$f.w, [int]$f.h) }
      "key" {
        $codes = foreach ($k in $f.name.ToLower().Split("+")) { if ($vk.ContainsKey($k)) { $vk[$k] } elseif ($k.Length -eq 1) { [int][char]$k.ToUpper() } else { throw "no key named $k" } }
        $r = [DualInputDevMode]::Key($h, [uint16[]]@($codes))
      }
      "type" { $r = [DualInputDevMode]::Type($h, $f.text) }
      "windows" { $r = "OK the sim's visible windows:" + [char]10 + [DualInputDevMode]::Windows([uint32]$p.Id) }
      "clip" { $t = [System.Windows.Forms.Clipboard]::GetText(); $r = "OK clipboard, " + $t.Length + " characters:" + [char]10 + $t }
      default { $r = [DualInputDevMode]::Mouse($h, $f.step, [int]$f.x, [int]$f.y, [int]$f.n) }
    }
  } catch { $r = "ERR " + $_.Exception.Message }
  # One reply per line, so a reply's own line breaks travel escaped.
  [Console]::Out.WriteLine((ConvertTo-Json -Compress ([string]$r)))
}`

const ARITY = { shot: 1, click: 2, rclick: 2, dclick: 2, move: 2, wheel: 3, key: 1, type: 1, wait: 1, windows: 0, clip: 0 }

function parse(argv) {
  const steps = []
  for (let i = 0; i < argv.length;) {
    const step = argv[i++]
    if (!(step in ARITY)) throw new Error(`unknown step ${JSON.stringify(step)}: use ${Object.keys(ARITY).join(", ")}`)
    const args = argv.slice(i, i + ARITY[step])
    if (args.length < ARITY[step]) throw new Error(`${step} needs ${ARITY[step]} argument(s)`)
    i += ARITY[step]
    if (step === "shot") {
      const s = { step, file: resolve(args[0]) }
      // An optional region follows the file: four numbers.
      if (/^\d+$/.test(argv[i] ?? "") && argv.slice(i, i + 4).every((a) => /^\d+$/.test(a))) {
        [s.x, s.y, s.w, s.h] = argv.slice(i, i + 4).map(Number)
        i += 4
      }
      steps.push(s)
    } else if (step === "wait") steps.push({ step, ms: Number(args[0]) })
    else if (step === "key") steps.push({ step, name: args[0] })
    else if (step === "type") steps.push({ step, text: args[0] })
    else if (step === "windows" || step === "clip") steps.push({ step })
    else steps.push({ step, x: Number(args[0]), y: Number(args[1]), n: Number(args[2] ?? 0) })
  }
  return steps
}

async function main() {
  const steps = parse(process.argv.slice(2))
  if (!steps.length) {
    console.log(readFileSync(new URL(import.meta.url), "utf8").split("*/")[0])
    return
  }
  const ps = powershell(HOST_PS, ["pipe", "pipe", "inherit"])
  const replies = []
  createInterface({ input: ps.stdout }).on("line", (l) => {
    let text = l
    try { text = JSON.parse(l) } catch { /* a stray line from PowerShell itself */ }
    replies.shift()?.(text)
  })
  const ask = (s) => Promise.race([
    new Promise((r) => { replies.push(r); ps.stdin.write(JSON.stringify(s) + "\n") }),
    new Promise((r) => setTimeout(() => r("ERR no reply in 20s"), 20000)),
  ])
  try {
    for (const s of steps) {
      if (s.step === "wait") { await new Promise((r) => setTimeout(r, s.ms)); continue }
      const reply = await ask(s)
      console.log(`${s.step}: ${reply}`)
      if (reply.startsWith("ERR")) process.exitCode = 1
    }
  } finally {
    ps.stdin.end()
  }
}

main().catch((e) => {
  console.error("\n" + e.message + "\n")
  process.exit(1)
})
