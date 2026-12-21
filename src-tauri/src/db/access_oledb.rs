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
$pkSchema = $null
try {{ $pkSchema = $conn.GetOleDbSchemaTable([System.Data.OleDb.OleDbSchemaGuid]::Primary_Keys, $null) }} catch {{}}
$fkSchema = $null
try {{ $fkSchema = $conn.GetOleDbSchemaTable([System.Data.OleDb.OleDbSchemaGuid]::Foreign_Keys, $null) }} catch {{}}
$viewSchema = $null
try {{ $viewSchema = $conn.GetOleDbSchemaTable([System.Data.OleDb.OleDbSchemaGuid]::Views, $null) }} catch {{}}
$procSchema = $null
try {{ $procSchema = $conn.GetOleDbSchemaTable([System.Data.OleDb.OleDbSchemaGuid]::Procedures, $null) }} catch {{}}

$pkMap = @{{}}
if ($pkSchema) {{
  foreach ($pkRow in $pkSchema.Rows) {{
    $tblN = "$($pkRow['TABLE_NAME'])"
    $colN = "$($pkRow['COLUMN_NAME'])"
    if ($tblN -and $colN -and -not $pkMap.ContainsKey($tblN)) {{
      $pkMap[$tblN] = $colN
    }}
  }}
}}

$tables = @()
foreach ($row in $schemaTables.Rows) {{
  $tType = "$($row['TABLE_TYPE'])"
  if ($tType -eq 'TABLE' -or $tType -eq 'SYSTEM TABLE') {{
    $tName = "$($row['TABLE_NAME'])"
    $isSys = ($tType -eq 'SYSTEM TABLE') -or $tName.StartsWith('MSys') -or $tName.StartsWith('~')
    if ($isSys) {{ continue }}
    try {{
      $cmd = $conn.CreateCommand()
      $cmd.CommandText = "SELECT TOP 500 * FROM [$tName]"
      $da = New-Object System.Data.OleDb.OleDbDataAdapter($cmd)
      $dt = New-Object System.Data.DataTable
      [void]$da.Fill($dt)
      $cols = @()
      $pkCol = if ($pkMap.ContainsKey($tName)) {{ $pkMap[$tName] }} else {{ $null }}
      foreach ($col in $dt.Columns) {{
        $isPk = ($pkCol -and $col.ColumnName -eq $pkCol)
        $cols += @{{
          name = $col.ColumnName
          dataType = $col.DataType.Name
          isPrimaryKey = [bool]$isPk
        }}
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
        isSystem = $false
        primaryKey = $pkCol
        columns = $cols
        rowCount = $rowsList.Count
        rows = $rowsList
      }}
    }} catch {{}}
  }}
}}

$relationships = @()
if ($fkSchema) {{
  foreach ($fk in $fkSchema.Rows) {{
    $fromT = "$($fk['PK_TABLE_NAME'])"
    $fromC = "$($fk['PK_COLUMN_NAME'])"
    $toT = "$($fk['FK_TABLE_NAME'])"
    $toC = "$($fk['FK_COLUMN_NAME'])"
    $fkName = "$($fk['FK_NAME'])"
    $delRule = "$($fk['DELETE_RULE'])"
    $updRule = "$($fk['UPDATE_RULE'])"
    if ($fromT -and $toT -and $fromC -and $toC -and $fromT -ne $toT) {{
      $relationships += @{{
        name = if ($fkName) {{ $fkName }} else {{ "rel_$($fromT)_$($toT)" }}
        fromTable = $fromT
        fromColumn = $fromC
        toTable = $toT
        toColumn = $toC
        cascadeDelete = ($delRule -eq 'CASCADE')
        cascadeUpdate = ($updRule -eq 'CASCADE')
      }}
    }}
  }}
}}

$queries = @()
$seenQueryNames = @{{}}
$firstUserTable = if ($tables.Count -gt 0) {{ $tables[0].name }} else {{ 'Table' }}
if ($viewSchema) {{
  foreach ($v in $viewSchema.Rows) {{
    $qName = "$($v['TABLE_NAME'])"
    $qSql = "$($v['VIEW_DEFINITION'])"
    if ($qName -and -not $qName.StartsWith('~') -and -not $qName.StartsWith('MSys') -and -not $seenQueryNames.ContainsKey($qName)) {{
      $seenQueryNames[$qName] = $true
      $queries += @{{
        id = "qry_$($qName -replace '[^a-zA-Z0-9]', '_')"
        name = $qName
        sql = if ($qSql.Trim()) {{ $qSql.Trim() }} else {{ "SELECT * FROM [$firstUserTable]" }}
      }}
    }}
  }}
}}
if ($procSchema) {{
  foreach ($p in $procSchema.Rows) {{
    $qName = "$($p['PROCEDURE_NAME'])"
    $qSql = "$($p['PROCEDURE_DEFINITION'])"
    if ($qName -and -not $qName.StartsWith('~') -and -not $qName.StartsWith('MSys') -and -not $seenQueryNames.ContainsKey($qName)) {{
      $seenQueryNames[$qName] = $true
      $queries += @{{
        id = "qry_$($qName -replace '[^a-zA-Z0-9]', '_')"
        name = $qName
        sql = if ($qSql.Trim()) {{ $qSql.Trim() }} else {{ "SELECT * FROM [$firstUserTable]" }}
      }}
    }}
  }}
}}

$forms = @()
$reports = @()
$seenForms = @{{}}
$seenReports = @{{}}

# Optional: MSysObjects abfragen (falls Lesezugriff erlaubt)
try {{
  $sysCmd = $conn.CreateCommand()
  $sysCmd.CommandText = "SELECT Name, Type FROM MSysObjects WHERE Type IN (5, -32768, -32764)"
  $sysReader = $sysCmd.ExecuteReader()
  while ($sysReader.Read()) {{
    $objName = "$($sysReader['Name'])"
    $objType = [int]$sysReader['Type']
    if (-not $objName -or $objName.StartsWith('~') -or $objName.StartsWith('MSys') -or $objName.StartsWith('f_')) {{ continue }}
    if ($objType -eq 5 -and -not $seenQueryNames.ContainsKey($objName)) {{
      $seenQueryNames[$objName] = $true
      $queries += @{{
        id = "qry_$($objName -replace '[^a-zA-Z0-9]', '_')"
        name = $objName
        sql = "SELECT * FROM [$firstUserTable]"
      }}
    }} elseif ($objType -eq -32768 -and -not $seenForms.ContainsKey($objName)) {{
      $seenForms[$objName] = $true
      $forms += @{{
        id = "frm_$($objName -replace '[^a-zA-Z0-9]', '_')"
        name = $objName
        sourceTable = $firstUserTable
      }}
    }} elseif ($objType -eq -32764 -and -not $seenReports.ContainsKey($objName)) {{
      $seenReports[$objName] = $true
      $reports += @{{
        id = "rpt_$($objName -replace '[^a-zA-Z0-9]', '_')"
        name = $objName
        sourceTable = $firstUserTable
      }}
    }}
  }}
  $sysReader.Close()
}} catch {{}}

$conn.Close()

# Optional Fallback fuer Formulare & Berichte via Access.Application COM (nur wenn MSysObjects gesperrt & Access installiert)
if ($forms.Count -eq 0 -and $reports.Count -eq 0) {{
  try {{
    $accApp = New-Object -ComObject Access.Application
    $accApp.Visible = $false
    $accApp.OpenCurrentDatabase($path, $false)
    foreach ($frm in $accApp.CurrentProject.AllForms) {{
      $fn = "$($frm.Name)"
      if ($fn -and -not $seenForms.ContainsKey($fn)) {{
        $seenForms[$fn] = $true
        $forms += @{{
          id = "frm_$($fn -replace '[^a-zA-Z0-9]', '_')"
          name = $fn
          sourceTable = $firstUserTable
        }}
      }}
    }}
    foreach ($rpt in $accApp.CurrentProject.AllReports) {{
      $rn = "$($rpt.Name)"
      if ($rn -and -not $seenReports.ContainsKey($rn)) {{
        $seenReports[$rn] = $true
        $reports += @{{
          id = "rpt_$($rn -replace '[^a-zA-Z0-9]', '_')"
          name = $rn
          sourceTable = $firstUserTable
        }}
      }}
    }}
    $accApp.CloseCurrentDatabase()
    $accApp.Quit()
  }} catch {{}}
}}

@{{
  provider = $usedProvider
  tableCount = $tables.Count
  relationshipCount = $relationships.Count
  queryCount = $queries.Count
  formCount = $forms.Count
  reportCount = $reports.Count
  tables = $tables
  relationships = $relationships
  queries = $queries
  forms = $forms
  reports = $reports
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
