# Installs the app on a Windows of GitHub's, starts it, takes a picture and says what memory it needs.
param([string]$Setup)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force pictures | Out-Null
function Picture($name) {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $p = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  [System.Drawing.Graphics]::FromImage($p).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $p.Save("$PWD\pictures\$name.png")
}
$look = Start-Process $Setup -PassThru
Start-Sleep 5
if ($look.HasExited) { throw "The installer doesn't open." }
Picture setup
# The page after the welcome: what leaves the computer, and the licence.
Add-Type -AssemblyName System.Windows.Forms
if ((New-Object -ComObject WScript.Shell).AppActivate($look.Id)) {
  [System.Windows.Forms.SendKeys]::SendWait("{ENTER}")
  Start-Sleep 2
  Picture setup-privacy
}
Stop-Process -Id $look.Id

# Seconds until something stands in the window, which is black until then.
function Draws($app) {
  $clock = [Diagnostics.Stopwatch]::StartNew()
  $screen = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
  while ($clock.Elapsed.TotalSeconds -lt 60) {
    if ($app.HasExited) { throw "It ended by itself with $($app.ExitCode)." }
    $app.Refresh()
    if ($app.MainWindowHandle -ne 0) {
      $p = New-Object System.Drawing.Bitmap 500, 400
      [System.Drawing.Graphics]::FromImage($p).CopyFromScreen([int]($screen.Width / 2 - 200), [int]($screen.Height / 2 - 200), 0, 0, $p.Size)
      $black = 0; $light = 0
      for ($x = 0; $x -lt 500; $x += 5) { for ($y = 0; $y -lt 400; $y += 5) { $v = $p.GetPixel($x, $y).GetBrightness(); if ($v -lt 0.06) { $black++ } elseif ($v -gt 0.3) { $light++ } } }
      $p.Dispose()
      # Mostly black, so it is this window, with something written on it.
      if ($black -gt 1500 -and $light -gt 60) { return $clock.Elapsed.TotalSeconds }
    }
    Start-Sleep -Milliseconds 100
  }
  Picture never
  throw "Nothing was drawn within a minute."
}
function Install($file) {
  Start-Process $file -ArgumentList "/S" -Wait
  $exe = Get-ChildItem "$env:LOCALAPPDATA\Kroak Code" -Filter kroak-code.exe -Recurse | Select-Object -First 1
  if (-not $exe) { throw "It isn't installed." }
  $exe
}
(New-Object -ComObject Shell.Application).MinimizeAll()
$times = foreach ($round in 1..2) {
  # The one that is out goes second, so the first start of this machine is on the new one.
  foreach ($which in "new", "out") {
    $file = $Setup
    if ($which -eq "out") {
      $file = "$env:RUNNER_TEMP\out.exe"
      if (-not (Test-Path $file)) { Invoke-WebRequest "https://github.com/Krixishere/kroak-code/releases/latest/download/Kroak-Code-windows.exe" -OutFile $file }
    }
    $exe = Install $file
    foreach ($n in 1..2) {
      $app = Start-Process $exe.FullName -PassThru
      "{0} {1}.{2}: {3:N1} s" -f $which, $round, $n, (Draws $app)
      Stop-Process -Id $app.Id
      Start-Sleep 3
    }
  }
}
"Until it draws:"; $times | Tee-Object pictures/times.txt
$exe = Install $Setup
"{0:N1} MB on the disk" -f ((Get-ChildItem $exe.DirectoryName -Recurse | Measure-Object Length -Sum).Sum / 1MB)
$app = Start-Process $exe.FullName -PassThru
Draws $app | Out-Null
Start-Sleep 6
if ($app.HasExited) { throw "It ended by itself with $($app.ExitCode)." }

function Family($id) { $id; Get-CimInstance Win32_Process -Filter "ParentProcessId=$id" | ForEach-Object { Family $_.ProcessId } }
$all = Family $app.Id | ForEach-Object { Get-Process -Id $_ -ErrorAction SilentlyContinue }
$all | Format-Table Name, Id, @{ n = "Private MB"; e = { [int]($_.PrivateMemorySize64 / 1MB) } }, @{ n = "Working set MB"; e = { [int]($_.WorkingSet64 / 1MB) } } | Out-String | Tee-Object pictures/memory.txt
if (-not ($all | Where-Object Name -eq "msedgewebview2")) { throw "There is no page in the window." }

Picture start
Add-Type -AssemblyName System.Windows.Forms
(New-Object -ComObject WScript.Shell).AppActivate($app.Id) | Out-Null
[System.Windows.Forms.SendKeys]::SendWait("^,")
Start-Sleep 2
Picture settings
Stop-Process -Id $app.Id
