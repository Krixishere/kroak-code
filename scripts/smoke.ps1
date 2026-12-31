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
Stop-Process -Id $look.Id
Start-Process $Setup -ArgumentList "/S" -Wait
$exe = Get-ChildItem "$env:LOCALAPPDATA\Kroak Code" -Filter kroak-code.exe -Recurse | Select-Object -First 1
if (-not $exe) { throw "It isn't installed." }
"{0:N1} MB on the disk" -f ((Get-ChildItem $exe.DirectoryName -Recurse | Measure-Object Length -Sum).Sum / 1MB)
$app = Start-Process $exe.FullName -PassThru
Start-Sleep 12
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
