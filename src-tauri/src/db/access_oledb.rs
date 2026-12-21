use std::path::Path;
use std::process::Command;
use serde_json::Value;

#[tauri::command]
pub fn access_inspect_native_oledb(
  file_path: String,
  password: Option<String>,
) -> Result<Value, String> {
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
    let escaped_path = file_path.replace('\'', "''");
    let pw_part = match password.filter(|p| !p.is_empty()) {
      Some(p) => format!("Jet OLEDB:Database Password={};", p.replace('\'', "''")),
      None => String::new(),
    };

    let ps_script = format!(
      r#"
$ErrorActionPreference = 'Stop'
$path = '{escaped_path}'
$providers = @('Microsoft.ACE.OLEDB.16.0', 'Microsoft.ACE.OLEDB.12.0', 'Microsoft.Jet.OLEDB.4.0')
$conn = $null
$usedProvider = ''
foreach ($prov in $providers) {{
  try {{
    $cs = "Provider=$prov;Data Source=$path;{pw_part}"
    $c = New-Object System.Data.OleDb.OleDbConnection($cs)
    $c.Open()
    $conn = $c
    $usedProvider = $prov
    break
  }} catch {{}}
}}
if (-not $conn) {{
  throw "Kein passender Microsoft ACE/Jet OLEDB-Treiber gefunden oder Passwort ungültig."
}}
$schemaTables = $conn.GetOleDbSchemaTable([System.Data.OleDb.OleDbSchemaGuid]::Tables, $null)
$tables = @()
foreach ($row in $schemaTables.Rows) {{
  if ($row['TABLE_TYPE'] -eq 'TABLE') {{
    $tName = $row['TABLE_NAME']
    $cmd = $conn.CreateCommand()
    $cmd.CommandText = "SELECT TOP 500 * FROM [$tName]"
    $da = New-Object System.Data.OleDb.OleDbDataAdapter($cmd)
    $dt = New-Object System.Data.DataTable
    [void]$da.Fill($dt)
    $cols = @()
    foreach ($col in $dt.Columns) {{
      $cols += @{{ name = $col.ColumnName; dataType = $col.DataType.Name }}
    }}
    $rowsList = @()
    foreach ($r in $dt.Rows) {{
      $obj = @{{}}
      foreach ($col in $dt.Columns) {{
        $val = $r[$col.ColumnName]
        if ($val -is [DBNull]) {{ $obj[$col.ColumnName] = $null }} else {{ $obj[$col.ColumnName] = "$val" }}
      }}
      $rowsList += $obj
    }}
    $tables += @{{
      name = $tName
      columns = $cols
      rowCount = $rowsList.Count
      rows = $rowsList
    }}
  }}
}}
$conn.Close()
@{{
  provider = $usedProvider
  tableCount = $tables.Count
  tables = $tables
}} | ConvertTo-Json -Depth 6 -Compress
"#
    );

    let output = Command::new("powershell")
      .args(["-NoProfile", "-NonInteractive", "-Command", &ps_script])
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

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    serde_json::from_str::<Value>(&stdout)
      .map_err(|e| format!("Fehler beim Parsen der OLEDB-Ausgabe: {e}"))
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
