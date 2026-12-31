# Plugin-Freigaben für Desktop-Builds

Der Rust-Kern bindet `src/plugin-trust.json` beim Kompilieren ein. Die ausgelieferte leere Liste sperrt alle externen Plugins. Ein lokal erzeugter Schlüssel erhält keine Freigabe. Bereits installierte, ungeprüfte Dateien bleiben auf dem Datenträger und werden beim Auflisten ausgelassen.

## Herausgeber freigeben

1. Den öffentlichen Ed25519-Schlüssel über einen unabhängigen Kanal beim Herausgeber bestätigen. Den privaten Schlüssel außerhalb des Repositories aufbewahren.
2. Für die geprüfte Plugin-ID einen Eintrag anlegen. Den Platzhalter durch den öffentlichen Schlüssel als 64 Hexzeichen ersetzen. Nur geprüfte Rechte aufnehmen.
3. Änderungen prüfen, die Anwendung neu bauen und verteilen. Zum Widerruf den Eintrag entfernen und einen neuen Build verteilen. Ältere Builds behalten ihre bisherige Liste.

```json
[
  {
    "id": "demo",
    "publicKey": "<64 Hexzeichen>",
    "permissions": ["allowProjectRead"],
    "commands": []
  }
]
```

## Prüfung im Rust-Kern

Beim Speichern, Auflisten und vor dem CLI-Start prüft Rust die Signatur und die Freigabe für ID, Schlüssel und alle auf `true` gesetzten Rechte. Die Signatur umfasst auch `enabled` und `permissions`. Änderungen daran erfordern eine neue Signatur. Ausgenommen sind `signature`, `ed25519Signature`, `publicKey` und `installedAt`. Das Signaturformat ist in `canonical_manifest_bytes` definiert.

CLI-Aufrufe erfordern zusätzlich ein aktiviertes Plugin, `allowCliExecution` in Manifest und Freigabe sowie einen Eintrag in `commands` mit absolutem lokalem `program` und exakter Argumentliste `args`. Nur Programme in administrativ geschützten Verzeichnissen freigeben. Die Liste prüft den Pfad und die Argumente, keinen Hash der ausführbaren Datei.

Diese Prüfung betrifft die nativen Plugin-Befehle. JavaScript im Hauptfenster erhält dadurch keine eigene Prozessisolierung.
