# Signs a file with a certificate made on the spot, to try what comes after signing. Nobody trusts it.
param([string]$File)
$ErrorActionPreference = "Stop"
$name = "CN=Kroak Code trial"
$cert = Get-ChildItem Cert:\CurrentUser\My | Where-Object Subject -eq $name | Select-Object -First 1
if (-not $cert) { $cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject $name -CertStoreLocation Cert:\CurrentUser\My }
$signed = Set-AuthenticodeSignature $File $cert -HashAlgorithm SHA256
if (-not $signed.SignerCertificate) { throw "$File isn't signed: $($signed.StatusMessage)" }
"Signed $File"
