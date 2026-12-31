# Microsoft Defender looks at every file in a folder, and what it says goes into a small report: scan.ps1 <folder> <report>
# It first has to find the test virus every scanner knows. One that is switched off, or passes over files, would find nothing either.
param([string]$Folder, [string]$Report)
$ErrorActionPreference = "Stop"
$tool = Get-ChildItem "$env:ProgramData\Microsoft\Windows Defender\Platform\*\MpCmdRun.exe" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime | Select-Object -Last 1
$tool = if ($tool) { $tool.FullName } else { "$env:ProgramFiles\Windows Defender\MpCmdRun.exe" }
if ((Get-Service WinDefend).Status -ne "Running") { Start-Service WinDefend }
foreach ($n in 1..3) { & $tool -SignatureUpdate; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep 20 }
if ($LASTEXITCODE -ne 0) { throw "The newest signatures didn't come." }

# 0: nothing found, 2: something found. Without remediation it also looks where it was told not to, which on these machines is everywhere.
function Look($at) { & $tool -Scan -ScanType 3 -File $at -DisableRemediation | Out-Host; $LASTEXITCODE }
$test = "$env:RUNNER_TEMP\test-virus.txt"
# In two halves, so that this script isn't taken for one itself.
[IO.File]::WriteAllText($test, 'X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-' + 'ANTIVIRUS-TEST-FILE!$H+H*')
if ((Test-Path $test) -and (Look $test) -ne 2) { throw "Defender didn't find the test virus, so it can't be trusted here." }
Remove-Item $test -ErrorAction SilentlyContinue

$files = Get-ChildItem $Folder -File
if (-not $files) { throw "There is nothing to scan." }
$seen = [ordered]@{}
foreach ($f in $files) {
  $said = Look $f.FullName
  if ($said -ne 0) { throw "Defender stopped at $($f.Name) with $said." }
  $seen[$f.Name] = (Get-FileHash $f.FullName -Algorithm SHA256).Hash.ToLower()
}
$is = Get-MpComputerStatus
[ordered]@{ by = "Microsoft Defender"; engine = "$($is.AMEngineVersion)"; signatures = "$($is.AntivirusSignatureVersion)"; at = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ"); found = 0; files = $seen } | ConvertTo-Json | Set-Content $Report
Get-Content $Report
