use super::server::AxumAppContext;
use axum::{
  extract::{
    ws::{Message as WsMessage, WebSocket, WebSocketUpgrade},
    Query as AxumQuery, State as AxumState,
  },
  response::IntoResponse,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use tokio::sync::broadcast;

pub(super) struct CollabRoom {
  pub tx: broadcast::Sender<String>,
  pub locks: HashMap<String, String>, // objectId -> userName
}

#[derive(Deserialize)]
pub(super) struct CollabQuery {
  #[serde(rename = "projectId")]
  project_id: Option<String>,
  #[serde(rename = "userName")]
  user_name: Option<String>,
}

pub(super) async fn api_collab_ws(
  ws: WebSocketUpgrade,
  AxumState(ctx): AxumState<AxumAppContext>,
  AxumQuery(query): AxumQuery<CollabQuery>,
) -> impl IntoResponse {
  let room_id = query
    .project_id
    .filter(|s| !s.trim().is_empty())
    .unwrap_or_else(|| ctx.project_id.clone());
  let user_name = query
    .user_name
    .filter(|s| !s.trim().is_empty())
    .unwrap_or_else(|| "Gast".to_string());

  ws.on_upgrade(move |socket| handle_collab_socket(socket, ctx, room_id, user_name))
}

async fn handle_collab_socket(
  mut socket: WebSocket,
  ctx: AxumAppContext,
  room_id: String,
  user_name: String,
) {
  let (tx, mut rx) = {
    let mut rooms = ctx.rooms.lock().unwrap_or_else(|e| e.into_inner());
    let entry = rooms.entry(room_id.clone()).or_insert_with(|| {
      let (tx, _) = broadcast::channel(128);
      CollabRoom {
        tx,
        locks: HashMap::new(),
      }
    });
    (entry.tx.clone(), entry.tx.subscribe())
  };

  let join_msg = json!({
    "type": "peer_joined",
    "projectId": room_id,
    "userName": user_name
  })
  .to_string();
  let _ = tx.send(join_msg);

  loop {
    tokio::select! {
      msg = socket.recv() => {
        let Some(Ok(WsMessage::Text(text))) = msg else {
          break;
        };
        if let Ok(parsed) = serde_json::from_str::<Value>(&text) {
          let mtype = parsed.get("type").and_then(|v| v.as_str()).unwrap_or("");
          if mtype == "lock_acquire" {
            if let Some(obj_id) = parsed.get("objectId").and_then(|v| v.as_str()) {
              let mut rooms = ctx.rooms.lock().unwrap_or_else(|e| e.into_inner());
              if let Some(room) = rooms.get_mut(&room_id) {
                room.locks.entry(obj_id.to_string()).or_insert_with(|| user_name.clone());
              }
            }
          } else if mtype == "lock_release" {
            if let Some(obj_id) = parsed.get("objectId").and_then(|v| v.as_str()) {
              let mut rooms = ctx.rooms.lock().unwrap_or_else(|e| e.into_inner());
              if let Some(room) = rooms.get_mut(&room_id) {
                if room.locks.get(obj_id) == Some(&user_name) {
                  room.locks.remove(obj_id);
                }
              }
            }
          }
        }
        let _ = tx.send(text.to_string());
      }
      bcast = rx.recv() => {
        if let Ok(out) = bcast {
          if socket.send(WsMessage::Text(out.into())).await.is_err() {
            break;
          }
        }
      }
    }
  }

  let released = {
    let mut rooms = ctx.rooms.lock().unwrap_or_else(|e| e.into_inner());
    release_user_locks(&mut rooms, &room_id, &user_name)
  };
  for obj_id in released {
    let unlock_msg = json!({
      "type": "lock_release",
      "projectId": room_id,
      "objectId": obj_id,
      "userName": user_name,
      "reason": "disconnect"
    })
    .to_string();
    let _ = tx.send(unlock_msg);
  }

  let leave_msg = json!({
    "type": "peer_left",
    "projectId": room_id,
    "userName": user_name
  })
  .to_string();
  let _ = tx.send(leave_msg);
}

fn release_user_locks(
  rooms: &mut HashMap<String, CollabRoom>,
  room_id: &str,
  user_name: &str,
) -> Vec<String> {
  let Some(room) = rooms.get_mut(room_id) else {
    return Vec::new();
  };
  let owned: Vec<String> = room
    .locks
    .iter()
    .filter(|(_, owner)| owner.as_str() == user_name)
    .map(|(obj_id, _)| obj_id.clone())
    .collect();
  for obj_id in &owned {
    room.locks.remove(obj_id);
  }
  owned
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn disconnect_releases_all_orphaned_locks_owned_by_disconnected_user_only() {
    let (tx, _) = broadcast::channel(8);
    let mut locks = HashMap::new();
    locks.insert("table_orders".to_string(), "alice".to_string());
    locks.insert("table_invoices".to_string(), "alice".to_string());
    locks.insert("table_customers".to_string(), "bob".to_string());

    let mut rooms = HashMap::new();
    rooms.insert("proj1".to_string(), CollabRoom { tx, locks });

    let mut released = release_user_locks(&mut rooms, "proj1", "alice");
    released.sort();
    assert_eq!(released, vec!["table_invoices", "table_orders"]);

    let remaining = &rooms.get("proj1").unwrap().locks;
    assert_eq!(remaining.len(), 1);
    assert_eq!(remaining.get("table_customers").map(String::as_str), Some("bob"));
  }
}
