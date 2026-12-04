/*
 * Reads and drives MSFS 2024's Developer Mode windows from a script, with the sim's
 * window behind others and nobody at it.
 *
 *   node experiments/tools/devmode.mjs export <folder> [--resume]   every model's behaviors, as files
 *   node experiments/tools/devmode.mjs paths <file.behavior.xml>   one export, as paths and code
 *   node experiments/tools/devmode.mjs <step> [<step> …]  the steps below, in order
 *
 *   shot <file.png> [x y w h]   the sim's frame, or a region of it
 *   text [x y w h]              the text OCR reads there, each line with its box
 *   clickon <text> [x y w h]    a left click on the first place OCR reads that text
 *   click <x> <y>               a left click; rclick and dclick for right and double
 *   move <x> <y>                the mouse, with no button
 *   wheel <x> <y> <notches>     the wheel, positive away from the user
 *   key <name>                  a key, such as escape, enter, or down; backspace*30 presses it 30 times
 *   type <text>                 text, as typed characters
 *   save <path>                 fills the Save As dialogs the sim opened, and saves
 *   wait <ms>                   a pause
 *   windows                     the sim's own windows, such as a dialog it opened
 *   clip                        the clipboard's text
 *
 * Points are in the sim window's client area, at full size, from the top left.
 * `--window <title>` sends the steps to another of the sim's windows instead: a Dev Mode
 * window that sits outside the sim's window, such as the Aircraft Selector, is a window of
 * its own, which `windows` lists, and it takes the steps as the sim's window does.
 *
 * `export` opens Tools → Behaviors if it isn't open, then for each model of the user's
 * aircraft in the window's model list, the interior, the exterior, and each attachment,
 * saves General → File → Save.. → Behavior (.behavior.xml) as NN.behavior.xml, a picture
 * of the list's entry as NN.png, and NN.txt, the export as `paths` prints it. index.txt
 * lists them, and `--resume` goes on from the last model it lists, which the window must
 * still show. The export holds every component, so a component's path, such as
 * CLOCK_DIGITAL_01:INSTRUMENT_CLOCK_OAT_BUTTON for an O: variable, is a search away.
 * Dev Mode must be on, a flight loaded, and the sim behind another window: with the sim in
 * front and the cursor over it, Dev Mode follows the real cursor and the clicks miss.
 *
 * How it reaches Dev Mode (measured on MSFS 2024 1.9.24.0, 2026-12-02, record/areas/
 * profiles/log.md): Dev Mode's windows are Dear ImGui, drawn into the frame, with no UI
 * Automation tree. PrintWindow reads the frame with the sim covered, and mouse and
 * character messages posted to the sim's window reach Dev Mode while the sim is behind.
 * The Save As dialog is Windows' own, so its file name box takes a WM_SETTEXT.
 */

import { spawn } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { createInterface } from "node:readline"
import { join, resolve } from "node:path"

const HOST_PS = String.raw`
$ProgressPreference = "SilentlyContinue"
Add-Type -ReferencedAssemblies System.Drawing, System.Windows.Forms -TypeDefinition @"
using System; using System.Text; using System.Drawing; using System.Drawing.Drawing2D; using System.Drawing.Imaging;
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
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetDlgItem(IntPtr d, int id);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, string l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, StringBuilder l);
  [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, IntPtr l);

  static IntPtr L(int x, int y) { return (IntPtr)(((y & 0xFFFF) << 16) | (x & 0xFFFF)); }
  static string Cls(IntPtr h) { var c = new StringBuilder(64); GetClassName(h, c, 64); return c.ToString(); }
  static string Title(IntPtr h) { var t = new StringBuilder(256); GetWindowText(h, t, 256); return t.ToString(); }

  // The frame, from the screen when the sim is in front, and drawn by the sim itself when
  // it's covered, since a copy of the screen would hold whatever covers it.
  public static Bitmap Frame(IntPtr h) {
    if (IsIconic(h)) throw new Exception("the sim is minimized, so it draws nothing");
    RECT r; GetClientRect(h, out r); POINT o = new POINT(); ClientToScreen(h, ref o);
    int w = r.R - r.L, hh = r.B - r.T;
    Bitmap bmp = new Bitmap(w, hh, PixelFormat.Format24bppRgb);
    using (Graphics g = Graphics.FromImage(bmp)) {
      if (GetForegroundWindow() == h) g.CopyFromScreen(o.X, o.Y, 0, 0, new Size(w, hh));
      else { IntPtr dc = g.GetHdc(); bool ok = PrintWindow(h, dc, 3); g.ReleaseHdc(dc); if (!ok) throw new Exception("PrintWindow failed"); }
    }
    return bmp;
  }
  public static Rectangle Clip(Bitmap b, int x, int y, int w, int h) {
    if (w <= 0 || h <= 0) return new Rectangle(0, 0, b.Width, b.Height);
    x = Math.Max(0, Math.Min(x, b.Width - 1)); y = Math.Max(0, Math.Min(y, b.Height - 1));
    return new Rectangle(x, y, Math.Min(w, b.Width - x), Math.Min(h, b.Height - y));
  }
  public static string Shot(IntPtr h, string file, int x, int y, int w, int hh) {
    using (Bitmap bmp = Frame(h)) {
      Rectangle r = Clip(bmp, x, y, w, hh);
      using (Bitmap part = bmp.Clone(r, bmp.PixelFormat)) part.Save(file, ImageFormat.Png);
      return "OK " + file + " (" + r.Width + "x" + r.Height + " at " + r.X + "," + r.Y + " of " + bmp.Width + "x" + bmp.Height + ")";
    }
  }
  // A region scaled up and, for light text on a dark ground, turned dark on light, which
  // Windows' OCR reads better.
  public static string ForOcr(IntPtr h, string file, int x, int y, int w, int hh, int scale) {
    using (Bitmap bmp = Frame(h)) {
      Rectangle r = Clip(bmp, x, y, w, hh);
      using (Bitmap big = new Bitmap(r.Width * scale, r.Height * scale, PixelFormat.Format24bppRgb)) {
        using (Graphics g = Graphics.FromImage(big)) {
          g.InterpolationMode = InterpolationMode.HighQualityBicubic;
          var m = new ColorMatrix(new float[][] {
            new float[] { -0.33f, -0.33f, -0.33f, 0, 0 }, new float[] { -0.33f, -0.33f, -0.33f, 0, 0 },
            new float[] { -0.33f, -0.33f, -0.33f, 0, 0 }, new float[] { 0, 0, 0, 1, 0 }, new float[] { 1, 1, 1, 0, 1 } });
          var ia = new ImageAttributes(); ia.SetColorMatrix(m);
          g.DrawImage(bmp, new Rectangle(0, 0, big.Width, big.Height), r.X, r.Y, r.Width, r.Height, GraphicsUnit.Pixel, ia);
        }
        big.Save(file, ImageFormat.Png);
      }
      return r.X + "," + r.Y;
    }
  }
  // Per pixel row of a region: how many pixels are a selected list row's blue, how many are
  // bright, as text is, and how many are a list's border. Dev Mode draws a selected row in
  // (34,60,90) and a list's border in (65,65,74).
  public static string Rows(IntPtr h, int x, int y, int w, int hh) {
    using (Bitmap bmp = Frame(h)) {
      Rectangle r = Clip(bmp, x, y, w, hh);
      var blue = new StringBuilder(); var bright = new StringBuilder(); var border = new StringBuilder();
      for (int yy = r.Y; yy < r.Y + r.Height; yy++) {
        int nb = 0, nl = 0, nd = 0;
        for (int xx = r.X; xx < r.X + r.Width; xx++) {
          Color c = bmp.GetPixel(xx, yy);
          if (Math.Abs(c.R - 34) < 10 && Math.Abs(c.G - 60) < 10 && Math.Abs(c.B - 90) < 10) nb++;
          if (c.R + c.G + c.B > 420) nl++;
          if (Math.Abs(c.R - 65) < 6 && Math.Abs(c.G - 65) < 6 && Math.Abs(c.B - 74) < 6) nd++;
        }
        blue.Append(nb).Append(','); bright.Append(nl).Append(','); border.Append(nd).Append(',');
      }
      return r.Y + ";" + blue.ToString().TrimEnd(',') + ";" + bright.ToString().TrimEnd(',') + ";" + border.ToString().TrimEnd(',');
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
      // WM_MOUSEWHEEL carries its point in screen pixels.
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
  public static string Key(IntPtr h, ushort[] vks, int times) {
    for (int t = 0; t < Math.Max(1, times); t++) {
      foreach (ushort vk in vks) { KeyMsg(h, vk, true); Thread.Sleep(15); }
      for (int i = vks.Length - 1; i >= 0; i--) { KeyMsg(h, vks[i], false); Thread.Sleep(15); }
    }
    return "OK key";
  }
  public static string Type(IntPtr h, string text) {
    foreach (char c in text) { PostMessage(h, 0x0102, (IntPtr)c, (IntPtr)1); Thread.Sleep(15); }
    return "OK typed " + text.Length + " characters";
  }

  // A Dev Mode window that sits outside the sim's window, such as the Aircraft Selector,
  // is a top-level window of its own, titled as the Dev Mode window is.
  public static IntPtr Named(uint pid, string title) {
    IntPtr hit = IntPtr.Zero;
    EnumWindows((w, l) => { uint p; GetWindowThreadProcessId(w, out p); if (p == pid && IsWindowVisible(w) && Title(w).IndexOf(title, StringComparison.OrdinalIgnoreCase) >= 0) { hit = w; return false; } return true; }, IntPtr.Zero);
    return hit;
  }
  public static string Windows(uint pid) {
    var o = new StringBuilder();
    EnumWindows((w, l) => {
      uint p; GetWindowThreadProcessId(w, out p);
      if (p == pid && IsWindowVisible(w)) { RECT r; GetWindowRect(w, out r); o.Append("  " + w.ToString("X") + "  " + Cls(w) + "  \"" + Title(w) + "\"  " + r.L + "," + r.T + " " + (r.R - r.L) + "x" + (r.B - r.T) + "\n"); }
      return true;
    }, IntPtr.Zero);
    return o.Length > 0 ? o.ToString().TrimEnd() : "  (none visible)";
  }
  static IntPtr Dialog(uint pid) {
    IntPtr hit = IntPtr.Zero;
    EnumWindows((w, l) => { uint p; GetWindowThreadProcessId(w, out p); if (p == pid && IsWindowVisible(w) && Cls(w) == "#32770") { hit = w; return false; } return true; }, IntPtr.Zero);
    return hit;
  }
  // Each type ticked under Save.. opens its own Save As, one after another, and the sim
  // writes the files once the last one closes. The dialog adds its type's extension, such
  // as .behavior.xml, to a name without one. The file name box is the Edit with control ID
  // 1001; UI Automation shows it only as a pane, so this takes it by window messages.
  public static string Save(uint pid, string path, int firstMs, int nextMs) {
    var o = new StringBuilder(); int n = 0;
    while (true) {
      var sw = System.Diagnostics.Stopwatch.StartNew(); IntPtr d = IntPtr.Zero;
      int limit = n == 0 ? firstMs : nextMs;
      while (sw.ElapsedMilliseconds < limit && (d = Dialog(pid)) == IntPtr.Zero) Thread.Sleep(100);
      if (d == IntPtr.Zero) break;
      Thread.Sleep(300);
      IntPtr box = IntPtr.Zero;
      EnumChildWindows(d, (w, l) => { if (Cls(w) == "Edit" && GetDlgCtrlID(w) == 1001) { box = w; return false; } return true; }, IntPtr.Zero);
      if (box == IntPtr.Zero) return "ERR the dialog \"" + Title(d) + "\" has no file name box";
      var type = new StringBuilder(256); SendMessage(GetDlgItem(d, 1136), 0x000D, (IntPtr)256, type);
      SendMessage(box, 0x000C, IntPtr.Zero, path);
      SendMessage(GetDlgItem(d, 1), 0x00F5, IntPtr.Zero, IntPtr.Zero);
      n++; o.Append("  " + Title(d) + ", " + type + "\n");
      for (int i = 0; i < 30 && IsWindowVisible(d); i++) Thread.Sleep(100);
      if (IsWindowVisible(d)) return "ERR the dialog \"" + Title(d) + "\" stayed open after Save, perhaps asking to replace a file";
    }
    return n == 0 ? "ERR no Save As dialog opened" : "OK saved through " + n + " dialog(s):\n" + o.ToString().TrimEnd();
  }
}
"@
Add-Type -AssemblyName System.Runtime.WindowsRuntime, System.Windows.Forms
[void][DualInputDevMode]::SetProcessDPIAware()
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation${'`'}1' })[0]
function Wait-Op($op, [Type]$t) { $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); [void]$task.Wait(-1); $task.Result }
[void][Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
[void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
$tmp = [IO.Path]::Combine([IO.Path]::GetTempPath(), "dualinput-devmode-" + $PID + ".png")
function Read-Text($h, $x, $y, $w, $hh) {
  $scale = 3
  $at = [DualInputDevMode]::ForOcr($h, $tmp, $x, $y, $w, $hh, $scale).Split(",")
  $file = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($tmp)) ([Windows.Storage.StorageFile])
  $stream = Wait-Op ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  try {
    $decoder = Wait-Op ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Wait-Op ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Wait-Op ($ocr.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  } finally { $stream.Dispose() }
  $lines = @()
  foreach ($l in $result.Lines) {
    $words = @()
    foreach ($wd in $l.Words) {
      $r = $wd.BoundingRect
      $words += [pscustomobject]@{ text = $wd.Text; x = [int]($at[0]) + [int]($r.X / $scale); y = [int]($at[1]) + [int]($r.Y / $scale); w = [int]($r.Width / $scale); h = [int]($r.Height / $scale) }
    }
    $lines += [pscustomobject]@{ text = $l.Text; words = $words }
  }
  return ,$lines
}
$vk = @{ escape = 0x1B; enter = 0x0D; tab = 0x09; space = 0x20; back = 0x08; backspace = 0x08; delete = 0x2E;
  up = 0x26; down = 0x28; left = 0x25; right = 0x27; home = 0x24; end = 0x23; pageup = 0x21; pagedown = 0x22;
  ctrl = 0x11; shift = 0x10; alt = 0x12; f1 = 0x70; f2 = 0x71; f3 = 0x72; f4 = 0x73; f5 = 0x74 }
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  $f = $line | ConvertFrom-Json
  $p = Get-Process -Name FlightSimulator2024 -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
  if (-not $p) { [Console]::Out.WriteLine((ConvertTo-Json -Compress "ERR no sim window")); continue }
  $h = $p.MainWindowHandle
  if ($f.window) {
    $h = [DualInputDevMode]::Named([uint32]$p.Id, $f.window)
    if ($h -eq [IntPtr]::Zero) { [Console]::Out.WriteLine((ConvertTo-Json -Compress ("ERR the sim has no window titled " + $f.window))); continue }
  }
  try {
    switch ($f.step) {
      "shot" { $r = [DualInputDevMode]::Shot($h, $f.file, [int]$f.x, [int]$f.y, [int]$f.w, [int]$f.h) }
      "text" { $r = Read-Text $h ([int]$f.x) ([int]$f.y) ([int]$f.w) ([int]$f.h) }
      "rows" { $r = "OK " + [DualInputDevMode]::Rows($h, [int]$f.x, [int]$f.y, [int]$f.w, [int]$f.h) }
      "key" {
        $codes = foreach ($k in $f.name.ToLower().Split("+")) { if ($vk.ContainsKey($k)) { $vk[$k] } elseif ($k.Length -eq 1) { [int][char]$k.ToUpper() } else { throw "no key named $k" } }
        $r = [DualInputDevMode]::Key($h, [uint16[]]@($codes), [int]$f.n)
      }
      "type" { $r = [DualInputDevMode]::Type($h, $f.text) }
      "save" { $r = [DualInputDevMode]::Save([uint32]$p.Id, $f.path, 8000, 2500) }
      "windows" { $r = "OK the sim's visible windows:" + [char]10 + [DualInputDevMode]::Windows([uint32]$p.Id) }
      "clip" { $t = [System.Windows.Forms.Clipboard]::GetText(); $r = "OK clipboard, " + $t.Length + " characters:" + [char]10 + $t }
      default { $r = [DualInputDevMode]::Mouse($h, $f.step, [int]$f.x, [int]$f.y, [int]$f.n) }
    }
  } catch { $r = "ERR " + $_.Exception.Message }
  # One reply per line, so a reply's own line breaks travel escaped.
  if ($r -is [string]) { [Console]::Out.WriteLine((ConvertTo-Json -Compress $r)) }
  else { [Console]::Out.WriteLine((ConvertTo-Json -Compress -Depth 6 @{ lines = @($r) })) }
}
Remove-Item $tmp -ErrorAction SilentlyContinue`

// ---------------------------------------------------------------------------------------
// The PowerShell host, one per run.

// The host's script runs past what -EncodedCommand takes on a command line, so it runs
// from a file.
function startHost() {
  const script = join(tmpdir(), `dualinput-devmode-host-${process.pid}.ps1`)
  writeFileSync(script, "﻿" + HOST_PS, "utf8")
  const ps = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script], { stdio: ["pipe", "pipe", "inherit"] })
  ps.on("exit", () => rmSync(script, { force: true }))
  const replies = []
  createInterface({ input: ps.stdout }).on("line", (l) => {
    let value = l
    try { value = JSON.parse(l) } catch { /* a stray line from PowerShell itself */ }
    replies.shift()?.(value)
  })
  const ask = (req, ms = 30_000) => Promise.race([
    new Promise((r) => { replies.push(r); ps.stdin.write(JSON.stringify(WINDOW.title ? { window: WINDOW.title, ...req } : req) + "\n") }),
    new Promise((r) => setTimeout(() => r(`ERR no reply in ${ms / 1000}s`), ms)),
  ])
  return { ask, close: () => ps.stdin.end() }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
/** The window steps go to: the sim's own, or one titled `--window`. */
const WINDOW = { title: null }
// DUALINPUT_DEVMODE_DEBUG=1 prints each round of a save and keeps a picture of its menu.
const DEBUG = Boolean(process.env.DUALINPUT_DEVMODE_DEBUG)
const failed = (reply) => typeof reply === "string" && reply.startsWith("ERR")

// OCR reads l as I and 1 often enough that a search compares letters and digits only,
// in lowercase, with those three made one.
const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/[il1]/g, "l")

/** The first run of words on one line that reads as `wanted`, with its box. */
function findText(lines, wanted) {
  const want = squash(wanted)
  for (const line of lines) {
    const ws = line.words
    for (let i = 0; i < ws.length; i++) {
      let got = ""
      for (let j = i; j < ws.length; j++) {
        got += squash(ws[j].text)
        if (got.startsWith(want) || (got.length >= want.length && got.includes(want))) {
          const x0 = ws[i].x, y0 = Math.min(...ws.slice(i, j + 1).map((w) => w.y))
          const x1 = ws[j].x + ws[j].w, y1 = Math.max(...ws.slice(i, j + 1).map((w) => w.y + w.h))
          return { x: Math.round((x0 + x1) / 2), y: Math.round((y0 + y1) / 2), box: [x0, y0, x1 - x0, y1 - y0], line: line.text }
        }
        if (!want.startsWith(got)) break
      }
    }
  }
  return null
}

async function readText(host, region = [0, 0, 0, 0]) {
  const [x, y, w, h] = region
  const reply = await host.ask({ step: "text", x, y, w, h })
  if (failed(reply)) throw new Error(reply)
  return reply.lines ?? []
}

// ---------------------------------------------------------------------------------------
// export: every model's behaviors.

/*
 * Where things sit in the Behaviors window, from the center of its General menu, which OCR
 * finds. Dear ImGui lays a window out the same way each time at one font size, so these
 * hold while Dev Mode's font does (measured on MSFS 2024 1.9.24.0, 2026-12-02, at a client
 * area of 2317x1384).
 */
const AT = {
  titleBar: [150, -21],
  file: [-11, 27],
  saveHoverFrom: [29, 27],
  save: [64, 27],
  behaviorTick: [206, 27],
  tickWithNote: [425, 455],
  tickWithoutNote: [295, 325],
  modelHeader: [319, 30],
  headerBox: [-31, 19, 705, 23],
  firstRow: 109,
  rowHeight: 20,
  rowFrom: -31, rowWidth: 670,
  listBorder: -29,
  maxRows: 40,
}

// The Behaviors window's menu bar: General, with Options beside it. OCR can split the bar
// into lines, so this looks for the two words on one row rather than in one line.
function behaviorsBar(lines) {
  const words = lines.flatMap((l) => l.words)
  for (const g of words.filter((w) => squash(w.text) === "general")) {
    if (words.some((w) => squash(w.text) === "optlons" && Math.abs(w.y - g.y) < 6 && w.x > g.x && w.x - g.x < 120)) {
      return { x: g.x + Math.round(g.w / 2), y: g.y + Math.round(g.h / 2) }
    }
  }
  return null
}

async function behaviorsWindow(host) {
  let general = behaviorsBar(await readText(host))
  if (general) return { general, opened: false }
  const tools = findText(await readText(host, [0, 0, 1200, 30]), "Tools")
  if (!tools) throw new Error("no Dev Mode menu bar with Tools: turn Developer Mode on, and load a flight")
  await host.ask({ step: "click", x: tools.x, y: tools.y })
  await sleep(500)
  const item = findText(await readText(host, [tools.x - 60, tools.y + 10, 400, 420]), "Behaviors")
  if (!item) throw new Error("the Tools menu shows no Behaviors")
  await host.ask({ step: "click", x: item.x, y: item.y })
  await sleep(1200)
  general = behaviorsBar(await readText(host))
  if (!general) throw new Error("Tools → Behaviors opened no window with a General menu")
  return { general, opened: true }
}

/**
 * The user's aircraft's title, `A:TITLE`, read through the inspector in VLogic, the
 * cockpit's logic page, or failing that in a cockpit panel or the toolbar, whichever runs
 * `SimVar`. The C172 Classic listed no VCockpit page at all (2026-12-04).
 */
async function aircraftTitle() {
  const { listPages, Inspector } = await import("./inspector.mjs")
  const rank = (p) => ["VLogic", "VCockpit", "Toolbar"].findIndex((t) => String(p.title).startsWith(t))
  const pages = (await listPages()).filter((p) => rank(p) >= 0).sort((a, b) => rank(a) - rank(b))
  for (const page of pages) {
    const insp = new Inspector(page.id)
    try {
      await insp.open()
      const title = await insp.evaluate("typeof SimVar === 'undefined' ? '' : SimVar.GetSimVarValue('TITLE', 'string')")
      if (title) return String(title)
    } catch { /* a page that's reloading answers nothing */ } finally { insp.close() }
  }
  throw new Error("no page answered with the aircraft's title, so the user's aircraft can't be picked; load a flight")
}

/*
 * The window opens on whichever SimObject it last showed, which can be scenery, such as a
 * windmill (measured on MSFS 2024 1.9.24.0, 2026-12-04). Its SimObject list names each by
 * its title, as A:TITLE gives it, and its filter matches the title, not the (User) after it.
 */
async function selectUserAircraft(host, g) {
  const title = await aircraftTitle()
  const want = title.slice(0, 24)
  const bar = async () => readText(host, [g.x - 40, g.y - 10, 1600, 22])
  // The bar cuts a long title short, so the check reads only its start.
  if (findText(await bar(), title.slice(0, 14))) return title
  // The list follows the Behavior viewer button, whose place depends on which menus the
  // bar shows: History and ? only with a SimObject selected.
  const viewer = (await bar()).flatMap((l) => l.words).find((w) => squash(w.text).startsWith("vlewer"))
  if (!viewer) throw new Error("OCR found no Behavior viewer button on the Behaviors window's bar")
  await click(host, { x: viewer.x + viewer.w + 80, y: g.y })
  await sleep(500)
  // The list opens with its filter focused, holding what it last filtered by.
  await host.ask({ step: "key", name: "end" })
  await host.ask({ step: "key", name: "backspace", n: 80 })
  await host.ask({ step: "type", text: want })
  await sleep(500)
  const clear = findText(await readText(host, [viewer.x, g.y + 15, 900, 30]), "Clear")
  if (!clear) throw new Error("OCR found no Clear button in the SimObject list")
  await click(host, { x: clear.x + 150, y: g.y + 78 })
  await sleep(1500)
  if (!findText(await bar(), title.slice(0, 14))) throw new Error(`the Behaviors window's SimObject list didn't take "${want}", the aircraft's title`)
  return title
}

const at = (g, [dx, dy]) => ({ x: g.x + dx, y: g.y + dy })
const click = (host, p) => host.ask({ step: "click", ...p })
const move = (host, p) => host.ask({ step: "move", ...p })

/** Pixel rows of a band: [{ y, blue, bright, border }]. */
async function rows(host, x, y, w, h) {
  const reply = await host.ask({ step: "rows", x, y, w, h })
  if (failed(reply)) throw new Error(reply)
  const [y0, blue, bright, border] = reply.slice(3).split(";")
  const b = blue.split(",").map(Number), l = bright.split(",").map(Number), d = border.split(",").map(Number)
  return b.map((n, i) => ({ y: Number(y0) + i, blue: n, bright: l[i], border: d[i] }))
}

/*
 * Saves the selected model's behaviors as `<base>.behavior.xml`, and its input bindings as
 * `<base>.actiondb` when the Inputs tick is on, as selecting a model sets it.
 *
 * Each model keeps its own ticks, Behavior off and Inputs on until someone changes them
 * (measured on MSFS 2024 1.9.24.0, 2026-12-04), so this reads the Behavior tick before
 * clicking it. The Save item moves with the Inputs tick, so OCR finds it. A round that saves
 * no .behavior.xml, as when the tick was misread, runs again.
 */
async function saveModel(host, g, base) {
  const file = `${base}.behavior.xml`
  for (let round = 1; round <= 3; round++) {
    // A menu left open from the round before would take the click on General as closing it.
    await closeMenus(host, g)
    // A round that saved only the .actiondb would meet it again, and the dialog would ask to replace it.
    rmSync(`${base}.actiondb`, { force: true })
    await click(host, g)
    await sleep(350)
    await click(host, at(g, AT.file))
    await sleep(350)
    await move(host, at(g, AT.saveHoverFrom))
    await move(host, at(g, AT.save))
    await sleep(600)
    // The menu stays open after a tick's click.
    if (!(await behaviorTicked(host, g))) {
      await click(host, at(g, AT.behaviorTick))
      await sleep(400)
    }
    const menu = await readText(host, [g.x + 90, g.y + 50, 320, 100])
    const save = menu.flatMap((l) => l.words).find((w) => squash(w.text) === "save")
    // With both ticks off, Save is drawn in gray and does nothing; enabled, it's white.
    const enabled = save && (await rows(host, save.x, save.y, save.w, save.h)).some((r) => r.bright > 0)
    if (DEBUG) {
      await host.ask({ step: "shot", file: `${base}-round${round}.png`, x: g.x - 50, y: g.y - 30, w: 760, h: 220 })
      console.log(`  round ${round}: the menu reads ${JSON.stringify(menu.map((l) => l.text))}, Save ${save ? `at ${save.x},${save.y}, ${enabled ? "enabled" : "grayed"}` : "not found"}`)
    }
    if (!enabled) continue
    await click(host, { x: save.x + Math.round(save.w / 2), y: save.y + Math.round(save.h / 2) })
    const reply = await host.ask({ step: "save", path: base }, 40_000)
    for (let i = 0; i < 30 && !existsSync(file); i++) await sleep(100)
    if (existsSync(file)) return file
    if (failed(reply) && !/no Save As dialog/.test(reply)) throw new Error(reply)
  }
  throw new Error(`three rounds of General → File → Save.. saved no ${file}`)
}

/*
 * Whether the Save.. menu's Behavior row shows its tick. The menu is wider while the
 * Inputs tick is on, since it then shows a three-line note about TT fields, and a tick sits
 * a fixed way in from the menu's right edge, so the tick's place follows from the note.
 */
async function behaviorTicked(host, g) {
  const note = findText(await readText(host, [g.x + 90, g.y + 45, 420, 60]), "TT fields")
  const [from, to] = note ? AT.tickWithNote : AT.tickWithoutNote
  const band = await rows(host, g.x + from, g.y + AT.behaviorTick[1] - 7, to - from, 14)
  return band.reduce((n, r) => n + r.bright, 0) > 8
}

/** Closes any open menu or list by clicking the Behaviors window's title bar, outside them. */
async function closeMenus(host, g) {
  await click(host, at(g, AT.titleBar))
  await sleep(250)
}

/*
 * The model list as drawn, with the list open: the middle of the selected row, if it shows
 * whole, the middle of the first row, and the band's pixel counts, which change whenever
 * the list scrolls. A scroll moves the rows by any number of pixels, so this finds the
 * selected row by its own blue rather than on a grid.
 */
async function listRows(host, g) {
  const top = g.y + AT.firstRow - AT.rowHeight / 2
  // The list's left border runs down to its last visible pixel row, which depends on how
  // tall the Behaviors window is.
  // Other frames below the list can have borders in the same column, so this follows the
  // border's unbroken run from the list's top.
  const edge = await rows(host, g.x + AT.listBorder, top, 1, AT.rowHeight * AT.maxRows)
  const run = edge.findIndex((p) => p.border === 0)
  if (run <= 0) throw new Error(`no list border at x ${g.x + AT.listBorder} below y ${top}: is the model list open?`)
  const bottom = edge[run - 1].y
  const band = await rows(host, g.x + AT.rowFrom, top, AT.rowWidth, bottom - top)
  // The entry's text covers much of its row, and an unselected row has no blue at all.
  const blue = band.filter((p) => p.blue > 40)
  const whole = blue.length >= AT.rowHeight - 2 && blue.at(-1).y - blue[0].y < AT.rowHeight + 2
  return {
    selected: whole ? Math.round((blue[0].y + blue.at(-1).y) / 2) : null,
    first: top + AT.rowHeight / 2,
    bottom,
    textAt: (y) => band.some((p) => Math.abs(p.y - y) < 7 && p.bright > 0),
    pixels: band.map((p) => `${p.blue}/${p.bright}`).join(","),
  }
}

/**
 * Opens the model list and selects the model after the selected one, scrolling the list
 * as needed. Returns false once the selected model is the last.
 */
async function nextModel(host, g, first) {
  await closeMenus(host, g)
  const header = at(g, AT.modelHeader)
  await click(host, header)
  await sleep(500)
  const middle = { x: g.x + 300, y: g.y + AT.firstRow + AT.rowHeight * 8 }
  if (first) {
    // The list keeps the filter it last had, such as clock, and shows only what matches it.
    const clear = findText(await readText(host, [g.x - 45, g.y + 45, 120, 30]), "Clear")
    if (clear) { await click(host, clear); await sleep(300) }
    await host.ask({ step: "wheel", ...middle, n: 40 })
    await sleep(300)
    const list = await listRows(host, g)
    if (!list.textAt(list.first)) throw new Error("the model list is empty")
    await click(host, { x: g.x + 200, y: list.first })
    await sleep(800)
    return true
  }
  let before = ""
  for (let scrolls = 0; scrolls < 60; scrolls++) {
    const list = await listRows(host, g)
    const next = list.selected === null ? null : list.selected + AT.rowHeight
    if (DEBUG) console.log(`  list: selected row at ${list.selected}, the list's band ends at ${list.bottom}`)
    if (next !== null && next + AT.rowHeight / 2 <= list.bottom) {
      if (!list.textAt(next)) { await closeMenus(host, g); return false }
      await click(host, { x: g.x + 200, y: next })
      await sleep(800)
      return true
    }
    // The selected row is at the bottom or out of view, so one notch down shows more,
    // unless the list is at its end and the notch moves nothing.
    const now = list.pixels
    if (now === before) {
      if (list.selected !== null) { await closeMenus(host, g); return false }
      throw new Error("the model list scrolls no further, and shows no selected model")
    }
    before = now
    await host.ask({ step: "wheel", ...middle, n: -1 })
    await sleep(250)
  }
  throw new Error("scrolled the model list 60 times without finding the selected model")
}

async function exportAll(folder, resume) {
  mkdirSync(folder, { recursive: true })
  const host = startHost()
  const t0 = Date.now()
  const index = []
  try {
    const { general: g, opened } = await behaviorsWindow(host)
    console.log(`Behaviors window ${opened ? "opened" : "found"}, its General menu at ${g.x},${g.y}`)
    const title = await selectUserAircraft(host, g)
    console.log(`showing the user's aircraft, ${title}`)
    index.push(title, "")
    // The list closes up to its last entry, so the row under the last is the window behind
    // it, and a click there selects nothing; a header that looks as it did means the end.
    const headers = new Set()
    // --resume goes on from the model the window shows, the last one an earlier run saved.
    const done = resume ? readFileSync(join(folder, "index.txt"), "utf8").split("\n").filter((l) => /^\d\d+ /.test(l)) : []
    if (resume) {
      if (!done.length) throw new Error(`${folder} holds no index.txt with models to resume from`)
      index.push(...done)
      headers.add(readFileSync(join(folder, `${done.at(-1).slice(0, 2)}.png`)).toString("base64"))
    }
    for (let n = done.length + 1, more = await nextModel(host, g, !resume); more; n++, more = await nextModel(host, g, false)) {
      if (n > 300) throw new Error("stopped after 300 models")
      const nn = String(n).padStart(2, "0")
      const [hx, hy, hw, hh] = AT.headerBox
      const picture = resolve(folder, `${nn}.png`)
      await host.ask({ step: "shot", file: picture, x: g.x + hx, y: g.y + hy, w: hw, h: hh })
      const seen = readFileSync(picture).toString("base64")
      if (headers.has(seen)) { rmSync(picture); break }
      headers.add(seen)
      const label = (await readText(host, [g.x + hx, g.y + hy, hw, hh])).map((l) => l.text).join(" ")
      const file = await saveModel(host, g, resolve(folder, nn))
      const listing = paths(readFileSync(file, "utf8"))
      writeFileSync(join(folder, `${nn}.txt`), listing.text)
      index.push(`${nn}  ${String(listing.components).padStart(4)} components  ${label}`)
      console.log(`${index.at(-1)}  (${Math.round((Date.now() - t0) / 1000)}s)`)
    }
    if (opened) {
      // The close button is the title bar's last thing on the right.
      const title = await readText(host, [g.x - 40, g.y - 32, 1400, 22])
      const x = title.flatMap((l) => l.words).filter((w) => /^[xX×]$/.test(w.text)).at(-1)
      if (x) await click(host, { x: x.x + x.w / 2, y: x.y + x.h / 2 })
      else console.log("left the Behaviors window open: OCR found no close button")
    }
  } finally {
    host.close()
    writeFileSync(join(folder, "index.txt"),
      "Each model of the user's aircraft, in the Behaviors window's order. The names are OCR's\n" +
      "reading of the list, which mangles some letters; NN.png shows each entry as drawn.\n\n" + index.join("\n") + "\n")
  }
  const models = index.filter((l) => /^\d\d+ /.test(l)).length
  console.log(`\n${models} ${models === 1 ? "model" : "models"} in ${Math.round((Date.now() - t0) / 1000)}s, in ${resolve(folder)}`)
}

// ---------------------------------------------------------------------------------------
// paths: one export, as each component's path and the code that touches it.

const unescape = (s) => s.replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&amp;/g, "&")

/*
 * An export reads as XML but isn't well formed: its string table names each element by a
 * number, such as <1388434843846672652>. It keeps one tag per line, indented by tabs, so
 * this reads it line by line. Components are a flat list, and OwnerID is the index of a
 * component's parent, or of the component that owns an animation, a mouse rect, an update,
 * or an input event.
 */
export function paths(xml) {
  const lines = xml.split(/\r?\n/)
  const strings = new Map()
  for (const l of lines) {
    const m = /^\t\t<(\d+)>([\s\S]*)<\/\1>\s*$/.exec(l)
    if (m) strings.set(m[1], unescape(m[2]))
  }
  const comps = []
  const owned = []
  const stack = []
  let section = null
  let item = null
  for (const l of lines) {
    const t = l.trim()
    const depth = l.length - l.trimStart().length
    const open = /^<([A-Za-z_][\w.]*)([^>]*?)(\/?)>/.exec(t)
    const close = /^<\/([A-Za-z_][\w.]*)>$/.exec(t)
    if (close) { stack.pop(); if (depth === 2 || (section === "InputEvents" && depth === 3)) item = null; if (depth === 1) section = null; continue }
    if (!open) continue
    const [, tag, attrs, selfClosing] = open
    const attr = (name) => (new RegExp(`\\b${name}="([^"]*)"`).exec(attrs) || [])[1]
    if (depth === 1) section = tag
    else if (section === "Components" && tag === "Component" && depth === 2) {
      comps.push({ id: attr("ID"), node: attr("Node"), owner: attr("OwnerID") === undefined ? null : Number(attr("OwnerID")) })
    } else if (attr("OwnerID") !== undefined && ((depth === 2 && section !== "InputEvents") || (depth === 3 && section === "InputEvents"))) {
      item = { kind: tag, owner: Number(attr("OwnerID")), name: attr("Name") || attr("ID") || attr("HighlightNodeId") || "", code: [], seen: new Set() }
      if (tag === "Update") item.name = `${attr("Frequency") ? Math.round(Number(attr("Frequency"))) + " Hz" : ""}`
      owned.push(item)
    }
    if (item) {
      const id = attr("StringID")
      const where = tag === "Code" ? stack.at(-1) : tag
      if (id && strings.has(id) && !item.seen.has(id) && where !== "Param" && !/^TT/.test(where)) {
        item.seen.add(id)
        item.code.push(`${where}: ${strings.get(id).replace(/\s+/g, " ").trim()}`)
      }
      const sim = attr("Variable")
      if (tag === "Sim" && sim) item.code.push(`sim: (A:${sim}, ${attr("Units") || ""})`)
      if (tag === "SoundEvent" && attr("WwiseEvent")) item.code.push(`sound: ${attr("WwiseEvent")}`)
    }
    if (!selfClosing && !/<\/[^>]+>$/.test(t)) stack.push(tag)
  }
  const pathOf = (i, guard = 0) => (comps[i].owner === null || guard > 64 ? comps[i].id : `${pathOf(comps[i].owner, guard + 1)}:${comps[i].id}`)
  const out = []
  comps.forEach((c, i) => {
    const mine = owned.filter((o) => o.owner === i)
    out.push(`${pathOf(i)}${c.node && c.node !== c.id ? `   node ${c.node}` : ""}`)
    for (const o of mine) {
      out.push(`  ${o.kind}${o.name ? ` ${o.name}` : ""}`)
      for (const code of o.code) out.push(`    ${code}`)
    }
  })
  return { components: comps.length, text: out.join("\n") + "\n" }
}

// ---------------------------------------------------------------------------------------
// Steps.

const ARITY = { shot: 1, text: 0, clickon: 1, click: 2, rclick: 2, dclick: 2, move: 2, wheel: 3, key: 1, type: 1, save: 1, wait: 1, windows: 0, clip: 0 }

function parseSteps(argv) {
  const steps = []
  const region = (i) => (argv.slice(i, i + 4).length === 4 && argv.slice(i, i + 4).every((a) => /^\d+$/.test(a)) ? argv.slice(i, i + 4).map(Number) : null)
  for (let i = 0; i < argv.length;) {
    const step = argv[i++]
    if (!(step in ARITY)) throw new Error(`unknown step ${JSON.stringify(step)}: use export, paths, or ${Object.keys(ARITY).join(", ")}`)
    const args = argv.slice(i, i + ARITY[step])
    if (args.length < ARITY[step]) throw new Error(`${step} needs ${ARITY[step]} argument(s)`)
    i += ARITY[step]
    const s = { step }
    if (step === "shot" || step === "text" || step === "clickon") {
      if (step === "shot") s.file = resolve(args[0])
      if (step === "clickon") s.wanted = args[0]
      const r = region(i)
      if (r) { [s.x, s.y, s.w, s.h] = r; i += 4 }
    } else if (step === "wait") s.ms = Number(args[0])
    else if (step === "key") {
      const m = /^(.+)\*(\d+)$/.exec(args[0])
      s.name = m ? m[1] : args[0]
      s.n = m ? Number(m[2]) : 1
    }
    else if (step === "type") s.text = args[0]
    else if (step === "save") s.path = resolve(args[0])
    else if (step !== "windows" && step !== "clip") { s.x = Number(args[0]); s.y = Number(args[1]); s.n = Number(args[2] ?? 0) }
    steps.push(s)
  }
  return steps
}

async function runSteps(steps) {
  const host = startHost()
  try {
    for (const s of steps) {
      if (s.step === "wait") { await sleep(s.ms); continue }
      if (s.step === "text") {
        const lines = await readText(host, [s.x, s.y, s.w, s.h])
        console.log(`text: ${lines.length} lines`)
        for (const l of lines) {
          const x0 = Math.min(...l.words.map((w) => w.x)), y0 = Math.min(...l.words.map((w) => w.y))
          console.log(`  ${String(x0).padStart(5)},${String(y0).padEnd(5)} ${l.text}`)
        }
        continue
      }
      if (s.step === "clickon") {
        const hit = findText(await readText(host, [s.x, s.y, s.w, s.h]), s.wanted)
        if (!hit) { console.log(`clickon: ERR OCR reads no "${s.wanted}" there`); process.exitCode = 1; return }
        const reply = await host.ask({ step: "click", x: hit.x, y: hit.y })
        console.log(`clickon: ${reply}, on "${hit.line}"`)
        continue
      }
      const reply = await host.ask(s, s.step === "save" ? 40_000 : 30_000)
      console.log(`${s.step}: ${reply}`)
      if (failed(reply)) { process.exitCode = 1; return }
    }
  } finally {
    host.close()
  }
}

async function main() {
  const argv = process.argv.slice(2)
  const w = argv.indexOf("--window")
  if (w >= 0) { WINDOW.title = argv[w + 1]; argv.splice(w, 2) }
  const [mode, ...rest] = argv
  if (!mode) return console.log(readFileSync(new URL(import.meta.url), "utf8").split("*/")[0])
  if (mode === "export") {
    const resume = rest.includes("--resume")
    const folder = rest.find((a) => a !== "--resume")
    if (!folder) throw new Error("give a folder to export into")
    return exportAll(resolve(folder), resume)
  }
  if (mode === "paths") {
    if (!rest[0] || !statSync(rest[0], { throwIfNoEntry: false })) throw new Error("give an export, a .behavior.xml file")
    return process.stdout.write(paths(readFileSync(rest[0], "utf8")).text)
  }
  return runSteps(parseSteps([mode, ...rest]))
}

main().catch((e) => {
  console.error("\n" + e.message + "\n")
  process.exit(1)
})
