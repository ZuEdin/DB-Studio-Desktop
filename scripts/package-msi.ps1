# Run after the x64 Tauri release build, before signing.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = Split-Path -Parent $PSScriptRoot
$config = Get-Content -Raw -LiteralPath "$root/src-tauri/tauri.conf.json" | ConvertFrom-Json
$metadata = cargo metadata --manifest-path "$root/src-tauri/Cargo.toml" --offline --locked --format-version 1 --no-deps | ConvertFrom-Json
if ($LASTEXITCODE) { throw 'Could not locate Cargo build output.' }
$bundle = Join-Path $metadata.target_directory 'release/bundle/msi'
$dest = Join-Path $root 'dist'
$work = Join-Path $dest 'wix'
New-Item -ItemType Directory -Force -Path $work | Out-Null
$prefix = "$($config.productName)_$($config.version)_x64"
$result = Join-Path $dest "DB-Studio-Pro-$($config.version)-x64.msi"
$installer = New-Object -ComObject WindowsInstaller.Installer

function ConvertTo-LicenseRtf([string]$path, [int]$language) {
    $lines = Get-Content -LiteralPath $path -Encoding utf8
    $rtf = [Text.StringBuilder]::new()
    [void]$rtf.Append('{\rtf1\ansi\ansicpg1252\uc1\deff0{\fonttbl{\f0\fnil Segoe UI;}}\f0\fs18\lang' + $language + ' ')
    foreach ($line in $lines) {
        $heading = $line.StartsWith('#')
        $plain = $line.TrimEnd() -replace '^#+ ', '' -replace '\*\*|\x60', '' -replace '^---$', ''
        if ($heading) { [void]$rtf.Append('\b\fs21 ') }
        foreach ($c in $plain.ToCharArray()) {
            if ([int]$c -gt 127) {
                $code = [int]$c
                if ($code -gt 32767) { $code -= 65536 }
                [void]$rtf.Append('\u' + $code + '?')
            } else {
                if ($c -in '\', '{', '}') { [void]$rtf.Append('\') }
                [void]$rtf.Append($c)
            }
        }
        [void]$rtf.Append('\b0\fs18\par ')
    }
    return $rtf.Append('}').ToString()
}

function Set-MsiField($database, [string]$query, [string]$value) {
    $view = $database.OpenView($query)
    $record = $installer.CreateRecord(1)
    $record.StringData(1) = $value
    [void]$view.Execute($record)
    [void]$view.Close()
}

function Get-MsiField($database, [string]$query) {
    $view = $database.OpenView($query)
    [void]$view.Execute()
    $row = $view.Fetch()
    if (!$row) { throw "No result for $query" }
    $value = $row.StringData(1)
    [void]$view.Close()
    return $value
}

$licenseWhere = "WHERE Dialog_='LicenseAgreementDlg' AND Control='LicenseText'"
$enRtf = ConvertTo-LicenseRtf "$root/LICENSE.en.md" 1033
$deRtf = ConvertTo-LicenseRtf "$root/LICENSE.md" 1031
$english = Join-Path $work 'english.msi'
$german = Join-Path $work 'german.msi'
Copy-Item -LiteralPath "$bundle/$($prefix)_en-US.msi" -Destination $english -Force
Copy-Item -LiteralPath "$bundle/$($prefix)_de-DE.msi" -Destination $german -Force
$base = $installer.OpenDatabase($english, 1)
$localized = $installer.OpenDatabase($german, 1)
Set-MsiField $base "UPDATE Control SET Text=? $licenseWhere" $enRtf
Set-MsiField $localized "UPDATE Control SET Text=? $licenseWhere" $deRtf
$product = Get-MsiField $base "SELECT Value FROM Property WHERE Property='ProductCode'"
Set-MsiField $localized "UPDATE Property SET Value=? WHERE Property='ProductCode'" $product
$base.Commit()
$localized.Commit()

# LANGIDs for Germany, Switzerland, Austria, Luxembourg and Liechtenstein.
$languages = @(1031, 2055, 3079, 4103, 5127)
$transforms = @{}
foreach ($id in $languages) {
    $mst = Join-Path $work "$id.mst"
    Set-MsiField $localized "UPDATE Property SET Value=? WHERE Property='ProductLanguage'" "$id"
    $localized.Commit()
    if (!$localized.GenerateTransform($base, $mst)) { throw "Could not generate transform $id" }
    $localized.CreateTransformSummaryInfo($base, $mst, 0, 0)
    $transforms[$id] = $mst
}
foreach ($id in $languages) {
    $view = $base.OpenView('INSERT INTO _Storages (Name, Data) VALUES (?, ?)')
    $row = $installer.CreateRecord(2)
    $row.StringData(1) = "$id"
    $row.SetStream(2, $transforms[$id])
    $view.Execute($row)
    $view.Close()
}
$summary = $base.SummaryInformation(1)
$summary.Property(7) = 'x64;1033,' + ($languages -join ',')
$summary.Persist()
$base.Commit()
foreach ($item in @($view, $row, $summary, $base, $localized)) {
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($item)
}
[GC]::Collect()
[GC]::WaitForPendingFinalizers()

foreach ($id in (@(1033) + $languages)) {
    $test = $installer.OpenDatabase($english, 0)
    if ($id -ne 1033) { $test.ApplyTransform(":$id", 0) }
    $lang = Get-MsiField $test "SELECT Value FROM Property WHERE Property='ProductLanguage'"
    $license = Get-MsiField $test "SELECT Text FROM Control $licenseWhere"
    $expected = if ($id -eq 1033) { $enRtf } else { $deRtf }
    if ($lang -ne "$id" -or $license -cne $expected) { throw "Wrong language or license for $id" }
    Write-Output "Verified language $lang and license ($($license.Length) RTF characters)"
    [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($test)
}
Copy-Item -LiteralPath $english -Destination $result -Force
Write-Output $result
