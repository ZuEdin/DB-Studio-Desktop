use super::pool::OnlineColumnMeta;
use crate::db::connections::DbConnectionProfile;
use serde_json::{json, Map, Value};
use std::collections::BTreeMap;
use tiberius::{AuthMethod, Client, Config, EncryptionLevel};
use tokio::net::TcpStream;
use tokio_util::compat::TokioAsyncWriteCompatExt;

async fn connect_mssql(
  profile: &DbConnectionProfile,
  host: &str,
  port: u16,
) -> Result<Client<tokio_util::compat::Compat<TcpStream>>, String> {
  let mut cfg = Config::new();
  cfg.host(host);
  cfg.port(port);
  cfg.database(profile.database.trim());
  cfg.authentication(AuthMethod::sql_server(profile.username.trim(), &profile.password));
  if profile.ssl_mode == "require" {
    cfg.encryption(EncryptionLevel::Required);
    cfg.trust_cert();
  } else {
    cfg.encryption(EncryptionLevel::NotSupported);
  }

  let tcp = TcpStream::connect(cfg.get_addr())
    .await
    .map_err(|e| format!("MS SQL TCP-Verbindung fehlgeschlagen: {e}"))?;
  tcp.set_nodelay(true).ok();

  Client::connect(cfg, tcp.compat_write())
    .await
    .map_err(|e| format!("MS SQL Login/Handshake fehlgeschlagen: {e}"))
}

fn tiberius_val_to_json(col_data: &tiberius::ColumnData<'_>) -> Value {
  use tiberius::ColumnData;
  match col_data {
    ColumnData::U8(Some(v)) => json!(v),
    ColumnData::I16(Some(v)) => json!(v),
    ColumnData::I32(Some(v)) => json!(v),
    ColumnData::I64(Some(v)) => json!(v),
    ColumnData::F32(Some(v)) => json!(v),
    ColumnData::F64(Some(v)) => json!(v),
    ColumnData::Bit(Some(v)) => Value::Bool(*v),
    ColumnData::String(Some(s)) => Value::String(s.to_string()),
    ColumnData::Guid(Some(g)) => Value::String(g.to_string()),
    _ => Value::Null,
  }
}

pub(super) async fn test_connection(
  profile: &DbConnectionProfile,
  host: &str,
  port: u16,
) -> Result<String, String> {
  let mut client = connect_mssql(profile, host, port).await?;
  let stream = client
    .simple_query("SELECT @@VERSION AS ver")
    .await
    .map_err(|e| format!("MS SQL Abfrage fehlgeschlagen: {e}"))?;
  let row = stream
    .into_row()
    .await
    .map_err(|e| format!("MS SQL Ergebnis-Fehler: {e}"))?;
  Ok(
    row
      .and_then(|r| r.get::<&str, _>(0).map(|s| s.lines().next().unwrap_or(s).to_string()))
      .unwrap_or_else(|| "Microsoft SQL Server".to_string()),
  )
}

pub(super) async fn inspect_schema(
  profile: &DbConnectionProfile,
  host: &str,
  port: u16,
  tables_map: &mut BTreeMap<String, Vec<OnlineColumnMeta>>,
) -> Result<(), String> {
  let mut client = connect_mssql(profile, host, port).await?;
  let stream = client
    .simple_query(
      "SELECT c.TABLE_NAME, c.COLUMN_NAME, c.DATA_TYPE, c.IS_NULLABLE
       FROM INFORMATION_SCHEMA.COLUMNS c
       JOIN INFORMATION_SCHEMA.TABLES t
         ON c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME
       WHERE t.TABLE_TYPE = 'BASE TABLE'
       ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION",
    )
    .await
    .map_err(|e| format!("MS SQL Schema-Abfrage fehlgeschlagen: {e}"))?;
  let rows = stream
    .into_first_result()
    .await
    .map_err(|e| format!("MS SQL Ergebnis-Fehler: {e}"))?;
  for r in rows {
    let tname = r.get::<&str, _>(0).unwrap_or_default().to_string();
    let cname = r.get::<&str, _>(1).unwrap_or_default().to_string();
    let dtype = r.get::<&str, _>(2).unwrap_or("VARCHAR").to_uppercase();
    let nullable = r.get::<&str, _>(3).unwrap_or("YES");
    tables_map.entry(tname).or_default().push(OnlineColumnMeta {
      name: cname,
      col_type: dtype,
      is_primary_key: false,
      allow_null: nullable.eq_ignore_ascii_case("YES"),
    });
  }
  Ok(())
}

pub(super) async fn execute_query(
  profile: &DbConnectionProfile,
  host: &str,
  port: u16,
  sql: &str,
  is_read_only_query: bool,
) -> Result<(Vec<String>, Vec<Value>, u64), String> {
  let mut client = connect_mssql(profile, host, port).await?;
  let mut columns = Vec::new();
  let mut json_rows = Vec::new();
  let mut rows_affected = 0u64;

  if is_read_only_query {
    let stream = client
      .simple_query(sql)
      .await
      .map_err(|e| format!("MS SQL Query-Fehler: {e}"))?;
    let rows = stream
      .into_first_result()
      .await
      .map_err(|e| format!("MS SQL Ergebnis-Fehler: {e}"))?;
    for r in rows {
      let row_cols: Vec<String> = r.columns().iter().map(|c| c.name().to_string()).collect();
      if columns.is_empty() {
        columns = row_cols.clone();
      }
      let mut map = Map::new();
      for (name, col_data) in row_cols.into_iter().zip(r.into_iter()) {
        map.insert(name, tiberius_val_to_json(&col_data));
      }
      json_rows.push(Value::Object(map));
    }
  } else {
    let res = client
      .execute(sql, &[])
      .await
      .map_err(|e| format!("MS SQL Execute-Fehler: {e}"))?;
    rows_affected = res.total();
  }

  Ok((columns, json_rows, rows_affected))
}
