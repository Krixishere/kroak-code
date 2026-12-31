# Name, version and signature of the installer and of the program inside it, as they are handed out.
param([string]$Installer, [string]$Program, [string]$Version, [string]$How)
$ErrorActionPreference = "Stop"
7z x $Installer "-oinside" kroak-code.exe -y | Out-Null
$inside = "inside/kroak-code.exe"
if ((Get-FileHash $inside).Hash -ne (Get-FileHash $Program).Hash) { throw "The program was changed while it was packed, so its signature no longer fits." }
foreach ($file in $Installer, $inside) {
  $info = (Get-Item $file).VersionInfo
  $signature = Get-AuthenticodeSignature $file
  "{0}: {1} {2}, {3}, {4}" -f $file, $info.ProductName, $info.ProductVersion, $signature.Status, $signature.SignerCertificate.Subject
  # SignPath refuses a file whose name or version is another.
  if ($info.ProductName -ne "Kroak Code" -or $info.ProductVersion -ne $Version) { throw "Name or version isn't as it should be." }
  if ($How -eq "signpath" -and $signature.Status -ne "Valid") { throw "The signature isn't valid: $($signature.StatusMessage)" }
  # Its own certificate isn't trusted, but the signature has to fit the file.
  if ($How -eq "trial" -and ($signature.Status -in "NotSigned", "HashMismatch")) { throw "The trial signature doesn't hold: $($signature.StatusMessage)" }
}
