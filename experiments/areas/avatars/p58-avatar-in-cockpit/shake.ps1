# How much somebody moves against the cockpit from picture to picture, in a run of p59 with --demo --fly, all taken from one spot:
#
#   powershell -File shake.ps1 -Dir <the run's pictures> [-Legs loose,steady,turning]
#
# It takes a patch of the person (the headset) and a patch of the cockpit (the standby compass) from a leg's first picture, finds
# each again in the others, and gives how far the person's moved once the cockpit's is taken away, in pixels. The patches are for
# the pilot's avatar of 2026-12-20, so look at one picture before trusting them for anybody else.
param([Parameter(Mandatory)][string]$Dir, [string[]]$Legs = @('loose', 'steady', 'turning'), [int[]]$Person = @(690, 60, 130, 130), [int[]]$Cockpit = @(370, 115, 80, 60))
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class Shake {
  public static byte[] Gray(string file, out int w, out int h) {
    using (var b = new Bitmap(file)) { w = b.Width; h = b.Height; var d = b.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb); var raw = new byte[d.Stride * h]; Marshal.Copy(d.Scan0, raw, 0, raw.Length); b.UnlockBits(d);
      var g = new byte[w * h]; for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { int i = y * d.Stride + x * 3; g[y * w + x] = (byte)((raw[i] * 29 + raw[i + 1] * 150 + raw[i + 2] * 77) >> 8); } return g; }
  }
  // Where the patch from a fits best in b, within `reach` pixels: normalized correlation, to a fraction of a pixel along x and y.
  public static double[] Find(byte[] a, byte[] b, int w, int h, int x0, int y0, int pw, int ph, int reach) {
    var score = new double[2 * reach + 1, 2 * reach + 1]; double best = -2; int bx = 0, by = 0, n = 0; double sa = 0, saa = 0;
    for (int y = 0; y < ph; y += 2) for (int x = 0; x < pw; x += 2) { double v = a[(y0 + y) * w + x0 + x]; sa += v; saa += v * v; n++; }
    for (int dy = -reach; dy <= reach; dy++) for (int dx = -reach; dx <= reach; dx++) {
      if (x0 + dx < 0 || y0 + dy < 0 || x0 + dx + pw > w || y0 + dy + ph > h) { score[dy + reach, dx + reach] = -2; continue; }
      double sb = 0, sbb = 0, sab = 0; for (int y = 0; y < ph; y += 2) for (int x = 0; x < pw; x += 2) { double v = a[(y0 + y) * w + x0 + x], u = b[(y0 + y + dy) * w + x0 + x + dx]; sb += u; sbb += u * u; sab += u * v; }
      double c = (sab - sa * sb / n) / Math.Sqrt((saa - sa * sa / n) * (sbb - sb * sb / n) + 1e-9); score[dy + reach, dx + reach] = c; if (c > best) { best = c; bx = dx; by = dy; } }
    double fx = 0, fy = 0; int ix = bx + reach, iy = by + reach;
    if (ix > 0 && ix < 2 * reach) { double l = score[iy, ix - 1], r = score[iy, ix + 1], q = l - 2 * best + r; if (Math.Abs(q) > 1e-9) fx = 0.5 * (l - r) / q; }
    if (iy > 0 && iy < 2 * reach) { double l = score[iy - 1, ix], r = score[iy + 1, ix], q = l - 2 * best + r; if (Math.Abs(q) > 1e-9) fy = 0.5 * (l - r) / q; }
    return new double[] { bx + fx, by + fy, best };
  }
}
'@
foreach ($leg in $Legs) {
  $shots = Get-ChildItem $Dir -Filter *.jpg | Where-Object { $_.BaseName -match "^\d+-$leg-\d+$" } | Sort-Object Name
  if ($shots.Count -lt 2) { "${leg}: only $($shots.Count) pictures"; continue }
  $w = 0; $h = 0; $first = [Shake]::Gray($shots[0].FullName, [ref]$w, [ref]$h); $moved = @(, @(0.0, 0.0)); $poor = 0
  foreach ($s in $shots | Select-Object -Skip 1) {
    $g = [Shake]::Gray($s.FullName, [ref]$w, [ref]$h)
    $p = [Shake]::Find($first, $g, $w, $h, $Person[0], $Person[1], $Person[2], $Person[3], 120); $c = [Shake]::Find($first, $g, $w, $h, $Cockpit[0], $Cockpit[1], $Cockpit[2], $Cockpit[3], 30)
    if ($p[2] -lt 0.5 -or $c[2] -lt 0.5) { $poor++; continue }
    $moved += , @(($p[0] - $c[0]), ($p[1] - $c[1]))
  }
  $mx = ($moved | ForEach-Object { $_[0] } | Measure-Object -Average).Average; $my = ($moved | ForEach-Object { $_[1] } | Measure-Object -Average).Average
  $off = $moved | ForEach-Object { [math]::Sqrt([math]::Pow($_[0] - $mx, 2) + [math]::Pow($_[1] - $my, 2)) }
  "{0}: {1} pictures, off by {2:N1} pixels on average and {3:N1} at most{4}; across {5}" -f $leg, $moved.Count, ($off | Measure-Object -Average).Average, ($off | Measure-Object -Maximum).Maximum, $(if ($poor) { ", $poor not found" } else { '' }), (($moved | ForEach-Object { '{0:N0}' -f $_[0] }) -join ' ')
}
