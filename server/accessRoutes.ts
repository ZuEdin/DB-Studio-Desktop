import { Router } from "express";
import MDBReader from "mdb-reader";
import { requireAuth } from "./security";

export const accessRouter = Router();

function mapMdbType(type: string): string {
  switch (type) {
    case "boolean":
      return "BOOLEAN";
    case "byte":
    case "integer":
    case "long":
      return "INTEGER";
    case "currency":
      return "DECIMAL";
    case "float":
    case "double":
    case "numeric":
      return "FLOAT";
    case "datetime":
    case "datetimextended":
      return "DATETIME";
    case "memo":
    case "ole":
    case "binary":
      return "TEXT";
    case "complex":
      return "JSON";
    case "bigint":
      return "BIGINT";
    default:
      return "VARCHAR";
  }
}

function getAccessTypeName(type: string, isAutoNumber: boolean): string {
  if (isAutoNumber) return "Long Integer (AutoWert)";
  switch (type) {
    case "boolean":
      return "Boolean (Ja/Nein)";
    case "byte":
      return "Byte (0-255)";
    case "integer":
      return "Integer (16-bit)";
    case "long":
      return "Long Integer (32-bit)";
    case "currency":
      return "Currency (Währung)";
    case "float":
      return "Single (Fließkomma 4B)";
    case "double":
      return "Double (Fließkomma 8B)";
    case "datetime":
      return "Date/Time (Datum/Uhrzeit)";
    case "text":
      return "Text (Kurzer Text)";
    case "memo":
      return "Memo (Langer Text / RTF)";
    case "ole":
      return "OLE Object (Bild / Dokument)";
    case "binary":
      return "Binary (Binärdaten)";
    case "complex":
      return "Complex (Multivalue)";
    case "repid":
      return "GUID / Replication ID";
    case "numeric":
      return "Decimal";
    case "bigint":
      return "BigInt (64-bit)";
    default:
      return type.toUpperCase();
  }
}

function detectFormat(bytes: Uint8Array) {
  if (bytes.length < 0x20) {
    return {
      formatVersion: "UNKNOWN",
      formatName: "Microsoft Access MDB/ACCDB",
      pageSize: 2048,
    };
  }
  const jetByte = bytes[0x14];
  if (jetByte === 0x00) {
    return {
      formatVersion: "JET_3",
      formatName: "Microsoft Access 97 (Jet 3.5, 2048B Pages)",
      pageSize: 2048,
    };
  }
  if (jetByte === 0x01) {
    return {
      formatVersion: "JET_4",
      formatName: "Microsoft Access 2000-2003 (Jet 4.0, 2048B Pages)",
      pageSize: 2048,
    };
  }
  if (jetByte === 0x02) {
    return {
      formatVersion: "ACE_12",
      formatName: "Microsoft Access 2007 (ACE 12.0, 4096B Pages)",
      pageSize: 4096,
    };
  }
  if (jetByte === 0x03) {
    return {
      formatVersion: "ACE_14",
      formatName: "Microsoft Access 2010 (ACE 14.0, 4096B Pages)",
      pageSize: 4096,
    };
  }
  return {
    formatVersion: "ACE_16",
    formatName: "Microsoft Access 2016-2021 / Office 365 (ACE 16.0, 4096B Pages)",
    pageSize: 4096,
  };
}

accessRouter.get("/capabilities", requireAuth, (_req, res) => {
  res.json({
    platform: process.platform,
    arch: process.arch,
    nodeEngine: "mdb-reader",
    wasmSqliteAvailable: true,
    windowsOledbSupported: process.platform === "win32",
    supportedExtensions: [".mdb", ".accdb"],
  });
});

accessRouter.post("/inspect", requireAuth, (req, res) => {
  const { fileName, base64Data, password } = req.body || {};
  const cleanName = String(fileName || "database.mdb");
  const lower = cleanName.toLowerCase();

  if (lower.endsWith(".ldb") || lower.endsWith(".laccdb")) {
    res.status(409).json({
      error: `'${cleanName}' ist eine Access-Sperrdatei (.ldb/.laccdb), keine Datenbankdatei.`,
      isLockFile: true,
    });
    return;
  }

  if (typeof base64Data !== "string" || !base64Data.trim()) {
    res.status(400).json({ error: "base64Data ist erforderlich." });
    return;
  }

  let nodeBuffer: Buffer;
  try {
    nodeBuffer = Buffer.from(base64Data, "base64");
  } catch {
    res.status(400).json({ error: "Ungültige Base64-Daten." });
    return;
  }

  if (nodeBuffer.length === 0 || nodeBuffer.length > 45 * 1024 * 1024) {
    res.status(413).json({ error: "Access-Datei ist leer oder überschreitet 45 MB Server-Limit." });
    return;
  }

  try {
    const reader = new MDBReader(nodeBuffer, {
      password: typeof password === "string" && password ? password : undefined,
    });
    const fmt = detectFormat(new Uint8Array(nodeBuffer));
    const allNames = reader.getTableNames({
      normalTables: true,
      systemTables: true,
      linkedTables: true,
    });

    const tables: any[] = [];
    for (const tableName of allNames) {
      const isSystem =
        tableName.startsWith("MSys") ||
        tableName.startsWith("~") ||
        tableName.startsWith("f_");
      try {
        const tbl = reader.getTable(tableName);
        const rawCols = tbl.getColumns();
        let primaryKey: string | undefined;
        const columns = rawCols.map((col) => {
          const isAuto = Boolean(col.autoLong || col.autoUUID);
          if (isAuto && !primaryKey) primaryKey = col.name;
          return {
            name: col.name,
            accessType: getAccessTypeName(col.type, isAuto),
            mappedType: mapMdbType(col.type),
            size: col.size || undefined,
            isPrimaryKey: isAuto,
            isNullable: col.nullable !== false,
            isAutoNumber: isAuto,
            isOleObject: col.type === "ole" || col.type === "binary",
            isMemoRtf: col.type === "memo",
          };
        });

        let rawRows: any[] = [];
        try {
          rawRows = tbl.getData();
        } catch {
          rawRows = [];
        }

        const rows = rawRows.slice(0, 5000).map((r) => {
          const out: Record<string, any> = {};
          for (const col of columns) {
            const val = r[col.name];
            if (val === undefined || val === null) {
              out[col.name] = null;
            } else if (val instanceof Date) {
              out[col.name] = val.toISOString().split("T")[0];
            } else if (typeof val === "bigint") {
              out[col.name] = Number(val);
            } else if (Buffer.isBuffer(val) || val instanceof Uint8Array) {
              const b = Buffer.isBuffer(val) ? val : Buffer.from(val);
              out[col.name] = col.isOleObject
                ? `[Binary OLE ${b.length} Bytes]`
                : `[Binary BLOB ${b.length} Bytes]`;
            } else {
              out[col.name] = val;
            }
          }
          return out;
        });

        tables.push({
          name: tableName,
          isSystem,
          rowCount: tbl.rowCount ?? rows.length,
          columns,
          rows,
          primaryKey,
        });
      } catch {
        // Skip unreadable internal tables cleanly
      }
    }

    const relationships: any[] = [];
    if (allNames.includes("MSysRelationships")) {
      try {
        const relRows = reader.getTable("MSysRelationships").getData();
        for (const r of relRows) {
          const fromTable = String(r.szReferencedObject || r.szObject || "");
          const toTable = String(r.szObject || "");
          const fromColumn = String(r.szReferencedColumn || r.szColumn || "");
          const toColumn = String(r.szColumn || "");
          if (fromTable && toTable && fromTable !== toTable && fromColumn && toColumn) {
            relationships.push({
              name: String(r.szRelationship || `rel_${fromTable}_${toTable}`),
              fromTable,
              fromColumn,
              toTable,
              toColumn,
              cascadeDelete: Boolean(Number(r.grbit || 0) & 0x00000100),
              cascadeUpdate: Boolean(Number(r.grbit || 0) & 0x00000200),
            });
          }
        }
      } catch {
        // Optional metadata
      }
    }

    tables.sort((a, b) => {
      if (a.isSystem && !b.isSystem) return 1;
      if (!a.isSystem && b.isSystem) return -1;
      return a.name.localeCompare(b.name);
    });

    res.json({
      engine: `node-mdb-reader (${process.platform})`,
      metadata: {
        fileName: cleanName,
        fileSize: nodeBuffer.length,
        formatVersion: fmt.formatVersion,
        formatName: fmt.formatName,
        pageSize: fmt.pageSize,
        tableCount: tables.filter((t) => !t.isSystem).length,
        relationshipCount: relationships.length,
        queryCount: 0,
        formCount: 0,
        reportCount: 0,
        tables,
        relationships,
        queries: [],
        forms: [],
        reports: [],
      },
    });
  } catch (err: any) {
    res.status(400).json({
      error: `Node mdb-reader konnte Datei nicht lesen: ${err?.message || String(err)}`,
    });
  }
});
