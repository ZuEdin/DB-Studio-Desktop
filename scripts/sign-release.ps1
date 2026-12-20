param(
  [Parameter(Mandatory = $false)]
  [string]$PfxPath,
  [Parameter(Mandatory = $false)]
  [string]$PfxPassword,
  [Parameter(Mandatory = $false)]
  [string]$Thumbprint,
  [string]$TimestampUrl = "http://timestamp.digicert.com"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$targets = @(
  (Join-Path $root "src-tauri\target\release\app.exe"),
  (Join-Path $root "src-tauri\target\release\bundle\msi\DB Studio Pro_2.5.0_x64_en-US.msi"),
  (Join-Path $root "src-tauri\target\release\bundle\nsis\DB Studio Pro_2.5.0_x64-setup.exe")
)

$signtool = Get-Command signtool.exe -ErrorAction SilentlyContinue
if (-not $signtool) {
  Write-Error "signtool.exe nicht gefunden. Bitte Windows SDK installieren und zum PATH hinzufügen."
}

foreach ($file in $targets) {
  if (-not (Test-Path $file)) {
    Write-Warning "Übersprungen (nicht vorhanden): $file"
    continue
  }

  Write-Host "Signiere $file ..."
  if ($Thumbprint) {
    & $signtool.Source sign /sha1 $Thumbprint /fd SHA256 /tr $TimestampUrl /td SHA256 $file
  } elseif ($PfxPath) {
    if ($PfxPassword) {
      & $signtool.Source sign /f $PfxPath /p $PfxPassword /fd SHA256 /tr $TimestampUrl /td SHA256 $file
    } else {
      & $signtool.Source sign /f $PfxPath /fd SHA256 /tr $TimestampUrl /td SHA256 $file
    }
  } else {
    Write-Error "Bitte entweder -PfxPath oder -Thumbprint angeben."
  }
}

Write-Host "Code-Signing abgeschlossen."
