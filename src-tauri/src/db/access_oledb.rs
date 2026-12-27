use std::path::Path;
use std::process::Command;

#[tauri::command(async)]
pub fn access_inspect_native_oledb(
  file_path: String,
  password: Option<String>,
) -> Result<tauri::ipc::Response, String> {
  read_access(&file_path, password).map(tauri::ipc::Response::new)
}

fn read_access(file_path: &str, password: Option<String>) -> Result<Vec<u8>, String> {
  if !Path::new(&file_path).exists() {
    return Err(format!("Access-Datei nicht gefunden: {file_path}"));
  }

  #[cfg(not(target_os = "windows"))]
  {
    let _ = password;
    return Err("Nativer ACE/OLEDB-Treiber ist nur unter Windows verfügbar. Bitte Browser-WASM-Engine nutzen.".to_string());
  }

  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    std::fs::File::open(file_path).map_err(|err| match err.raw_os_error() {
      Some(32 | 33) => "Access-Datei ist exklusiv gesperrt. Bitte in Access schließen und erneut versuchen.".to_owned(),
      _ => format!("Kein Lesezugriff auf die Access-Datei: {err}"),
    })?;
    let output = Command::new("powershell")
      .creation_flags(0x08000000) // CREATE_NO_WINDOW
      .env("DBSTUDIO_ACCESS_FILE", file_path)
      .env("DBSTUDIO_ACCESS_PASSWORD", password.unwrap_or_default())
      .args(["-NoProfile", "-NonInteractive", "-Command", include_str!("access_inspect.ps1")])
      .output()
      .map_err(|e| format!("PowerShell-OLEDB-Aufruf fehlgeschlagen: {e}"))?;

    if !output.status.success() {
      let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
      return Err(if err.is_empty() {
        "Unbekannter OLEDB-Fehler".to_string()
      } else {
        err
      });
    }

    // Send UTF-8 bytes directly. The WebView decodes JSON once, without a Rust object tree.
    Ok(output.stdout)
  }
}

#[cfg(all(test, windows))]
#[test]
#[ignore = "requires scripts/access-fixtures.ps1 and ACE"]
fn access_fixture_roundtrip() {
  use std::os::windows::fs::OpenOptionsExt;
  let folder = std::path::PathBuf::from(std::env::var("ACCESS_FIXTURES").unwrap());
  let protected = folder.join("Protected.mdb");
  let original = std::fs::read(&protected).unwrap();
  {
    let _locked = std::fs::OpenOptions::new().read(true).share_mode(0).open(&protected).unwrap();
    assert!(read_access(protected.to_str().unwrap(), None).unwrap_err().contains("gesperrt"));
  }
  assert!(read_access(protected.to_str().unwrap(), Some("wrong".into())).is_err());
  assert!(read_access(protected.to_str().unwrap(), Some("fixture".into())).is_ok());
  assert_eq!(original, std::fs::read(&protected).unwrap());
  let corrupt = folder.join("Corrupt.mdb");
  std::fs::write(&corrupt, &original[..80]).unwrap();
  assert!(read_access(corrupt.to_str().unwrap(), None).is_err());
  for ext in ["mdb", "accdb"] {
    let path = folder.join(format!("Members.{ext}"));
    let source = std::fs::read(&path).unwrap();
    let start = std::time::Instant::now();
    let bytes = read_access(path.to_str().unwrap(), None).unwrap();
    println!("{ext} OLEDB: {:?}, {} bytes", start.elapsed(), bytes.len());
    let json: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
    for n in [501, 0, 499, 500, 10001] {
      let name = format!("Members{n}");
      let table = json["tables"].as_array().unwrap().iter().find(|t| t["name"] == name).unwrap();
      assert_eq!(table["rowCount"], n);
      let rows = table["rows"].as_array().unwrap();
      let mut ids: Vec<_> = rows.iter().map(|r| r["ID"].as_i64().unwrap()).collect();
      ids.sort_unstable();
      assert_eq!(ids, (1..=n).collect::<Vec<_>>());
      assert_eq!(rows.iter().map(|r| r["Cents"].as_i64().unwrap()).sum::<i64>(), 17*n*(n+1)/2 - 42*n);
    }
    assert_eq!(source, std::fs::read(&path).unwrap());
    std::fs::write(folder.join(format!("Members.{ext}.json")), bytes).unwrap();
  }
}

#[tauri::command]
pub fn access_export_native_oledb(
  target_path: String,
  format: String,
  tables: Vec<super::sqlite::SyncTablePayload>,
) -> Result<String, String> {
  #[cfg(not(target_os = "windows"))]
  {
    let _ = (target_path, format, tables);
    return Err("Der Export als .accdb / .mdb über ACE/Jet OLEDB ist nur unter Windows verfügbar.".to_string());
  }

  #[cfg(target_os = "windows")]
  {
    use std::fs;
    use std::path::PathBuf;

    let out_path = PathBuf::from(&target_path);
    if let Some(parent) = out_path.parent() {
      if !parent.exists() {
        fs::create_dir_all(parent)
          .map_err(|e| format!("Konnte Zielordner nicht anlegen: {e}"))?;
      }
    }
    if out_path.exists() {
      fs::remove_file(&out_path)
        .map_err(|e| format!("Vorhandene Zieldatei konnte nicht überschrieben werden: {e}"))?;
    }

    let tmp_json = std::env::temp_dir().join(format!(
      "dbsp_access_export_{}.json",
      std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0)
    ));
    let json_payload = serde_json::to_string(&tables)
      .map_err(|e| format!("Fehler beim Serialisieren der Tabellendaten: {e}"))?;
    fs::write(&tmp_json, json_payload)
      .map_err(|e| format!("Konnte temporäre Export-Datei nicht schreiben: {e}"))?;

    let escaped_out = target_path.replace('\'', "''");
    let escaped_json = tmp_json.to_string_lossy().replace('\'', "''");
    let fmt_lower = format.to_lowercase();
    let providers_expr = if fmt_lower == "mdb" {
      "@('Provider=Microsoft.Jet.OLEDB.4.0;Data Source=' + $outPath + ';', 'Provider=Microsoft.ACE.OLEDB.16.0;Data Source=' + $outPath + ';Jet OLEDB:Engine Type=5;', 'Provider=Microsoft.ACE.OLEDB.12.0;Data Source=' + $outPath + ';Jet OLEDB:Engine Type=5;')"
    } else {
      "@('Provider=Microsoft.ACE.OLEDB.16.0;Data Source=' + $outPath + ';', 'Provider=Microsoft.ACE.OLEDB.12.0;Data Source=' + $outPath + ';')"
    };

    let ps_script = format!(
      r#"
$ErrorActionPreference = 'Stop'
$outPath = '{escaped_out}'
$jsonPath = '{escaped_json}'
$tables = Get-Content -Raw -Encoding UTF8 -Path $jsonPath | ConvertFrom-Json
if ($tables -isnot [System.Array]) {{ $tables = @($tables) }}

$candidates = {providers_expr}
$usedCs = ''
$cat = $null
foreach ($cs in $candidates) {{
  try {{
    if (Test-Path $outPath) {{ Remove-Item -Force $outPath -ErrorAction SilentlyContinue }}
    $cat = New-Object -ComObject ADOX.Catalog
    $cat.Create($cs) | Out-Null
    [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($cat)
    $cat = $null
    $usedCs = $cs
    break
  }} catch {{
    if ($cat) {{
      try {{ [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($cat) }} catch {{}}
      $cat = $null
    }}
  }}
}}

if (-not $usedCs) {{
  throw "Kein passender Microsoft Access/ACE/Jet OLEDB-Treiber gefunden. Bitte Microsoft Access Database Engine (ACE) installieren oder als .db (SQLite) bzw. schema.sql exportieren."
}}

function Map-AccessType([string]$t, [bool]$isPk) {{
  $u = ($t + '').ToUpper()
  if ($u -match 'INT|SERIAL') {{ return 'INTEGER' }}
  if ($u -match 'REAL|FLOAT|DOUBLE|DEC|NUM|CURR') {{ return 'DOUBLE' }}
  if ($u -match 'BOOL|BIT') {{ return 'BIT' }}
  if ($u -match 'DATE|TIME') {{ return 'DATETIME' }}
  if ($u -match 'MEMO|LONGTEXT|CLOB|JSON|RICH') {{ return 'LONGTEXT' }}
  if ($isPk) {{ return 'TEXT(120)' }}
  return 'TEXT(255)'
}}

$conn = New-Object System.Data.OleDb.OleDbConnection($usedCs)
$conn.Open()
try {{
  foreach ($tbl in $tables) {{
    if (-not $tbl.fields -or $tbl.fields.Count -eq 0) {{ continue }}
    $tName = ($tbl.name -replace '\]', ']]')
    $colDefs = @()
    foreach ($f in $tbl.fields) {{
      $fName = ($f.name -replace '\]', ']]')
      $isPk = [bool]$f.isPrimaryKey
      $aType = Map-AccessType $f.type $isPk
      if ($isPk) {{
        $colDefs += "[$fName] $aType PRIMARY KEY"
      }} else {{
        $colDefs += "[$fName] $aType"
      }}
    }}
    $createSql = "CREATE TABLE [$tName] (" + ($colDefs -join ', ') + ")"
    $cmd = $conn.CreateCommand()
    $cmd.CommandText = $createSql
    [void]$cmd.ExecuteNonQuery()

    if ($tbl.data) {{
      $colNames = @()
      $phs = @()
      foreach ($f in $tbl.fields) {{
        $fName = ($f.name -replace '\]', ']]')
        $colNames += "[$fName]"
        $phs += '?'
      }}
      $insertSql = "INSERT INTO [$tName] (" + ($colNames -join ', ') + ") VALUES (" + ($phs -join ', ') + ")"
      foreach ($row in $tbl.data) {{
        $insCmd = $conn.CreateCommand()
        $insCmd.CommandText = $insertSql
        foreach ($f in $tbl.fields) {{
          $val = $row.($f.name)
          $fType = Map-AccessType $f.type ([bool]$f.isPrimaryKey)
          $strVal = if ($null -eq $val) {{ '' }} else {{ ([string]$val).Trim() }}

          if ($fType -eq 'INTEGER') {{
            $p = $insCmd.Parameters.Add('@p', [System.Data.OleDb.OleDbType]::Integer)
            $p.IsNullable = $true
            $parsedInt = 0
            $parsedDbl = 0.0
            if ($null -ne $val -and $strVal -ne '' -and [int]::TryParse($strVal, [ref]$parsedInt)) {{
              $p.Value = $parsedInt
            }} elseif ($null -ne $val -and $strVal -ne '' -and [double]::TryParse($strVal.Replace(',', '.'), [System.Globalization.NumberStyles]::Any, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$parsedDbl) -and -not [double]::IsNaN($parsedDbl) -and -not [double]::IsInfinity($parsedDbl) -and $parsedDbl -ge [int]::MinValue -and $parsedDbl -le [int]::MaxValue) {{
              $p.Value = [int][Math]::Round($parsedDbl)
            }} else {{
              $p.Value = [DBNull]::Value
            }}
          }} elseif ($fType -eq 'DOUBLE') {{
            $p = $insCmd.Parameters.Add('@p', [System.Data.OleDb.OleDbType]::Double)
            $p.IsNullable = $true
            $parsedDbl = 0.0
            $normDbl = $strVal.Replace(',', '.')
            if ($null -ne $val -and $normDbl -ne '' -and [double]::TryParse($normDbl, [System.Globalization.NumberStyles]::Any, [System.Globalization.CultureInfo]::InvariantCulture, [ref]$parsedDbl) -and -not [double]::IsNaN($parsedDbl) -and -not [double]::IsInfinity($parsedDbl)) {{
              $p.Value = $parsedDbl
            }} else {{
              $p.Value = [DBNull]::Value
            }}
          }} elseif ($fType -eq 'BIT') {{
            $p = $insCmd.Parameters.Add('@p', [System.Data.OleDb.OleDbType]::Boolean)
            $p.IsNullable = $true
            if ($val -is [bool]) {{
              $p.Value = [bool]$val
            }} else {{
              $isTrue = ($strVal -eq '1' -or $strVal -ieq 'true' -or $strVal -ieq 'ja' -or $strVal -ieq 'yes')
              $p.Value = $isTrue
            }}
          }} elseif ($fType -eq 'DATETIME') {{
            $p = $insCmd.Parameters.Add('@p', [System.Data.OleDb.OleDbType]::Date)
            $p.IsNullable = $true
            $parsedDt = [datetime]::MinValue
            $okDt = $false
            if ($val -is [datetime]) {{
              $parsedDt = [datetime]$val
              $okDt = $true
            }} elseif ($null -ne $val -and $strVal -ne '') {{
              $okDt = [datetime]::TryParse($strVal, [System.Globalization.CultureInfo]::InvariantCulture, [System.Globalization.DateTimeStyles]::RoundtripKind, [ref]$parsedDt)
              if (-not $okDt) {{
                $okDt = [datetime]::TryParse($strVal, [ref]$parsedDt)
              }}
            }}
            if ($okDt -and $parsedDt.Year -ge 100 -and $parsedDt.Year -le 9999) {{
              $p.Value = New-Object DateTime($parsedDt.Year, $parsedDt.Month, $parsedDt.Day, $parsedDt.Hour, $parsedDt.Minute, $parsedDt.Second)
            }} else {{
              $p.Value = [DBNull]::Value
            }}
          }} elseif ($fType -eq 'LONGTEXT') {{
            $p = $insCmd.Parameters.Add('@p', [System.Data.OleDb.OleDbType]::LongVarWChar)
            $p.IsNullable = $true
            if ($null -eq $val) {{
              $p.Size = 1
              $p.Value = [DBNull]::Value
            }} else {{
              $s = if ($val -is [System.Array] -or $val -is [pscustomobject]) {{ ($val | ConvertTo-Json -Compress -Depth 5) }} else {{ [string]$val }}
              $p.Size = [Math]::Max(1, $s.Length)
              $p.Value = $s
            }}
          }} else {{
            $maxLen = if ($fType -eq 'TEXT(120)') {{ 120 }} else {{ 255 }}
            $p = $insCmd.Parameters.Add('@p', [System.Data.OleDb.OleDbType]::VarWChar, $maxLen)
            $p.IsNullable = $true
            if ($null -eq $val) {{
              $p.Value = [DBNull]::Value
            }} else {{
              $s = if ($val -is [System.Array] -or $val -is [pscustomobject]) {{ ($val | ConvertTo-Json -Compress -Depth 5) }} else {{ [string]$val }}
              $p.Value = if ($s.Length -gt $maxLen) {{ $s.Substring(0, $maxLen) }} else {{ $s }}
            }}
          }}
        }}
        try {{
          [void]$insCmd.ExecuteNonQuery()
        }} catch {{
          throw "Access-Export Fehler in Tabelle '$($tbl.name)': $($_.Exception.Message)"
        }}
      }}
    }}
  }}
}} finally {{
  $conn.Close()
}}
Write-Output $outPath
"#
    );

    let output = Command::new("powershell")
      .args(["-NoProfile", "-NonInteractive", "-Command", &ps_script])
      .output();

    let _ = fs::remove_file(&tmp_json);

    let output = output.map_err(|e| format!("PowerShell-OLEDB-Export fehlgeschlagen: {e}"))?;
    if !output.status.success() {
      let err = String::from_utf8_lossy(&output.stderr).trim().to_string();
      return Err(if err.is_empty() {
        "Unbekannter OLEDB-Exportfehler".to_string()
      } else {
        err
      });
    }

    Ok(target_path)
  }
}
