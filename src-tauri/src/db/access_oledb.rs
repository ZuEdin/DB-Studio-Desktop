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
