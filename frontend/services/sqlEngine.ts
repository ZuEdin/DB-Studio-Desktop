import { isBinary, isInteger, exact } from '../config/sqlTypes';

import { Table } from '../types/index';
import initSqlJs from 'sql.js';
import { isTauriRuntime } from './tauriIpc';
import { executeProjectSqlNative } from './nativeDbService';

// Declare global types for Electron & Tauri environments
declare var window: any;

let db: any = null;
let SQL: any = null;
let activeDriver: 'wasm' | 'tauri' | 'electron' = 'wasm';
let tauriDbConnection: any = null;
let lastKnownTables: Table[] = [];
let initPromise: Promise<any> | null = null;
let syncedTablesChecksum: string = '';

// Developer driver registry for custom connections
export interface ConnectionDriverConfig {
  host?: string;
  filepath?: string;
  driverType: 'wasm' | 'tauri' | 'electron';
  customExecute?: (sql: string, params?: any[]) => Promise<any[]>;
}

let registeredDriverConfig: ConnectionDriverConfig = {
  driverType: 'wasm',
  filepath: 'dbstudio_local.db'
};

/**
 * Configure and register custom SQLite drivers for Tauri, Electron, or custom desktop setups.
 */
export const registerConnectionDriver = (config: ConnectionDriverConfig) => {
  registeredDriverConfig = { ...registeredDriverConfig, ...config };
  console.log(`Registered connection driver of type: ${config.driverType}`);
};

/**
 * Get active connection details & environment status.
 */
export const getActiveDriverStatus = () => {
  return {
    driver: activeDriver,
    registeredConfig: registeredDriverConfig,
    isReady: Boolean(db || tauriDbConnection),
    isTauri: isTauriRuntime() || (typeof window !== 'undefined' && Boolean(window.__TAURI__)),
    isElectron: typeof window !== 'undefined' && (!!window.ipcRenderer || (window.process && window.process.versions && !!window.process.versions.electron))
  };
};

export const isSqlEngineReady = (): boolean => {
  return Boolean(db || tauriDbConnection);
};

/**
 * Initializes the SQL engine.
 * Detects Tauri or Electron and configures the native SQLite driver bridge.
 * Falls back to SQL.js WASM in standard browser mode.
 */
export const initSqlEngine = async (initialTables?: Table[]): Promise<any> => {
  if (initialTables && initialTables.length > 0) {
    lastKnownTables = initialTables;
  }

  if (db || tauriDbConnection) {
    if (initialTables && initialTables.length > 0) {
      syncTablesToSql(initialTables);
    }
    return db || tauriDbConnection;
  }

  if (initPromise) {
    await initPromise;
    if (initialTables && initialTables.length > 0) {
      syncTablesToSql(initialTables);
    }
    return db || tauriDbConnection;
  }
  
  initPromise = (async () => {
    try {
      const status = getActiveDriverStatus();
      
      if (status.isTauri) {
        activeDriver = 'tauri';
        console.log("Tauri environment detected. Attempting connection to local SQLite plugin...");
        if (window.__TAURI__?.sql) {
          try {
            tauriDbConnection = await window.__TAURI__.sql.load(`sqlite:${registeredDriverConfig.filepath || 'dbstudio_local.db'}`);
            console.log("Tauri native SQLite connection established successfully.");
            if (lastKnownTables.length > 0) {
              await syncTablesToSql(lastKnownTables);
            }
            return;
          } catch (err) {
            console.warn("Failed to load Tauri SQL plugin, falling back to WASM emulation", err);
          }
        }
      }
      
      if (status.isElectron) {
        activeDriver = 'electron';
        console.log("Electron environment detected. SQLite operations will map through main process IPC channel.");
        if (window.ipcRenderer) {
          try {
            const success = await window.ipcRenderer.invoke('sqlite-init', { filepath: registeredDriverConfig.filepath });
            if (success) {
              console.log("Electron native SQLite IPC bridge initialized successfully.");
              if (lastKnownTables.length > 0) {
                await syncTablesToSql(lastKnownTables);
              }
              return;
            }
          } catch (err) {
            console.warn("Failed to invoke Electron SQLite IPC bridge, falling back to WASM emulation", err);
          }
        }
      }

      // Default Browser WASM Fallback
      activeDriver = 'wasm';
      const initializer = (typeof window !== 'undefined' && (window as any).initSqlJs)
        ? (window as any).initSqlJs
        : (typeof initSqlJs === 'function' ? initSqlJs : (initSqlJs as any)?.default);
      if (typeof initializer === 'function') {
        try {
          SQL = await initializer({
            locateFile: (file: string) => `/sqljs/${file}`
          });
        } catch (cdnErr) {
          console.warn("Primary cdnjs locateFile failed for sql.js, trying sql.js.org fallback:", cdnErr);
          SQL = await initializer({
            locateFile: (file: string) => `https://sql.js.org/dist/${file}`
          });
        }

        db = new SQL.Database();
        console.log("SQL Engine Initialized (WASM Engine Active)");

        if (lastKnownTables.length > 0) {
          syncTablesToSql(lastKnownTables);
        }
      } else {
        console.warn("SQL.js initializer pending or unavailable.");
      }
    } catch (e) {
      console.error("Failed to init SQL Engine", e);
    }
  })();

  await initPromise;
  return db || tauriDbConnection;
};

const mapTypeToSql = (type: string): string => {
    if (isInteger(type) || type === 'BOOLEAN' || type === 'BIT') return 'INTEGER';
    if (isBinary(type) || type === 'ANY') return 'BLOB';
    if (exact(type) || ['REAL','DOUBLE','FLOAT','MONEY','SMALLMONEY'].includes(type)) return 'REAL';
    return 'TEXT';
};

/**
 * Synchronizes list of designer tables to the SQLite database.
 */
export const syncTablesToSql = async (tables: Table[]) => {
    if (!tables) return;
    lastKnownTables = tables;

    // Helper to get unique fields per table (prevent duplicate column name errors)
    const getUniqueFields = (fields: typeof tables[0]['fields']) => {
        const seen = new Set<string>();
        return (fields || []).filter(f => {
            if (!f || !f.name) return false;
            const lower = f.name.trim().toLowerCase();
            if (seen.has(lower)) return false;
            seen.add(lower);
            return true;
        });
    };

    // If native Tauri SQLite is active
    if (activeDriver === 'tauri' && tauriDbConnection) {
      try {
        for (const table of tables) {
          await tauriDbConnection.execute(`DROP TABLE IF EXISTS "${table.name}"`);
          const uniqueFields = getUniqueFields(table.fields);
          const fields = uniqueFields.map(f => `"${f.name}" ${mapTypeToSql(f.type)}`).join(', ');
          if (!fields) continue;
          
          await tauriDbConnection.execute(`CREATE TABLE "${table.name}" (${fields});`);
          
          if (table.data && table.data.length > 0) {
            // Bound IPC payloads and stay below SQLite's legacy 999-parameter limit.
            const keys = uniqueFields.map(f => `"${f.name}"`).join(', ');
            const tuple = '(' + uniqueFields.map(() => '?').join(', ') + ')';
            const batchSize = Math.max(1, Math.min(250, Math.floor(999 / uniqueFields.length)));
            for (let start = 0; start < table.data.length; start += batchSize) {
              const count = Math.min(batchSize, table.data.length - start);
              const params = [];
              for (let i = start; i < start + count; i++) {
                const row = table.data[i];
                for (const field of uniqueFields) params.push(row[field.name] ?? null);
              }
              await tauriDbConnection.execute(
                `INSERT INTO "${table.name}" (${keys}) VALUES ${Array(count).fill(tuple).join(', ')}`,
                params
              );
            }
          }
        }
        return;
      } catch (err) {
        console.error("Tauri SQLite Sync Error", err);
      }
    }

    // If Electron SQLite is active
    if (activeDriver === 'electron' && window.ipcRenderer) {
      try {
        await window.ipcRenderer.invoke('sqlite-sync-tables', tables);
        return;
      } catch (err) {
        console.error("Electron SQLite Sync Error", err);
      }
    }

    // WASM Fallback
    if (!db) {
        // SQL Engine will automatically sync tables when init completes
        return;
    }
    
    try {
        const existing = db.exec("SELECT name FROM sqlite_master WHERE type='table'");
        if (existing.length > 0 && existing[0].values) {
            existing[0].values.forEach((row: any[]) => {
                const tblName = row[0];
                if (tblName && !tblName.startsWith('sqlite_')) {
                  db.run(`DROP TABLE IF EXISTS "${tblName.replace(/"/g, '""')}"`);
                }
            });
        }

        // Deduplicate tables by name to prevent "table already exists" error
        const uniqueTablesMap = new Map<string, Table>();
        tables.forEach(t => {
          if (t && t.name) {
            uniqueTablesMap.set(t.name.toLowerCase(), t);
          }
        });
        
        const uniqueTables = Array.from(uniqueTablesMap.values());

        uniqueTables.forEach(table => {
            const uniqueFields = getUniqueFields(table.fields);
            const fields = uniqueFields.map(f => `"${f.name.replace(/"/g, '""')}" ${mapTypeToSql(f.type)}`).join(', ');
            if (!fields) return;

            const createSql = `CREATE TABLE "${table.name.replace(/"/g, '""')}" (${fields});`;
            db.run(createSql);

            if (table.data && table.data.length > 0) {
                const placeholders = uniqueFields.map(() => '?').join(',');
                const colNames = uniqueFields.map(f => `"${f.name.replace(/"/g, '""')}"`).join(',');
                const stmt = db.prepare(`INSERT INTO "${table.name.replace(/"/g, '""')}" (${colNames}) VALUES (${placeholders})`);
                
                try {
                    db.run('SAVEPOINT import_rows');
                    try {
                        for (const row of table.data) {
                            if (row) stmt.run(uniqueFields.map(f => row[f.name] ?? null));
                        }
                    } catch (error) {
                        db.run('ROLLBACK TO import_rows');
                        throw error;
                    } finally {
                        db.run('RELEASE import_rows');
                    }
                } finally {
                    stmt.free();
                }
            }
        });

        syncedTablesChecksum = uniqueTables.map(t => `${t.name}:${t.data?.length || 0}`).join(';');
    } catch (e) {
        console.error("SQL Sync Error", e);
    }
};

/**
 * Executes a raw query string against the registered SQLite connection.
 */
export const executeRawSql = (sql: string, tables?: Table[]): any[] => {
    if (!sql || !sql.trim()) return [];

    // Custom driver interception
    if (registeredDriverConfig.customExecute) {
      try {
        let results: any[] = [];
        registeredDriverConfig.customExecute(sql).then(res => { results = res; });
        return results;
      } catch (e) {
        console.warn("Custom connection driver execution failed", e);
      }
    }

    // If Tauri DB is loaded
    if (activeDriver === 'tauri' && tauriDbConnection) {
      try {
        let results: any[] = [];
        tauriDbConnection.select(sql).then((res: any) => { results = res; });
        return results;
      } catch (err) {
        console.warn("Tauri select query execution failed", err);
      }
    }

    // WASM Mode
    if (!db) {
        return [];
    }

    // Ensure tables are synced if provided
    if (tables && tables.length > 0) {
      const currentChecksum = tables.map(t => `${t.name}:${t.data?.length || 0}`).join(';');
      if (currentChecksum !== syncedTablesChecksum) {
        syncTablesToSql(tables);
      }
    }

    try {
        const res = db.exec(sql);
        if (res.length === 0) return [];
        
        const columns = res[0].columns;
        const values = res[0].values;
        
        return values.map((row: any[]) => {
            const obj: any = {};
            columns.forEach((col: string, i: number) => {
                obj[col] = row[i];
            });
            return obj;
        });
    } catch (e: any) {
        console.info("SQL Query execution note (falling back to JS engine if needed):", e?.message || e);
        return []; 
    }
};

/**
 * Export the current SQLite Database state as a binary file download (e.g. for backup or migration to local folder).
 */
export const exportSqliteDatabaseFile = () => {
  if (!db) {
    console.error("No active local WASM database to export.");
    return null;
  }
  try {
    const binaryArray = db.export();
    const blob = new Blob([binaryArray], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${registeredDriverConfig.filepath || 'dbstudio_local.sqlite'}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    console.log("Local SQLite database file exported successfully.");
    return binaryArray;
  } catch (err) {
    console.error("Failed to export SQLite database binary", err);
    return null;
  }
};

/**
 * Phase H2: Executes a read-only SQL query natively via Rust rusqlite when running in
 * Tauri desktop mode (no WASM / JS-RAM overhead), with seamless fallback to sql.js in browsers.
 */
export const executeQueryAuto = async (
  projectId: string | null | undefined,
  sql: string,
  fallbackTables: Table[],
  maxRows = 10000
): Promise<Record<string, any>[]> => {
  if (isTauriRuntime() && projectId) {
    try {
      const res = await executeProjectSqlNative(projectId, sql, maxRows);
      if (Array.isArray(res?.rows)) {
        return res.rows as Record<string, any>[];
      }
    } catch {
      // Fallback to in-memory sql.js if native SQLite file is not synced yet
    }
  }
  return executeRawSql(sql, fallbackTables);
};
